-- ============================================================================
-- Migration: Index pencarian cepat (pg_trgm) untuk ratusan ribu dokumen (BT & SU)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_documents_doc_num_trgm
  ON public.documents USING gin (document_number gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documents_hak_num_trgm
  ON public.documents USING gin (hak_number gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documents_bidang_num_trgm
  ON public.documents USING gin (bidang_number gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documents_desa_trgm
  ON public.documents USING gin (desa_kelurahan gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documents_kecamatan_trgm
  ON public.documents USING gin (kecamatan gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_documents_year
  ON public.documents (document_year);

CREATE INDEX IF NOT EXISTS idx_documents_desa_id
  ON public.documents (desa_id);
