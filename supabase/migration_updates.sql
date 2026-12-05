-- ============================================================================
-- Brands for Kids - Migration & Cleanup Script for Existing Databases
-- Run this in the Supabase SQL Editor (Dashboard -> SQL Editor)
-- ============================================================================

-- 1. Add preferred_language to profiles (defaults to 'en')
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_language text NOT NULL DEFAULT 'en';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_preferred_language_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_preferred_language_check
  CHECK (preferred_language IN ('en', 'ar'));

-- Helper to read current user's is_active flag safely
CREATE OR REPLACE FUNCTION public.current_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_active FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- Prevent self-escalation on profile updates while allowing name + preferred_language changes
DROP POLICY IF EXISTS "Users can update own basic profile" ON public.profiles;
CREATE POLICY "Users can update own basic profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = public.current_user_role()
    AND permissions = public.current_user_permissions()
    AND is_active = public.current_user_is_active()
  );

-- 2. Change Low Stock Threshold default to 5
ALTER TABLE public.store_settings
  ALTER COLUMN default_low_stock_threshold SET DEFAULT 5;

UPDATE public.store_settings
SET default_low_stock_threshold = 5
WHERE id = 1 AND default_low_stock_threshold = 3;

ALTER TABLE public.products
  ALTER COLUMN low_stock_threshold SET DEFAULT 5;

UPDATE public.products
SET low_stock_threshold = 5
WHERE low_stock_threshold = 3;

-- 3. Permanently clean up Unique products, their sizes, movements, and dependent orders
DO $$
DECLARE
  v_affected_order_ids uuid[];
  v_item record;
BEGIN
  -- Find all orders that reference Unique products, 'Unique' sizes, or orphaned NULL product_size_id items
  SELECT COALESCE(array_agg(DISTINCT oi.order_id), '{}')
  INTO v_affected_order_ids
  FROM public.order_items oi
  LEFT JOIN public.products p ON p.id = oi.product_id
  LEFT JOIN public.product_sizes ps ON ps.id = oi.product_size_id
  WHERE p.product_type = 'unique_item'
     OR ps.size_label = 'Unique'
     OR oi.size_label = 'Unique'
     OR oi.product_size_id IS NULL;

  -- If any affected order had deducted stock for non-unique multi-size items, restore those valid items first
  IF array_length(v_affected_order_ids, 1) IS NOT NULL THEN
    FOR v_item IN
      SELECT oi.product_size_id, SUM(oi.quantity)::integer AS total_qty
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      JOIN public.product_sizes ps ON ps.id = oi.product_size_id
      JOIN public.products p ON p.id = ps.product_id
      WHERE oi.order_id = ANY(v_affected_order_ids)
        AND o.stock_deducted = true
        AND p.product_type = 'multi_size'
        AND ps.size_label <> 'Unique'
      GROUP BY oi.product_size_id
    LOOP
      UPDATE public.product_sizes
      SET quantity = quantity + v_item.total_qty,
          sold_quantity = GREATEST(0, sold_quantity - v_item.total_qty)
      WHERE id = v_item.product_size_id;
    END LOOP;

    -- Remove movement logs tied to affected orders
    DELETE FROM public.inventory_movements
    WHERE reference_order_id = ANY(v_affected_order_ids);

    -- Remove affected orders (cascades order_items & order_status_history)
    DELETE FROM public.orders
    WHERE id = ANY(v_affected_order_ids);
  END IF;

  -- Remove movement logs tied to Unique products or 'Unique' sizes
  DELETE FROM public.inventory_movements
  WHERE size_label = 'Unique'
     OR product_id IN (SELECT id FROM public.products WHERE product_type = 'unique_item')
     OR product_size_id IN (SELECT id FROM public.product_sizes WHERE size_label = 'Unique');

  -- Remove Unique size rows
  DELETE FROM public.product_sizes
  WHERE size_label = 'Unique'
     OR product_id IN (SELECT id FROM public.products WHERE product_type = 'unique_item');

  -- Remove Unique products
  DELETE FROM public.products
  WHERE product_type = 'unique_item';
END;
$$;

-- Enforce multi_size ONLY at the database constraint level
ALTER TABLE public.products
  ALTER COLUMN product_type SET DEFAULT 'multi_size';

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_product_type_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_product_type_check
  CHECK (product_type = 'multi_size');

-- 4. Guard against deleting products or sizes referenced by open orders
CREATE OR REPLACE FUNCTION public.prevent_delete_with_open_orders()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'products' THEN
    IF EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.product_id = OLD.id
        AND o.status IN ('new', 'confirmed', 'preparing', 'shipped')
    ) THEN
      RAISE EXCEPTION 'Cannot delete product "%" because it is linked to active orders.', OLD.name;
    END IF;
  ELSIF TG_TABLE_NAME = 'product_sizes' THEN
    IF EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.product_size_id = OLD.id
        AND o.status IN ('new', 'confirmed', 'preparing', 'shipped')
    ) THEN
      RAISE EXCEPTION 'Cannot delete size "%" because it is linked to active orders.', OLD.size_label;
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_product_open_orders ON public.products;
CREATE TRIGGER trg_prevent_delete_product_open_orders
  BEFORE DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_with_open_orders();

DROP TRIGGER IF EXISTS trg_prevent_delete_size_open_orders ON public.product_sizes;
CREATE TRIGGER trg_prevent_delete_size_open_orders
  BEFORE DELETE ON public.product_sizes
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_with_open_orders();

-- 5. Atomic Order Deletion (restores stock if deducted, preserves movement history)
CREATE OR REPLACE FUNCTION public.delete_order_atomic(
  p_order_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_user_name text;
BEGIN
  IF NOT (public.current_user_role() = 'admin' OR public.has_permission('delete_records')) THEN
    RAISE EXCEPTION 'Permission denied: you cannot delete orders.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();
  v_user_name := COALESCE(v_user_name, 'Staff');

  IF v_order.stock_deducted = true THEN
    PERFORM public._restore_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_restoration',
      'Order ' || v_order.order_number || ' deleted — stock restored'
    );

    UPDATE public.orders
    SET stock_deducted = false
    WHERE id = v_order.id;
  END IF;

  DELETE FROM public.orders WHERE id = v_order.id;
END;
$$;

-- Allow Admins or moderators with delete_records permission to delete orders
DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
DROP POLICY IF EXISTS "Admins or permitted staff can delete orders" ON public.orders;
CREATE POLICY "Admins or permitted staff can delete orders"
  ON public.orders FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('delete_records'));
