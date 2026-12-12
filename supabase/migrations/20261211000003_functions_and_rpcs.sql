-- ============================================================================
-- Migration 003: Atomic Database Functions, Triggers, and RPCs
-- ============================================================================

-- Sequences for human-readable document/transaction/receipt numbers
CREATE SEQUENCE IF NOT EXISTS public.seq_loan_request START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_loan_transaction START 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_receipt START 1;

-- 1. Trigger: Auto-create profile when a new auth user is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT;
  v_full_name TEXT;
BEGIN
  -- Never trust user_metadata for role; only read raw_app_meta_data if set by admin
  v_role := COALESCE(NEW.raw_app_meta_data ->> 'role', 'pegawai');
  IF v_role NOT IN ('admin', 'petugas', 'pegawai') THEN
    v_role := 'pegawai';
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, email, role, nip, unit_kerja)
  VALUES (
    NEW.id,
    v_full_name,
    NEW.email,
    v_role,
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'nip'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'unit_kerja'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. RPC: Submit Loan Request (Pegawai / Staff)
CREATE OR REPLACE FUNCTION public.submit_loan_request(
  p_document_ids UUID[],
  p_purpose TEXT,
  p_necessity TEXT,
  p_planned_return_date DATE,
  p_additional_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_request_id UUID;
  v_request_number TEXT;
  v_doc RECORD;
  v_staff RECORD;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF array_length(p_document_ids, 1) IS NULL OR array_length(p_document_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Minimal satu dokumen harus dipilih';
  END IF;

  IF p_planned_return_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Rencana tanggal pengembalian tidak boleh di masa lalu';
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF v_user_name IS NULL THEN
    RAISE EXCEPTION 'Profil pengguna tidak aktif atau tidak ditemukan';
  END IF;

  -- Lock & validate all requested documents
  FOR v_doc IN
    SELECT id, document_number, status
    FROM public.documents
    WHERE id = ANY(p_document_ids)
    FOR UPDATE
  LOOP
    IF v_doc.status <> 'Tersedia' THEN
      RAISE EXCEPTION 'Dokumen % tidak tersedia (status: %)', v_doc.document_number, v_doc.status;
    END IF;
  END LOOP;

  v_request_number := 'REQ-' || TO_CHAR(now(), 'YYYY') || '-' || LPAD(nextval('public.seq_loan_request')::TEXT, 4, '0');

  INSERT INTO public.loan_requests (
    request_number, requester_id, purpose, necessity, planned_return_date, additional_notes, status
  )
  VALUES (
    v_request_number, v_user_id, p_purpose, p_necessity, p_planned_return_date, p_additional_notes, 'Menunggu Persetujuan'
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.loan_request_items (loan_request_id, document_id)
  SELECT v_request_id, unnest(p_document_ids);

  -- Log activity
  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'SUBMIT_LOAN_REQUEST',
    'loan_request',
    v_request_id,
    jsonb_build_object('request_number', v_request_number, 'document_count', array_length(p_document_ids, 1))
  );

  -- Notify all active petugas & admin
  FOR v_staff IN
    SELECT id FROM public.profiles WHERE role IN ('petugas', 'admin') AND is_active = true
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
    VALUES (
      v_staff.id,
      'Pengajuan Peminjaman Baru',
      v_user_name || ' mengajukan peminjaman dokumen (' || v_request_number || ').',
      'info',
      'loan_request',
      v_request_id
    );
  END LOOP;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_loan_request(UUID[], TEXT, TEXT, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_loan_request(UUID[], TEXT, TEXT, DATE, TEXT) TO authenticated;

-- 3. RPC: Cancel Loan Request (Requester)
CREATE OR REPLACE FUNCTION public.cancel_loan_request(p_request_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_req RECORD;
  v_staff RECORD;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_req FROM public.loan_requests WHERE id = p_request_id FOR UPDATE;
  IF v_req IS NULL THEN
    RAISE EXCEPTION 'Pengajuan tidak ditemukan';
  END IF;

  IF v_req.requester_id <> v_user_id AND NOT private.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses untuk membatalkan pengajuan ini';
  END IF;

  IF v_req.status <> 'Menunggu Persetujuan' THEN
    RAISE EXCEPTION 'Hanya pengajuan berstatus Menunggu Persetujuan yang dapat dibatalkan';
  END IF;

  UPDATE public.loan_requests
  SET status = 'Dibatalkan'
  WHERE id = p_request_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (v_user_id, 'CANCEL_LOAN_REQUEST', 'loan_request', p_request_id, jsonb_build_object('request_number', v_req.request_number));

  FOR v_staff IN
    SELECT id FROM public.profiles WHERE role IN ('petugas', 'admin') AND is_active = true
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
    VALUES (
      v_staff.id,
      'Pengajuan Dibatalkan',
      'Pengajuan ' || v_req.request_number || ' telah dibatalkan oleh pemohon.',
      'warning',
      'loan_request',
      p_request_id
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_loan_request(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_loan_request(UUID) TO authenticated;

-- 4. RPC: Approve Loan Request (Petugas / Admin) -> Moves to 'Menunggu Penyerahan'
CREATE OR REPLACE FUNCTION public.approve_loan_request(p_request_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id UUID;
  v_req RECORD;
  v_doc RECORD;
  v_trx_id UUID;
  v_trx_number TEXT;
BEGIN
  v_staff_id := (SELECT auth.uid());
  IF v_staff_id IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Hanya Petugas Arsip atau Admin yang dapat menyetujui pengajuan';
  END IF;

  SELECT * INTO v_req FROM public.loan_requests WHERE id = p_request_id FOR UPDATE;
  IF v_req IS NULL THEN
    RAISE EXCEPTION 'Pengajuan tidak ditemukan';
  END IF;

  IF v_req.status <> 'Menunggu Persetujuan' THEN
    RAISE EXCEPTION 'Pengajuan sudah diproses sebelumnya (status: %)', v_req.status;
  END IF;

  -- Check all requested documents are still Tersedia
  FOR v_doc IN
    SELECT d.id, d.document_number, d.status
    FROM public.loan_request_items lri
    JOIN public.documents d ON d.id = lri.document_id
    WHERE lri.loan_request_id = p_request_id
    FOR UPDATE OF d
  LOOP
    IF v_doc.status <> 'Tersedia' THEN
      RAISE EXCEPTION 'Dokumen % sedang tidak tersedia (status: %)', v_doc.document_number, v_doc.status;
    END IF;
  END LOOP;

  -- Update loan request to Menunggu Penyerahan
  UPDATE public.loan_requests
  SET status = 'Menunggu Penyerahan',
      reviewed_by = v_staff_id,
      reviewed_at = now()
  WHERE id = p_request_id;

  -- Create loan transaction
  v_trx_number := 'TRX-' || TO_CHAR(now(), 'YYYY') || '-' || LPAD(nextval('public.seq_loan_transaction')::TEXT, 4, '0');

  INSERT INTO public.loan_transactions (
    transaction_number, loan_request_id, borrower_id, approved_by, approved_at, planned_return_date, status
  )
  VALUES (
    v_trx_number, p_request_id, v_req.requester_id, v_staff_id, now(), v_req.planned_return_date, 'Menunggu Penyerahan'
  )
  RETURNING id INTO v_trx_id;

  INSERT INTO public.loan_transaction_items (loan_transaction_id, document_id, item_status)
  SELECT v_trx_id, document_id, 'Menunggu Penyerahan'
  FROM public.loan_request_items
  WHERE loan_request_id = p_request_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_staff_id,
    'APPROVE_LOAN_REQUEST',
    'loan_transaction',
    v_trx_id,
    jsonb_build_object('request_number', v_req.request_number, 'transaction_number', v_trx_number)
  );

  INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
  VALUES (
    v_req.requester_id,
    'Pengajuan Disetujui & Siap Diambil',
    'Pengajuan ' || v_req.request_number || ' disetujui (' || v_trx_number || '). Silakan menuju ruang arsip untuk penyerahan dokumen.',
    'success',
    'loan_transaction',
    v_trx_id
  );

  RETURN v_trx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_loan_request(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_loan_request(UUID) TO authenticated;

-- 5. RPC: Reject Loan Request (Petugas / Admin)
CREATE OR REPLACE FUNCTION public.reject_loan_request(p_request_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id UUID;
  v_req RECORD;
BEGIN
  v_staff_id := (SELECT auth.uid());
  IF v_staff_id IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Hanya Petugas Arsip atau Admin yang dapat menolak pengajuan';
  END IF;

  IF NULLIF(TRIM(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Alasan penolakan wajib diisi';
  END IF;

  SELECT * INTO v_req FROM public.loan_requests WHERE id = p_request_id FOR UPDATE;
  IF v_req IS NULL THEN
    RAISE EXCEPTION 'Pengajuan tidak ditemukan';
  END IF;

  IF v_req.status <> 'Menunggu Persetujuan' THEN
    RAISE EXCEPTION 'Pengajuan sudah diproses sebelumnya';
  END IF;

  UPDATE public.loan_requests
  SET status = 'Ditolak',
      reviewed_by = v_staff_id,
      reviewed_at = now(),
      rejection_reason = TRIM(p_reason)
  WHERE id = p_request_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_staff_id,
    'REJECT_LOAN_REQUEST',
    'loan_request',
    p_request_id,
    jsonb_build_object('request_number', v_req.request_number, 'reason', TRIM(p_reason))
  );

  INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
  VALUES (
    v_req.requester_id,
    'Pengajuan Peminjaman Ditolak',
    'Pengajuan ' || v_req.request_number || ' ditolak. Alasan: ' || TRIM(p_reason),
    'error',
    'loan_request',
    p_request_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reject_loan_request(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_loan_request(UUID, TEXT) TO authenticated;

-- 6. RPC: Handover Loan Transaction (Petugas / Admin) -> Distinct step after Approval
CREATE OR REPLACE FUNCTION public.handover_loan_transaction(
  p_transaction_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id UUID;
  v_trx RECORD;
  v_doc RECORD;
  v_receipt_id UUID;
  v_receipt_number TEXT;
BEGIN
  v_staff_id := (SELECT auth.uid());
  IF v_staff_id IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Hanya Petugas Arsip atau Admin yang dapat memproses penyerahan dokumen';
  END IF;

  SELECT * INTO v_trx FROM public.loan_transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_trx IS NULL THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan';
  END IF;

  IF v_trx.status <> 'Menunggu Penyerahan' THEN
    RAISE EXCEPTION 'Transaksi tidak berada pada status Menunggu Penyerahan';
  END IF;

  -- Lock & verify all documents are still Tersedia
  FOR v_doc IN
    SELECT d.id, d.document_number, d.status
    FROM public.loan_transaction_items lti
    JOIN public.documents d ON d.id = lti.document_id
    WHERE lti.loan_transaction_id = p_transaction_id
    FOR UPDATE OF d
  LOOP
    IF v_doc.status <> 'Tersedia' THEN
      RAISE EXCEPTION 'Dokumen % tidak dapat diserahkan (status saat ini: %)', v_doc.document_number, v_doc.status;
    END IF;
  END LOOP;

  -- Mark documents as Dipinjam
  UPDATE public.documents d
  SET status = 'Dipinjam'
  FROM public.loan_transaction_items lti
  WHERE lti.loan_transaction_id = p_transaction_id
    AND lti.document_id = d.id;

  -- Update transaction items & transaction
  UPDATE public.loan_transaction_items
  SET item_status = 'Dipinjam'
  WHERE loan_transaction_id = p_transaction_id;

  UPDATE public.loan_transactions
  SET status = 'Dipinjam',
      handed_over_by = v_staff_id,
      handed_over_at = now(),
      notes = COALESCE(p_notes, notes)
  WHERE id = p_transaction_id;

  UPDATE public.loan_requests
  SET status = 'Dipinjam'
  WHERE id = v_trx.loan_request_id;

  -- Generate Receipt record
  v_receipt_number := 'TT-' || TO_CHAR(now(), 'YYYY') || '-' || LPAD(nextval('public.seq_receipt')::TEXT, 4, '0');

  INSERT INTO public.receipts (receipt_number, loan_transaction_id, issued_by)
  VALUES (v_receipt_number, p_transaction_id, v_staff_id)
  RETURNING id INTO v_receipt_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_staff_id,
    'HANDOVER_DOCUMENTS',
    'loan_transaction',
    p_transaction_id,
    jsonb_build_object('transaction_number', v_trx.transaction_number, 'receipt_number', v_receipt_number)
  );

  INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
  VALUES (
    v_trx.borrower_id,
    'Dokumen Berhasil Diserahkan',
    'Transaksi ' || v_trx.transaction_number || ' telah diserahkan. Tanda terima ' || v_receipt_number || ' telah diterbitkan.',
    'success',
    'loan_transaction',
    p_transaction_id
  );

  RETURN v_receipt_id;
END;
$$;

REVOKE ALL ON FUNCTION public.handover_loan_transaction(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handover_loan_transaction(UUID, TEXT) TO authenticated;

-- 7. RPC: Process Document Return (Petugas / Admin)
-- p_returns format: [{"document_id": "...", "condition": "Baik|Rusak Ringan|Rusak Berat|Tidak Lengkap", "condition_notes": "...", "evidence_path": "..."}]
CREATE OR REPLACE FUNCTION public.process_document_return(
  p_transaction_id UUID,
  p_returns JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id UUID;
  v_trx RECORD;
  v_item JSONB;
  v_doc_id UUID;
  v_condition TEXT;
  v_notes TEXT;
  v_evidence TEXT;
  v_remaining INTEGER;
  v_has_issue BOOLEAN := false;
BEGIN
  v_staff_id := (SELECT auth.uid());
  IF v_staff_id IS NULL OR NOT private.is_staff() THEN
    RAISE EXCEPTION 'Hanya Petugas Arsip atau Admin yang dapat memproses pengembalian dokumen';
  END IF;

  SELECT * INTO v_trx FROM public.loan_transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_trx IS NULL THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan';
  END IF;

  IF v_trx.status <> 'Dipinjam' THEN
    RAISE EXCEPTION 'Transaksi tidak berada pada status Dipinjam';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_returns)
  LOOP
    v_doc_id := (v_item ->> 'document_id')::UUID;
    v_condition := v_item ->> 'condition';
    v_notes := NULLIF(TRIM(v_item ->> 'condition_notes'), '');
    v_evidence := NULLIF(TRIM(v_item ->> 'evidence_path'), '');

    IF v_condition NOT IN ('Baik', 'Rusak Ringan', 'Rusak Berat', 'Tidak Lengkap') THEN
      RAISE EXCEPTION 'Kondisi dokumen tidak valid: %', v_condition;
    END IF;

    -- Verify item belongs to this transaction and is currently Dipinjam
    IF NOT EXISTS (
      SELECT 1 FROM public.loan_transaction_items
      WHERE loan_transaction_id = p_transaction_id
        AND document_id = v_doc_id
        AND item_status = 'Dipinjam'
    ) THEN
      RAISE EXCEPTION 'Dokumen % tidak berstatus Dipinjam pada transaksi ini', v_doc_id;
    END IF;

    INSERT INTO public.document_returns (
      loan_transaction_id, document_id, received_by, condition, condition_notes, evidence_path
    )
    VALUES (
      p_transaction_id, v_doc_id, v_staff_id, v_condition, v_notes, v_evidence
    );

    IF v_condition = 'Baik' THEN
      UPDATE public.loan_transaction_items
      SET item_status = 'Dikembalikan'
      WHERE loan_transaction_id = p_transaction_id AND document_id = v_doc_id;

      UPDATE public.documents
      SET status = 'Tersedia'
      WHERE id = v_doc_id;
    ELSE
      v_has_issue := true;
      UPDATE public.loan_transaction_items
      SET item_status = 'Bermasalah'
      WHERE loan_transaction_id = p_transaction_id AND document_id = v_doc_id;

      -- IMPORTANT: Do NOT set damaged/incomplete document back to Tersedia automatically
      UPDATE public.documents
      SET status = 'Dalam Pemeriksaan',
          notes = COALESCE(notes || E'\n', '') || '[Pengembalian ' || TO_CHAR(now(), 'YYYY-MM-DD') || ' - ' || v_condition || '] ' || COALESCE(v_notes, '')
      WHERE id = v_doc_id;
    END IF;
  END LOOP;

  -- Check if any items in this transaction are still Dipinjam
  SELECT COUNT(*) INTO v_remaining
  FROM public.loan_transaction_items
  WHERE loan_transaction_id = p_transaction_id
    AND item_status = 'Dipinjam';

  IF v_remaining = 0 THEN
    UPDATE public.loan_transactions
    SET status = 'Selesai',
        actual_return_date = now()
    WHERE id = p_transaction_id;

    UPDATE public.loan_requests
    SET status = 'Selesai'
    WHERE id = v_trx.loan_request_id;
  END IF;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_staff_id,
    'RETURN_DOCUMENTS',
    'loan_transaction',
    p_transaction_id,
    jsonb_build_object('transaction_number', v_trx.transaction_number, 'has_issue', v_has_issue, 'remaining_items', v_remaining)
  );

  INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
  VALUES (
    v_trx.borrower_id,
    'Pengembalian Dokumen Dikonfirmasi',
    'Pengembalian untuk transaksi ' || v_trx.transaction_number || ' telah diproses' ||
      CASE WHEN v_has_issue THEN ' dengan catatan kondisi dokumen bermasalah.' ELSE ' dengan kondisi baik.' END,
    CASE WHEN v_has_issue THEN 'warning' ELSE 'success' END,
    'loan_transaction',
    p_transaction_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_document_return(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_document_return(UUID, JSONB) TO authenticated;

-- 8. RPC: Public/Authenticated Receipt Verification by QR Token
CREATE OR REPLACE FUNCTION public.verify_receipt(p_token UUID)
RETURNS TABLE (
  receipt_number TEXT,
  issued_at TIMESTAMPTZ,
  transaction_number TEXT,
  transaction_status TEXT,
  handed_over_at TIMESTAMPTZ,
  planned_return_date DATE,
  borrower_name TEXT,
  borrower_unit TEXT,
  officer_name TEXT,
  documents JSONB
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    r.receipt_number,
    r.issued_at,
    lt.transaction_number,
    lt.status AS transaction_status,
    lt.handed_over_at,
    lt.planned_return_date,
    bp.full_name AS borrower_name,
    bp.unit_kerja AS borrower_unit,
    op.full_name AS officer_name,
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'document_number', d.document_number,
          'category_code', dc.code,
          'category_name', dc.name,
          'desa_kelurahan', d.desa_kelurahan,
          'kecamatan', d.kecamatan
        )
      )
      FROM public.loan_transaction_items lti
      JOIN public.documents d ON d.id = lti.document_id
      JOIN public.document_categories dc ON dc.id = d.category_id
      WHERE lti.loan_transaction_id = lt.id
    ) AS documents
  FROM public.receipts r
  JOIN public.loan_transactions lt ON lt.id = r.loan_transaction_id
  JOIN public.profiles bp ON bp.id = lt.borrower_id
  JOIN public.profiles op ON op.id = r.issued_by
  WHERE r.verification_token = p_token
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.verify_receipt(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_receipt(UUID) TO anon, authenticated;
