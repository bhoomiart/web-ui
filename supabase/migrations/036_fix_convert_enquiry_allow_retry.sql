-- ─────────────────────────────────────────────────────────────────────────────
-- 036_fix_convert_enquiry_allow_retry.sql
--
-- Fixes convert_enquiry_to_order() to allow re-conversion when the enquiry
-- status was manually set to 'converted' via the status dropdown but no order
-- row was actually created (order_id IS NULL).
--
-- The original guard raised ENQUIRY_ALREADY_CONVERTED for ANY enquiry with
-- status='converted', even when order_id was null, leaving admins stuck.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION convert_enquiry_to_order(
  p_enquiry_id UUID,
  p_delivery   JSONB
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

  -- Only block if an order was actually created (order_id is set).
  -- Allow retry when status='converted' but order_id is NULL — this happens
  -- when the status was set manually via the dropdown instead of the convert flow.
  IF v_enq.order_id IS NOT NULL THEN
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
