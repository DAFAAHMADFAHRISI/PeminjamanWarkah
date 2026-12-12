import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArchiveX, Download, Edit, FileSpreadsheet, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { documentService } from '@/services/documentService';
import { wilayahService } from '@/services/wilayahService';
import {
  downloadDocumentImportTemplate,
  parseDocumentSpreadsheet,
  type ParsedImportRow,
} from '@/utils/documentImport';
import type { DocumentStatus, LandDocument } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatBytes } from '@/utils/format';

const docSchema = z.object({
  category_id: z.string().min(1, 'Kategori wajib dipilih'),
  document_number: z.string().min(2, 'Nomor dokumen wajib diisi'),
  hak_number: z.string().optional(),
  bidang_number: z.string().optional(),
  kecamatan_id: z.string().min(1, 'Kecamatan wajib dipilih'),
  desa_id: z.string().min(1, 'Desa wajib dipilih'),
  document_year: z.coerce.number().min(1900).max(2100).optional().or(z.literal('')),
  storage_location: z.string().min(2, 'Lokasi penyimpanan wajib diisi'),
  status: z.enum(['Tersedia', 'Dipinjam', 'Dalam Pemeriksaan', 'Tidak Tersedia', 'Arsip Nonaktif']),
  notes: z.string().optional(),
});

type DocFormValues = z.infer<typeof docSchema>;

