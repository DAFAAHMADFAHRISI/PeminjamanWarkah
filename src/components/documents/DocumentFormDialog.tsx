import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { documentService } from '@/services/documentService';
import { wilayahService } from '@/services/wilayahService';
import type { DocumentStatus, LandDocument } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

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

interface DocumentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingDoc?: LandDocument | null;
}

/**
 * Shared modal form for creating or editing an archive land document.
 */
export function DocumentFormDialog({ open, onOpenChange, editingDoc = null }: DocumentFormDialogProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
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

  useEffect(() => {
    if (!open) return;

    if (editingDoc) {
      form.reset({
        category_id: editingDoc.category_id,
        document_number: editingDoc.document_number,
        hak_number: editingDoc.hak_number ?? '',
        bidang_number: editingDoc.bidang_number ?? '',
        kecamatan_id: editingDoc.desa?.kecamatan_id ?? '',
        desa_id: editingDoc.desa_id ?? '',
        document_year: editingDoc.document_year ?? '',
        storage_location: editingDoc.storage_location,
        status: editingDoc.status,
        notes: editingDoc.notes ?? '',
      });
      return;
    }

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
  }, [open, editingDoc, categories, form]);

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
      onOpenChange(false);
    },
    onError: (err: Error) => toast.error('Gagal menyimpan dokumen', { description: err.message }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
              <Select disabled={!selectedKecId} {...form.register('desa_id')}>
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
              {form.formState.errors.storage_location && (
                <p className="text-xs text-red-600">{form.formState.errors.storage_location.message}</p>
              )}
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
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
