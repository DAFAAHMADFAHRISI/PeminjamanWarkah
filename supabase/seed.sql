-- ============================================================================
-- Seed Data: Document Categories, Sample Land Archive Documents, App Settings
-- ============================================================================

INSERT INTO public.document_categories (code, name, description)
VALUES
  ('SU', 'Surat Ukur', 'Dokumen yang memuat data fisik bidang tanah berupa peta dan uraian batas.'),
  ('BT', 'Buku Tanah', 'Dokumen dalam bentuk daftar yang memuat data yuridis dan data fisik suatu obyek pendaftaran tanah.'),
  ('GU', 'Gambar Ukur', 'Dokumen tempat mencantumkan gambar suatu bidang tanah atau lebih dan situasi sekitarnya serta data hasil pengukuran.'),
  ('PBT', 'Peta Bidang Tanah', 'Hasil pemetaan satu atau beberapa bidang tanah pada lembaran kertas atau digital dengan skala tertentu.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.app_settings (key, value, description)
VALUES
  ('institution_name', '"Kantor Pertanahan Kabupaten/Kota"', 'Nama instansi pada kop surat dan tanda terima digital'),
  ('institution_address', '"Jl. Jenderal Sudirman No. 1, Pusat Pemerintahan"', 'Alamat instansi pada tanda terima digital'),
  ('default_loan_days', '7', 'Durasi peminjaman standar dalam hari kerja'),
  ('max_documents_per_request', '10', 'Maksimal dokumen per pengajuan peminjaman')
ON CONFLICT (key) DO NOTHING;

-- Sample Land Archive Documents (referencing categories by code)
INSERT INTO public.documents (
  category_id, document_number, hak_number, bidang_number, desa_kelurahan, kecamatan, document_year, storage_location, status, notes
)
SELECT
  (SELECT id FROM public.document_categories WHERE code = v.cat_code),
  v.doc_num, v.hak_num, v.bidang_num, v.desa, v.kec, v.yr, v.loc, v.status, v.notes
FROM (
  VALUES
    ('SU', 'SU-00124/2021', 'HM-00451', 'NIB-01023', 'Sukamaju', 'Cibinong', 2021, 'Rak A-01-01', 'Tersedia', 'Kondisi fisik baik, sampul terawat'),
    ('SU', 'SU-00289/2022', 'HGB-01120', 'NIB-02410', 'Pakansari', 'Cibinong', 2022, 'Rak A-01-02', 'Tersedia', 'Lengkap dengan lampiran ukur'),
    ('BT', 'BT-00451/2021', 'HM-00451', 'NIB-01023', 'Sukamaju', 'Cibinong', 2021, 'Rak B-02-04', 'Tersedia', 'Buku Tanah Hak Milik'),
    ('BT', 'BT-01120/2022', 'HGB-01120', 'NIB-02410', 'Pakansari', 'Cibinong', 2022, 'Rak B-02-05', 'Tersedia', 'Buku Tanah Hak Guna Bangunan'),
    ('GU', 'GU-00891/2020', 'HM-00312', 'NIB-00874', 'Karadenan', 'Cibinong', 2020, 'Rak C-03-01', 'Tersedia', 'Gambar ukur lapangan asli'),
    ('GU', 'GU-00912/2023', 'HP-00088', 'NIB-03112', 'Tengah', 'Cibinong', 2023, 'Rak C-03-02', 'Tersedia', 'Hasil pengukuran ulang batas'),
    ('PBT', 'PBT-00105/2022', NULL, 'NIB-01550', 'Harapan Jaya', 'Cibinong', 2022, 'Laci Peta P-01', 'Tersedia', 'Peta Bidang Tanah skala 1:1000'),
    ('PBT', 'PBT-00219/2024', NULL, 'NIB-04021', 'Nanggewer', 'Cibinong', 2024, 'Laci Peta P-02', 'Tersedia', 'Peta Bidang PTSL 2024')
) AS v(cat_code, doc_num, hak_num, bidang_num, desa, kec, yr, loc, status, notes)
ON CONFLICT (document_number) DO NOTHING;