export function DocumentManagementPage() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LandDocument | null>(null);
  const [attachDoc, setAttachDoc] = useState<LandDocument | null>(null);
  const [uploading, setUploading] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ParsedImportRow[]>([]);
  const [parsingImport, setParsingImport] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
  });

  const { data: allDesaList = [] } = useQuery({
    queryKey: ['wilayah-desa-all'],
    queryFn: () => wilayahService.getDesaList(),
  });

  const { data: result, isLoading } = useQuery({
    queryKey: ['documents-manage', search],
    queryFn: () => documentService.searchDocuments({ search, pageSize: 50 }),
  });

  const { data: attachments = [], refetch: refetchAttachments } = useQuery({
    queryKey: ['doc-attachments', attachDoc?.id],
    queryFn: () => documentService.getAttachments(attachDoc!.id),
    enabled: Boolean(attachDoc?.id),
  });

  const form = useForm<DocFormValues>({
    resolver: zodResolver(docSchema),
    defaultValues: {
      status: 'Tersedia',
    },
  });

  const selectedKecId = form.watch('kecamatan_id');
  const { data: desaOptions = [] } = useQuery({
    queryKey: ['wilayah-desa-options', selectedKecId],
    queryFn: () => wilayahService.getDesaList(selectedKecId),
    enabled: Boolean(selectedKecId),
  });

  const openCreate = () => {
    setEditingDoc(null);
    form.reset({
      category_id: categories[0]?.id ?? '',
      document_number: '',
      hak_number: '',
      bidang_number: '',
      kecamatan_id: '',
      desa_id: '',
      document_year: new Date().getFullYear(),
      storage_location: '',
      status: 'Tersedia',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (doc: LandDocument) => {
    setEditingDoc(doc);
    form.reset({
      category_id: doc.category_id,
      document_number: doc.document_number,
      hak_number: doc.hak_number ?? '',
      bidang_number: doc.bidang_number ?? '',
      kecamatan_id: doc.desa?.kecamatan_id ?? '',
      desa_id: doc.desa_id ?? '',
      document_year: doc.document_year ?? '',
      storage_location: doc.storage_location,
      status: doc.status,
      notes: doc.notes ?? '',
    });
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: DocFormValues) => {
      const payload = {
        category_id: values.category_id,
        desa_id: values.desa_id,
        document_number: values.document_number.trim(),
        hak_number: values.hak_number?.trim() || null,
        bidang_number: values.bidang_number?.trim() || null,
        document_year: values.document_year ? Number(values.document_year) : null,
        storage_location: values.storage_location.trim(),
        status: values.status as DocumentStatus,
        notes: values.notes?.trim() || null,
      };
      if (editingDoc) {
        return documentService.updateDocument(editingDoc.id, payload);
      }
      return documentService.createDocument({ ...payload, created_by: user!.id });
    },
    onSuccess: () => {
      toast.success(editingDoc ? 'Dokumen diperbarui' : 'Dokumen baru ditambahkan');
      queryClient.invalidateQueries({ queryKey: ['documents-manage'] });
      queryClient.invalidateQueries({ queryKey: ['documents-search'] });
      setFormOpen(false);
    },
    onError: (err: Error) => toast.error('Gagal menyimpan dokumen', { description: err.message }),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => documentService.archiveDocument(id),
    onSuccess: () => {
      toast.success('Dokumen dinonaktifkan (Arsip Nonaktif)');
      queryClient.invalidateQueries({ queryKey: ['documents-manage'] });
    },
    onError: (err: Error) => toast.error('Gagal mengarsipkan', { description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentService.deleteDocument(id),
    onSuccess: () => {
      toast.success('Dokumen dihapus permanen');
      queryClient.invalidateQueries({ queryKey: ['documents-manage'] });
    },
    onError: (err: Error) => toast.error('Gagal menghapus dokumen', { description: err.message }),
  });

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !attachDoc || !user) return;
    setUploading(true);
    try {
      await documentService.uploadAttachment(attachDoc.id, file, user.id);
      toast.success('Lampiran berhasil diunggah');
      refetchAttachments();
    } catch (err) {
      toast.error('Gagal mengunggah lampiran', {
        description: err instanceof Error ? err.message : 'Terjadi kesalahan',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (filePath: string) => {
    try {
      const url = await documentService.getAttachmentSignedUrl(filePath);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error('Gagal membuka lampiran', {
        description: err instanceof Error ? err.message : 'Terjadi kesalahan',
      });
    }
  };

  const handleSpreadsheetPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingImport(true);
    try {
      const parsed = await parseDocumentSpreadsheet(file, categories, allDesaList);
      setImportRows(parsed);
      if (parsed.length === 0) {
        toast.warning('File tidak berisi baris data');
      }
    } catch (err) {
      toast.error('Gagal membaca file Excel/CSV', {
        description: err instanceof Error ? err.message : 'Format file tidak didukung',
      });
    } finally {
      setParsingImport(false);
      e.target.value = '';
    }
  };

  const validImportRows = importRows.filter((r) => !r.error && r.categoryId && r.desaId);

  const importMutation = useMutation({
    mutationFn: () =>
      documentService.bulkImportDocuments(
        validImportRows.map((r) => ({
          category_id: r.categoryId!,
          desa_id: r.desaId!,
          document_number: r.documentNumber,
          hak_number: r.hakNumber,
          bidang_number: r.bidangNumber,
          document_year: r.documentYear,
          storage_location: r.storageLocation,
          status: r.status,
          notes: r.notes,
          created_by: user!.id,
        }))
      ),
    onSuccess: (count) => {
      toast.success(`${count} dokumen berhasil diimpor ke database!`);
      setImportOpen(false);
      setImportRows([]);
      queryClient.invalidateQueries({ queryKey: ['documents-manage'] });
      queryClient.invalidateQueries({ queryKey: ['documents-search'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-all-docs'] });
    },
    onError: (err: Error) => {
      toast.error('Gagal mengimpor data', {
        description: err.message,
      });
    },
  });

  const docs = result?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Dokumen Arsip</h1>
          <p className="text-sm text-slate-500">Tambah, perbarui, impor Excel/CSV, kelola lampiran, dan atur ketersediaan arsip.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Import Excel / CSV
          </Button>
          <Button variant="gold" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Tambah Dokumen
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nomor dokumen, hak, atau desa..."
          className="max-w-md"
        />
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nomor Dokumen</th>
                  <th className="px-4 py-3">Wilayah</th>
                  <th className="px-4 py-3">Lokasi Rak</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Memuat dokumen...
                    </td>
                  </tr>
                ) : (
                  docs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Badge>{doc.category?.code}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{doc.document_number}</p>
                        <p className="text-xs text-slate-500">
                          {doc.hak_number ? `Hak: ${doc.hak_number}` : ''} {doc.bidang_number ? `• Bidang: ${doc.bidang_number}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {doc.desa_kelurahan}, {doc.kecamatan}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{doc.storage_location}</td>
                      <td className="px-4 py-3">
                        <Badge variant={getStatusBadgeVariant(doc.status)}>{doc.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <Button variant="outline" size="sm" onClick={() => setAttachDoc(doc)} title="Lampiran">
                          <Paperclip className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEdit(doc)} title="Edit">
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        {doc.status !== 'Arsip Nonaktif' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => archiveMutation.mutate(doc.id)}
                            title="Arsipkan"
                          >
                            <ArchiveX className="h-3.5 w-3.5 text-amber-600" />
                          </Button>
                        )}
                        {role === 'admin' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (confirm(`Hapus permanen dokumen ${doc.document_number}?`)) {
                                deleteMutation.mutate(doc.id);
                              }
                            }}
                            title="Hapus Permanen"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingDoc ? 'Edit Dokumen' : 'Tambah Dokumen Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Jenis Dokumen</Label>
                <Select {...form.register('category_id')}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Nomor Dokumen</Label>
                <Input placeholder="SU-00125/2025" {...form.register('document_number')} />
                {form.formState.errors.document_number && (
                  <p className="text-xs text-red-600">{form.formState.errors.document_number.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nomor Hak (Opsional)</Label>
                <Input placeholder="HM-00451" {...form.register('hak_number')} />
              </div>
              <div className="space-y-1">
                <Label>Nomor Bidang (Opsional)</Label>
                <Input placeholder="NIB-01023" {...form.register('bidang_number')} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Kecamatan</Label>
                <Select
                  value={selectedKecId ?? ''}
                  onChange={(e) => {
                    form.setValue('kecamatan_id', e.target.value, { shouldValidate: true });
                    form.setValue('desa_id', '', { shouldValidate: false });
                  }}
                >
                  <option value="">-- Pilih Kecamatan --</option>
                  {kecamatanList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kecamatan}
                    </option>
                  ))}
                </Select>
                {form.formState.errors.kecamatan_id && (
                  <p className="text-xs text-red-600">{form.formState.errors.kecamatan_id.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>Desa / Kelurahan</Label>
                <Select
                  disabled={!selectedKecId}
                  {...form.register('desa_id')}
                >
                  <option value="">
                    {selectedKecId ? '-- Pilih Desa --' : 'Pilih kecamatan dahulu'}
                  </option>
                  {desaOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nama_desa} ({d.kode_desa})
                    </option>
                  ))}
                </Select>
                {form.formState.errors.desa_id && (
                  <p className="text-xs text-red-600">{form.formState.errors.desa_id.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Tahun Dokumen</Label>
                <Input type="number" {...form.register('document_year')} />
              </div>
              <div className="space-y-1">
                <Label>Lokasi Rak Fisik</Label>
                <Input placeholder="Rak A-01-01" {...form.register('storage_location')} />
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <Select {...form.register('status')}>
                  <option value="Tersedia">Tersedia</option>
                  <option value="Dalam Pemeriksaan">Dalam Pemeriksaan</option>
                  <option value="Tidak Tersedia">Tidak Tersedia</option>
                  <option value="Arsip Nonaktif">Arsip Nonaktif</option>
                  <option value="Dipinjam">Dipinjam</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Keterangan</Label>
              <Textarea {...form.register('notes')} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Attachments Dialog */}
      <Dialog open={Boolean(attachDoc)} onOpenChange={(o) => !o && setAttachDoc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lampiran Digital — {attachDoc?.document_number}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-sm font-medium text-slate-600 hover:border-brand-navy hover:text-brand-navy">
              <Upload className="h-4 w-4" />
              {uploading ? 'Mengunggah...' : 'Unggah File Scan / PDF / Gambar'}
              <input type="file" className="hidden" onChange={handleUploadFile} disabled={uploading} />
            </label>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {attachments.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">Belum ada lampiran digital.</p>
              ) : (
                attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">{att.file_name}</p>
                      <p className="text-xs text-slate-400">{formatBytes(att.file_size)}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => handleDownloadAttachment(att.file_path)}>
                      <Download className="h-3.5 w-3.5" />
                      Buka
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk Import Excel / CSV Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Import Massal Dokumen dari Excel / CSV</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Unggah file Spreadsheet (.xlsx, .xls, .csv)</p>
                <p className="mt-0.5">
                  Kolom yang didukung: <code>Jenis</code>, <code>Nomor Dokumen</code>, <code>Nomor Hak</code>,{' '}
                  <code>Kode Desa</code> / <code>Desa</code>, <code>Kecamatan</code>, <code>Tahun</code>, <code>Lokasi Rak</code>.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={downloadDocumentImportTemplate}>
                <Download className="h-3.5 w-3.5" />
                Unduh Template Excel
              </Button>
            </div>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-white p-5 text-sm font-medium text-slate-600 hover:border-brand-navy hover:text-brand-navy">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              {parsingImport ? 'Membaca file...' : 'Pilih File Excel / CSV untuk Pratinjau'}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleSpreadsheetPick}
                disabled={parsingImport}
              />
            </label>

            {importRows.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span>
                    Total dibaca: <strong>{importRows.length}</strong> baris • Siap impor:{' '}
                    <strong className="text-emerald-700">{validImportRows.length}</strong> • Bermasalah:{' '}
                    <strong className="text-red-600">{importRows.length - validImportRows.length}</strong>
                  </span>
                </div>

                <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Baris</th>
                        <th className="px-3 py-2">Jenis</th>
                        <th className="px-3 py-2">Nomor Dokumen</th>
                        <th className="px-3 py-2">No. Hak</th>
                        <th className="px-3 py-2">Desa / Kecamatan</th>
                        <th className="px-3 py-2">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importRows.map((r) => (
                        <tr key={r.rowIndex} className={r.error ? 'bg-red-50/60' : ''}>
                          <td className="px-3 py-2">{r.rowIndex}</td>
                          <td className="px-3 py-2 font-semibold">{r.categoryCode}</td>
                          <td className="px-3 py-2 font-medium">{r.documentNumber || '-'}</td>
                          <td className="px-3 py-2">{r.hakNumber || '-'}</td>
                          <td className="px-3 py-2">
                            {r.desaLabel}, {r.kecamatanLabel}
                          </td>
                          <td className="px-3 py-2">
                            {r.error ? (
                              <span className="text-red-600 font-medium">{r.error}</span>
                            ) : (
                              <Badge variant="success">Valid</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setImportRows([])}>
                    Reset
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    disabled={validImportRows.length === 0 || importMutation.isPending}
                    onClick={() => importMutation.mutate()}
                  >
                    {importMutation.isPending
                      ? 'Mengimpor...'
                      : `Simpan ${validImportRows.length} Data Valid`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
