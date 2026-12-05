-- ============================================================================
-- Brands for Kids - Upgrade & Cleanup Migration
-- Run this script once in the Supabase Dashboard -> SQL Editor.
-- Safe to rerun (idempotent).
-- ============================================================================

-- 1. CLEANUP EXISTING "UNIQUE" PRODUCTS AND RELATED ORDERS SAFELY
DO $$
DECLARE
  v_unique_product_ids uuid[];
  v_unique_size_ids uuid[];
  v_unique_order_ids uuid[];
  v_order record;
  v_item record;
  v_size public.product_sizes;
  v_prod public.products;
BEGIN
  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
  INTO v_unique_product_ids
  FROM public.products
  WHERE product_type = 'unique_item';

  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
  INTO v_unique_size_ids
  FROM public.product_sizes
  WHERE product_id = ANY(v_unique_product_ids)
     OR lower(trim(size_label)) = 'unique';

  SELECT COALESCE(array_agg(DISTINCT order_id), ARRAY[]::uuid[])
  INTO v_unique_order_ids
  FROM public.order_items
  WHERE product_id = ANY(v_unique_product_ids)
     OR product_size_id = ANY(v_unique_size_ids)
     OR lower(trim(size_label)) = 'unique';

  -- If any Unique-related order also contained multi_size items with deducted stock,
  -- restore stock for those multi_size items before deleting the order.
  IF array_length(v_unique_order_ids, 1) IS NOT NULL THEN
    FOR v_order IN
      SELECT * FROM public.orders WHERE id = ANY(v_unique_order_ids) AND stock_deducted = true
    LOOP
      FOR v_item IN
        SELECT oi.product_size_id, SUM(oi.quantity)::integer AS total_qty
        FROM public.order_items oi
        WHERE oi.order_id = v_order.id
          AND oi.product_size_id IS NOT NULL
          AND NOT (oi.product_size_id = ANY(v_unique_size_ids))
        GROUP BY oi.product_size_id
      LOOP
        SELECT * INTO v_size FROM public.product_sizes WHERE id = v_item.product_size_id FOR UPDATE;
        IF FOUND THEN
          SELECT * INTO v_prod FROM public.products WHERE id = v_size.product_id;
          UPDATE public.product_sizes
          SET quantity = quantity + v_item.total_qty,
              sold_quantity = GREATEST(0, sold_quantity - v_item.total_qty)
          WHERE id = v_size.id;

          INSERT INTO public.inventory_movements (
            product_id, product_size_id, product_name, sku, size_label,
            previous_quantity, new_quantity, quantity_delta, movement_type,
            notes, user_name
          ) VALUES (
            v_prod.id, v_size.id, v_prod.name, v_prod.sku, v_size.size_label,
            v_size.quantity, v_size.quantity + v_item.total_qty, v_item.total_qty,
            'order_restoration',
            'Restored multi-size item from deleted Unique-related order ' || v_order.order_number,
            'System Migration'
          );
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  -- Remove inventory_movements tied to Unique orders/products/sizes
  DELETE FROM public.inventory_movements
  WHERE (array_length(v_unique_order_ids, 1) IS NOT NULL AND reference_order_id = ANY(v_unique_order_ids))
     OR (array_length(v_unique_product_ids, 1) IS NOT NULL AND product_id = ANY(v_unique_product_ids))
     OR (array_length(v_unique_size_ids, 1) IS NOT NULL AND product_size_id = ANY(v_unique_size_ids))
     OR lower(trim(size_label)) = 'unique';

  -- Remove Unique-related orders (cascades order_items and order_status_history)
  IF array_length(v_unique_order_ids, 1) IS NOT NULL THEN
    DELETE FROM public.orders WHERE id = ANY(v_unique_order_ids);
  END IF;

  -- Remove any remaining Unique product_sizes and Unique products
  IF array_length(v_unique_size_ids, 1) IS NOT NULL THEN
    DELETE FROM public.product_sizes WHERE id = ANY(v_unique_size_ids);
  END IF;

  IF array_length(v_unique_product_ids, 1) IS NOT NULL THEN
    DELETE FROM public.products WHERE id = ANY(v_unique_product_ids);
  END IF;
END $$;

