-- ============================================================
-- Bhoomi Art — Extended Product Fields
-- Migration: 031_product_extended_fields.sql
--
-- Adds the product attributes required for full product listings:
--   compare_at_price  — MRP / original price (shown struck-through)
--   vendor            — Brand or maker name (default: BHOOMI ART)
--   art_type          — Decorative art style (e.g. Floral Cutout & Hand-Painted Art)
--   color             — Colour description
--   finish            — Surface finish (e.g. Hand-finished clay with painted accents)
--   weight_grams      — Product weight in grams
--   package_content   — What is in the box (e.g. 1 Vase)
--   package_dimensions — Outer box L x B x H in cm (JSONB: {l, b, h})
--   hsn_code          — HSN / tariff code for GST compliance
--   dispatch_timeline — Ready-to-ship dispatch info (e.g. "Ships within 1–3 business days")
-- ============================================================

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS compare_at_price   NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS vendor             TEXT,
  ADD COLUMN IF NOT EXISTS art_type           TEXT,
  ADD COLUMN IF NOT EXISTS color              TEXT,
  ADD COLUMN IF NOT EXISTS finish             TEXT,
  ADD COLUMN IF NOT EXISTS weight_grams       INT,
  ADD COLUMN IF NOT EXISTS package_content    TEXT,
  ADD COLUMN IF NOT EXISTS package_dimensions JSONB,
  ADD COLUMN IF NOT EXISTS hsn_code           TEXT,
  ADD COLUMN IF NOT EXISTS dispatch_timeline  TEXT;

-- compare_at_price must be greater than price when both are present
-- (applied separately as 031b to avoid IF NOT EXISTS syntax issue on older PG)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'compare_at_price_gt_price'
    AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE products
      ADD CONSTRAINT compare_at_price_gt_price
        CHECK (
          compare_at_price IS NULL
          OR price IS NULL
          OR compare_at_price > price
        );
  END IF;
END $$;
