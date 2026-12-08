-- ─────────────────────────────────────────────────────────────────────────────
-- 037_create_manual_order.sql  (updated: adds optional user_id support)
--
-- create_manual_order(p_order JSONB) → JSONB { order_id, order_number }
--
-- Allows admin/staff to place an order manually from the admin dashboard.
-- Unlike create_order_with_stock() (used by the storefront checkout), this
-- function does NOT require a cart — items are passed inline.
--
-- p_order shape:
-- {
--   user_id?:        UUID   (optional — links order to an existing customer)
--   customer_name:   TEXT,
--   phone:           TEXT,
--   email:           TEXT (nullable),
--   address_line1:   TEXT,
--   address_line2:   TEXT (nullable),
--   city:            TEXT (nullable),
--   state:           TEXT,
--   postal_code:     TEXT (nullable),
--   notes:           TEXT (nullable),
--   shipping_fee:    NUMERIC (default 0),
--   discount_amount: NUMERIC (default 0),
--   payment_status:  TEXT   (default 'pending'),
--   items: [
--     { product_id, variant_id (nullable), quantity, unit_price, snapshot }
--   ]
-- }
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION create_manual_order(p_order JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id     UUID;
  v_order_number TEXT;
  v_attempt      INT := 0;
  v_shipping     NUMERIC(10,2);
  v_discount     NUMERIC(10,2);
  v_subtotal     NUMERIC(10,2) := 0;
  v_total        NUMERIC(10,2);
  v_item         JSONB;
  v_qty          INT;
  v_unit_price   NUMERIC(10,2);
  v_product_id   UUID;
  v_variant_id   UUID;
  v_user_id      UUID;
  v_payment_status payment_status;
BEGIN
  -- Validate required fields
  IF NULLIF(trim(p_order ->> 'customer_name'), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_CUSTOMER_NAME';
  END IF;
  IF NULLIF(trim(p_order ->> 'phone'), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_PHONE';
  END IF;
  IF NULLIF(trim(p_order ->> 'address_line1'), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_ADDRESS';
  END IF;
  IF NULLIF(trim(p_order ->> 'state'), '') IS NULL THEN
    RAISE EXCEPTION 'MISSING_STATE';
  END IF;
  IF jsonb_array_length(p_order -> 'items') = 0 THEN
    RAISE EXCEPTION 'NO_ITEMS';
  END IF;

  -- Optional user_id — links order to an existing customer account
  v_user_id := NULLIF(trim(p_order ->> 'user_id'), '')::UUID;

  v_shipping := COALESCE((p_order ->> 'shipping_fee')::NUMERIC, 0);
  v_discount := COALESCE((p_order ->> 'discount_amount')::NUMERIC, 0);

  -- Cast payment_status text to enum, defaulting to 'pending'
  v_payment_status := COALESCE(
    NULLIF(trim(p_order ->> 'payment_status'), ''),
    'pending'
  )::payment_status;

  -- Validate items and compute subtotal
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order -> 'items') LOOP
    v_qty        := COALESCE((v_item ->> 'quantity')::INT, 0);
    v_unit_price := COALESCE((v_item ->> 'unit_price')::NUMERIC, 0);
    v_product_id := (v_item ->> 'product_id')::UUID;

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;
    IF v_unit_price < 0 THEN
      RAISE EXCEPTION 'INVALID_PRICE';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM products WHERE id = v_product_id AND status = 'active') THEN
      RAISE EXCEPTION 'PRODUCT_NOT_FOUND:%', v_product_id;
    END IF;

    v_subtotal := v_subtotal + (v_qty * v_unit_price);
  END LOOP;

  v_total := v_subtotal + v_shipping - v_discount;

  -- Generate unique order number
  LOOP
    v_attempt := v_attempt + 1;
    v_order_number := 'BA-'
      || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD')
      || '-' || lpad(floor(random() * 10000)::INT::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM orders WHERE order_number = v_order_number);
    IF v_attempt >= 20 THEN
      RAISE EXCEPTION 'ORDER_NUMBER_GENERATION_FAILED';
    END IF;
  END LOOP;

  -- Insert the order
  INSERT INTO orders (
    order_number,
    user_id,
    customer_name, phone, email,
    address_line1, address_line2, city, state, postal_code,
    notes,
    subtotal_amount, shipping_fee, discount_amount, total_amount,
    payment_status
  ) VALUES (
    v_order_number,
    v_user_id,
    trim(p_order ->> 'customer_name'),
    trim(p_order ->> 'phone'),
    NULLIF(trim(p_order ->> 'email'), ''),
    trim(p_order ->> 'address_line1'),
    NULLIF(trim(p_order ->> 'address_line2'), ''),
    NULLIF(trim(p_order ->> 'city'), ''),
    trim(p_order ->> 'state'),
    NULLIF(trim(p_order ->> 'postal_code'), ''),
    NULLIF(trim(p_order ->> 'notes'), ''),
    v_subtotal,
    v_shipping,
    v_discount,
    v_total,
    v_payment_status
  )
  RETURNING id INTO v_order_id;

  -- Insert order items and reserve stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order -> 'items') LOOP
    v_product_id := (v_item ->> 'product_id')::UUID;
    v_variant_id := NULLIF(v_item ->> 'variant_id', '')::UUID;
    v_qty        := (v_item ->> 'quantity')::INT;
    v_unit_price := (v_item ->> 'unit_price')::NUMERIC;

    INSERT INTO order_items (
      order_id, product_id, variant_id,
      quantity, unit_price, item_total, snapshot
    ) VALUES (
      v_order_id,
      v_product_id,
      v_variant_id,
      v_qty,
      v_unit_price,
      v_qty * v_unit_price,
      COALESCE(v_item -> 'snapshot', '{}'::JSONB)
    );

    -- Reserve stock if inventory tracking is enabled for this product/variant
    -- available_stock is a generated column (total_stock - reserved_stock);
    -- only increment reserved_stock and Postgres recomputes available_stock automatically.
    UPDATE inventory
       SET reserved_stock = reserved_stock + v_qty
     WHERE product_id = v_product_id
       AND (variant_id = v_variant_id OR (variant_id IS NULL AND v_variant_id IS NULL))
       AND tracking_enabled = true;
  END LOOP;

  -- Initial status history
  INSERT INTO order_status_history (order_id, new_status, notes)
  VALUES (v_order_id, 'pending', 'Manual order created by staff');

  RETURN jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number);
END;
$$;

REVOKE ALL ON FUNCTION create_manual_order(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_manual_order(JSONB) TO service_role;
