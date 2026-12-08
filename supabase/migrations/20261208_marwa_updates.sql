-- =====================================================================
-- 20261208: Marwa updates
-- 1) Relax product SKU uniqueness/requirement (SKU removed from UI)
-- 2) Default purchase_price to 0 (selling price only in UI)
-- 3) Deduct stock immediately when creating any active order (including 'new')
--    and only restore stock when transitioning to 'cancelled'
-- Safe to run more than once.
-- =====================================================================

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_sku_key;

ALTER TABLE public.products
  ALTER COLUMN sku SET DEFAULT '',
  ALTER COLUMN purchase_price SET DEFAULT 0;

ALTER TABLE public.order_items
  ALTER COLUMN sku SET DEFAULT '';

ALTER TABLE public.inventory_movements
  ALTER COLUMN sku SET DEFAULT '';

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
