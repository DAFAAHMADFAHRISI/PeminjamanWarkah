-- ============================================================================
-- Migration 004: Master Data Wilayah (Kecamatan & Desa) + Relasi Dokumen
-- ============================================================================

-- 1. TABEL KECAMATAN
CREATE TABLE IF NOT EXISTS public.kecamatan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_kecamatan TEXT UNIQUE NOT NULL,
  nama_kecamatan TEXT NOT NULL,
  needs_verification BOOLEAN NOT NULL DEFAULT false,
  verification_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kecamatan_nama ON public.kecamatan(nama_kecamatan);

DROP TRIGGER IF EXISTS trg_kecamatan_updated_at ON public.kecamatan;
CREATE TRIGGER trg_kecamatan_updated_at
  BEFORE UPDATE ON public.kecamatan
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. TABEL DESA
CREATE TABLE IF NOT EXISTS public.desa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_desa TEXT UNIQUE NOT NULL,
  nama_desa TEXT NOT NULL,
  kecamatan_id UUID NOT NULL REFERENCES public.kecamatan(id) ON DELETE RESTRICT,
  needs_verification BOOLEAN NOT NULL DEFAULT false,
  verification_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_desa_kecamatan_id ON public.desa(kecamatan_id);
CREATE INDEX IF NOT EXISTS idx_desa_nama ON public.desa(nama_desa);
CREATE INDEX IF NOT EXISTS idx_desa_kode ON public.desa(kode_desa);

DROP TRIGGER IF EXISTS trg_desa_updated_at ON public.desa;
CREATE TRIGGER trg_desa_updated_at
  BEFORE UPDATE ON public.desa
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. RLS FOR KECAMATAN & DESA
ALTER TABLE public.kecamatan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.desa ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kecamatan_select_authenticated" ON public.kecamatan;
CREATE POLICY "kecamatan_select_authenticated" ON public.kecamatan
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "kecamatan_admin_insert" ON public.kecamatan;
CREATE POLICY "kecamatan_admin_insert" ON public.kecamatan
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "kecamatan_admin_update" ON public.kecamatan;
CREATE POLICY "kecamatan_admin_update" ON public.kecamatan
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "kecamatan_admin_delete" ON public.kecamatan;
CREATE POLICY "kecamatan_admin_delete" ON public.kecamatan
  FOR DELETE TO authenticated
  USING (private.is_admin());

DROP POLICY IF EXISTS "desa_select_authenticated" ON public.desa;
CREATE POLICY "desa_select_authenticated" ON public.desa
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "desa_admin_insert" ON public.desa;
CREATE POLICY "desa_admin_insert" ON public.desa
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "desa_admin_update" ON public.desa;
CREATE POLICY "desa_admin_update" ON public.desa
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "desa_admin_delete" ON public.desa;
CREATE POLICY "desa_admin_delete" ON public.desa
  FOR DELETE TO authenticated
  USING (private.is_admin());

-- 4. ALTER DOCUMENTS TABLE: Add desa_id FK and update unique constraint
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS desa_id UUID REFERENCES public.desa(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_documents_desa_id ON public.documents(desa_id);

-- Make legacy text columns nullable so desa_id is the primary source of truth
ALTER TABLE public.documents
  ALTER COLUMN desa_kelurahan DROP NOT NULL,
  ALTER COLUMN kecamatan DROP NOT NULL;

-- Drop old document_number-only unique constraint if present and replace with composite (category_id, desa_id, document_number, document_year)
ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_document_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_unique_composite
  ON public.documents (category_id, desa_id, document_number, COALESCE(document_year, 0))
  WHERE desa_id IS NOT NULL;

-- Trigger to auto-sync desa_kelurahan & kecamatan text from desa_id for backward compatibility
CREATE OR REPLACE FUNCTION public.sync_document_wilayah_text()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_desa RECORD;
BEGIN
  IF NEW.desa_id IS NOT NULL THEN
    SELECT d.nama_desa, k.nama_kecamatan
    INTO v_desa
    FROM public.desa d
    JOIN public.kecamatan k ON k.id = d.kecamatan_id
    WHERE d.id = NEW.desa_id;

    IF v_desa IS NOT NULL THEN
      NEW.desa_kelurahan := v_desa.nama_desa;
      NEW.kecamatan := v_desa.nama_kecamatan;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_document_wilayah_text ON public.documents;
CREATE TRIGGER trg_sync_document_wilayah_text
  BEFORE INSERT OR UPDATE OF desa_id ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.sync_document_wilayah_text();
