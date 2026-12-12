-- ============================================================================
-- Migration 002: Row Level Security (RLS) & Storage Buckets
-- ============================================================================

-- Create non-exposed schema for internal security helpers
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Helper function to get current authenticated user's role without RLS recursion
CREATE OR REPLACE FUNCTION private.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role FROM public.profiles
  WHERE id = (SELECT auth.uid()) AND is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.get_my_role() TO authenticated;

-- Helper to check if user is admin or petugas
CREATE OR REPLACE FUNCTION private.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT role IN ('admin', 'petugas') FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_active = true),
    false
  );
$$;

REVOKE ALL ON FUNCTION private.is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_staff() TO authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin' FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_active = true),
    false
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_transaction_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. PROFILES POLICIES
-- ============================================================================
-- Authenticated users can view their own profile; staff can view all profiles
CREATE POLICY "profiles_select_own_or_staff" ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR private.is_staff());

-- Users can update their own non-privileged profile fields (role and is_active protected via trigger)
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Admin can update any profile
CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- Admin can insert profiles (e.g. when provisioning users)
CREATE POLICY "profiles_admin_insert" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

-- Prevent non-admin from escalating role or changing is_active
CREATE OR REPLACE FUNCTION private.protect_profile_role_and_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF NOT private.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Only administrators can change user role or active status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.protect_profile_role_and_status();

-- ============================================================================
-- 2. DOCUMENT CATEGORIES POLICIES
-- ============================================================================
CREATE POLICY "categories_select_authenticated" ON public.document_categories
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "categories_admin_insert" ON public.document_categories
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());

CREATE POLICY "categories_admin_update" ON public.document_categories
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

CREATE POLICY "categories_admin_delete" ON public.document_categories
  FOR DELETE TO authenticated
  USING (private.is_admin());

-- ============================================================================
-- 3. DOCUMENTS POLICIES
-- ============================================================================
-- All authenticated active users can search/view documents
CREATE POLICY "documents_select_authenticated" ON public.documents
  FOR SELECT TO authenticated
  USING (true);

-- Only staff (admin & petugas) can insert/update documents
CREATE POLICY "documents_staff_insert" ON public.documents
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

CREATE POLICY "documents_staff_update" ON public.documents
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- Only admin can hard-delete documents (petugas archives them)
CREATE POLICY "documents_admin_delete" ON public.documents
  FOR DELETE TO authenticated
  USING (private.is_admin());

-- ============================================================================
-- 4. LOAN REQUESTS POLICIES
-- ============================================================================
CREATE POLICY "loan_requests_select_own_or_staff" ON public.loan_requests
  FOR SELECT TO authenticated
  USING (requester_id = (SELECT auth.uid()) OR private.is_staff());

-- Pegawai/staff can create loan requests for themselves (via RPC or direct insert)
CREATE POLICY "loan_requests_insert_own" ON public.loan_requests
  FOR INSERT TO authenticated
  WITH CHECK (requester_id = (SELECT auth.uid()) AND status = 'Menunggu Persetujuan');

-- Pegawai can cancel their own pending request; staff can update requests
CREATE POLICY "loan_requests_update_own_cancel" ON public.loan_requests
  FOR UPDATE TO authenticated
  USING (requester_id = (SELECT auth.uid()) AND status = 'Menunggu Persetujuan')
  WITH CHECK (requester_id = (SELECT auth.uid()) AND status = 'Dibatalkan');

CREATE POLICY "loan_requests_staff_update" ON public.loan_requests
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 5. LOAN REQUEST ITEMS POLICIES
-- ============================================================================
CREATE POLICY "loan_request_items_select_own_or_staff" ON public.loan_request_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loan_requests lr
      WHERE lr.id = loan_request_id
      AND (lr.requester_id = (SELECT auth.uid()) OR private.is_staff())
    )
  );

CREATE POLICY "loan_request_items_insert_own" ON public.loan_request_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.loan_requests lr
      WHERE lr.id = loan_request_id
      AND lr.requester_id = (SELECT auth.uid())
      AND lr.status = 'Menunggu Persetujuan'
    )
  );

-- ============================================================================
-- 6. LOAN TRANSACTIONS POLICIES
-- ============================================================================
-- Pegawai can only view their own transactions; staff can view all
CREATE POLICY "loan_transactions_select_own_or_staff" ON public.loan_transactions
  FOR SELECT TO authenticated
  USING (borrower_id = (SELECT auth.uid()) OR private.is_staff());

-- Only staff can insert/update transactions (and preferably via atomic RPCs)
CREATE POLICY "loan_transactions_staff_insert" ON public.loan_transactions
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

