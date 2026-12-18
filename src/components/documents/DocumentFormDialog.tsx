import { useId, type ReactElement, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { documentService } from '@/services/documentService';
import { wilayahService } from '@/services/wilayahService';
import type { DocumentCategory, Kecamatan, LandDocument } from '@/types/database';

const statuses = ['Tersedia', 'Dalam Pemeriksaan', 'Tidak Tersedia', 'Arsip Nonaktif', 'Dipinjam'] as const;

const docSchema = z.object({
  category_id: z.string().min(1, 'Jenis dokumen wajib dipilih'),
  document_number: z.string().trim().min(2, 'Nomor dokumen wajib diisi (minimal 2 karakter)'),
  hak_number: z.string().optional(),
  bidang_number: z.string().optional(),
  kecamatan_id: z.string().min(1, 'Kecamatan wajib dipilih'),
  desa_id: z.string().min(1, 'Desa / kelurahan wajib dipilih'),
  document_year: z.literal('').or(z.coerce.number().int().min(1900).max(2100)),
  storage_location: z.string().trim().min(2, 'Lokasi rak wajib diisi (minimal 2 karakter)'),
  status: z.enum(statuses),
  notes: z.string().optional(),
});

type DocFormValues = z.infer<typeof docSchema>;

interface DocumentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingDoc?: LandDocument | null;
  trigger?: ReactElement;
  onSaved?: () => void;
}

