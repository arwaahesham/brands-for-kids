-- ============================================================================
-- Brands for Kids - Complete Supabase PostgreSQL Schema, Functions & RLS
-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor)
-- Safe to execute on a fresh Supabase project and safe to rerun.
-- ============================================================================

-- ============================================================================
-- 1. EXTENSIONS & BASE TRIGGER UTILITY
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Generic updated_at trigger function (PL/pgSQL, no table dependencies)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABLES, SEQUENCES & INDEXES (STRICT DEPENDENCY ORDER)
-- ============================================================================

-- 2.1 Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT 'Team Member',
  email text,
  role text NOT NULL DEFAULT 'moderator' CHECK (role IN ('admin', 'moderator')),
  permissions jsonb NOT NULL DEFAULT '{
    "manage_products": true,
    "manage_inventory": true,
    "manage_orders": true,
    "manage_customers": true,
    "view_reports": true,
    "delete_records": false
  }'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Store Settings (singleton configuration row)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand_name text NOT NULL DEFAULT 'Brands for Kids',
  currency text NOT NULL DEFAULT 'EGP',
  default_low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (default_low_stock_threshold >= 0),
  default_shipping_fee numeric(12,2) NOT NULL DEFAULT 60.00 CHECK (default_shipping_fee >= 0),
  store_phone text NOT NULL DEFAULT '',
  store_address text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_store_settings_updated_at ON public.store_settings;
CREATE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Products (depends on public.profiles)
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text NOT NULL DEFAULT '',
  image_url text DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  brand text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '',
  purchase_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  selling_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  description text NOT NULL DEFAULT '',
  product_type text NOT NULL DEFAULT 'multi_size' CHECK (product_type IN ('multi_size')),
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_name ON public.products USING gin (to_tsvector('simple', name));
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_products_type ON public.products (product_type);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products (created_at DESC);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Product Sizes (depends on public.products; stores sizes for multi_size products)
CREATE TABLE IF NOT EXISTS public.product_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  size_label text NOT NULL,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  sold_quantity integer NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, size_label)
);

CREATE INDEX IF NOT EXISTS idx_product_sizes_product_id ON public.product_sizes (product_id);
CREATE INDEX IF NOT EXISTS idx_product_sizes_quantity ON public.product_sizes (quantity);

DROP TRIGGER IF EXISTS trg_product_sizes_updated_at ON public.product_sizes;
CREATE TRIGGER trg_product_sizes_updated_at
  BEFORE UPDATE ON public.product_sizes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.5 Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  account_name text NOT NULL DEFAULT '',
  phone text NOT NULL UNIQUE,
  whatsapp text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers (name);
