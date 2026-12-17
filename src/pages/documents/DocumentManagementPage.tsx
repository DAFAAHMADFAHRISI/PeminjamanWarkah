import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArchiveX, Download, Edit, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { documentService } from '@/services/documentService';
import { DocumentFormDialog } from '@/components/documents/DocumentFormDialog';
import type { LandDocument } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatBytes } from '@/utils/format';

export function DocumentManagementPage() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LandDocument | null>(null);
  const [attachDoc, setAttachDoc] = useState<LandDocument | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: result, isLoading } = useQuery({
    queryKey: ['documents-manage', search],
    queryFn: () => documentService.searchDocuments({ search, pageSize: 50 }),
  });

  const { data: attachments = [], refetch: refetchAttachments } = useQuery({
    queryKey: ['doc-attachments', attachDoc?.id],
    queryFn: () => documentService.getAttachments(attachDoc!.id),
    enabled: Boolean(attachDoc?.id),
  });

  const openCreate = () => {
    setEditingDoc(null);
    setFormOpen(true);
  };

  const openEdit = (doc: LandDocument) => {
    setEditingDoc(doc);
    setFormOpen(true);
  };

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

  const docs = result?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Dokumen Arsip</h1>
          <p className="text-sm text-slate-500">Tambah, perbarui, kelola lampiran, dan atur ketersediaan arsip.</p>
        </div>
        <Button variant="gold" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tambah Dokumen
        </Button>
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
      <DocumentFormDialog open={formOpen} onOpenChange={setFormOpen} editingDoc={editingDoc} />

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
    </div>
  );
}
