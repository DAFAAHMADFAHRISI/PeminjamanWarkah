BEGIN;

ALTER TABLE public.loan_request_items
  ADD COLUMN IF NOT EXISTS purpose TEXT,
  ADD COLUMN IF NOT EXISTS planned_return_date DATE;

-- The existing request and approval workflow remains the source of truth.
-- Store the exact form values per item and keep the earliest date as the
-- summary due date used by existing transaction, receipt and report screens.
-- The function only updates items belonging to the request it just created.
CREATE OR REPLACE FUNCTION public.submit_loan_cart(p_items JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids UUID[];
  v_purpose TEXT;
  v_first_due DATE;
  v_request_id UUID;
  v_count INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Anda harus masuk untuk mengajukan peminjaman';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Daftar surat tidak valid';
  END IF;

  v_count := jsonb_array_length(p_items);
  IF v_count = 0 THEN
    RAISE EXCEPTION 'Minimal satu surat harus dipilih';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items)
      AS item(document_id UUID, purpose TEXT, planned_return_date DATE, notes TEXT)
    WHERE item.document_id IS NULL
       OR item.purpose IS NULL OR char_length(btrim(item.purpose)) NOT BETWEEN 3 AND 200
       OR item.planned_return_date IS NULL OR item.planned_return_date < CURRENT_DATE
       OR char_length(btrim(item.notes)) > 500
  ) THEN
    RAISE EXCEPTION 'Periksa tujuan, tanggal pengembalian, dan catatan setiap surat';
  END IF;

  SELECT array_agg(DISTINCT item.document_id),
         CASE WHEN count(DISTINCT btrim(item.purpose)) = 1 THEN min(btrim(item.purpose))
              ELSE 'Lihat tujuan per surat' END,
         min(item.planned_return_date)
    INTO v_ids, v_purpose, v_first_due
    FROM jsonb_to_recordset(p_items)
      AS item(document_id UUID, purpose TEXT, planned_return_date DATE);

  IF cardinality(v_ids) <> v_count THEN
    RAISE EXCEPTION 'Surat yang sama tidak boleh muncul lebih dari sekali';
  END IF;

  v_request_id := public.submit_loan_request(v_ids, v_purpose, '', v_first_due, NULL);

  UPDATE public.loan_request_items AS target
     SET purpose = btrim(item.purpose),
         planned_return_date = item.planned_return_date,
         notes = nullif(btrim(item.notes), '')
    FROM jsonb_to_recordset(p_items)
      AS item(document_id UUID, purpose TEXT, planned_return_date DATE, notes TEXT)
   WHERE target.loan_request_id = v_request_id AND target.document_id = item.document_id;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_loan_cart(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_loan_cart(JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
