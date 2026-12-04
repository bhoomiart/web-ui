-- ─────────────────────────────────────────────────────────────────────────────
-- 033_enquiries.sql
--
-- WhatsApp-first enquiry flow.
--
-- When a signed-in customer opens WhatsApp with their cart, we:
--   1. Create an enquiry row (status = 'new').
--   2. Reserve stock for ready_to_ship items (same logic as order placement).
--   3. Write inventory_movements rows with change_type = 'order_reserved'.
--
-- When the admin cancels or closes an enquiry we:
--   1. Release reserved stock (inventory_movements with 'order_released').
--   2. Update the enquiry status.
--
-- When an enquiry is converted to an order the enquiry row links to it via
-- order_id and stock stays reserved (the order function will re-use that
-- reservation).
--
-- Tables created:
--   enquiries, enquiry_items
--
-- Functions:
--   create_enquiry_with_stock(p_enquiry JSONB, p_items JSONB) → JSONB
--   release_enquiry_stock(p_enquiry_id UUID, p_actor_id UUID)  → VOID
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── Status enum ──────────────────────────────────────────────────────────────
CREATE TYPE enquiry_status AS ENUM (
  'new',        -- just arrived, admin has not seen it
  'contacted',  -- admin reached out via WhatsApp
  'converted',  -- turned into a formal order
  'closed'      -- cancelled / no longer active; stock released
);

