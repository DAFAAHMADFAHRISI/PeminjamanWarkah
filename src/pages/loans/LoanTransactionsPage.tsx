import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarPlus, Download, FileText, HandHelping, Printer } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { loanService } from '@/services/loanService';
import type { LoanTransaction } from '@/types/database';
import { generateReceiptPdf } from '@/utils/receiptPdf';
import { Card, CardContent } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { formatDate, formatDateTime, isOverdue } from '@/utils/format';

export function LoanTransactionsPage() {
  const { user, profile, role } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = role === 'admin' || role === 'petugas';

  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewTrx, setPreviewTrx] = useState<LoanTransaction | null>(null);

  const [extendTrx, setExtendTrx] = useState<LoanTransaction | null>(null);
  const [newReturnDate, setNewReturnDate] = useState('');
  const [extendReason, setExtendReason] = useState('');

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['loan-transactions', isStaff ? 'all' : user?.id],
    queryFn: () => loanService.getLoanTransactions(isStaff ? undefined : user?.id),
    enabled: Boolean(user?.id),
  });

  const handoverMutation = useMutation({
    mutationFn: (transactionId: string) => loanService.handoverTransaction(transactionId),
    onSuccess: () => {
      toast.success('Dokumen berhasil diserahkan dan Tanda Terima Digital diterbitkan!');
      queryClient.invalidateQueries({ queryKey: ['loan-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['loan-requests'] });
      queryClient.invalidateQueries({ queryKey: ['documents-search'] });
    },
    onError: (err: Error) => toast.error('Gagal memproses penyerahan', { description: err.message }),
  });

  const extendMutation = useMutation({
    mutationFn: () => {
      if (!extendTrx) throw new Error('Data tidak ditemukan');
      return loanService.extendLoanReturnDate(extendTrx.id, newReturnDate, extendReason);
    },
    onSuccess: () => {
      toast.success('Waktu peminjaman berhasil diperpanjang!');
      setExtendTrx(null);
      setExtendReason('');
      queryClient.invalidateQueries({ queryKey: ['loan-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['my-loan-transactions'] });
    },
    onError: (err: Error) => toast.error('Gagal memperpanjang waktu', { description: err.message }),
  });

  const openExtendDialog = (trx: LoanTransaction) => {
    const baseDate = new Date(trx.planned_return_date);
    baseDate.setDate(baseDate.getDate() + 3);
    setNewReturnDate(baseDate.toISOString().slice(0, 10));
    setExtendReason('');
    setExtendTrx(trx);
  };

  const openReceiptPreview = async (trx: LoanTransaction) => {
    const doc = await generateReceiptPdf(trx, profile);
    const blobUrl = doc.output('bloburl').toString();
    setPreviewTrx(trx);
    setPreviewPdfUrl(blobUrl);
  };

  const downloadReceipt = async (trx: LoanTransaction) => {
    const doc = await generateReceiptPdf(trx, profile);
    doc.save(`${trx.receipt?.receipt_number ?? trx.transaction_number}.pdf`);
  };

  const printReceipt = async (trx: LoanTransaction) => {
    const doc = await generateReceiptPdf(trx, profile);
    doc.autoPrint();
    window.open(doc.output('bloburl').toString(), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Penyerahan & Peminjaman Arsip</h1>
        <p className="text-sm text-slate-500">
          Kelola penyerahan fisik dokumen yang sudah disetujui dan unduh tanda terima digital PDF.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Peminjam</th>
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Waktu Penyerahan & Kembali</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi & Tanda Terima</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Memuat transaksi...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada transaksi peminjaman.
                    </td>
                  </tr>
                ) : (
                  transactions.map((trx) => {
                    const overdue = isOverdue(trx.planned_return_date, trx.status);
                    return (
                      <tr key={trx.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-brand-navy">{trx.transaction_number}</p>
                          <p className="text-xs text-slate-400">Req: {trx.loan_request?.request_number}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{trx.borrower?.full_name}</p>
                          <p className="text-xs text-slate-500">{trx.borrower?.unit_kerja || '-'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(trx.items ?? []).map((item) => (
                              <Badge key={item.id} variant="secondary">
                                {item.document?.document_number}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p>Diserahkan: {formatDateTime(trx.handed_over_at)}</p>
                          <p>Rencana Kembali: {formatDate(trx.planned_return_date)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={overdue ? 'danger' : getStatusBadgeVariant(trx.status)}>
                            {overdue ? 'Terlambat' : trx.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5">
                          {isStaff && trx.status === 'Menunggu Penyerahan' && (
                            <Button
                              size="sm"
                              variant="gold"
                              disabled={handoverMutation.isPending}
                              onClick={() => handoverMutation.mutate(trx.id)}
                            >
                              <HandHelping className="h-3.5 w-3.5" />
                              Serahkan Dokumen
                            </Button>
                          )}
                          {trx.status === 'Dipinjam' && (trx.borrower_id === user?.id || isStaff) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openExtendDialog(trx)}
                              title="Perpanjang Waktu Peminjaman"
                            >
                              <CalendarPlus className="h-3.5 w-3.5 text-brand-navy" />
                              Perpanjang
                            </Button>
                          )}
                          {trx.receipt && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => openReceiptPreview(trx)} title="Preview Tanda Terima">
                                <FileText className="h-3.5 w-3.5" />
                                Tanda Terima
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => downloadReceipt(trx)} title="Unduh PDF">
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => printReceipt(trx)} title="Cetak PDF">
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* PDF Preview Modal */}
      <Dialog
        open={Boolean(previewPdfUrl)}
        onOpenChange={(o) => {
          if (!o) {
            setPreviewPdfUrl(null);
            setPreviewTrx(null);
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Preview Tanda Terima — {previewTrx?.receipt?.receipt_number}
            </DialogTitle>
          </DialogHeader>
          {previewPdfUrl && (
            <div className="space-y-3">
              <iframe src={previewPdfUrl} title="Preview Tanda Terima PDF" className="h-[65vh] w-full rounded-lg border border-slate-200" />
              {previewTrx && (
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => printReceipt(previewTrx)}>
                    <Printer className="h-4 w-4" />
                    Cetak
                  </Button>
                  <Button variant="default" onClick={() => downloadReceipt(previewTrx)}>
                    <Download className="h-4 w-4" />
                    Unduh PDF
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Extend Return Date Modal */}
      <Dialog open={Boolean(extendTrx)} onOpenChange={(o) => !o && setExtendTrx(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Perpanjang Waktu Peminjaman</DialogTitle>
          </DialogHeader>
          {extendTrx && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <p><strong>Nomor:</strong> {extendTrx.transaction_number}</p>
                <p><strong>Waktu Kembali Saat Ini:</strong> {formatDate(extendTrx.planned_return_date)}</p>
              </div>
              <div className="space-y-1.5">
                <Label>Waktu Pengembalian Baru</Label>
                <Input
                  type="date"
                  min={extendTrx.planned_return_date}
                  value={newReturnDate}
                  onChange={(e) => setNewReturnDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Alasan Perpanjangan (Opsional)</Label>
                <Input
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  placeholder="Contoh: Pemeriksaan berkas masih berlangsung"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setExtendTrx(null)}>
                  Batal
                </Button>
                <Button
                  variant="gold"
                  disabled={!newReturnDate || extendMutation.isPending}
                  onClick={() => extendMutation.mutate()}
                >
                  {extendMutation.isPending ? 'Menyimpan...' : 'Simpan Perpanjangan'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
