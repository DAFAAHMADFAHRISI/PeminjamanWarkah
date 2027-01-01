-- ============================================================================
-- Migration: Tabel Keranjang Peminjaman per Akun (loan_cart_items)
-- Menyimpan keranjang peminjaman di database agar sinkron per akun dan ikut
-- terhapus saat data peminjaman di-reset dari database.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.loan_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  planned_return_date DATE NOT NULL,
  additional_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_loan_cart_items_user_id ON public.loan_cart_items(user_id);

ALTER TABLE public.loan_cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own cart items" ON public.loan_cart_items;
CREATE POLICY "Users can view own cart items"
  ON public.loan_cart_items FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own cart items" ON public.loan_cart_items;
CREATE POLICY "Users can insert own cart items"
  ON public.loan_cart_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own cart items" ON public.loan_cart_items;
CREATE POLICY "Users can update own cart items"
  ON public.loan_cart_items FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own cart items" ON public.loan_cart_items;
CREATE POLICY "Users can delete own cart items"
  ON public.loan_cart_items FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.loan_cart_items TO authenticated;

NOTIFY pgrst, 'reload schema';
