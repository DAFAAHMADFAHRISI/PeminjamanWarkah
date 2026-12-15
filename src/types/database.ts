export type UserRole = 'admin' | 'petugas' | 'pegawai';

export type DocumentCategoryCode = 'SU' | 'BT' | 'GU' | 'PBT';

export type DocumentStatus =
  | 'Tersedia'
  | 'Dipinjam'
  | 'Dalam Pemeriksaan'
  | 'Tidak Tersedia'
  | 'Arsip Nonaktif';

export type LoanRequestStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Ditolak'
  | 'Menunggu Penyerahan'
  | 'Dipinjam'
  | 'Selesai'
  | 'Dibatalkan';

export type LoanTransactionStatus =
  | 'Menunggu Penyerahan'
  | 'Dipinjam'
  | 'Selesai'
  | 'Dibatalkan';

export type LoanTransactionItemStatus =
  | 'Menunggu Penyerahan'
  | 'Dipinjam'
  | 'Dikembalikan'
  | 'Bermasalah';

export type DocumentCondition =
  | 'Baik'
  | 'Rusak Ringan'
  | 'Rusak Berat'
  | 'Tidak Lengkap';

export interface Profile {
  id: string;
  full_name: string;
  nip: string | null;
  email: string;
  role: UserRole;
  unit_kerja: string | null;
  phone: string | null;
  avatar_path: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentCategory {
  id: string;
  code: DocumentCategoryCode;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Kecamatan {
  id: string;
  kode_kecamatan: string;
  nama_kecamatan: string;
  needs_verification: boolean;
  verification_note: string | null;
  created_at: string;
  updated_at: string;
  desa?: Array<{ count: number }>;
}

export interface Desa {
  id: string;
  kode_desa: string;
  nama_desa: string;
  kecamatan_id: string;
  needs_verification: boolean;
  verification_note: string | null;
  created_at: string;
  updated_at: string;
  kecamatan?: Kecamatan;
}

export interface LandDocument {
  id: string;
  category_id: string;
  desa_id: string | null;
  document_number: string;
  hak_number: string | null;
  bidang_number: string | null;
  desa_kelurahan: string;
  kecamatan: string;
  document_year: number | null;
  storage_location: string;
  status: DocumentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  category?: DocumentCategory;
  desa?: Desa;
}

export interface DocumentAttachment {
  id: string;
  document_id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface LoanRequestItem {
  id: string;
  loan_request_id: string;
  document_id: string;
  purpose: string | null;
  planned_return_date: string | null;
  notes: string | null;
  created_at: string;
  document?: LandDocument;
}

export interface LoanRequest {
  id: string;
  request_number: string;
  requester_id: string;
  purpose: string;
  necessity: string;
  request_date: string;
  planned_return_date: string;
  additional_notes: string | null;
  status: LoanRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  requester?: Profile;
  reviewer?: Profile;
  items?: LoanRequestItem[];
}

export interface LoanTransactionItem {
  id: string;
  loan_transaction_id: string;
  document_id: string;
  item_status: LoanTransactionItemStatus;
  created_at: string;
  document?: LandDocument;
}

export interface LoanTransaction {
  id: string;
  transaction_number: string;
  loan_request_id: string;
  borrower_id: string;
  approved_by: string;
  handed_over_by: string | null;
  approved_at: string;
  handed_over_at: string | null;
  planned_return_date: string;
  actual_return_date: string | null;
  status: LoanTransactionStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  borrower?: Profile;
  approver?: Profile;
  handover_officer?: Profile;
  loan_request?: LoanRequest;
  items?: LoanTransactionItem[];
  receipt?: Receipt | null;
}

export interface DocumentReturn {
  id: string;
  loan_transaction_id: string;
  document_id: string;
  received_by: string;
  returned_at: string;
  condition: DocumentCondition;
  condition_notes: string | null;
  evidence_path: string | null;
  created_at: string;
  document?: LandDocument;
  receiver?: Profile;
  transaction?: LoanTransaction;
}

export interface Receipt {
  id: string;
  receipt_number: string;
  loan_transaction_id: string;
  issued_by: string;
  issued_at: string;
  verification_token: string;
  pdf_path: string | null;
  created_at: string;
}

export interface VerifiedReceipt {
  receipt_number: string;
  issued_at: string;
  transaction_number: string;
  transaction_status: LoanTransactionStatus;
  handed_over_at: string | null;
  planned_return_date: string;
  borrower_name: string;
  borrower_unit: string | null;
  officer_name: string;
  documents: Array<{
    document_number: string;
    category_code: string;
    category_name: string;
    desa_kelurahan: string;
    kecamatan: string;
  }> | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  reference_type: string | null;
  reference_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  actor?: Profile;
}

export interface AppSetting {
  key: string;
  value: unknown;
  description: string | null;
  updated_at: string;
}