-- ─── Tables ───────────────────────────────────────────────────────────────────
CREATE TABLE enquiries (
  id               UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  enquiry_ref      TEXT        NOT NULL UNIQUE,  -- ENQ-YYYYMMDD-XXXX from client
  user_id          UUID        NOT NULL REFERENCES auth.users ON DELETE RESTRICT,
  customer_name    TEXT,
  phone            TEXT,                         -- from profile at time of enquiry
  whatsapp_number  TEXT,                         -- same number used to open WA
  email            TEXT,
  note             TEXT,
  estimated_total  NUMERIC(10,2) NOT NULL DEFAULT 0,
  status           enquiry_status NOT NULL DEFAULT 'new',
  order_id         UUID        REFERENCES orders ON DELETE SET NULL,  -- set when converted
  stock_released   BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE enquiry_items (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  enquiry_id    UUID        NOT NULL REFERENCES enquiries ON DELETE CASCADE,
  product_id    UUID        NOT NULL REFERENCES products,
  variant_id    UUID        REFERENCES product_variants,
  quantity      INT         NOT NULL CHECK (quantity > 0),
  unit_price    NUMERIC(10,2) NOT NULL,
  line_total    NUMERIC(10,2) NOT NULL,
  snapshot      JSONB       NOT NULL DEFAULT '{}'  -- { name, variant_name, sku, image_url }
);

CREATE INDEX idx_enquiries_user     ON enquiries (user_id);
CREATE INDEX idx_enquiries_status   ON enquiries (status);
CREATE INDEX idx_enquiries_ref      ON enquiries (enquiry_ref);
CREATE INDEX idx_enquiry_items_enq  ON enquiry_items (enquiry_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION set_enquiry_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

CREATE TRIGGER trg_enquiries_updated_at
  BEFORE UPDATE ON enquiries
  FOR EACH ROW EXECUTE FUNCTION set_enquiry_updated_at();

-- ─── create_enquiry_with_stock ────────────────────────────────────────────────
-- Creates an enquiry and reserves stock in a single transaction.
-- p_enquiry keys: enquiry_ref, user_id, customer_name, phone, whatsapp_number,
--                 email, note, estimated_total
-- p_items array:  [{ product_id, variant_id, quantity, unit_price, snapshot }]
-- Returns:        { enquiry_id, enquiry_ref }
CREATE OR REPLACE FUNCTION create_enquiry_with_stock(
  p_enquiry  JSONB,
  p_items    JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id      UUID := NULLIF(p_enquiry ->> 'user_id', '')::UUID;
  v_enquiry_id   UUID;
  v_ref          TEXT := trim(p_enquiry ->> 'enquiry_ref');
  v_item         JSONB;
  v_product      RECORD;
  v_inv          RECORD;
  v_qty          INT;
  v_price        NUMERIC(10,2);
  v_sum          NUMERIC(10,2) := 0;
  v_total        NUMERIC(10,2) := COALESCE((p_enquiry ->> 'estimated_total')::NUMERIC, 0);
BEGIN
  -- Basic validation
  IF v_user_id IS NULL
     OR p_items IS NULL
     OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) = 0
     OR COALESCE(v_ref, '') = '' THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;

  -- Idempotency guard: if the same ref was already processed just return it
  SELECT id INTO v_enquiry_id FROM enquiries WHERE enquiry_ref = v_ref;
  IF FOUND THEN
    RETURN jsonb_build_object('enquiry_id', v_enquiry_id, 'enquiry_ref', v_ref);
  END IF;

  -- Validate item totals
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_qty   := (v_item ->> 'quantity')::INT;
    v_price := (v_item ->> 'unit_price')::NUMERIC;
    IF v_qty IS NULL OR v_qty < 1 OR v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'INVALID_INPUT';
    END IF;
    v_sum := v_sum + v_qty * v_price;
  END LOOP;

  -- Allow ±1 rounding tolerance
  IF abs(v_sum - v_total) > 1 THEN
    RAISE EXCEPTION 'TOTAL_MISMATCH';
  END IF;

  INSERT INTO enquiries (
    enquiry_ref, user_id, customer_name, phone, whatsapp_number,
    email, note, estimated_total
  ) VALUES (
    v_ref, v_user_id,
    NULLIF(trim(p_enquiry ->> 'customer_name'), ''),
    NULLIF(trim(p_enquiry ->> 'phone'), ''),
    NULLIF(trim(p_enquiry ->> 'whatsapp_number'), ''),
    NULLIF(trim(p_enquiry ->> 'email'), ''),
    NULLIF(trim(p_enquiry ->> 'note'), ''),
    v_total
  )
  RETURNING id INTO v_enquiry_id;

  -- Insert items and reserve stock (lock rows in fixed order to prevent deadlocks)
  FOR v_item IN
    SELECT value
      FROM jsonb_array_elements(p_items)
     ORDER BY value ->> 'product_id', COALESCE(value ->> 'variant_id', '')
  LOOP
    v_qty := (v_item ->> 'quantity')::INT;

    SELECT id, status, availability_type
      INTO v_product
      FROM products
     WHERE id = (v_item ->> 'product_id')::UUID;

    IF NOT FOUND OR v_product.status <> 'active' THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE'
        USING DETAIL = jsonb_build_object('product_id', v_item ->> 'product_id')::TEXT;
    END IF;

    INSERT INTO enquiry_items (
      enquiry_id, product_id, variant_id, quantity, unit_price, line_total, snapshot
    ) VALUES (
      v_enquiry_id,
      (v_item ->> 'product_id')::UUID,
      NULLIF(v_item ->> 'variant_id', '')::UUID,
      v_qty,
      (v_item ->> 'unit_price')::NUMERIC,
      v_qty * (v_item ->> 'unit_price')::NUMERIC,
      COALESCE(v_item -> 'snapshot', '{}'::JSONB)
    );

    -- Reserve stock only for ready_to_ship products
    IF v_product.availability_type <> 'ready_to_ship' THEN
      CONTINUE;
    END IF;

    SELECT id, available_stock, tracking_enabled
      INTO v_inv
      FROM inventory
     WHERE product_id = v_product.id
       AND variant_id IS NOT DISTINCT FROM NULLIF(v_item ->> 'variant_id', '')::UUID
       FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'NO_INVENTORY'
        USING DETAIL = jsonb_build_object('product_id', v_item ->> 'product_id')::TEXT;
    END IF;

    IF NOT v_inv.tracking_enabled THEN
      CONTINUE;
    END IF;

    IF v_inv.available_stock < v_qty THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK'
        USING DETAIL = jsonb_build_object(
          'product_id',  v_item ->> 'product_id',
          'variant_id',  v_item ->> 'variant_id',
          'available',   v_inv.available_stock,
          'requested',   v_qty
        )::TEXT;
    END IF;

    UPDATE inventory
       SET reserved_stock = reserved_stock + v_qty
     WHERE id = v_inv.id;

    INSERT INTO inventory_movements (
      inventory_id, previous_qty, new_qty, change_qty,
      change_type, reason
    ) VALUES (
      v_inv.id,
      v_inv.available_stock,
      v_inv.available_stock - v_qty,
      -v_qty,
      'order_reserved',
      'Reserved for enquiry ' || v_ref
    );
  END LOOP;

  RETURN jsonb_build_object('enquiry_id', v_enquiry_id, 'enquiry_ref', v_ref);
END;
$$;

-- ─── release_enquiry_stock ────────────────────────────────────────────────────
-- Releases all reserved stock for an enquiry (idempotent via stock_released flag).
-- Called when status moves to 'closed'.
CREATE OR REPLACE FUNCTION release_enquiry_stock(
  p_enquiry_id UUID,
  p_actor_id   UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref     TEXT;
  v_item    RECORD;
  v_inv     RECORD;
BEGIN
  -- Lock the enquiry row; skip if already released
  SELECT enquiry_ref INTO v_ref
    FROM enquiries
   WHERE id = p_enquiry_id AND NOT stock_released
   FOR UPDATE;

  IF NOT FOUND THEN RETURN; END IF;

  FOR v_item IN
    SELECT ei.product_id, ei.variant_id, ei.quantity, p.availability_type
      FROM enquiry_items ei
      JOIN products p ON p.id = ei.product_id
     WHERE ei.enquiry_id = p_enquiry_id
     ORDER BY ei.product_id, COALESCE(ei.variant_id::TEXT, '')
  LOOP
    IF v_item.availability_type <> 'ready_to_ship' THEN CONTINUE; END IF;

    SELECT id, available_stock, tracking_enabled
      INTO v_inv
      FROM inventory
     WHERE product_id = v_item.product_id
       AND variant_id IS NOT DISTINCT FROM v_item.variant_id
       FOR UPDATE;

    IF NOT FOUND OR NOT v_inv.tracking_enabled THEN CONTINUE; END IF;

    UPDATE inventory
       SET reserved_stock = GREATEST(0, reserved_stock - v_item.quantity)
     WHERE id = v_inv.id;

    INSERT INTO inventory_movements (
      inventory_id, previous_qty, new_qty, change_qty,
      change_type, reason
    ) VALUES (
      v_inv.id,
      v_inv.available_stock,
      v_inv.available_stock + v_item.quantity,
      v_item.quantity,
      'order_released',
      'Released from enquiry ' || v_ref
    );
  END LOOP;

  UPDATE enquiries SET stock_released = TRUE WHERE id = p_enquiry_id;
END;
$$;

-- Restrict to service role only
REVOKE ALL ON FUNCTION create_enquiry_with_stock(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_enquiry_with_stock(JSONB, JSONB) TO service_role;

REVOKE ALL ON FUNCTION release_enquiry_stock(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION release_enquiry_stock(UUID, UUID) TO service_role;

-- ─── push_subscriptions ───────────────────────────────────────────────────────
-- Stores Web Push subscriptions for admin users so we can send desktop
-- notifications when new enquiries arrive.
CREATE TABLE push_subscriptions (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID        NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  endpoint    TEXT        NOT NULL UNIQUE,
  p256dh      TEXT        NOT NULL,
  auth_key    TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_push_subscriptions_user ON push_subscriptions (user_id);
