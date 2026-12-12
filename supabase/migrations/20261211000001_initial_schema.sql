-- ============================================================================
-- Migration 001: Initial Schema for Sistem Informasi Peminjaman Arsip Pertanahan
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper function for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  nip TEXT UNIQUE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'pegawai' CHECK (role IN ('admin', 'petugas', 'pegawai')),
  unit_kerja TEXT,
  phone TEXT,
  avatar_path TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_profiles_is_active ON public.profiles(is_active);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. DOCUMENT CATEGORIES
CREATE TABLE public.document_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code IN ('SU', 'BT', 'GU', 'PBT')),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_document_categories_updated_at
  BEFORE UPDATE ON public.document_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. DOCUMENTS
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.document_categories(id) ON DELETE RESTRICT,
  document_number TEXT UNIQUE NOT NULL,
  hak_number TEXT,
  bidang_number TEXT,
  desa_kelurahan TEXT NOT NULL,
  kecamatan TEXT NOT NULL,
  document_year INTEGER CHECK (document_year >= 1900 AND document_year <= 2100),
  storage_location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Tersedia' CHECK (
    status IN ('Tersedia', 'Dipinjam', 'Dalam Pemeriksaan', 'Tidak Tersedia', 'Arsip Nonaktif')
  ),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_documents_category_id ON public.documents(category_id);
CREATE INDEX idx_documents_status ON public.documents(status);
CREATE INDEX idx_documents_desa_kecamatan ON public.documents(desa_kelurahan, kecamatan);
CREATE INDEX idx_documents_hak_number ON public.documents(hak_number);
CREATE INDEX idx_documents_bidang_number ON public.documents(bidang_number);
CREATE INDEX idx_documents_document_number ON public.documents(document_number);

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. LOAN REQUESTS
CREATE TABLE public.loan_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT UNIQUE NOT NULL,
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  purpose TEXT NOT NULL,
  necessity TEXT NOT NULL,
  request_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  planned_return_date DATE NOT NULL,
  additional_notes TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu Persetujuan' CHECK (
    status IN (
      'Menunggu Persetujuan',
      'Disetujui',
      'Ditolak',
      'Menunggu Penyerahan',
      'Dipinjam',
      'Selesai',
      'Dibatalkan'
    )
  ),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_planned_return_after_request CHECK (planned_return_date >= (request_date AT TIME ZONE 'UTC')::date)
);

CREATE INDEX idx_loan_requests_requester_id ON public.loan_requests(requester_id);
CREATE INDEX idx_loan_requests_status ON public.loan_requests(status);
CREATE INDEX idx_loan_requests_request_date ON public.loan_requests(request_date DESC);

CREATE TRIGGER trg_loan_requests_updated_at
  BEFORE UPDATE ON public.loan_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5. LOAN REQUEST ITEMS
CREATE TABLE public.loan_request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_request_id UUID NOT NULL REFERENCES public.loan_requests(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (loan_request_id, document_id)
);

CREATE INDEX idx_loan_request_items_request_id ON public.loan_request_items(loan_request_id);
CREATE INDEX idx_loan_request_items_document_id ON public.loan_request_items(document_id);

-- 6. LOAN TRANSACTIONS
CREATE TABLE public.loan_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_number TEXT UNIQUE NOT NULL,
  loan_request_id UUID UNIQUE NOT NULL REFERENCES public.loan_requests(id) ON DELETE RESTRICT,
  borrower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  handed_over_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  handed_over_at TIMESTAMPTZ,
  planned_return_date DATE NOT NULL,
  actual_return_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Menunggu Penyerahan' CHECK (
    status IN ('Menunggu Penyerahan', 'Dipinjam', 'Selesai', 'Dibatalkan')
  ),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_loan_transactions_borrower_id ON public.loan_transactions(borrower_id);
CREATE INDEX idx_loan_transactions_status ON public.loan_transactions(status);
CREATE INDEX idx_loan_transactions_planned_return ON public.loan_transactions(planned_return_date);

CREATE TRIGGER trg_loan_transactions_updated_at
  BEFORE UPDATE ON public.loan_transactions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. LOAN TRANSACTION ITEMS
CREATE TABLE public.loan_transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_transaction_id UUID NOT NULL REFERENCES public.loan_transactions(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
  item_status TEXT NOT NULL DEFAULT 'Menunggu Penyerahan' CHECK (
    item_status IN ('Menunggu Penyerahan', 'Dipinjam', 'Dikembalikan', 'Bermasalah')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (loan_transaction_id, document_id)
);

-- Prevent a document from being actively borrowed in two transactions simultaneously
CREATE UNIQUE INDEX idx_unique_active_borrowed_document
  ON public.loan_transaction_items(document_id)
  WHERE item_status = 'Dipinjam';

CREATE INDEX idx_loan_transaction_items_trx_id ON public.loan_transaction_items(loan_transaction_id);
CREATE INDEX idx_loan_transaction_items_doc_id ON public.loan_transaction_items(document_id);

-- 8. DOCUMENT RETURNS
CREATE TABLE public.document_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_transaction_id UUID NOT NULL REFERENCES public.loan_transactions(id) ON DELETE RESTRICT,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
  received_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  returned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  condition TEXT NOT NULL CHECK (
    condition IN ('Baik', 'Rusak Ringan', 'Rusak Berat', 'Tidak Lengkap')
  ),
  condition_notes TEXT,
  evidence_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_document_returns_trx_id ON public.document_returns(loan_transaction_id);
CREATE INDEX idx_document_returns_doc_id ON public.document_returns(document_id);
CREATE INDEX idx_document_returns_returned_at ON public.document_returns(returned_at DESC);

-- 9. NOTIFICATIONS
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
  reference_type TEXT,
  reference_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- 10. RECEIPTS
CREATE TABLE public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT UNIQUE NOT NULL,
  loan_transaction_id UUID UNIQUE NOT NULL REFERENCES public.loan_transactions(id) ON DELETE RESTRICT,
  issued_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verification_token UUID NOT NULL DEFAULT gen_random_uuid(),
  pdf_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_receipts_verification_token ON public.receipts(verification_token);

-- 11. ACTIVITY LOGS
CREATE TABLE public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_created_at ON public.activity_logs(created_at DESC);
CREATE INDEX idx_activity_logs_actor_id ON public.activity_logs(actor_id);

-- 12. DOCUMENT ATTACHMENTS
CREATE TABLE public.document_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT,
  mime_type TEXT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_document_attachments_doc_id ON public.document_attachments(document_id);

-- 13. APP SETTINGS (Admin configuration)
CREATE TABLE public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Enable Supabase Realtime on notifications, loan_requests, loan_transactions, documents
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loan_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loan_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.documents;