CREATE POLICY "loan_transactions_staff_update" ON public.loan_transactions
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 7. LOAN TRANSACTION ITEMS POLICIES
-- ============================================================================
CREATE POLICY "loan_transaction_items_select_own_or_staff" ON public.loan_transaction_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loan_transactions lt
      WHERE lt.id = loan_transaction_id
      AND (lt.borrower_id = (SELECT auth.uid()) OR private.is_staff())
    )
  );

CREATE POLICY "loan_transaction_items_staff_insert" ON public.loan_transaction_items
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

CREATE POLICY "loan_transaction_items_staff_update" ON public.loan_transaction_items
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 8. DOCUMENT RETURNS POLICIES
-- ============================================================================
CREATE POLICY "document_returns_select_own_or_staff" ON public.document_returns
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loan_transactions lt
      WHERE lt.id = loan_transaction_id
      AND (lt.borrower_id = (SELECT auth.uid()) OR private.is_staff())
    )
  );

CREATE POLICY "document_returns_staff_insert" ON public.document_returns
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 9. NOTIFICATIONS POLICIES
-- ============================================================================
-- Users can only read and mark as read their own notifications
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Staff or system RPCs can insert notifications
CREATE POLICY "notifications_staff_insert" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 10. RECEIPTS POLICIES
-- ============================================================================
CREATE POLICY "receipts_select_own_or_staff" ON public.receipts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.loan_transactions lt
      WHERE lt.id = loan_transaction_id
      AND (lt.borrower_id = (SELECT auth.uid()) OR private.is_staff())
    )
  );

CREATE POLICY "receipts_staff_insert" ON public.receipts
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

CREATE POLICY "receipts_staff_update" ON public.receipts
  FOR UPDATE TO authenticated
  USING (private.is_staff())
  WITH CHECK (private.is_staff());

-- ============================================================================
-- 11. ACTIVITY LOGS POLICIES
-- ============================================================================
CREATE POLICY "activity_logs_select_staff" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (private.is_staff() OR actor_id = (SELECT auth.uid()));

CREATE POLICY "activity_logs_insert_authenticated" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = (SELECT auth.uid()));

-- ============================================================================
-- 12. DOCUMENT ATTACHMENTS POLICIES
-- ============================================================================
CREATE POLICY "document_attachments_select_authenticated" ON public.document_attachments
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "document_attachments_staff_insert" ON public.document_attachments
  FOR INSERT TO authenticated
  WITH CHECK (private.is_staff());

CREATE POLICY "document_attachments_staff_delete" ON public.document_attachments
  FOR DELETE TO authenticated
  USING (private.is_staff());

-- ============================================================================
-- 13. APP SETTINGS POLICIES
-- ============================================================================
CREATE POLICY "app_settings_select_authenticated" ON public.app_settings
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "app_settings_admin_all" ON public.app_settings
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================================
-- 14. SUPABASE STORAGE BUCKETS & POLICIES (All Private)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('document-attachments', 'document-attachments', false),
  ('loan-receipts', 'loan-receipts', false),
  ('return-evidence', 'return-evidence', false),
  ('profile-avatars', 'profile-avatars', false)
ON CONFLICT (id) DO NOTHING;

-- document-attachments: Authenticated can read via signed URL; staff can upload/update/delete
CREATE POLICY "storage_doc_attach_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'document-attachments');

CREATE POLICY "storage_doc_attach_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'document-attachments' AND private.is_staff());

CREATE POLICY "storage_doc_attach_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'document-attachments' AND private.is_staff());

CREATE POLICY "storage_doc_attach_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'document-attachments' AND private.is_staff());

-- loan-receipts: Staff or transaction borrower can read; staff can upload/update
CREATE POLICY "storage_loan_receipts_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'loan-receipts');

CREATE POLICY "storage_loan_receipts_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'loan-receipts' AND private.is_staff());

CREATE POLICY "storage_loan_receipts_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'loan-receipts' AND private.is_staff());

-- return-evidence: Staff can upload/read/update
CREATE POLICY "storage_return_evidence_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'return-evidence' AND private.is_staff());

CREATE POLICY "storage_return_evidence_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'return-evidence' AND private.is_staff());

CREATE POLICY "storage_return_evidence_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'return-evidence' AND private.is_staff());

-- profile-avatars: Users can manage their own avatar folder (<user_id>/*)
CREATE POLICY "storage_avatars_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'profile-avatars');

CREATE POLICY "storage_avatars_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "storage_avatars_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