CREATE INDEX IF NOT EXISTS idx_customers_account_name ON public.customers (account_name);
CREATE INDEX IF NOT EXISTS idx_customers_city ON public.customers (city);

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Order Number Sequence & Orders (depends on public.customers, public.profiles)
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  account_name text NOT NULL DEFAULT '',
  customer_phone text NOT NULL,
  customer_whatsapp text NOT NULL DEFAULT '',
  customer_address text NOT NULL,
  customer_city text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (
    status IN ('new', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled')
  ),
  stock_deducted boolean NOT NULL DEFAULT false,
  subtotal numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  shipping_fee numeric(12,2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  discount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  final_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (final_total >= 0),
  notes text NOT NULL DEFAULT '',
  assigned_moderator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_moderator_name text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_order_number ON public.orders (order_number);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON public.orders (customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_account_name ON public.orders (account_name);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.7 Order Items (depends on public.orders, public.products, public.product_sizes)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_size_id uuid REFERENCES public.product_sizes(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  sku text NOT NULL,
  size_label text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_size_id ON public.order_items (product_size_id);

-- 2.8 Order Status History (depends on public.orders, public.profiles)
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  previous_status text,
  new_status text NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  changed_by_name text NOT NULL DEFAULT 'System',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON public.order_status_history (order_id, created_at DESC);

-- 2.9 Inventory Movements (depends on public.products, public.product_sizes, public.orders, public.profiles)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_size_id uuid REFERENCES public.product_sizes(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  sku text NOT NULL,
  size_label text NOT NULL,
  previous_quantity integer NOT NULL,
  new_quantity integer NOT NULL,
  quantity_delta integer NOT NULL,
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'initial_stock',
      'restock',
      'manual_adjustment',
      'order_deduction',
      'order_restoration',
      'order_edit_adjustment'
    )
  ),
  reference_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name text NOT NULL DEFAULT 'System',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_id ON public.inventory_movements (product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_size_id ON public.inventory_movements (product_size_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created_at ON public.inventory_movements (created_at DESC);

-- ============================================================================
-- 3. AUTH & ROLE-BASED ACCESS HELPER FUNCTIONS (AFTER TABLES EXIST)
-- ============================================================================

-- Helper functions check public.profiles safely inside RLS without recursion
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.current_user_permissions()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT permissions FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_active FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(perm_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (
        role = 'admin'
        OR COALESCE((permissions ->> perm_key)::boolean, false) = true
      )
  );
$$;

-- Automatically create a profile row when a new auth.users entry is created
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. ATOMIC INVENTORY & ORDER DATABASE FUNCTIONS (RPCs)
-- ============================================================================

-- 4A. Atomic Stock Adjustment (Add stock / Manual set / Restock)
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_product_size_id uuid,
  p_mode text, -- 'add' or 'set'
  p_amount integer,
  p_movement_type text DEFAULT 'manual_adjustment',
  p_notes text DEFAULT ''
)
RETURNS public.product_sizes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_size public.product_sizes;
  v_product public.products;
  v_user_name text;
  v_new_qty integer;
  v_delta integer;
BEGIN
  IF NOT public.has_permission('manage_inventory') THEN
    RAISE EXCEPTION 'Permission denied: you cannot modify inventory.';
  END IF;

  IF p_mode NOT IN ('add', 'set') THEN
    RAISE EXCEPTION 'Invalid adjustment mode: %', p_mode;
  END IF;

  IF p_movement_type NOT IN ('initial_stock', 'restock', 'manual_adjustment') THEN
    RAISE EXCEPTION 'Invalid movement type: %', p_movement_type;
  END IF;

  SELECT * INTO v_size
  FROM public.product_sizes
  WHERE id = p_product_size_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product size record not found.';
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;
  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();
  v_user_name := COALESCE(v_user_name, 'Staff');

  IF p_mode = 'add' THEN
    v_new_qty := v_size.quantity + p_amount;
  ELSE
    v_new_qty := p_amount;
  END IF;

  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Stock cannot be negative (current: %, requested: %).', v_size.quantity, v_new_qty;
  END IF;

  v_delta := v_new_qty - v_size.quantity;

  UPDATE public.product_sizes
  SET quantity = v_new_qty
  WHERE id = v_size.id
  RETURNING * INTO v_size;

  IF v_delta <> 0 THEN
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
      notes,
      user_id,
      user_name
    ) VALUES (
      v_product.id,
      v_size.id,
      v_product.name,
      v_product.sku,
      v_size.size_label,
      v_new_qty - v_delta,
      v_new_qty,
      v_delta,
      p_movement_type,
      COALESCE(p_notes, ''),
      auth.uid(),
      v_user_name
    );
  END IF;

  RETURN v_size;
END;
$$;

-- 4B. Internal helper to deduct stock for an order (expects caller is a SECURITY DEFINER order RPC)
CREATE OR REPLACE FUNCTION public._deduct_order_stock(
  p_order_id uuid,
  p_user_id uuid,
  p_user_name text,
  p_movement_type text DEFAULT 'order_deduction',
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
      RAISE EXCEPTION 'Item "% (%)" is no longer linked to an inventory record.', v_item.product_name, v_item.size_label;
    END IF;

    SELECT * INTO v_size
    FROM public.product_sizes
    WHERE id = v_item.product_size_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Inventory record for "% (%)" was not found.', v_item.product_name, v_item.size_label;
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    IF v_size.quantity < v_item.total_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %.',
        v_product.name, v_size.size_label, v_size.quantity, v_item.total_qty;
    END IF;

    UPDATE public.product_sizes
    SET quantity = quantity - v_item.total_qty,
        sold_quantity = sold_quantity + v_item.total_qty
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
      v_size.quantity - v_item.total_qty,
      -v_item.total_qty,
      p_movement_type,
      p_order_id,
      p_note,
      p_user_id,
      p_user_name
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public._deduct_order_stock(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- 4C. Internal helper to restore stock for an order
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

-- 4D. Create Order Atomically (with customer upsert by phone + stock validation/deduction)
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
  p_items jsonb -- array of { product_size_id, quantity, unit_price }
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

  -- Reuse existing customer if phone matches, otherwise create new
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
  v_should_deduct := p_status <> 'cancelled';

  -- Insert order shell first (totals computed right after items)
  INSERT INTO public.orders (
    order_number,
    customer_id,
    customer_name,
    customer_phone,
    customer_whatsapp,
    customer_address,
    customer_city,
    status,
    stock_deducted,
    subtotal,
    shipping_fee,
    discount,
    final_total,
    notes,
    assigned_moderator_id,
    assigned_moderator_name,
    created_by
  ) VALUES (
    v_order_number,
    v_customer_id,
    trim(p_customer_name),
    v_clean_phone,
    trim(COALESCE(p_customer_whatsapp, '')),
    trim(COALESCE(p_customer_address, '')),
    trim(COALESCE(p_customer_city, '')),
    p_status,
    v_should_deduct,
    0,
    GREATEST(0, COALESCE(p_shipping_fee, 0)),
    GREATEST(0, COALESCE(p_discount, 0)),
    0,
    COALESCE(p_notes, ''),
    v_mod_id,
    v_mod_name,
    auth.uid()
  )
  RETURNING id INTO v_order_id;

  -- Validate and insert items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_size_id := (v_item ->> 'product_size_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero.';
    END IF;

    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_size_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected product size does not exist.';
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    -- Prevent ordering more than available stock (except if created already cancelled)
    IF p_status <> 'cancelled' AND v_size.quantity < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %.',
        v_product.name, v_size.size_label, v_size.quantity, v_qty;
    END IF;

    v_price := COALESCE((v_item ->> 'unit_price')::numeric(12,2), v_product.selling_price);
    IF v_price < 0 THEN
      RAISE EXCEPTION 'Unit price cannot be negative.';
    END IF;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_size_id,
      product_name,
      sku,
      size_label,
      quantity,
      unit_price,
      line_total
    ) VALUES (
      v_order_id,
      v_product.id,
      v_size.id,
      v_product.name,
      v_product.sku,
      v_size.size_label,
      v_qty,
      v_price,
      v_qty * v_price
    );

    v_subtotal := v_subtotal + (v_qty * v_price);
  END LOOP;

  v_final_total := GREATEST(0, v_subtotal + GREATEST(0, COALESCE(p_shipping_fee, 0)) - GREATEST(0, COALESCE(p_discount, 0)));

  UPDATE public.orders
  SET subtotal = v_subtotal,
      final_total = v_final_total
  WHERE id = v_order_id;

  -- Deduct stock atomically for all active order statuses
  IF v_should_deduct THEN
    PERFORM public._deduct_order_stock(
      v_order_id,
      auth.uid(),
      v_user_name,
      'order_deduction',
      'Order ' || v_order_number || ' created as ' || p_status
    );
  END IF;

  INSERT INTO public.order_status_history (
    order_id,
    previous_status,
    new_status,
    changed_by,
    changed_by_name,
    note
  ) VALUES (
    v_order_id,
    NULL,
    p_status,
    auth.uid(),
    v_user_name,
    'Order created'
  );

  RETURN v_order_id;
END;
$$;

-- 4E. Update Order Status Atomically (prevents double deduction & accidental restoration)
CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id uuid,
  p_new_status text,
  p_note text DEFAULT ''
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_user_name text;
  v_old_status text;
  v_needs_deduct boolean;
BEGIN
  IF NOT public.has_permission('manage_orders') THEN
    RAISE EXCEPTION 'Permission denied: you cannot update orders.';
  END IF;

  IF p_new_status NOT IN ('new', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid order status: %', p_new_status;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.status = p_new_status THEN
    RETURN v_order;
  END IF;

  v_old_status := v_order.status;
  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = auth.uid();
  v_user_name := COALESCE(v_user_name, 'Staff');

  v_needs_deduct := p_new_status <> 'cancelled';

  IF v_needs_deduct AND v_order.stock_deducted = false THEN
    PERFORM public._deduct_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_deduction',
      'Order ' || v_order.order_number || ' moved to ' || p_new_status
    );
    UPDATE public.orders
    SET status = p_new_status,
        stock_deducted = true
    WHERE id = v_order.id
    RETURNING * INTO v_order;

  ELSIF p_new_status = 'cancelled' AND v_order.stock_deducted = true THEN
    PERFORM public._restore_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_restoration',
      'Order ' || v_order.order_number || ' moved from ' || v_old_status || ' to ' || p_new_status
    );
    UPDATE public.orders
    SET status = p_new_status,
        stock_deducted = false
    WHERE id = v_order.id
    RETURNING * INTO v_order;

  ELSE
    UPDATE public.orders
    SET status = p_new_status
    WHERE id = v_order.id
    RETURNING * INTO v_order;
  END IF;

  INSERT INTO public.order_status_history (
    order_id,
    previous_status,
    new_status,
    changed_by,
    changed_by_name,
    note
  ) VALUES (
    v_order.id,
    v_old_status,
    p_new_status,
    auth.uid(),
    v_user_name,
    COALESCE(p_note, '')
  );

  RETURN v_order;
END;
$$;

-- 4F. Update Full Order Details & Items Atomically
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
  p_items jsonb,
  p_account_name text DEFAULT ''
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
    INSERT INTO public.customers (name, account_name, phone, whatsapp, address, city)
    VALUES (
      trim(p_customer_name),
      trim(COALESCE(p_account_name, '')),
      v_clean_phone,
      trim(COALESCE(p_customer_whatsapp, '')),
      trim(COALESCE(p_customer_address, '')),
      trim(COALESCE(p_customer_city, ''))
    )
    RETURNING id INTO v_customer_id;
  ELSIF v_customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET name = COALESCE(NULLIF(trim(p_customer_name), ''), name),
        account_name = CASE WHEN trim(COALESCE(p_account_name, '')) <> '' THEN trim(p_account_name) ELSE account_name END,
        whatsapp = CASE WHEN trim(COALESCE(p_customer_whatsapp, '')) <> '' THEN trim(p_customer_whatsapp) ELSE whatsapp END,
        address = CASE WHEN trim(COALESCE(p_customer_address, '')) <> '' THEN trim(p_customer_address) ELSE address END,
        city = CASE WHEN trim(COALESCE(p_customer_city, '')) <> '' THEN trim(p_customer_city) ELSE city END
    WHERE id = v_customer_id;
  END IF;

  -- If stock was previously deducted, temporarily restore it before replacing items
  IF v_order.stock_deducted = true THEN
    PERFORM public._restore_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_edit_adjustment',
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

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero.';
    END IF;

    SELECT * INTO v_size FROM public.product_sizes WHERE id = v_size_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected product size does not exist.';
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_size.product_id;

    IF v_order.status <> 'cancelled' AND v_size.quantity < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %.',
        v_product.name, v_size.size_label, v_size.quantity, v_qty;
    END IF;

    v_price := COALESCE((v_item ->> 'unit_price')::numeric(12,2), v_product.selling_price);

  IF v_price < 0 THEN
      RAISE EXCEPTION 'Unit price cannot be negative.';
    END IF;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_size_id,
      product_name,
      sku,
      size_label,
      quantity,
      unit_price,
      line_total
    ) VALUES (
      v_order.id,
      v_product.id,
      v_size.id,
      v_product.name,
      v_product.sku,
      v_size.size_label,
      v_qty,
      v_price,
      v_qty * v_price
    );

    v_subtotal := v_subtotal + (v_qty * v_price);
  END LOOP;

  -- Re-deduct if order is in a deducted state
  IF v_order.stock_deducted = true THEN
    PERFORM public._deduct_order_stock(
      v_order.id,
      auth.uid(),
      v_user_name,
      'order_edit_adjustment',
      'Order ' || v_order.order_number || ' edited (deducting updated items)'
    );
  END IF;

  v_final_total := GREATEST(0, v_subtotal + GREATEST(0, COALESCE(p_shipping_fee, 0)) - GREATEST(0, COALESCE(p_discount, 0)));

  UPDATE public.orders
  SET customer_id = COALESCE(v_customer_id, customer_id),
      customer_name = trim(p_customer_name),
      account_name = trim(COALESCE(p_account_name, '')),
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
    order_id,
    previous_status,
    new_status,
    changed_by,
    changed_by_name,
    note
  ) VALUES (
    v_order.id,
    v_order.status,
    v_order.status,
    auth.uid(),
    v_user_name,
    'Order details and items updated'
  );

  RETURN v_order;
END;
$$;

-- 4G. Delete Order Atomically (restores deducted stock & preserves inventory movement history)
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

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Active staff can view all profiles" ON public.profiles;
CREATE POLICY "Active staff can view all profiles"
  ON public.profiles FOR SELECT
  USING (public.is_active_staff());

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

DROP POLICY IF EXISTS "Admins can manage all profiles" ON public.profiles;
CREATE POLICY "Admins can manage all profiles"
  ON public.profiles FOR ALL
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

-- Store Settings
DROP POLICY IF EXISTS "Active staff can read store settings" ON public.store_settings;
CREATE POLICY "Active staff can read store settings"
  ON public.store_settings FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can update store settings" ON public.store_settings;
CREATE POLICY "Admins can update store settings"
  ON public.store_settings FOR UPDATE
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

-- Products
DROP POLICY IF EXISTS "Active staff can view products" ON public.products;
CREATE POLICY "Active staff can view products"
  ON public.products FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_products can insert products" ON public.products;
CREATE POLICY "Staff with manage_products can insert products"
  ON public.products FOR INSERT
  WITH CHECK (public.has_permission('manage_products'));

DROP POLICY IF EXISTS "Staff with manage_products can update products" ON public.products;
CREATE POLICY "Staff with manage_products can update products"
  ON public.products FOR UPDATE
  USING (public.has_permission('manage_products'))
  WITH CHECK (public.has_permission('manage_products'));

DROP POLICY IF EXISTS "Admins or permitted staff can delete products" ON public.products;
CREATE POLICY "Admins or permitted staff can delete products"
  ON public.products FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('delete_records'));

-- Product Sizes
DROP POLICY IF EXISTS "Active staff can view product sizes" ON public.product_sizes;
CREATE POLICY "Active staff can view product sizes"
  ON public.product_sizes FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_products or manage_inventory can insert sizes" ON public.product_sizes;
CREATE POLICY "Staff with manage_products or manage_inventory can insert sizes"
  ON public.product_sizes FOR INSERT
  WITH CHECK (public.has_permission('manage_products') OR public.has_permission('manage_inventory'));

DROP POLICY IF EXISTS "Staff with manage_products or manage_inventory can update sizes" ON public.product_sizes;
CREATE POLICY "Staff with manage_products or manage_inventory can update sizes"
  ON public.product_sizes FOR UPDATE
  USING (public.has_permission('manage_products') OR public.has_permission('manage_inventory'))
  WITH CHECK (public.has_permission('manage_products') OR public.has_permission('manage_inventory'));

DROP POLICY IF EXISTS "Admins or permitted staff can delete sizes" ON public.product_sizes;
CREATE POLICY "Admins or permitted staff can delete sizes"
  ON public.product_sizes FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('manage_products'));

