import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RotateCcw, Upload } from 'lucide-react';
import { loanService } from '@/services/loanService';
import type { DocumentCondition, LoanTransaction } from '@/types/database';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDate, formatDateTime, isOverdue } from '@/utils/format';

interface ReturnItemDraft {
  document_id: string;
  document_number: string;
  condition: DocumentCondition;
  condition_notes: string;
  evidence_path?: string;
}

export function DocumentReturnsPage() {
  const queryClient = useQueryClient();
  const [borrowerFilter, setBorrowerFilter] = useState('');
  const [activeTrx, setActiveTrx] = useState<LoanTransaction | null>(null);
  const [drafts, setDrafts] = useState<ReturnItemDraft[]>([]);
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['loan-transactions', 'all'],
    queryFn: () => loanService.getLoanTransactions(),
  });

  const { data: returnsHistory = [] } = useQuery({
    queryKey: ['document-returns'],
    queryFn: () => loanService.getDocumentReturns(),
  });

  const activeLoans = transactions.filter((t) => t.status === 'Dipinjam');
  const borrowerOptions = Array.from(
    new Map(
      activeLoans
        .filter((t) => t.borrower)
        .map((t) => [t.borrower_id, t.borrower!.full_name])
    ).entries()
  );
  const filteredActiveLoans = borrowerFilter
    ? activeLoans.filter((t) => t.borrower_id === borrowerFilter)
    : activeLoans;

  const openReturnDialog = (trx: LoanTransaction) => {
    const itemsToReturn = (trx.items ?? [])
      .filter((i) => i.item_status === 'Dipinjam')
      .map((i) => ({
        document_id: i.document_id,
        document_number: i.document?.document_number ?? '-',
        condition: 'Baik' as DocumentCondition,
        condition_notes: '',
      }));
    setDrafts(itemsToReturn);
    setActiveTrx(trx);
  };

  const handleEvidenceUpload = async (docId: string, file: File) => {
    if (!activeTrx) return;
    setUploadingDocId(docId);
    try {
      const path = await loanService.uploadReturnEvidence(activeTrx.id, docId, file);
      setDrafts((prev) => prev.map((d) => (d.document_id === docId ? { ...d, evidence_path: path } : d)));
      toast.success('Bukti pengembalian terunggah');
    } catch (err) {
      toast.error('Gagal mengunggah bukti', {
        description: err instanceof Error ? err.message : 'Terjadi kesalahan',
      });
    } finally {
      setUploadingDocId(null);
    }
  };

  const returnMutation = useMutation({
    mutationFn: () => {
      if (!activeTrx) throw new Error('Transaksi tidak dipilih');
      return loanService.processReturn(
        activeTrx.id,
        drafts.map((d) => ({
          document_id: d.document_id,
          condition: d.condition,
          condition_notes: d.condition_notes || undefined,
          evidence_path: d.evidence_path,
        }))
      );
    },
    onSuccess: () => {
      toast.success('Pengembalian dokumen berhasil diproses!');
      setActiveTrx(null);
      queryClient.invalidateQueries({ queryKey: ['loan-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['document-returns'] });
      queryClient.invalidateQueries({ queryKey: ['documents-search'] });
    },
    onError: (err: Error) => toast.error('Gagal memproses pengembalian', { description: err.message }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengembalian Dokumen Arsip</h1>
        <p className="text-sm text-slate-500">
          Periksa kondisi fisik dokumen yang dikembalikan dan konfirmasi penerimaan arsip.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <CardTitle>Dokumen Sedang Dipinjam ({filteredActiveLoans.length})</CardTitle>
          <Select
            value={borrowerFilter}
            onChange={(e) => setBorrowerFilter(e.target.value)}
            className="h-9 w-64 text-xs"
          >
            <option value="">Semua Peminjam ({activeLoans.length})</option>
            {borrowerOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Peminjam</th>
                  <th className="px-4 py-3">Dokumen Dipinjam</th>
                  <th className="px-4 py-3">Batas Kembali</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Memuat peminjaman aktif...
                    </td>
                  </tr>
                ) : filteredActiveLoans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada peminjaman aktif saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredActiveLoans.map((trx) => {
                    const overdue = isOverdue(trx.planned_return_date, trx.status);
                    return (
                      <tr key={trx.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-brand-navy">{trx.transaction_number}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{trx.borrower?.full_name}</p>
                          <p className="text-xs text-slate-500">{trx.borrower?.unit_kerja || '-'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(trx.items ?? [])
                              .filter((i) => i.item_status === 'Dipinjam')
                              .map((i) => (
                                <Badge key={i.id} variant="secondary">
                                  {i.document?.document_number}
                                </Badge>
                              ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={overdue ? 'danger' : 'info'}>
                            {formatDate(trx.planned_return_date)} {overdue ? '(Terlambat)' : ''}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="gold" onClick={() => openReturnDialog(trx)}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Proses Pengembalian
                          </Button>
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

      <Card>
        <CardHeader>
          <CardTitle>Riwayat Pengembalian Terbaru</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu Kembali</th>
                  <th className="px-4 py-3">Transaksi</th>
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Kondisi</th>
                  <th className="px-4 py-3">Petugas Penerima</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returnsHistory.slice(0, 15).map((ret) => (
                  <tr key={ret.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDateTime(ret.returned_at)}</td>
                    <td className="px-4 py-3 font-medium text-brand-navy">
                      {ret.transaction?.transaction_number ?? '-'}
                    </td>
                    <td className="px-4 py-3 font-medium">{ret.document?.document_number}</td>
                    <td className="px-4 py-3">
                      <Badge variant={getStatusBadgeVariant(ret.condition)}>{ret.condition}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{ret.receiver?.full_name ?? '-'}</td>
                  </tr>
                ))}
                {returnsHistory.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      Belum ada riwayat pengembalian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Process Return Modal */}
      <Dialog open={Boolean(activeTrx)} onOpenChange={(o) => !o && setActiveTrx(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pemeriksaan & Pengembalian — {activeTrx?.transaction_number}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {drafts.map((item) => (
              <div key={item.document_id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-brand-navy">{item.document_number}</span>
                  <Select
                    value={item.condition}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((d) =>
                          d.document_id === item.document_id
                            ? { ...d, condition: e.target.value as DocumentCondition }
                            : d
                        )
                      )
                    }
                    className="w-44 h-9"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Rusak Ringan">Rusak Ringan</option>
                    <option value="Rusak Berat">Rusak Berat</option>
                    <option value="Tidak Lengkap">Tidak Lengkap</option>
                  </Select>
                </div>

                {item.condition !== 'Baik' && (
                  <p className="rounded bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                    Dokumen dengan kondisi bermasalah tidak akan otomatis berstatus Tersedia (masuk status Dalam Pemeriksaan).
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Catatan Kondisi</Label>
                    <Input
                      value={item.condition_notes}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d) =>
                            d.document_id === item.document_id ? { ...d, condition_notes: e.target.value } : d
                          )
                        )
                      }
                      placeholder="Catatan kondisi fisik..."
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Bukti Pengembalian (Opsional)</Label>
                    <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingDocId === item.document_id
                        ? 'Mengunggah...'
                        : item.evidence_path
                        ? 'Bukti Terunggah ✓'
                        : 'Unggah Foto Bukti'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleEvidenceUpload(item.document_id, f);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            ))}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setActiveTrx(null)}>
                Batal
              </Button>
              <Button
                variant="default"
                disabled={returnMutation.isPending}
                onClick={() => returnMutation.mutate()}
              >
                {returnMutation.isPending ? 'Memproses...' : 'Konfirmasi Pengembalian'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
