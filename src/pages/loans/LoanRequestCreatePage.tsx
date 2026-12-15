import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, Eye, FilePlus2, Lock, Search } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { documentService } from '@/services/documentService';
import { loanService } from '@/services/loanService';
import { wilayahService } from '@/services/wilayahService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import type { LandDocument } from '@/types/database';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate } from '@/utils/format';

const requestSchema = z.object({
  categoryId: z.string().optional(),
  kecamatanId: z.string().optional(),
  desaId: z.string().optional(),
  documentNumberFilter: z.string().optional(),
  documentYearFilter: z.string().optional(),
  purpose: z.string().min(3, 'Tujuan peminjaman wajib diisi'),
  plannedReturnDate: z.string().min(1, 'Waktu pengembalian wajib diisi'),
  additionalNotes: z.string().optional(),
});

type RequestFormValues = z.infer<typeof requestSchema>;

export function LoanRequestCreatePage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedDocsMap, setSelectedDocsMap] = useState<Record<string, LandDocument>>({});
  const [docPage, setDocPage] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: quota = { used: 0, max: 5 } } = useQuery({
    queryKey: ['user-quota', user?.id],
    queryFn: () => loanService.getUserQuotaStatus(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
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
  const watchKecamatanId = form.watch('kecamatanId') ?? '';
  const watchDesaId = form.watch('desaId') ?? '';
  const watchDocNum = form.watch('documentNumberFilter') ?? '';
  const watchDocYear = form.watch('documentYearFilter') ?? '';

  const { data: searchResult, isLoading } = useQuery({
    queryKey: [
      'request-documents-search',
      watchCategoryId,
      watchKecamatanId,
      watchDesaId,
      watchDocNum,
      watchDocYear,
      docPage,
    ],
    queryFn: () =>
      documentService.searchDocuments({
        categoryId: watchCategoryId || undefined,
        kecamatanId: watchKecamatanId || undefined,
        desaId: watchDesaId || undefined,
        search: watchDocNum.trim() || undefined,
        documentYear: watchDocYear.trim() || undefined,
        excludeArchived: true,
        page: docPage,
        pageSize: 20,
      }),
  });

  const allDocs = searchResult?.data ?? [];
  const totalDocsCount = searchResult?.count ?? 0;
  const totalDocPages = Math.max(1, Math.ceil(totalDocsCount / 20));

  const { data: desaOptions = [] } = useQuery({
    queryKey: ['wilayah-desa-options', watchKecamatanId],
    queryFn: () => wilayahService.getDesaList(watchKecamatanId),
    enabled: Boolean(watchKecamatanId),
  });

  useEffect(() => {
    const docId = searchParams.get('docId');
    if (docId) {
      documentService.getDocumentById(docId).then((target) => {
        if (target && target.status === 'Tersedia') {
          setSelectedIds((prev) => (prev.includes(docId) ? prev : [...prev, docId]));
          setSelectedDocsMap((prev) => ({ ...prev, [docId]: target }));
          if (target.category_id) form.setValue('categoryId', target.category_id);
          if (target.desa?.kecamatan_id) form.setValue('kecamatanId', target.desa.kecamatan_id);
          if (target.desa_id) form.setValue('desaId', target.desa_id);
        }
      }).catch(() => {});
    }
  }, [searchParams, form]);

  const submitMutation = useMutation({
    mutationFn: (values: RequestFormValues) =>
      loanService.submitLoanRequest({
        documentIds: selectedIds,
        purpose: values.purpose,
        necessity: values.purpose,
        plannedReturnDate: values.plannedReturnDate,
        additionalNotes: values.additionalNotes,
      }),
    onSuccess: () => {
      toast.success('Pengajuan peminjaman berhasil dikirim!');
      queryClient.invalidateQueries({ queryKey: ['loan-requests'] });
      queryClient.invalidateQueries({ queryKey: ['my-loan-requests'] });
      queryClient.invalidateQueries({ queryKey: ['available-documents'] });
      queryClient.invalidateQueries({ queryKey: ['user-quota'] });
      navigate('/loans/requests');
    },
    onError: (err: Error) => {
      toast.error('Gagal mengajukan peminjaman', { description: err.message });
    },
  });

  const remainingQuota = Math.max(0, quota.max - quota.used);

  const toggleDoc = (doc: LandDocument) => {
    if (doc.status !== 'Tersedia') return;
    setSelectedIds((prev) => {
      if (prev.includes(doc.id)) {
        return prev.filter((item) => item !== doc.id);
      }
      if (prev.length >= remainingQuota) {
        toast.warning(`Kuota peminjaman maksimal ${quota.max} dokumen (sisa kuota: ${remainingQuota})`);
        return prev;
      }
      setSelectedDocsMap((m) => ({ ...m, [doc.id]: doc }));
      return [...prev, doc.id];
    });
  };

  const filteredDocs = allDocs;
  const selectedDocs = selectedIds.map((id) => selectedDocsMap[id]).filter(Boolean);
  const formValues = form.watch();

  const selectedKecName = kecamatanList.find((k) => k.id === watchKecamatanId)?.nama_kecamatan;
  const selectedDesaName = desaOptions.find((d) => d.id === watchDesaId)?.nama_desa;

  const handlePreview = async () => {
    if (selectedIds.length === 0) {
      toast.error('Pilih minimal satu dokumen yang tersedia');
      return;
    }
    if (selectedIds.length > remainingQuota) {
      toast.error(`Sisa kuota peminjaman Anda hanya ${remainingQuota} dokumen`);
      return;
    }
    const valid = await form.trigger(['purpose', 'plannedReturnDate']);
    if (!valid) return;

    const today = new Date().toISOString().slice(0, 10);
    if (form.getValues('plannedReturnDate') < today) {
      form.setError('plannedReturnDate', { message: 'Waktu pengembalian tidak boleh di masa lalu' });
      return;
    }
    setPreviewOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ajukan Peminjaman Dokumen</h1>
          <p className="text-sm text-slate-500">
            Pilih dokumen yang berstatus Tersedia (filter bersifat opsional) lalu lengkapi detail pengajuan.
          </p>
        </div>
        <div className="rounded-xl border border-brand-navy/20 bg-white px-4 py-2.5 text-sm shadow-xs">
          <span className="text-slate-500">Kuota Peminjam: </span>
          <strong className={remainingQuota === 0 ? 'text-red-600' : 'text-brand-navy'}>
            {quota.used + selectedIds.length} / {quota.max} dokumen
          </strong>
        </div>
      </div>

      {/* Optional Filter Bar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">1. Filter Dokumen (Opsional)</CardTitle>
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
            <Label className="text-xs">Kecamatan (Opsional)</Label>
            <Select
              value={watchKecamatanId}
              onChange={(e) => {
                form.setValue('kecamatanId', e.target.value);
                form.setValue('desaId', '');
              }}
            >
              <option value="">Semua Kecamatan</option>
              {kecamatanList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kecamatan}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Desa / Kelurahan (Opsional)</Label>
            <Select disabled={!watchKecamatanId} {...form.register('desaId')}>
              <option value="">
                {watchKecamatanId ? 'Semua Desa' : 'Pilih kecamatan dahulu'}
              </option>
              {desaOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nama_desa} ({d.kode_desa})
                </option>
              ))}
            </Select>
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
              2. Daftar Dokumen ({selectedIds.length} dipilih)
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[420px] space-y-2 overflow-y-auto">
            {isLoading ? (
              <p className="py-6 text-center text-sm text-slate-500">Memuat daftar dokumen...</p>
            ) : filteredDocs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Tidak ada dokumen ditemukan untuk filter ini.
              </p>
            ) : (
              filteredDocs.map((doc) => {
                const isAvailable = doc.status === 'Tersedia';
                const isSelected = selectedIds.includes(doc.id);
                const desaName = doc.desa?.nama_desa ?? doc.desa_kelurahan;
                const kecName = doc.desa?.kecamatan?.nama_kecamatan ?? doc.kecamatan;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => toggleDoc(doc)}
                    className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition-all ${
                      !isAvailable
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100/80 opacity-75'
                        : isSelected
                        ? 'border-brand-navy bg-sky-50/70 ring-1 ring-brand-navy'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="default">{doc.category?.code}</Badge>
                        <span className="text-sm font-semibold text-slate-900">{doc.document_number}</span>
                        {doc.document_year && (
                          <span className="text-xs text-slate-400">({doc.document_year})</span>
                        )}
                        <Badge variant={getStatusBadgeVariant(doc.status)}>
                          {doc.status === 'Dipinjam' ? 'Sedang Dipinjam User Lain' : doc.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Desa {desaName}, Kec. {kecName} • Rak {doc.storage_location}
                      </p>
                    </div>
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        !isAvailable
                          ? 'border-slate-300 bg-slate-200 text-slate-500'
                          : isSelected
                          ? 'border-brand-navy bg-brand-navy text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {!isAvailable ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        isSelected && <Check className="h-4 w-4" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            <span>Total: {totalDocsCount} dokumen</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={docPage <= 1}
                onClick={() => setDocPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <span>
                Hal {docPage} / {totalDocPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={docPage >= totalDocPages}
                onClick={() => setDocPage((p) => Math.min(totalDocPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>

        {/* Request Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">3. Detail Peminjaman</CardTitle>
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
                <Label>Waktu Pengembalian</Label>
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
                  disabled={submitMutation.isPending || remainingQuota === 0}
                  onClick={handlePreview}
                >
                  <FilePlus2 className="h-4 w-4" />
                  Ajukan
                </Button>
              </div>
            </form>
          </CardContent>
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            <span>Total: {totalDocsCount} dokumen</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={docPage <= 1}
                onClick={() => setDocPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <span>
                Hal {docPage} / {totalDocPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={docPage >= totalDocPages}
                onClick={() => setDocPage((p) => Math.min(totalDocPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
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
                  <strong>Wilayah Filter:</strong> Desa {selectedDesaName ?? '-'}, Kec. {selectedKecName ?? '-'}
                </p>
              )}
              <p><strong>Tujuan Peminjaman:</strong> {formValues.purpose}</p>
              <p><strong>Waktu Pengembalian:</strong> {formatDate(formValues.plannedReturnDate)}</p>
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
