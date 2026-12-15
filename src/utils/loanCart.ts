import { addDays, format } from 'date-fns';
import { z } from 'zod';
import type { LandDocument } from '@/types/database';

export const loanDetailsSchema = z.object({
  purpose: z.string().trim().min(3, 'Tujuan peminjaman minimal 3 karakter').max(200),
  plannedReturnDate: z.string().date('Pilih tanggal pengembalian yang valid'),
  additionalNotes: z.string().trim().max(500),
});

const cartEntrySchema = loanDetailsSchema.extend({
  documentId: z.string().uuid(),
  number: z.string(),
  title: z.string(),
  category: z.string(),
  village: z.string(),
  district: z.string(),
  rack: z.string(),
});

export type LoanDetails = z.infer<typeof loanDetailsSchema>;
export type LoanCartEntry = z.infer<typeof cartEntrySchema>;

export function loanDate(daysFromToday = 0) {
  return format(addDays(new Date(), daysFromToday), 'yyyy-MM-dd');
}

export function createLoanCartEntry(document: LandDocument, details: LoanDetails): LoanCartEntry {
  return {
    ...details,
    documentId: document.id,
    number: document.document_number,
    title: document.category?.name ?? 'Dokumen Arsip',
    category: document.category?.code ?? '',
    village: document.desa?.nama_desa ?? document.desa_kelurahan,
    district: document.desa?.kecamatan?.nama_kecamatan ?? document.kecamatan,
    rack: document.storage_location,
  };
}

export function parseLoanCart(raw: string | null): LoanCartEntry[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    const items = new Map<string, LoanCartEntry>();
    for (const item of data) {
      const parsed = cartEntrySchema.safeParse(item);
      if (parsed.success) items.set(parsed.data.documentId, parsed.data);
    }
    return [...items.values()];
  } catch {
    return [];
  }
}
