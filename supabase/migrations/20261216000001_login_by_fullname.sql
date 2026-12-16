-- ============================================================================
-- Migration 009: Login menggunakan Nama Lengkap (full_name)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_full_name_lower
  ON public.profiles (LOWER(TRIM(full_name)));

CREATE OR REPLACE FUNCTION public.get_email_by_fullname(p_full_name TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT email
  FROM public.profiles
  WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(p_full_name))
    AND is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_email_by_fullname(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_email_by_fullname(TEXT) TO anon, authenticated;