-- Customers
DROP POLICY IF EXISTS "Active staff can view customers" ON public.customers;
CREATE POLICY "Active staff can view customers"
  ON public.customers FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_customers or manage_orders can insert customers" ON public.customers;
CREATE POLICY "Staff with manage_customers or manage_orders can insert customers"
  ON public.customers FOR INSERT
  WITH CHECK (public.has_permission('manage_customers') OR public.has_permission('manage_orders'));

DROP POLICY IF EXISTS "Staff with manage_customers or manage_orders can update customers" ON public.customers;
CREATE POLICY "Staff with manage_customers or manage_orders can update customers"
  ON public.customers FOR UPDATE
  USING (public.has_permission('manage_customers') OR public.has_permission('manage_orders'))
  WITH CHECK (public.has_permission('manage_customers') OR public.has_permission('manage_orders'));

DROP POLICY IF EXISTS "Admins can delete customers" ON public.customers;
CREATE POLICY "Admins can delete customers"
  ON public.customers FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('delete_records'));

-- Orders
DROP POLICY IF EXISTS "Active staff can view orders" ON public.orders;
CREATE POLICY "Active staff can view orders"
  ON public.orders FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_orders can insert orders" ON public.orders;
CREATE POLICY "Staff with manage_orders can insert orders"
  ON public.orders FOR INSERT
  WITH CHECK (public.has_permission('manage_orders'));

