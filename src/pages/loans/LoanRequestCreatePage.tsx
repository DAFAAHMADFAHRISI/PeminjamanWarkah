import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, Eye, FilePlus2, Search } from 'lucide-react';
import { documentService } from '@/services/documentService';
import { loanService } from '@/services/loanService';
import { wilayahService } from '@/services/wilayahService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate } from '@/utils/format';

const requestSchema = z.object({
  categoryId: z.string().optional(),
  kecamatanId: z.string().min(1, 'Kecamatan wajib dipilih'),
  desaId: z.string().min(1, 'Desa wajib dipilih'),
  documentNumberFilter: z.string().optional(),
  documentYearFilter: z.string().optional(),
  purpose: z.string().min(3, 'Tujuan peminjaman wajib diisi'),
  necessity: z.string().min(3, 'Keperluan peminjaman wajib diisi'),
  plannedReturnDate: z.string().min(1, 'Rencana tanggal pengembalian wajib diisi'),
  additionalNotes: z.string().optional(),
});

type RequestFormValues = z.infer<typeof requestSchema>;

export function LoanRequestCreatePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
  });

  const { data: availableDocs = [], isLoading } = useQuery({
    queryKey: ['available-documents'],
    queryFn: () => documentService.getAllAvailableDocuments(),
  });

  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      categoryId: '',
      kecamatanId: '',
      desaId: '',
      documentNumberFilter: '',
      documentYearFilter: '',
      plannedReturnDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    },
  });

  const watchCategoryId = form.watch('categoryId');
  const watchKecamatanId = form.watch('kecamatanId');
  const watchDesaId = form.watch('desaId');
  const watchDocNum = form.watch('documentNumberFilter') ?? '';
  const watchDocYear = form.watch('documentYearFilter') ?? '';

  const { data: desaOptions = [] } = useQuery({
    queryKey: ['wilayah-desa-options', watchKecamatanId],
    queryFn: () => wilayahService.getDesaList(watchKecamatanId!),
    enabled: Boolean(watchKecamatanId),
  });

  useEffect(() => {
    const docId = searchParams.get('docId');
    if (docId && availableDocs.length > 0) {
      const target = availableDocs.find((d) => d.id === docId);
      if (target) {
        setSelectedIds((prev) => (prev.includes(docId) ? prev : [...prev, docId]));
        if (target.category_id) form.setValue('categoryId', target.category_id);
        if (target.desa?.kecamatan_id) form.setValue('kecamatanId', target.desa.kecamatan_id);
        if (target.desa_id) form.setValue('desaId', target.desa_id);
      }
    }
  }, [searchParams, availableDocs, form]);

  const submitMutation = useMutation({
    mutationFn: (values: RequestFormValues) =>
      loanService.submitLoanRequest({
        documentIds: selectedIds,
        purpose: values.purpose,
        necessity: values.necessity,
        plannedReturnDate: values.plannedReturnDate,
        additionalNotes: values.additionalNotes,
      }),
    onSuccess: () => {
      toast.success('Pengajuan peminjaman berhasil dikirim!');
      queryClient.invalidateQueries({ queryKey: ['loan-requests'] });
      queryClient.invalidateQueries({ queryKey: ['my-loan-requests'] });
      queryClient.invalidateQueries({ queryKey: ['available-documents'] });
      navigate('/loans/requests');
    },
    onError: (err: Error) => {
      toast.error('Gagal mengajukan peminjaman', { description: err.message });
    },
  });

  const toggleDoc = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const filteredDocs = useMemo(() => {
    return availableDocs.filter((d) => {
      if (watchCategoryId && d.category_id !== watchCategoryId) return false;
      if (watchKecamatanId) {
        const docKecId = d.desa?.kecamatan_id;
        if (docKecId && docKecId !== watchKecamatanId) return false;
        if (!docKecId) {
          const kecName = kecamatanList.find((k) => k.id === watchKecamatanId)?.nama_kecamatan;
          if (kecName && d.kecamatan?.toLowerCase() !== kecName.toLowerCase()) return false;
        }
      }
      if (watchDesaId && d.desa_id !== watchDesaId) return false;
      if (watchDocNum.trim()) {
        const q = watchDocNum.trim().toLowerCase();
        if (
          !d.document_number.toLowerCase().includes(q) &&
          !(d.hak_number ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (watchDocYear.trim()) {
        if (String(d.document_year ?? '') !== watchDocYear.trim()) return false;
      }
      return true;
    });
  }, [availableDocs, watchCategoryId, watchKecamatanId, watchDesaId, watchDocNum, watchDocYear, kecamatanList]);

  const selectedDocs = availableDocs.filter((d) => selectedIds.includes(d.id));
  const formValues = form.watch();

  const selectedKecName = kecamatanList.find((k) => k.id === watchKecamatanId)?.nama_kecamatan;
  const selectedDesaName = desaOptions.find((d) => d.id === watchDesaId)?.nama_desa;

  const handlePreview = async () => {
    if (selectedIds.length === 0) {
      toast.error('Pilih minimal satu dokumen yang tersedia');
      return;
    }
    const valid = await form.trigger(['purpose', 'necessity', 'plannedReturnDate', 'kecamatanId', 'desaId']);
    if (!valid) return;

    const today = new Date().toISOString().slice(0, 10);
    if (form.getValues('plannedReturnDate') < today) {
      form.setError('plannedReturnDate', { message: 'Tanggal pengembalian tidak boleh di masa lalu' });
      return;
    }
    setPreviewOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Ajukan Peminjaman Dokumen</h1>
        <p className="text-sm text-slate-500">
          Pilih jenis dokumen, kecamatan, dan desa untuk menyaring arsip tersedia, lalu lengkapi formulir pengajuan.
        </p>
      </div>

      {/* Cascading Filter Bar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">1. Filter Dokumen Berdasarkan Jenis & Wilayah</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs">Jenis Dokumen (SU/BT/GU/PBT)</Label>
            <Select {...form.register('categoryId')}>
              <option value="">Semua Jenis</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Kecamatan</Label>
            <Select
              value={watchKecamatanId}
              onChange={(e) => {
                form.setValue('kecamatanId', e.target.value, { shouldValidate: true });
                form.setValue('desaId', '', { shouldValidate: false });
              }}
            >
              <option value="">-- Pilih Kecamatan --</option>
              {kecamatanList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kecamatan}
                </option>
              ))}
            </Select>
            {form.formState.errors.kecamatanId && (
              <p className="text-xs text-red-600">{form.formState.errors.kecamatanId.message}</p>
            )}
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Desa / Kelurahan</Label>
            <Select disabled={!watchKecamatanId} {...form.register('desaId')}>
              <option value="">
                {watchKecamatanId ? '-- Pilih Desa --' : 'Pilih kecamatan dahulu'}
              </option>
              {desaOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nama_desa} ({d.kode_desa})
                </option>
              ))}
            </Select>
            {form.formState.errors.desaId && (
              <p className="text-xs text-red-600">{form.formState.errors.desaId.message}</p>
            )}
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Nomor Dokumen</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="No. SU / BT / GU..."
                className="pl-8"
                {...form.register('documentNumberFilter')}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Tahun Dokumen</Label>
            <Input
              type="number"
              placeholder="Contoh: 2021"
              {...form.register('documentYearFilter')}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Document Picker */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">
              2. Pilih Dokumen Tersedia ({selectedIds.length} dipilih)
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[420px] space-y-2 overflow-y-auto">
            {isLoading ? (
              <p className="py-6 text-center text-sm text-slate-500">Memuat dokumen tersedia...</p>
            ) : filteredDocs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Tidak ada dokumen tersedia untuk filter wilayah/nomor ini.
              </p>
            ) : (
              filteredDocs.map((doc) => {
                const isSelected = selectedIds.includes(doc.id);
                const desaName = doc.desa?.nama_desa ?? doc.desa_kelurahan;
                const kecName = doc.desa?.kecamatan?.nama_kecamatan ?? doc.kecamatan;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleDoc(doc.id)}
                    className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-brand-navy bg-sky-50/70 ring-1 ring-brand-navy'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="default">{doc.category?.code}</Badge>
                        <span className="font-semibold text-slate-900 text-sm">{doc.document_number}</span>
                        {doc.document_year && (
                          <span className="text-xs text-slate-400">({doc.document_year})</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Desa {desaName}, Kec. {kecName} • Rak {doc.storage_location}
                      </p>
                    </div>
                    <div
                      className={`flex h-6 w-6 items-center justify-center rounded-md border ${
                        isSelected
                          ? 'border-brand-navy bg-brand-navy text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="h-4 w-4" />}
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Request Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">3. Detail Keperluan Peminjaman</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4">
              <div className="space-y-1.5">
                <Label>Tujuan Peminjaman</Label>
                <Input placeholder="Contoh: Verifikasi batas bidang tanah" {...form.register('purpose')} />
                {form.formState.errors.purpose && (
                  <p className="text-xs text-red-600">{form.formState.errors.purpose.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Keperluan / Dasar Kegiatan</Label>
                <Input placeholder="Contoh: Pelayanan Roya / Pemecahan Sertipikat" {...form.register('necessity')} />
                {form.formState.errors.necessity && (
                  <p className="text-xs text-red-600">{form.formState.errors.necessity.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Rencana Tanggal Pengembalian</Label>
                <Input type="date" {...form.register('plannedReturnDate')} />
                {form.formState.errors.plannedReturnDate && (
                  <p className="text-xs text-red-600">{form.formState.errors.plannedReturnDate.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Catatan Tambahan (Opsional)</Label>
                <Textarea placeholder="Catatan untuk petugas arsip..." {...form.register('additionalNotes')} />
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={handlePreview}>
                  <Eye className="h-4 w-4" />
                  Preview
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  className="flex-1"
                  disabled={submitMutation.isPending}
                  onClick={handlePreview}
                >
                  <FilePlus2 className="h-4 w-4" />
                  Ajukan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Konfirmasi Pengajuan Peminjaman</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              {(selectedKecName || selectedDesaName) && (
                <p>
                  <strong>Wilayah:</strong> Desa {selectedDesaName ?? '-'}, Kec. {selectedKecName ?? '-'}
                </p>
              )}
              <p><strong>Tujuan:</strong> {formValues.purpose}</p>
              <p><strong>Keperluan:</strong> {formValues.necessity}</p>
              <p><strong>Rencana Kembali:</strong> {formatDate(formValues.plannedReturnDate)}</p>
              {formValues.additionalNotes && <p><strong>Catatan:</strong> {formValues.additionalNotes}</p>}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Dokumen yang Diajukan ({selectedDocs.length})
              </p>
              <ul className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                {selectedDocs.map((d) => (
                  <li key={d.id} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-brand-navy">{d.document_number}</span>
                    <span className="text-slate-500">
                      {d.desa?.nama_desa ?? d.desa_kelurahan}, {d.desa?.kecamatan?.nama_kecamatan ?? d.kecamatan}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPreviewOpen(false)}>
                Kembali
              </Button>
              <Button
                variant="default"
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate(form.getValues())}
              >
                {submitMutation.isPending ? 'Mengirim...' : 'Kirim Pengajuan'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
