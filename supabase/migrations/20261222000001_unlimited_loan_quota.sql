-- ============================================================================
-- Migration: Jadikan kuota peminjaman unlimited (tanpa batas maksimal)
-- ============================================================================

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
