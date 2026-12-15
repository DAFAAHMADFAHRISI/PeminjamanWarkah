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
  const [rejectReason, setRejectReason] = useState('');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['loan-requests', isStaff ? 'all' : user?.id],
    queryFn: () => loanService.getLoanRequests(isStaff ? undefined : user?.id),
    enabled: Boolean(user?.id),
  });
  const previewRequest = requests.find((request) => request.items?.some((item) => item.id === previewItemId));
  const previewItem = previewRequest?.items?.find((item) => item.id === previewItemId);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['loan-requests'] });
    queryClient.invalidateQueries({ queryKey: ['my-loan-requests'] });
    queryClient.invalidateQueries({ queryKey: ['loan-transactions'] });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Daftar Pengajuan Peminjaman</h1>
        <p className="text-sm text-slate-500">
          {isStaff
            ? 'Verifikasi ketersediaan dokumen, setujui, atau tolak pengajuan peminjaman.'
            : 'Pantau status pengajuan peminjaman dokumen Anda.'}
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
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
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Memuat daftar pengajuan...
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada pengajuan peminjaman.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.id} className={req.id === searchParams.get('ref') ? 'bg-sky-50' : 'hover:bg-slate-50/70'}>
                      <td className="px-4 py-3">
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
                      <td className="px-4 py-3">
                        <Badge variant={getStatusBadgeVariant(req.status)}>{req.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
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
      <Dialog open={Boolean(rejectId)} onOpenChange={(o) => !o && setRejectId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak Pengajuan Peminjaman</DialogTitle>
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
              <Button variant="outline" onClick={() => setRejectId(null)}>
                Batal
              </Button>
              <Button
                variant="destructive"
                disabled={!rejectReason.trim() || rejectMutation.isPending}
                onClick={() => rejectId && rejectMutation.mutate({ id: rejectId, reason: rejectReason })}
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
