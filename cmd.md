# SIPAP — Panduan Proyek, Skill, Direktori & Aturan Perubahan UI

Dokumen ini merupakan panduan resmi untuk memahami struktur direktori, cara menjalankan aplikasi, setup Supabase & Netlify, serta **panduan prompt aman** apabila ingin mengubah tampilan UI tanpa merusak logika bisnis, autentikasi, atau database.

---

## 1. Ringkasan Teknologi

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Radix UI / Shadcn-style Components, Lucide React, Framer Motion
- **Routing & State**: React Router DOM v6, TanStack Query v5, React Hook Form + Zod
- **Backend & Database**: Supabase (PostgreSQL, Row Level Security / RLS, Authentication, Private Storage, Realtime, Edge Functions)
- **Ekspor & PDF**: `jsPDF`, `jspdf-autotable`, `qrcode` (Tanda Terima Digital + QR Verifikasi), `xlsx` (Laporan Excel), `recharts` (Grafik Dashboard)
- **Deployment**: Netlify (`npm run build` → `dist/`)

---

## 2. Struktur Direktori Proyek

```text
Peminjaman/
├── public/
│   └── _redirects                  # SPA fallback routing untuk Netlify
├── pdf data/                       # Sumber PDF data wilayah & dokumen Kab. Sampang
├── supabase/
│   ├── config.toml                 # Konfigurasi lokal Supabase CLI
│   ├── create_users.sql            # Script SQL pembuatan akun Admin, Petugas, Pegawai
│   ├── functions/
│   │   ├── loan-operations/        # Edge Function operasi peminjaman server-side
│   │   └── wilayah/                # Edge Function REST API kecamatan & desa
│   └── migrations/
│       ├── 20261211000001_initial_schema.sql          # 13 tabel inti + index + Realtime
│       ├── 20261211000002_rls_and_storage.sql         # RLS + 4 private storage buckets
│       ├── 20261211000003_functions_and_rpcs.sql      # Trigger profil + RPC transaksi atomik
│       ├── 20261212000001_master_wilayah.sql          # Tabel kecamatan, desa & relasi dokumen
│       ├── 20261212000002_seed_wilayah_sampang.sql    # Seed 14 Kecamatan & 186 Desa Sampang
│       ├── 20261212000003_fix_profile_role_trigger.sql# Izinkan edit role dari Dashboard SQL
│       ├── 20261212000004_seed_documents_from_pdf.sql # Seed kategori, settings & dokumen PDF
│       └── 20261212000005_grant_api_permissions.sql   # GRANT Data API untuk role authenticated
├── src/
│   ├── components/
│   │   ├── dashboard/              # StatCard & komponen statistik
│   │   ├── layout/                 # AppLayout (Sidebar + Topbar + Outlet)
│   │   ├── notifications/          # NotificationBell (Realtime)
│   │   └── ui/                     # Komponen dasar (Button, Card, Input, Badge, Dialog, Select)
│   ├── hooks/
│   │   ├── useAuth.tsx             # Context autentikasi, session & profil role
│   │   └── useNotifications.ts     # Hook Supabase Realtime notifikasi
│   ├── lib/
│   │   └── supabase.ts             # Inisialisasi Supabase Client + normalisasi URL
│   ├── pages/
│   │   ├── admin/                  # AdminDashboard, UserManagement, WilayahManagement, Reports, Logs, Settings
│   │   ├── auth/                   # LoginPage (Masuk & Daftar Pegawai)
│   │   ├── documents/              # DocumentSearchPage & DocumentManagementPage
│   │   ├── employee/               # EmployeeDashboard
│   │   ├── loans/                  # LoanRequestCreate, LoanRequestsList, LoanTransactions, DocumentReturns
│   │   ├── officer/                # OfficerDashboard
│   │   └── shared/                 # DashboardPage, ProfilePage, VerifyReceiptPage
│   ├── routes/
│   │   └── ProtectedRoute.tsx      # Guard autentikasi & otorisasi role
│   ├── services/                   # Layer komunikasi ke Supabase (RPC, Query, Storage)
│   │   ├── adminService.ts
│   │   ├── documentService.ts
│   │   ├── loanService.ts
│   │   ├── notificationService.ts
│   │   └── wilayahService.ts
│   ├── types/
│   │   └── database.ts             # Definisi tipe TypeScript seluruh tabel
│   ├── utils/
│   │   ├── format.ts               # Helper format tanggal, ukuran file, status terlambat
│   │   ├── receiptPdf.ts           # Generator PDF Tanda Terima + QR Code
│   │   └── reportExport.ts         # Ekspor laporan ke PDF & Excel
│   ├── App.tsx                     # Konfigurasi Router & QueryClient
│   ├── index.css                   # CSS Variables warna resmi (#003C77 & #FFC217)
│   └── main.tsx                    # Entry point React
├── .env.example                    # Template environment variables
├── netlify.toml                    # Konfigurasi build & redirect Netlify
├── package.json                    # Daftar dependensi & npm scripts
├── tailwind.config.js              # Konfigurasi tema Tailwind (brand.navy, brand.gold)
└── cmd.md                          # Panduan & Skill Proyek (file ini)
```

---

## 3. Cara Menjalankan & Deploy