-- Enforce multi_size only on products
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_product_type_check;
ALTER TABLE public.products ALTER COLUMN product_type SET DEFAULT 'multi_size';
ALTER TABLE public.products
  ADD CONSTRAINT products_product_type_check CHECK (product_type IN ('multi_size'));

-- 2. UPDATE LOW STOCK THRESHOLD DEFAULT TO 5
ALTER TABLE public.store_settings ALTER COLUMN default_low_stock_threshold SET DEFAULT 5;
UPDATE public.store_settings
SET default_low_stock_threshold = 5
WHERE id = 1 AND default_low_stock_threshold = 3;

ALTER TABLE public.products ALTER COLUMN low_stock_threshold SET DEFAULT 5;
UPDATE public.products
SET low_stock_threshold = 5
WHERE low_stock_threshold = 3;

-- 3. HARDEN PROFILE TRIGGER & RLS POLICIES
CREATE OR REPLACE FUNCTION public.current_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_active FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_count integer;
  v_role text;
  v_full_name text;
BEGIN
  SELECT count(*) INTO v_user_count FROM public.profiles;
  IF v_user_count = 0 THEN
    v_role := 'admin';
  ELSE
    -- Only trust server-controlled app_metadata for role assignment
    v_role := COALESCE(NULLIF(NEW.raw_app_meta_data ->> 'role', ''), 'moderator');
    IF v_role NOT IN ('admin', 'moderator') THEN
      v_role := 'moderator';
    END IF;
  END IF;

  v_full_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    split_part(NEW.email, '@', 1),
    'Team Member'
  );

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, v_full_name, NEW.email, v_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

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

