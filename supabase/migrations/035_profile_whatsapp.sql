-- ─────────────────────────────────────────────────────────────────────────────
-- 035_profile_whatsapp.sql
--
-- Adds whatsapp_number to profiles so it can be collected at sign-up and
-- kept in sync independently of the general phone field.
--
-- The enquiry flow already copies profiles.phone into enquiries.whatsapp_number
-- as a snapshot at enquiry time. With this migration, customers can supply a
-- dedicated WhatsApp number at sign-up and edit it on their profile page.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;

-- Update handle_new_user to also capture whatsapp_number from sign-up metadata.
-- raw_user_meta_data keys are set by the client via options.data at sign-up.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone, full_name, whatsapp_number, role)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(NEW.phone, ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'full_name', 120), ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'whatsapp_number', 20), ''),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