### A. Menjalankan di Lokal
1. Install dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env` lalu isi kredensial Supabase (dari **Project Settings → API**):
   ```env
   VITE_SUPABASE_URL=https://PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
3. Jalankan server development:
   ```bash
   npm run dev
   ```
4. Untuk verifikasi TypeScript & build produksi:
   ```bash
   npm run build
   ```

### B. Setup Database di Supabase (Urutan Wajib)
Jalankan file di `supabase/migrations/` secara berurutan di **Supabase → SQL Editor**:
1. `20261211000001_initial_schema.sql`
2. `20261211000002_rls_and_storage.sql`
3. `20261211000003_functions_and_rpcs.sql`
4. `20261212000001_master_wilayah.sql`
5. `20261212000002_seed_wilayah_sampang.sql`
6. `20261212000004_seed_documents_from_pdf.sql`
7. `20261212000005_grant_api_permissions.sql`
8. `20261215000001_extend_and_quota.sql` (kuota dan perpanjangan peminjaman)
9. `20261215000002_loan_cart_item_details.sql` (wajib agar tombol **Kirim Pengajuan** dari keranjang berfungsi)
10. *(Opsional untuk akun cepat)* `supabase/create_users.sql`

Untuk database yang sudah digunakan, terapkan hanya migrasi baru yang belum terpasang. Setelah migrasi keranjang terpasang, keranjang disimpan per akun di browser; saat pengajuan dikirim, detail setiap surat disimpan di Supabase dalam satu pengajuan. Jika tanggal pengembalian berbeda, ringkasan transaksi memakai tanggal paling awal.

### C. Deploy ke Netlify
- **Branch**: `main`
- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **Environment variables di Netlify**: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`
- **Alamat QR tanda terima**: opsional isi `VITE_PUBLIC_APP_ORIGIN` dengan URL aplikasi yang bisa dibuka dari HP, misalnya URL Netlify. Jika kosong, QR memakai alamat halaman saat PDF dibuat. QR yang dicetak dari `localhost`/`127.0.0.1` perlu dibuat ulang dari alamat yang bisa dijangkau HP.

---

## 4. KHUSUS: Panduan Prompt Mengubah Tampilan (Tanpa Mengubah Fungsi Utama)

Jika Anda ingin meminta AI mengubah tampilan (warna, layout, tipografi, animasi, gaya kartu, atau posisi elemen) **tanpa merusak fitur yang sudah berjalan**, ikuti aturan berikut:

### A. File yang BOLEH Diubah (Layer Tampilan / UI)
- `tailwind.config.js` & `src/index.css` (palet warna, font, radius, shadow)
- `src/components/ui/*` (gaya tombol, card, input, badge, dialog, select)
- `src/components/layout/AppLayout.tsx` (tampilan sidebar, navbar, spacing)
- `src/components/dashboard/StatCard.tsx` (gaya kartu statistik)
- Bagian JSX/Tailwind di dalam `src/pages/**/*` (hanya class CSS, susunan visual, dan ikon)

### B. File & Logika yang DILARANG Diubah saat Redesign UI
- `src/lib/supabase.ts` & `src/hooks/useAuth.tsx` (autentikasi & profil)
- `src/hooks/useNotifications.ts` (langganan Supabase Realtime)
- `src/routes/ProtectedRoute.tsx` & struktur `<Route>` di `src/App.tsx`
- Seluruh file di `src/services/*` dan `src/types/database.ts`
- Seluruh file di `supabase/*` (migrasi SQL, RLS, RPC, Edge Functions)
- `src/utils/receiptPdf.ts` & `src/utils/reportExport.ts`
- Nama field `register(...)`, `onClick`, `mutation.mutate(...)`, dan validasi Zod di setiap form

### C. Template Prompt Siap Pakai untuk Mengubah Tampilan

Salin dan sesuaikan bagian `[DESKRIPSI TAMPILAN BARU]` di bawah ini setiap kali Anda ingin meminta perubahan desain:

```text
Tolong ubah tampilan UI aplikasi SIPAP menjadi: [DESKRIPSI TAMPILAN BARU, misal: lebih minimalis dengan gaya glassmorphism / ubah layout kartu dashboard / ubah tema warna].

ATURAN KETAT (WAJIB DIPATUHI):
1. JANGAN mengubah fungsi utama, alur bisnis, validasi Zod, nama field form, query TanStack, atau panggilan service/RPC Supabase.
2. JANGAN mengubah isi folder `supabase/`, `src/services/`, `src/hooks/`, `src/routes/`, `src/types/`, dan `src/lib/`.
3. Pertahankan seluruh tombol aksi, fitur role (Admin, Petugas, Pegawai), dropdown bertingkat Kecamatan → Desa, PDF Tanda Terima, dan ekspor Laporan agar tetap berfungsi 100%.
4. Perubahan hanya boleh dilakukan pada styling Tailwind CSS, `src/index.css`, `tailwind.config.js`, `src/components/ui/`, `src/components/layout/AppLayout.tsx`, dan markup visual JSX.
5. Setelah selesai, jalankan `npm run build` untuk memastikan tidak ada error TypeScript maupun Vite, lalu commit dan push ke branch `main`.
```