-- 4. FIX ORDER INVENTORY FUNCTIONS & ADD SAFE ORDER DELETION
-- Do NOT silently ignore missing inventory records during stock restoration
CREATE OR REPLACE FUNCTION public._restore_order_stock(
  p_order_id uuid,
  p_user_id uuid,
  p_user_name text,
  p_movement_type text DEFAULT 'order_restoration',
  p_note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item record;
  v_size public.product_sizes;
  v_product public.products;
BEGIN
  FOR v_item IN
    SELECT oi.product_size_id, oi.product_name, oi.size_label, SUM(oi.quantity)::integer AS total_qty
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
    GROUP BY oi.product_size_id, oi.product_name, oi.size_label
    ORDER BY oi.product_size_id ASC
  LOOP
    IF v_item.product_size_id IS NULL THEN
      RAISE EXCEPTION 'Cannot restore stock: order item "% (%)" is missing its inventory record reference.',
        v_item.product_name, v_item.size_label;
    END IF;

    SELECT * INTO v_size
    FROM public.product_sizes
    WHERE id = v_item.product_size_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cannot restore stock: inventory record for "% (%)" was not found.',
        v_item.product_name, v_item.size_label;
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    UPDATE public.product_sizes
    SET quantity = quantity + v_item.total_qty,
        sold_quantity = GREATEST(0, sold_quantity - v_item.total_qty)
    WHERE id = v_size.id;

    INSERT INTO public.inventory_movements (
      product_id,
      product_size_id,
      product_name,
      sku,
      size_label,
      previous_quantity,
      new_quantity,
      quantity_delta,
      movement_type,
      reference_order_id,
      notes,
      user_id,
      user_name
    ) VALUES (
      v_product.id,
      v_size.id,
      v_product.name,
      v_product.sku,
      v_size.size_label,
      v_size.quantity,
      v_size.quantity + v_item.total_qty,
      v_item.total_qty,
      p_movement_type,
      p_order_id,
      p_note,
      p_user_id,
      p_user_name
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public._restore_order_stock(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- Aggregate stock validation across all items in create_order_atomic
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_customer_name text,
  p_customer_phone text,
  p_customer_whatsapp text,
  p_customer_address text,
  p_customer_city text,
  p_status text,
  p_shipping_fee numeric,
  p_discount numeric,
  p_notes text,
  p_assigned_moderator_id uuid,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_order_number text;
  v_customer_id uuid;
  v_clean_phone text;
  v_user_name text;
  v_mod_id uuid;
  v_mod_name text;
  v_agg record;
  v_item jsonb;
  v_size_id uuid;
  v_qty integer;
  v_price numeric(12,2);
  v_size public.product_sizes;
  v_product public.products;
  v_subtotal numeric(12,2) := 0;
  v_final_total numeric(12,2);
  v_should_deduct boolean;
BEGIN
  IF NOT public.has_permission('manage_orders') THEN
    RAISE EXCEPTION 'Permission denied: you cannot create orders.';
  END IF;

  IF p_status NOT IN ('new', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid order status: %', p_status;
  END IF;

  IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item.';
  END IF;

  v_clean_phone := regexp_replace(trim(COALESCE(p_customer_phone, '')), '\s+', '', 'g');
  IF v_clean_phone = '' THEN
    RAISE EXCEPTION 'Customer phone number is required.';
  END IF;

  -- Validate aggregated quantities per product_size_id upfront
  FOR v_agg IN
    SELECT
      NULLIF(elem ->> 'product_size_id', '')::uuid AS product_size_id,
      SUM((elem ->> 'quantity')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY NULLIF(elem ->> 'product_size_id', '')::uuid
  LOOP
    IF v_agg.product_size_id IS NULL THEN
      RAISE EXCEPTION 'Selected product size is missing its inventory reference.';
    END IF;
    IF v_agg.total_qty IS NULL OR v_agg.total_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero.';
    END IF;
    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_agg.product_size_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected product size inventory record does not exist.';
    END IF;
    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;
    IF p_status <> 'cancelled' AND v_size.quantity < v_agg.total_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %.',
        v_product.name, v_size.size_label, v_size.quantity, v_agg.total_qty;
    END IF;
  END LOOP;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();
  v_user_name := COALESCE(v_user_name, 'Staff');

  v_mod_id := COALESCE(p_assigned_moderator_id, auth.uid());
  IF p_assigned_moderator_id IS NOT NULL THEN
    SELECT full_name INTO v_mod_name FROM public.profiles WHERE id = p_assigned_moderator_id;
  ELSE
    v_mod_name := v_user_name;
  END IF;
  v_mod_name := COALESCE(v_mod_name, v_user_name);

  SELECT id INTO v_customer_id FROM public.customers WHERE phone = v_clean_phone LIMIT 1;
  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (name, phone, whatsapp, address, city)
    VALUES (
      trim(p_customer_name),
      v_clean_phone,
      trim(COALESCE(p_customer_whatsapp, '')),
      trim(COALESCE(p_customer_address, '')),
      trim(COALESCE(p_customer_city, ''))
    )
    RETURNING id INTO v_customer_id;
  ELSE
    UPDATE public.customers
    SET name = COALESCE(NULLIF(trim(p_customer_name), ''), name),
        whatsapp = CASE WHEN trim(COALESCE(p_customer_whatsapp, '')) <> '' THEN trim(p_customer_whatsapp) ELSE whatsapp END,
        address = CASE WHEN trim(COALESCE(p_customer_address, '')) <> '' THEN trim(p_customer_address) ELSE address END,
        city = CASE WHEN trim(COALESCE(p_customer_city, '')) <> '' THEN trim(p_customer_city) ELSE city END
    WHERE id = v_customer_id;
  END IF;

  v_order_number := 'BFK-' || to_char(now(), 'YYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 4, '0');
  v_should_deduct := p_status IN ('confirmed', 'preparing', 'shipped', 'delivered');

  INSERT INTO public.orders (
    order_number, customer_id, customer_name, customer_phone, customer_whatsapp,
    customer_address, customer_city, status, stock_deducted, subtotal,
    shipping_fee, discount, final_total, notes, assigned_moderator_id,
    assigned_moderator_name, created_by
  ) VALUES (
    v_order_number, v_customer_id, trim(p_customer_name), v_clean_phone,
    trim(COALESCE(p_customer_whatsapp, '')), trim(COALESCE(p_customer_address, '')),
    trim(COALESCE(p_customer_city, '')), p_status, v_should_deduct, 0,
    GREATEST(0, COALESCE(p_shipping_fee, 0)), GREATEST(0, COALESCE(p_discount, 0)), 0,
    COALESCE(p_notes, ''), v_mod_id, v_mod_name, auth.uid()
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_size_id := (v_item ->> 'product_size_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_size_id;
    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    v_price := COALESCE((v_item ->> 'unit_price')::numeric(12,2), v_product.selling_price);
    IF v_price < 0 THEN
      RAISE EXCEPTION 'Unit price cannot be negative.';
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, product_size_id, product_name, sku,
      size_label, quantity, unit_price, line_total
    ) VALUES (
      v_order_id, v_product.id, v_size.id, v_product.name, v_product.sku,
      v_size.size_label, v_qty, v_price, v_qty * v_price
    );

    v_subtotal := v_subtotal + (v_qty * v_price);
  END LOOP;

  v_final_total := GREATEST(0, v_subtotal + GREATEST(0, COALESCE(p_shipping_fee, 0)) - GREATEST(0, COALESCE(p_discount, 0)));

  UPDATE public.orders
  SET subtotal = v_subtotal,
      final_total = v_final_total
  WHERE id = v_order_id;

  IF v_should_deduct THEN
    PERFORM public._deduct_order_stock(
      v_order_id, auth.uid(), v_user_name, 'order_deduction',
      'Order ' || v_order_number || ' created as ' || p_status
    );
  END IF;

  INSERT INTO public.order_status_history (
    order_id, previous_status, new_status, changed_by, changed_by_name, note
  ) VALUES (
    v_order_id, NULL, p_status, auth.uid(), v_user_name, 'Order created'
  );

  RETURN v_order_id;
END;
$$;

-- Aggregate stock validation in update_order_atomic
CREATE OR REPLACE FUNCTION public.update_order_atomic(
  p_order_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_whatsapp text,
  p_customer_address text,
  p_customer_city text,
  p_shipping_fee numeric,
  p_discount numeric,
  p_notes text,
  p_assigned_moderator_id uuid,
  p_items jsonb
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_user_name text;
  v_mod_name text;
  v_clean_phone text;
  v_customer_id uuid;
  v_agg record;
  v_item jsonb;
  v_size_id uuid;
  v_qty integer;
  v_price numeric(12,2);
  v_size public.product_sizes;
  v_product public.products;
  v_subtotal numeric(12,2) := 0;
  v_final_total numeric(12,2);
BEGIN
  IF NOT public.has_permission('manage_orders') THEN
    RAISE EXCEPTION 'Permission denied: you cannot edit orders.';
  END IF;

  IF jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();
  v_user_name := COALESCE(v_user_name, 'Staff');

  IF p_assigned_moderator_id IS NOT NULL THEN
    SELECT full_name INTO v_mod_name FROM public.profiles WHERE id = p_assigned_moderator_id;
  END IF;
  v_mod_name := COALESCE(v_mod_name, v_order.assigned_moderator_name);

  v_clean_phone := regexp_replace(trim(COALESCE(p_customer_phone, '')), '\s+', '', 'g');
  SELECT id INTO v_customer_id FROM public.customers WHERE phone = v_clean_phone LIMIT 1;
  IF v_customer_id IS NULL AND v_clean_phone <> '' THEN
    INSERT INTO public.customers (name, phone, whatsapp, address, city)
    VALUES (
      trim(p_customer_name), v_clean_phone,
      trim(COALESCE(p_customer_whatsapp, '')),
      trim(COALESCE(p_customer_address, '')),
      trim(COALESCE(p_customer_city, ''))
    )
    RETURNING id INTO v_customer_id;
  END IF;

  -- Restore previously deducted stock first (will raise if any inventory record is missing)
  IF v_order.stock_deducted = true THEN
    PERFORM public._restore_order_stock(
      v_order.id, auth.uid(), v_user_name, 'order_edit_adjustment',
      'Order ' || v_order.order_number || ' edited (restoring previous items)'
    );
  END IF;

  -- Validate aggregated quantities across new items
  FOR v_agg IN
    SELECT
      NULLIF(elem ->> 'product_size_id', '')::uuid AS product_size_id,
      SUM((elem ->> 'quantity')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY NULLIF(elem ->> 'product_size_id', '')::uuid
  LOOP
    IF v_agg.product_size_id IS NULL THEN
      RAISE EXCEPTION 'Selected product size is missing its inventory reference.';
    END IF;
    IF v_agg.total_qty IS NULL OR v_agg.total_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero.';
    END IF;
    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_agg.product_size_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected product size inventory record does not exist.';
    END IF;
    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;
    IF v_order.status <> 'cancelled' AND v_size.quantity < v_agg.total_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %.',
        v_product.name, v_size.size_label, v_size.quantity, v_agg.total_qty;
    END IF;
  END LOOP;

  DELETE FROM public.order_items WHERE order_id = v_order.id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_size_id := (v_item ->> 'product_size_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_size_id;
    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    v_price := COALESCE((v_item ->> 'unit_price')::numeric(12,2), v_product.selling_price);
    IF v_price < 0 THEN
      RAISE EXCEPTION 'Unit price cannot be negative.';
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, product_size_id, product_name, sku,
      size_label, quantity, unit_price, line_total
    ) VALUES (
      v_order.id, v_product.id, v_size.id, v_product.name, v_product.sku,
      v_size.size_label, v_qty, v_price, v_qty * v_price
    );

    v_subtotal := v_subtotal + (v_qty * v_price);
  END LOOP;

  IF v_order.stock_deducted = true THEN
    PERFORM public._deduct_order_stock(
      v_order.id, auth.uid(), v_user_name, 'order_edit_adjustment',
      'Order ' || v_order.order_number || ' edited (deducting updated items)'
    );
  END IF;

  v_final_total := GREATEST(0, v_subtotal + GREATEST(0, COALESCE(p_shipping_fee, 0)) - GREATEST(0, COALESCE(p_discount, 0)));

  UPDATE public.orders
  SET customer_id = COALESCE(v_customer_id, customer_id),
      customer_name = trim(p_customer_name),
      customer_phone = v_clean_phone,
      customer_whatsapp = trim(COALESCE(p_customer_whatsapp, '')),
      customer_address = trim(COALESCE(p_customer_address, '')),
      customer_city = trim(COALESCE(p_customer_city, '')),
      subtotal = v_subtotal,
      shipping_fee = GREATEST(0, COALESCE(p_shipping_fee, 0)),
      discount = GREATEST(0, COALESCE(p_discount, 0)),
      final_total = v_final_total,
      notes = COALESCE(p_notes, ''),
      assigned_moderator_id = COALESCE(p_assigned_moderator_id, assigned_moderator_id),
      assigned_moderator_name = v_mod_name
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (
    order_id, previous_status, new_status, changed_by, changed_by_name, note
  ) VALUES (
    v_order.id, v_order.status, v_order.status, auth.uid(), v_user_name,
    'Order details and items updated'
  );

  RETURN v_order;
END;
$$;

-- Safe Atomic Order Deletion (restores deducted stock & preserves movement history)
CREATE OR REPLACE FUNCTION public.delete_order_atomic(p_order_id uuid)
RETURNS jsonb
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
  v_user_name := COALESCE(v_user_name, 'Admin');

  IF v_order.stock_deducted = true THEN
    PERFORM public._restore_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_restoration',
      'Order ' || v_order.order_number || ' deleted (stock restored)'
    );
  END IF;

  -- Ensure preserved inventory movement rows retain order reference text in notes
  UPDATE public.inventory_movements
  SET notes = CASE
    WHEN trim(COALESCE(notes, '')) = '' THEN 'Order ' || v_order.order_number
    ELSE notes
  END
  WHERE reference_order_id = v_order.id;

  DELETE FROM public.orders WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'deleted', true,
    'order_number', v_order.order_number,
    'stock_restored', v_order.stock_deducted
  );
END;
$$;

-- Backfill any auth.users missing a profile row, and ensure at least one admin exists
INSERT INTO public.profiles (id, full_name, email, role)
SELECT
  u.id,
  COALESCE(NULLIF(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1), 'Team Member'),
  u.email,
  COALESCE(NULLIF(u.raw_app_meta_data ->> 'role', ''), 'moderator')
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin', is_active = true
WHERE id = (
  SELECT id FROM public.profiles ORDER BY created_at ASC LIMIT 1
)
AND NOT EXISTS (
  SELECT 1 FROM public.profiles WHERE role = 'admin' AND is_active = true
);

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders"
  ON public.orders FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('delete_records'));
