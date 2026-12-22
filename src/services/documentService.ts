import { supabase } from '@/lib/supabase';
import type {
  DocumentAttachment,
  DocumentCategory,
  DocumentStatus,
  LandDocument,
} from '@/types/database';

export interface DocumentFilter {
  search?: string;
  categoryId?: string;
  btType?: string;
  status?: DocumentStatus | '';
  excludeArchived?: boolean;
  documentYear?: string;
  storageLocation?: string;
  kecamatanId?: string;
  desaId?: string;
  desa?: string;
  kecamatan?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Splits a search query into individual terms when separated by `/` (e.g. `00349 / 00295`),
 * while preserving single document numbers that end with a 4-digit year (e.g. `.00100/2009`).
 */
function parseSearchTerms(raw: string): string[] {
  const sanitized = raw.replace(/[,()]/g, ' ').trim();
  if (!sanitized) return [];

  const spaceSlashChunks = sanitized
    .split(/\s+\/\s+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const terms: string[] = [];
  for (const chunk of spaceSlashChunks) {
    if (!chunk.includes('/')) {
      terms.push(chunk);
      continue;
    }

    const parts = chunk.split('/').map((part) => part.trim()).filter(Boolean);
    const lastPart = parts[parts.length - 1] ?? '';
    const isDocNumberWithYear = parts.length >= 2 && /^(19|20)\d{2}$/.test(lastPart);

    if (isDocNumberWithYear) {
      terms.push(chunk);
    } else {
      terms.push(...parts);
    }
  }

  return Array.from(new Set(terms));
}

export const documentService = {
  async getCategories(): Promise<DocumentCategory[]> {
    const { data, error } = await supabase
      .from('document_categories')
      .select('*')
      .order('code', { ascending: true });
    if (error) throw error;
    return (data ?? []) as DocumentCategory[];
  },

  async searchDocuments(filter: DocumentFilter = {}) {
    const page = filter.page ?? 1;
    const pageSize = filter.pageSize ?? 10;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('documents')
      .select('*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*))', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (filter.categoryId) {
      query = query.eq('category_id', filter.categoryId);
    }
    if (filter.btType) {
      query = query.ilike('document_number', `${filter.btType.trim()}.%`);
    }
    if (filter.status) {
      query = query.eq('status', filter.status);
    } else if (filter.excludeArchived) {
      query = query.neq('status', 'Arsip Nonaktif');
    }
    if (filter.documentYear) {
      const trimmedYear = filter.documentYear.trim();
      const yr = Number(trimmedYear);
      if (/^\d{4}$/.test(trimmedYear) && !Number.isNaN(yr)) {
        query = query.eq('document_year', yr);
      }
    }
    if (filter.storageLocation) {
      const rack = filter.storageLocation.trim();
      if (rack) {
        query = query.ilike('storage_location', `%${rack}%`);
      }
    }
    if (filter.desaId) {
      query = query.eq('desa_id', filter.desaId);
    } else if (filter.kecamatanId) {
      const { data: desaRows } = await supabase
        .from('desa')
        .select('id')
        .eq('kecamatan_id', filter.kecamatanId);
      const ids = (desaRows ?? []).map((d) => d.id);
      if (ids.length === 0) {
        return { data: [], count: 0 };
      }
      query = query.in('desa_id', ids);
    }
    if (filter.desa) {
      query = query.ilike('desa_kelurahan', `%${filter.desa}%`);
    }
    if (filter.kecamatan) {
      query = query.ilike('kecamatan', `%${filter.kecamatan}%`);
    }
    if (filter.search) {
      const terms = parseSearchTerms(filter.search);
      if (terms.length > 0) {
        const orClauses = terms.flatMap((q) => [
          `document_number.ilike.%${q}%`,
          `hak_number.ilike.%${q}%`,
          `bidang_number.ilike.%${q}%`,
          `desa_kelurahan.ilike.%${q}%`,
          `kecamatan.ilike.%${q}%`,
        ]);
        query = query.or(orClauses.join(','));
      }
    }

    const { data, error, count } = await query;
    if (error) throw error;
    return {
      data: (data ?? []) as LandDocument[],
      count: count ?? 0,
    };
  },

  async getAllAvailableDocuments(): Promise<LandDocument[]> {
    const { data, error } = await supabase
      .from('documents')
      .select('*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*))')
      .neq('status', 'Arsip Nonaktif')
      .order('document_number', { ascending: true })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as LandDocument[];
  },

  async getDocumentStats() {
    const categories = await this.getCategories();

    const [totalRes, availRes, borrowedRes] = await Promise.all([
      supabase.from('documents').select('*', { count: 'exact', head: true }),
      supabase.from('documents').select('*', { count: 'exact', head: true }).eq('status', 'Tersedia'),
      supabase.from('documents').select('*', { count: 'exact', head: true }).eq('status', 'Dipinjam'),
    ]);

    if (totalRes.error) throw totalRes.error;
    if (availRes.error) throw availRes.error;
    if (borrowedRes.error) throw borrowedRes.error;

    const byCategory = await Promise.all(
      categories.map(async (c) => {
        const { count, error } = await supabase
          .from('documents')
          .select('*', { count: 'exact', head: true })
          .eq('category_id', c.id);
        if (error) throw error;
        return { code: c.code, name: c.name, jumlah: count ?? 0 };
      })
    );

    return {
      total: totalRes.count ?? 0,
      available: availRes.count ?? 0,
      borrowed: borrowedRes.count ?? 0,
      byCategory,
    };
  },

  async getDocumentById(id: string): Promise<LandDocument> {
    const { data, error } = await supabase
      .from('documents')
      .select('*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*))')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data as LandDocument;
  },

  async getDocumentStatuses(ids: string[]): Promise<Partial<Record<string, DocumentStatus>>> {
    const statuses: Partial<Record<string, DocumentStatus>> = {};
    for (let offset = 0; offset < ids.length; offset += 100) {
      const { data, error } = await supabase.from('documents').select('id, status').in('id', ids.slice(offset, offset + 100));
      if (error) throw error;
      for (const row of data ?? []) statuses[row.id] = row.status as DocumentStatus;
    }
    return statuses;
  },

  async createDocument(payload: {
    category_id: string;
    desa_id: string;
    document_number: string;
    hak_number?: string | null;
    bidang_number?: string | null;
    desa_kelurahan?: string;
    kecamatan?: string;
    document_year?: number | null;
    storage_location: string;
    status: DocumentStatus;
    notes?: string | null;
    created_by: string;
  }) {
    const { data, error } = await supabase
      .from('documents')
      .insert(payload)
      .select('*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*))')
      .single();
    if (error) throw error;
    return data as LandDocument;
  },

  async updateDocument(
    id: string,
    payload: Partial<Omit<LandDocument, 'id' | 'created_at' | 'updated_at' | 'category' | 'desa'>>
  ) {
    const { data, error } = await supabase
      .from('documents')
      .update(payload)
      .eq('id', id)
      .select('*, category:document_categories(*), desa:desa(*, kecamatan:kecamatan(*))')
      .single();
    if (error) throw error;
    return data as LandDocument;
  },

  async archiveDocument(id: string) {
    return this.updateDocument(id, { status: 'Arsip Nonaktif' });
  },

  async deleteDocument(id: string) {
    const { error } = await supabase.from('documents').delete().eq('id', id);
    if (error) throw error;
  },

  async getAttachments(documentId: string): Promise<DocumentAttachment[]> {
    const { data, error } = await supabase
      .from('document_attachments')
      .select('*')
      .eq('document_id', documentId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as DocumentAttachment[];
  },

  async uploadAttachment(documentId: string, file: File, uploadedBy: string) {
    const ext = file.name.split('.').pop() || 'bin';
    const filePath = `${documentId}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('document-attachments')
      .upload(filePath, file, { upsert: false });

    if (uploadError) throw uploadError;

    const { data, error: dbError } = await supabase
      .from('document_attachments')
      .insert({
        document_id: documentId,
        file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        mime_type: file.type,
        uploaded_by: uploadedBy,
      })
      .select()
      .single();

    if (dbError) throw dbError;
    return data as DocumentAttachment;
  },

  async getAttachmentSignedUrl(filePath: string): Promise<string> {
    const { data, error } = await supabase.storage
      .from('document-attachments')
      .createSignedUrl(filePath, 300);
    if (error) throw error;
    return data.signedUrl;
  },

  async getDocumentLoanHistory(documentId: string) {
    const { data, error } = await supabase
      .from('loan_transaction_items')
      .select(`
        *,
        transaction:loan_transactions(
          *,
          borrower:profiles!loan_transactions_borrower_id_fkey(id, full_name, nip, unit_kerja)
        )
      `)
      .eq('document_id', documentId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
};
