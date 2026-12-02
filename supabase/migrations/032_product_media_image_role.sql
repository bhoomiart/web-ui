-- ============================================================
-- Bhoomi Art — Add image_role to product_media
-- Migration: 032_product_media_image_role.sql
--
-- Named slot for each media item so the admin UI can display
-- a structured template (Thumbnail, Front View, Side View, etc.)
-- ============================================================

ALTER TABLE product_media
  ADD COLUMN IF NOT EXISTS image_role TEXT;

COMMENT ON COLUMN product_media.image_role IS
  'Named slot for this media item, e.g. thumbnail, front_view, side_view, detail, lifestyle, dimensions, video. NULL = unassigned.';
