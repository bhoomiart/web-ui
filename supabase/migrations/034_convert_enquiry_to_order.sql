-- ─────────────────────────────────────────────────────────────────────────────
-- 034_convert_enquiry_to_order.sql
--
-- Adds convert_enquiry_to_order(p_enquiry_id UUID, p_delivery JSONB) → JSONB
--
-- What it does:
--   1. Validates the enquiry exists and is not already converted/closed.
--   2. Generates a unique order_number (BA-YYYYMMDD-XXXX).
--   3. Creates an order row using the enquiry's customer info + provided delivery.
--   4. Copies all enquiry_items to order_items (preserving product, quantity, prices).
--   5. Does NOT touch inventory.reserved_stock — stock is already reserved by the enquiry.
--   6. Updates enquiries: sets order_id, status='converted'.
--   7. Creates order_status_history entry.
--   8. Returns { order_id, order_number }.
--
-- Stock behavior:
--   The enquiry already reserved stock via create_enquiry_with_stock().
--   This function does NOT release or re-reserve — the existing reservation
--   remains in place and will be managed by the normal order fulfillment flow.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION convert_enquiry_to_order(
  p_enquiry_id UUID,
  p_delivery   JSONB  -- { address_line1, address_line2, city, state, postal_code, shipping_fee, discount_amount }
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enq            RECORD;
  v_order_id       UUID;
  v_order_number   TEXT;
  v_attempt        INT := 0;
  v_shipping       NUMERIC(10,2);
  v_discount       NUMERIC(10,2);
  v_total          NUMERIC(10,2);
BEGIN
  -- Lock and validate the enquiry
  SELECT id, user_id, customer_name, phone, email, note, estimated_total, status, stock_released, order_id
    INTO v_enq
    FROM enquiries
   WHERE id = p_enquiry_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ENQUIRY_NOT_FOUND';
  END IF;

  IF v_enq.status = 'closed' THEN
    RAISE EXCEPTION 'ENQUIRY_CLOSED';
  END IF;

  IF v_enq.status = 'converted' OR v_enq.order_id IS NOT NULL THEN
    RAISE EXCEPTION 'ENQUIRY_ALREADY_CONVERTED';
  END IF;

  -- Parse delivery fields
  v_shipping := COALESCE((p_delivery ->> 'shipping_fee')::NUMERIC, 0);
  v_discount := COALESCE((p_delivery ->> 'discount_amount')::NUMERIC, 0);
  v_total    := v_enq.estimated_total + v_shipping - v_discount;

  -- Generate unique order_number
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

  -- Create the order
  INSERT INTO orders (
    order_number, user_id, customer_name, phone, email,
    address_line1, address_line2, city, state, postal_code,
    notes, subtotal_amount, shipping_fee, discount_amount, total_amount
  )
  VALUES (
    v_order_number,
    v_enq.user_id,
    v_enq.customer_name,
    v_enq.phone,
    v_enq.email,
    NULLIF(trim(p_delivery ->> 'address_line1'), ''),
    NULLIF(trim(p_delivery ->> 'address_line2'), ''),
    NULLIF(trim(p_delivery ->> 'city'), ''),
    NULLIF(trim(p_delivery ->> 'state'), ''),
    NULLIF(trim(p_delivery ->> 'postal_code'), ''),
    v_enq.note,
    v_enq.estimated_total,
    v_shipping,
    v_discount,
    v_total
  )
  RETURNING id INTO v_order_id;

  -- Copy enquiry_items to order_items
  INSERT INTO order_items (order_id, product_id, variant_id, quantity, unit_price, item_total, snapshot)
  SELECT v_order_id, product_id, variant_id, quantity, unit_price, line_total, snapshot
    FROM enquiry_items
   WHERE enquiry_id = p_enquiry_id;

  -- Update the enquiry
  UPDATE enquiries
     SET order_id = v_order_id,
         status   = 'converted'
   WHERE id = p_enquiry_id;

  -- Create order status history entry
  INSERT INTO order_status_history (order_id, new_status, notes)
  VALUES (v_order_id, 'pending', 'Converted from enquiry');

  RETURN jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number);
END;
$$;

-- Restrict to service role only
REVOKE ALL ON FUNCTION convert_enquiry_to_order(UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION convert_enquiry_to_order(UUID, JSONB) TO service_role;
