-- ============================================================================
-- Migration: Tandai status dokumen menjadi 'Dipinjam' saat pengajuan disetujui
-- (bukan baru saat penyerahan fisik) agar pegawai lain tidak melihatnya 'Tersedia'
-- ============================================================================

-- 1. Perbarui approve_loan_request agar langsung mengubah status dokumen -> 'Dipinjam'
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

  -- Tandai seluruh dokumen pada pengajuan ini sebagai 'Dipinjam'
  UPDATE public.documents d
  SET status = 'Dipinjam'
  FROM public.loan_request_items lri
  WHERE lri.loan_request_id = p_request_id
    AND lri.document_id = d.id;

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

-- 2. Perbarui handover_loan_transaction agar menerima status dokumen 'Dipinjam' (yang sudah diset saat approval)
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

  FOR v_doc IN
    SELECT d.id, d.document_number, d.status
    FROM public.loan_transaction_items lti
    JOIN public.documents d ON d.id = lti.document_id
    WHERE lti.loan_transaction_id = p_transaction_id
    FOR UPDATE OF d
  LOOP
    IF v_doc.status NOT IN ('Tersedia', 'Dipinjam') THEN
      RAISE EXCEPTION 'Dokumen % tidak dapat diserahkan (status saat ini: %)', v_doc.document_number, v_doc.status;
    END IF;
  END LOOP;

  -- Pastikan status dokumen tetap 'Dipinjam'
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

-- 3. Sinkronkan dokumen yang sudah terlanjur disetujui (Menunggu Penyerahan) agar berstatus 'Dipinjam'
UPDATE public.documents d
SET status = 'Dipinjam'
FROM public.loan_transaction_items lti
JOIN public.loan_transactions lt ON lt.id = lti.loan_transaction_id
WHERE lti.document_id = d.id
  AND lt.status IN ('Menunggu Penyerahan', 'Dipinjam')
  AND d.status = 'Tersedia';