DROP POLICY IF EXISTS "Staff with manage_orders can update orders" ON public.orders;
CREATE POLICY "Staff with manage_orders can update orders"
  ON public.orders FOR UPDATE
  USING (public.has_permission('manage_orders'))
  WITH CHECK (public.has_permission('manage_orders'));

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders"
  ON public.orders FOR DELETE
  USING (public.current_user_role() = 'admin' OR public.has_permission('delete_records'));

-- Order Items
DROP POLICY IF EXISTS "Active staff can view order items" ON public.order_items;
CREATE POLICY "Active staff can view order items"
  ON public.order_items FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_orders can manage order items" ON public.order_items;
CREATE POLICY "Staff with manage_orders can manage order items"
  ON public.order_items FOR ALL
  USING (public.has_permission('manage_orders'))
  WITH CHECK (public.has_permission('manage_orders'));

-- Order Status History
DROP POLICY IF EXISTS "Active staff can view order history" ON public.order_status_history;
CREATE POLICY "Active staff can view order history"
  ON public.order_status_history FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_orders can insert order history" ON public.order_status_history;
CREATE POLICY "Staff with manage_orders can insert order history"
  ON public.order_status_history FOR INSERT
  WITH CHECK (public.has_permission('manage_orders'));

-- Inventory Movements
DROP POLICY IF EXISTS "Active staff can view inventory movements" ON public.inventory_movements;
CREATE POLICY "Active staff can view inventory movements"
  ON public.inventory_movements FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Staff with manage_inventory or manage_products can insert movements" ON public.inventory_movements;
CREATE POLICY "Staff with manage_inventory or manage_products can insert movements"
  ON public.inventory_movements FOR INSERT
  WITH CHECK (
    public.has_permission('manage_inventory')
    OR public.has_permission('manage_products')
    OR public.has_permission('manage_orders')
  );

-- ============================================================================
-- 6. STORAGE BUCKET FOR PRODUCT IMAGES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
CREATE POLICY "Public can view product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Authenticated staff can upload product images" ON storage.objects;
CREATE POLICY "Authenticated staff can upload product images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.is_active_staff());

DROP POLICY IF EXISTS "Authenticated staff can update product images" ON storage.objects;
CREATE POLICY "Authenticated staff can update product images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'product-images' AND public.is_active_staff());

DROP POLICY IF EXISTS "Authenticated staff can delete product images" ON storage.objects;
CREATE POLICY "Authenticated staff can delete product images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'product-images' AND public.is_active_staff());