export function DocumentFormDialog({ open, onOpenChange, editingDoc, trigger, onSaved }: DocumentFormDialogProps) {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const { data: categories, isError: categoriesError } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
    enabled: open,
  });
  const { data: kecamatanList, isError: kecamatanError } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
    enabled: open,
  });

  const saveMutation = useMutation({
    mutationFn: async (values: DocFormValues) => {
      if (!user || (role !== 'admin' && role !== 'petugas')) {
        throw new Error('Anda tidak memiliki akses untuk menyimpan dokumen.');
      }
      const payload = {
        category_id: values.category_id,
        desa_id: values.desa_id,
        document_number: values.document_number,
        hak_number: values.hak_number?.trim() || null,
        bidang_number: values.bidang_number?.trim() || null,
        document_year: values.document_year === '' ? null : values.document_year,
        storage_location: values.storage_location,
        status: values.status,
        notes: values.notes?.trim() || null,
      };
      return editingDoc
        ? documentService.updateDocument(editingDoc.id, payload)
        : documentService.createDocument({ ...payload, created_by: user.id });
    },
    onSuccess: () => {
      toast.success(editingDoc ? 'Dokumen diperbarui' : 'Dokumen baru ditambahkan');
      queryClient.invalidateQueries({ queryKey: ['documents-manage'] });
      queryClient.invalidateQueries({ queryKey: ['documents-search'] });
      onSaved?.();
      onOpenChange(false);
    },
    onError: (err: Error) => toast.error('Gagal menyimpan dokumen', { description: err.message }),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !saveMutation.isPending && onOpenChange(next)}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-xl" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editingDoc ? 'Edit Dokumen' : 'Tambah Dokumen Baru'}</DialogTitle>
        </DialogHeader>
        {categories && kecamatanList ? (
          <DocumentForm
            categories={categories}
            kecamatanList={kecamatanList}
            editingDoc={editingDoc}
            saving={saveMutation.isPending}
            onSave={saveMutation.mutate}
            onCancel={() => onOpenChange(false)}
          />
        ) : categoriesError || kecamatanError ? (
          <p role="alert" className="text-sm text-red-600">Gagal memuat jenis dokumen atau kecamatan. Tutup dan buka kembali formulir untuk mencoba lagi.</p>
        ) : (
          <p role="status" className="text-sm text-slate-500">Memuat formulir...</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface DocumentFormProps {
  categories: DocumentCategory[];
  kecamatanList: Kecamatan[];
  editingDoc?: LandDocument | null;
  saving: boolean;
  onSave: (values: DocFormValues) => void;
  onCancel: () => void;
}

function DocumentForm({ categories, kecamatanList, editingDoc, saving, onSave, onCancel }: DocumentFormProps) {
  const id = useId();
  const form = useForm<DocFormValues>({
    resolver: zodResolver(docSchema),
    defaultValues: {
      category_id: editingDoc?.category_id ?? categories[0]?.id ?? '',
      document_number: editingDoc?.document_number ?? '',
      hak_number: editingDoc?.hak_number ?? '',
      bidang_number: editingDoc?.bidang_number ?? '',
      kecamatan_id: editingDoc?.desa?.kecamatan_id ?? '',
      desa_id: editingDoc?.desa_id ?? '',
      document_year: editingDoc ? editingDoc.document_year ?? '' : new Date().getFullYear(),
      storage_location: editingDoc?.storage_location ?? '',
      status: editingDoc?.status ?? 'Tersedia',
      notes: editingDoc?.notes ?? '',
    },
  });
  const selectedKecId = form.watch('kecamatan_id');
  const { data: desaOptions = [], isPending: desaPending, isError: desaError } = useQuery({
    queryKey: ['wilayah-desa-options', selectedKecId],
    queryFn: () => wilayahService.getDesaList(selectedKecId),
    enabled: Boolean(selectedKecId),
  });

  const { errors } = form.formState;
  const field = (name: keyof DocFormValues) => ({ id: `${id}-${name}`, 'aria-invalid': Boolean(errors[name]) });

  return (
    <form onSubmit={form.handleSubmit(onSave)} noValidate>
      <fieldset disabled={saving} className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id={field('category_id').id} label="Jenis Dokumen" error={errors.category_id?.message}>
            <Select {...field('category_id')} {...form.register('category_id')}>
              {categories.length === 0 && <option value="">Jenis dokumen belum tersedia</option>}
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.code} — {category.name}</option>
              ))}
            </Select>
          </FormField>
          <FormField id={field('document_number').id} label="Nomor Dokumen" error={errors.document_number?.message}>
            <Input placeholder="SU-00125/2025" {...field('document_number')} {...form.register('document_number')} />
          </FormField>

          <FormField id={field('hak_number').id} label="Nomor Hak (Opsional)">
            <Input placeholder="HM-00451" {...field('hak_number')} {...form.register('hak_number')} />
          </FormField>
          <FormField id={field('bidang_number').id} label="Nomor Bidang (Opsional)">
            <Input placeholder="NIB-01023" {...field('bidang_number')} {...form.register('bidang_number')} />
          </FormField>

          <FormField id={field('kecamatan_id').id} label="Kecamatan" error={errors.kecamatan_id?.message}>
            <Select {...field('kecamatan_id')} {...form.register('kecamatan_id', {
              onChange: () => form.setValue('desa_id', ''),
            })}>
              <option value="">-- Pilih Kecamatan --</option>
              {kecamatanList.map((kecamatan) => (
                <option key={kecamatan.id} value={kecamatan.id}>{kecamatan.nama_kecamatan}</option>
              ))}
            </Select>
          </FormField>
          <FormField id={field('desa_id').id} label="Desa / Kelurahan" error={errors.desa_id?.message}>
            <Controller name="desa_id" control={form.control} render={({ field: desaField }) => (
              <Select {...field('desa_id')} {...desaField} disabled={!selectedKecId || desaPending || desaError}>
                <option value="">
                  {!selectedKecId ? 'Pilih kecamatan dahulu'
                    : desaPending ? 'Memuat desa...'
                    : desaError ? 'Gagal memuat desa'
                    : '-- Pilih Desa --'}
                </option>
                {desaOptions.map((desa) => (
                  <option key={desa.id} value={desa.id}>{desa.nama_desa} ({desa.kode_desa})</option>
                ))}
              </Select>
            )} />
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField id={field('document_year').id} label="Tahun Dokumen" error={errors.document_year && 'Masukkan tahun antara 1900 dan 2100.'}>
            <Input type="number" min={1900} max={2100} {...field('document_year')} {...form.register('document_year')} />
          </FormField>
          <FormField id={field('storage_location').id} label="Lokasi Rak Fisik" error={errors.storage_location?.message}>
            <Input placeholder="Rak A-01-01" {...field('storage_location')} {...form.register('storage_location')} />
          </FormField>
          <FormField id={field('status').id} label="Status">
            <Select {...field('status')} {...form.register('status')}>
              {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </Select>
          </FormField>
        </div>

        <FormField id={field('notes').id} label="Keterangan">
          <Textarea {...field('notes')} {...form.register('notes')} />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>Batal</Button>
          <Button type="submit" disabled={saving || (Boolean(selectedKecId) && (desaPending || desaError))}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function FormField({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
