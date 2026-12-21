import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Ban } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { LoanDetailsDialog } from '@/components/loans/LoanDetailsDialog';
import { loanService } from '@/services/loanService';
import { Card, CardContent } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea, Label } from '@/components/ui/input';
import { formatDate, formatDateTime } from '@/utils/format';

export function LoanRequestsListPage() {
  const { user, role } = useAuth();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isStaff = role === 'admin' || role === 'petugas';

  const [rejectId, setRejectId] = useState<string | null>(null);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isPetugas = role === 'petugas';

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['loan-requests', isStaff ? 'all' : user?.id],
    queryFn: () => loanService.getLoanRequests(isStaff ? undefined : user?.id),
    enabled: Boolean(user?.id),
  });
  const previewRequest = requests.find((request) => request.items?.some((item) => item.id === previewItemId));
  const previewItem = previewRequest?.items?.find((item) => item.id === previewItemId);
  const pendingIds = requests.filter((r) => r.status === 'Menunggu Persetujuan').map((r) => r.id);
  const selectedPendingIds = selectedIds.filter((id) => pendingIds.includes(id));
  const allPendingSelected = pendingIds.length > 0 && pendingIds.every((id) => selectedPendingIds.includes(id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['loan-requests'] });
    queryClient.invalidateQueries({ queryKey: ['my-loan-requests'] });
    queryClient.invalidateQueries({ queryKey: ['loan-transactions'] });
    queryClient.invalidateQueries({ queryKey: ['documents-search'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-doc-stats'] });
  };

  const approveMutation = useMutation({
    mutationFn: (id: string) => loanService.approveLoanRequest(id),
    onSuccess: () => {
      toast.success('Pengajuan disetujui! Silakan proses penyerahan dokumen.');
      invalidateAll();
    },
    onError: (err: Error) => toast.error('Gagal menyetujui', { description: err.message }),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      loanService.rejectLoanRequest(id, reason),
    onSuccess: () => {
      toast.success('Pengajuan ditolak');
      setRejectId(null);
      setRejectReason('');
      invalidateAll();
    },
    onError: (err: Error) => toast.error('Gagal menolak', { description: err.message }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => loanService.cancelLoanRequest(id),
    onSuccess: () => {
      toast.success('Pengajuan dibatalkan');
      invalidateAll();
    },
    onError: (err: Error) => toast.error('Gagal membatalkan', { description: err.message }),
  });

  const bulkApproveMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      let successCount = 0;
      const errors: string[] = [];
      for (const id of ids) {
        try {
          await loanService.approveLoanRequest(id);
          successCount += 1;
        } catch (err) {
          errors.push(err instanceof Error ? err.message : 'Gagal menyetujui');
        }
      }
      return { successCount, errors };
    },
    onSuccess: ({ successCount, errors }) => {
      if (successCount > 0) {
        toast.success(`${successCount} pengajuan disetujui! Silakan proses penyerahan dokumen.`);
      }
      if (errors.length > 0) {
        toast.error(`${errors.length} pengajuan gagal disetujui`, { description: errors[0] });
      }
      setSelectedIds([]);
      invalidateAll();
    },
  });

  const bulkRejectMutation = useMutation({
    mutationFn: async ({ ids, reason }: { ids: string[]; reason: string }) => {
      let successCount = 0;
      const errors: string[] = [];
      for (const id of ids) {
        try {
          await loanService.rejectLoanRequest(id, reason);
          successCount += 1;
        } catch (err) {
          errors.push(err instanceof Error ? err.message : 'Gagal menolak');
        }
      }
      return { successCount, errors };
    },
    onSuccess: ({ successCount, errors }) => {
      if (successCount > 0) {
        toast.success(`${successCount} pengajuan ditolak`);
      }
      if (errors.length > 0) {
        toast.error(`${errors.length} pengajuan gagal ditolak`, { description: errors[0] });
      }
      setBulkRejectOpen(false);
      setRejectReason('');
      setSelectedIds([]);
      invalidateAll();
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daftar Pengajuan Peminjaman</h1>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Verifikasi ketersediaan dokumen, setujui, atau tolak pengajuan peminjaman.'
              : 'Pantau status pengajuan peminjaman dokumen Anda.'}
          </p>
        </div>

        {isPetugas && pendingIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedIds(allPendingSelected ? [] : pendingIds)}
            >
              {allPendingSelected ? 'Batal Pilih Semua' : `Pilih Semuanya (${pendingIds.length})`}
            </Button>
            {selectedPendingIds.length > 0 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  disabled={bulkApproveMutation.isPending || bulkRejectMutation.isPending}
                  onClick={() => bulkApproveMutation.mutate(selectedPendingIds)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Setujui Terpilih ({selectedPendingIds.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={bulkApproveMutation.isPending || bulkRejectMutation.isPending}
                  onClick={() => setBulkRejectOpen(true)}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Tolak Terpilih ({selectedPendingIds.length})
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  {isPetugas && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua pengajuan menunggu persetujuan"
                        checked={allPendingSelected}
                        disabled={pendingIds.length === 0}
                        onChange={() => setSelectedIds(allPendingSelected ? [] : pendingIds)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-navy focus:ring-brand-navy"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3">No. Pengajuan</th>
                  <th className="px-4 py-3">Pemohon</th>
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Tujuan & Rencana Kembali</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={isPetugas ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                      Memuat daftar pengajuan...
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td colSpan={isPetugas ? 7 : 6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada pengajuan peminjaman.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.id} className={req.id === searchParams.get('ref') ? 'bg-sky-50' : 'hover:bg-slate-50/70'}>
                      {isPetugas && (
                        <td className="px-4 py-3">
                          {req.status === 'Menunggu Persetujuan' && (
                            <input
                              type="checkbox"
                              aria-label={`Pilih pengajuan ${req.request_number}`}
                              checked={selectedPendingIds.includes(req.id)}
                              onChange={() => toggleSelectOne(req.id)}
                              className="h-4 w-4 rounded border-slate-300 text-brand-navy focus:ring-brand-navy"
                            />
                          )}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-semibold text-brand-navy">{req.request_number}</p>
                        <p className="text-xs text-slate-400">{formatDateTime(req.request_date)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{req.requester?.full_name}</p>
                        <p className="text-xs text-slate-500">{req.requester?.unit_kerja || '-'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(req.items ?? []).map((item) => (
                            <Button
                              key={item.id}
                              type="button"
                              variant="secondary"
                              size="sm"
                              aria-haspopup="dialog"
                              aria-label={`Lihat detail surat ${item.document?.document_number ?? 'arsip'}`}
                              onClick={() => setPreviewItemId(item.id)}
                            >
                              {item.document?.document_number ?? 'Lihat Surat'}
                            </Button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{req.purpose}</p>
                        <p className="text-xs text-slate-500">
                          {(req.items ?? []).some((item) => item.planned_return_date && item.planned_return_date !== req.planned_return_date)
                            ? 'Kembali paling awal: ' : 'Kembali: '}{formatDate(req.planned_return_date)}
                        </p>
                        {req.rejection_reason && (
                          <p className="mt-1 text-xs text-red-600">Alasan tolak: {req.rejection_reason}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant={getStatusBadgeVariant(req.status)}>{req.status}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isStaff && req.status === 'Menunggu Persetujuan' && (
                            <>
                              <Button
                                size="sm"
                                variant="default"
                                disabled={approveMutation.isPending}
                                onClick={() => approveMutation.mutate(req.id)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Setujui
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => setRejectId(req.id)}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Tolak
                              </Button>
                            </>
                          )}
                          {req.requester_id === user?.id && req.status === 'Menunggu Persetujuan' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={cancelMutation.isPending}
                              onClick={() => cancelMutation.mutate(req.id)}
                            >
                              <Ban className="h-3.5 w-3.5 text-red-600" />
                              Batalkan
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <LoanDetailsDialog
        details={previewItem && previewRequest ? {
          title: previewItem.document?.category?.name ?? 'Dokumen Arsip',
          number: previewItem.document?.document_number ?? '—',
          location: [previewItem.document?.desa_kelurahan, previewItem.document?.kecamatan].filter(Boolean).join(' · '),
          purpose: previewItem.purpose ?? previewRequest.purpose,
          plannedReturnDate: previewItem.planned_return_date ?? previewRequest.planned_return_date,
          additionalNotes: previewItem.purpose ? previewItem.notes : previewItem.notes ?? previewRequest.additional_notes,
        } : null}
        onClose={() => setPreviewItemId(null)}
      />

      {/* Reject Reason Modal */}
      <Dialog
        open={Boolean(rejectId) || bulkRejectOpen}
        onOpenChange={(o) => {
          if (!o) {
            setRejectId(null);
            setBulkRejectOpen(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bulkRejectOpen
                ? `Tolak ${selectedPendingIds.length} Pengajuan Terpilih`
                : 'Tolak Pengajuan Peminjaman'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Alasan Penolakan (Wajib diisi)</Label>
              <Textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Dokumen sedang dalam proses pemeliharaan fisik..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setRejectId(null);
                  setBulkRejectOpen(false);
                }}
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                disabled={!rejectReason.trim() || rejectMutation.isPending || bulkRejectMutation.isPending}
                onClick={() => {
                  if (bulkRejectOpen) {
                    bulkRejectMutation.mutate({ ids: selectedPendingIds, reason: rejectReason });
                  } else if (rejectId) {
                    rejectMutation.mutate({ id: rejectId, reason: rejectReason });
                  }
                }}
              >
                Konfirmasi Penolakan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
