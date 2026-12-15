-- ============================================================================
-- Migration 008: Kuota Peminjam & Perpanjang Waktu Peminjaman
-- ============================================================================

INSERT INTO public.app_settings (key, value, description)
VALUES
  ('max_active_loans_per_user', '5', 'Maksimal dokumen yang dapat dipinjam / diajukan secara bersamaan oleh satu pegawai')
ON CONFLICT (key) DO NOTHING;

-- 1. Update submit_loan_request to enforce borrower quota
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
  v_max_quota INTEGER := 5;
  v_current_used INTEGER := 0;
  v_new_count INTEGER := 0;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_new_count := COALESCE(array_length(p_document_ids, 1), 0);
  IF v_new_count = 0 THEN
    RAISE EXCEPTION 'Minimal satu dokumen harus dipilih';
  END IF;

  IF p_planned_return_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Waktu pengembalian tidak boleh di masa lalu';
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF v_user_name IS NULL THEN
    RAISE EXCEPTION 'Profil pengguna tidak aktif atau tidak ditemukan';
  END IF;

  -- Read borrower quota from app_settings
  SELECT COALESCE((value::TEXT)::INTEGER, 5) INTO v_max_quota
  FROM public.app_settings
  WHERE key = 'max_active_loans_per_user';

  IF v_max_quota IS NULL THEN
    v_max_quota := 5;
  END IF;

  -- Count active borrowed items + pending request items for this user
  SELECT (
    COALESCE((
      SELECT COUNT(*)
      FROM public.loan_transaction_items lti
      JOIN public.loan_transactions lt ON lt.id = lti.loan_transaction_id
      WHERE lt.borrower_id = v_user_id
        AND lt.status IN ('Menunggu Penyerahan', 'Dipinjam')
        AND lti.item_status IN ('Menunggu Penyerahan', 'Dipinjam')
    ), 0)
    +
    COALESCE((
      SELECT COUNT(*)
      FROM public.loan_request_items lri
      JOIN public.loan_requests lr ON lr.id = lri.loan_request_id
      WHERE lr.requester_id = v_user_id
        AND lr.status = 'Menunggu Persetujuan'
    ), 0)
  ) INTO v_current_used;

  IF (v_current_used + v_new_count) > v_max_quota THEN
    RAISE EXCEPTION 'Kuota peminjaman melebihi batas (terpakai % dari maksimal % dokumen)', v_current_used, v_max_quota;
  END IF;

  -- Lock & validate all requested documents
  FOR v_doc IN
    SELECT id, document_number, status
    FROM public.documents
    WHERE id = ANY(p_document_ids)
    FOR UPDATE
  LOOP
    IF v_doc.status <> 'Tersedia' THEN
      RAISE EXCEPTION 'Dokumen % sedang tidak tersedia (status: %)', v_doc.document_number, v_doc.status;
    END IF;
  END LOOP;

  v_request_number := 'REQ-' || TO_CHAR(now(), 'YYYY') || '-' || LPAD(nextval('public.seq_loan_request')::TEXT, 4, '0');

  INSERT INTO public.loan_requests (
    request_number, requester_id, purpose, necessity, planned_return_date, additional_notes, status
  )
  VALUES (
    v_request_number, v_user_id, p_purpose, COALESCE(NULLIF(TRIM(p_necessity), ''), p_purpose), p_planned_return_date, p_additional_notes, 'Menunggu Persetujuan'
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.loan_request_items (loan_request_id, document_id)
  SELECT v_request_id, unnest(p_document_ids);

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'SUBMIT_LOAN_REQUEST',
    'loan_request',
    v_request_id,
    jsonb_build_object('request_number', v_request_number, 'document_count', v_new_count)
  );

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

-- 2. RPC: Extend Loan Return Date (Borrower or Staff)
CREATE OR REPLACE FUNCTION public.extend_loan_return_date(
  p_transaction_id UUID,
  p_new_return_date DATE,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_trx RECORD;
  v_staff RECORD;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_trx FROM public.loan_transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_trx IS NULL THEN
    RAISE EXCEPTION 'Data peminjaman tidak ditemukan';
  END IF;

  IF v_trx.borrower_id <> v_user_id AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk memperpanjang peminjaman ini';
  END IF;

  IF v_trx.status <> 'Dipinjam' THEN
    RAISE EXCEPTION 'Hanya peminjaman aktif (Dipinjam) yang dapat diperpanjang';
  END IF;

  IF p_new_return_date <= v_trx.planned_return_date THEN
    RAISE EXCEPTION 'Waktu pengembalian baru harus lebih lama dari tanggal saat ini (%)', v_trx.planned_return_date;
  END IF;

  SELECT full_name INTO v_user_name FROM public.profiles WHERE id = v_user_id;

  UPDATE public.loan_transactions
  SET planned_return_date = p_new_return_date,
      notes = COALESCE(notes || E'\n', '') || '[Perpanjangan s/d ' || TO_CHAR(p_new_return_date, 'YYYY-MM-DD') || '] ' || COALESCE(NULLIF(TRIM(p_reason), ''), 'Perpanjangan waktu peminjaman')
  WHERE id = p_transaction_id;

  UPDATE public.loan_requests
  SET planned_return_date = p_new_return_date
  WHERE id = v_trx.loan_request_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'EXTEND_LOAN_DATE',
    'loan_transaction',
    p_transaction_id,
    jsonb_build_object(
      'transaction_number', v_trx.transaction_number,
      'old_date', v_trx.planned_return_date,
      'new_date', p_new_return_date,
      'reason', p_reason
    )
  );

  FOR v_staff IN
    SELECT id FROM public.profiles WHERE role IN ('petugas', 'admin') AND is_active = true
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, reference_type, reference_id)
    VALUES (
      v_staff.id,
      'Perpanjangan Waktu Peminjaman',
      COALESCE(v_user_name, 'Peminjam') || ' memperpanjang peminjaman ' || v_trx.transaction_number || ' hingga ' || TO_CHAR(p_new_return_date, 'DD Mon YYYY') || '.',
      'info',
      'loan_transaction',
      p_transaction_id
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.extend_loan_return_date(UUID, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.extend_loan_return_date(UUID, DATE, TEXT) TO authenticated;
