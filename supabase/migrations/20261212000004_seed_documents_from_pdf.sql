-- ============================================================================
-- Migration 006: Seed Dokumen Arsip dari PDF "DATA KW 456 KAB SAMPANG - daftar keseluran.pdf"
-- Wilayah: Kec. Sampang, Desa Gunung Sekar (Kode Desa: 12140308)
-- ============================================================================

BEGIN;

-- Pastikan kategori dokumen tersedia sebelum insert dokumen
INSERT INTO public.document_categories (code, name, description)
VALUES
  ('SU', 'Surat Ukur', 'Dokumen yang memuat data fisik bidang tanah berupa peta dan uraian batas.'),
  ('BT', 'Buku Tanah', 'Dokumen dalam bentuk daftar yang memuat data yuridis dan data fisik suatu obyek pendaftaran tanah.'),
  ('GU', 'Gambar Ukur', 'Dokumen tempat mencantumkan gambar suatu bidang tanah atau lebih dan situasi sekitarnya serta data hasil pengukuran.'),
  ('PBT', 'Peta Bidang Tanah', 'Hasil pemetaan satu atau beberapa bidang tanah pada lembaran kertas atau digital dengan skala tertentu.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.app_settings (key, value, description)
VALUES
  ('institution_name', '"Kantor Pertanahan Kabupaten Sampang (Kantah Sampang)"', 'Nama instansi pada kop surat dan tanda terima digital'),
  ('institution_address', '"Jl. Jaksa Agung Suprapto No. 1A, Kabupaten Sampang, Jawa Timur"', 'Alamat instansi pada tanda terima digital'),
  ('default_loan_days', '7', 'Durasi peminjaman standar dalam hari kerja'),
  ('max_documents_per_request', '10', 'Maksimal dokumen per pengajuan peminjaman')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.documents (
  category_id, desa_id, document_number, hak_number, document_year, storage_location, status, notes
)
SELECT
  (SELECT id FROM public.document_categories WHERE code = 'SU'),
  (SELECT id FROM public.desa WHERE kode_desa = '12140308'),
  v.doc_num,
  v.hak_num,
  1998,
  'Rak Sampang-GS-01',
  'Tersedia',
  'Data KW 456 Desa Gunung Sekar, Kec. Sampang'
FROM (
  VALUES
    ('GS.00006/1998', '01755'),
    ('GS.00007/1998', '01756'),
    ('GS.00032/1998', '01758'),
    ('GS.00033/1998', '01759'),
    ('GS.00911/1998', '03888'),
    ('SU.00013/1998', '01739'),
    ('SU.00014/1998', '01740'),
    ('SU.00015/1998', '01741'),
    ('SU.00016/1998', '01742'),
    ('SU.00018/1998', '01744'),
    ('SU.00022/1998', '01748'),
    ('SU.00052/1998', '01764'),
    ('SU.00057/1998', '01767'),
    ('SU.00065/1998', '01775'),
    ('SU.00083/1998', '01780'),
    ('SU.00085/1998', '01776'),
    ('SU.00086/1998', '01777'),
    ('SU.00087/1998', '01778'),
    ('SU.00128/1998', '01784'),
    ('SU.00130/1998', '01786'),
    ('SU.00138/1998', '02164'),
    ('SU.00139/1998', '01789'),
    ('SU.00162/1998', '01795'),
    ('SU.00178/1998', '01791'),
    ('SU.00179/1998', '01792'),
    ('SU.00198/1998', '01797'),
    ('SU.00199/1998', '01798'),
    ('SU.00232/1998', '01800'),
    ('SU.00234/1998', '01802'),
    ('SU.00241/1998', '02166'),
    ('SU.00297/1998', '01806'),
    ('SU.00303/1998', '01812'),
    ('SU.00326/1998', '01823'),
    ('SU.00327/1998', '01824'),
    ('SU.00329/1998', '01822'),
    ('SU.00334/1998', '01825'),
    ('SU.00335/1998', '01826'),
    ('SU.00338/1998', '01816'),
    ('SU.00367/1998', '01828'),
    ('SU.00377/1998', '01832'),
    ('SU.00378/1998', '01833'),
    ('SU.00420/1998', '01836'),
    ('SU.00465/1998', '01838'),
    ('SU.00484/1998', '01843'),
    ('SU.00509/1998', '00083'),
    ('SU.00513/1998', '01857'),
    ('SU.00515/1998', '01859'),
    ('SU.00516/1998', '01849'),
    ('SU.00517/1998', '02010'),
    ('SU.00519/1998', '01845'),
    ('SU.00520/1998', '01846'),
    ('SU.00521/1998', '01847'),
    ('SU.00522/1998', '01848'),
    ('SU.00529/1998', '01856'),
    ('SU.00530/1998', '01851'),
    ('SU.00531/1998', '01852'),
    ('SU.00623/1998', '01860'),
    ('SU.00624/1998', '01861'),
    ('SU.00672/1998', '01865'),
    ('SU.00744/1998', '01875'),
    ('SU.00746/1998', '01866'),
    ('SU.00747/1998', '01867'),
    ('SU.00748/1998', '01868'),
    ('SU.00749/1998', '01869'),
    ('SU.00752/1998', '01878'),
    ('SU.00804/1998', '01881'),
    ('SU.00805/1998', '01882'),
    ('SU.00806/1998', '01883'),
    ('SU.00810/1998', '01887'),
    ('SU.00811/1998', '01888'),
    ('SU.00813/1998', '01880'),
    ('SU.00876/1998', '01894'),
    ('SU.00877/1998', '01895'),
    ('SU.00885/1998', '01896'),
    ('SU.00899/1998', '01897'),
    ('SU.00906/1998', '04977'),
    ('SU.00909/1998', '04617'),
    ('SU.00913/1998', '00104'),
    ('SU.00915/1998', '04801'),
    ('SU.00926/1998', '03791'),
    ('SU.00934/1998', '03716'),
    ('SU.00938/1998', '01859'),
    ('SU.00964/1998', '01898'),
    ('SU.00965/1998', '01899'),
    ('SU.01835/1998', '01835')
) AS v(doc_num, hak_num)
ON CONFLICT DO NOTHING;

COMMIT;
