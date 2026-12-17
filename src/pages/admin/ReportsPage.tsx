import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { loanService } from '@/services/loanService';
import { documentService } from '@/services/documentService';
import { exportTransactionsToExcel, exportTransactionsToPdf } from '@/utils/reportExport';
import { formatDate, formatDateTime, isOverdue } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';

export function ReportsPage() {
  const { role } = useAuth();
  const isAdmin = role === 'admin';
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [borrowerSearch, setBorrowerSearch] = useState('');

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['loan-transactions', 'all'],
    queryFn: () => loanService.getLoanTransactions(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => documentService.getCategories(),
  });

  const filtered = useMemo(() => {
    return transactions.filter((trx) => {
      const createdDate = trx.created_at.slice(0, 10);
      if (startDate && createdDate < startDate) return false;
      if (endDate && createdDate > endDate) return false;
      if (statusFilter && trx.status !== statusFilter) return false;
      if (
        borrowerSearch &&
        !(trx.borrower?.full_name ?? '').toLowerCase().includes(borrowerSearch.toLowerCase())
      ) {
        return false;
      }
      if (
        categoryCode &&
        !(trx.items ?? []).some((i) => i.document?.category?.code === categoryCode)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, startDate, endDate, categoryCode, statusFilter, borrowerSearch]);

  const totalCompleted = filtered.filter((t) => t.status === 'Selesai').length;
  const totalOverdue = filtered.filter((t) => isOverdue(t.planned_return_date, t.status)).length;

  // Most borrowed document & top borrower
  const { topDoc, topBorrower } = useMemo(() => {
    const docCounts: Record<string, number> = {};
    const userCounts: Record<string, number> = {};

    filtered.forEach((trx) => {
      const bName = trx.borrower?.full_name ?? 'Tidak diketahui';
      userCounts[bName] = (userCounts[bName] || 0) + 1;
      (trx.items ?? []).forEach((item) => {
        const dNum = item.document?.document_number ?? '-';
        docCounts[dNum] = (docCounts[dNum] || 0) + 1;
      });
    });

    const topD = Object.entries(docCounts).sort((a, b) => b[1] - a[1])[0];
    const topU = Object.entries(userCounts).sort((a, b) => b[1] - a[1])[0];
    return {
      topDoc: topD ? `${topD[0]} (${topD[1]}x)` : '-',
      topBorrower: topU ? `${topU[0]} (${topU[1]}x)` : '-',
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Laporan & Riwayat Peminjaman</h1>
          <p className="text-sm text-slate-500">
            Analisis statistik peminjaman arsip dan ekspor laporan ke PDF atau Excel.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportTransactionsToExcel(filtered)}>
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Ekspor Excel
          </Button>
          <Button variant="default" onClick={() => exportTransactionsToPdf(filtered)}>
            <Download className="h-4 w-4" />
            Ekspor PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filter Laporan</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs">Dari Tanggal</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Sampai Tanggal</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jenis Dokumen</Label>
            <Select value={categoryCode} onChange={(e) => setCategoryCode(e.target.value)}>
              <option value="">Semua Jenis</option>
              {categories.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Status Transaksi</Label>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Semua Status</option>
              <option value="Menunggu Penyerahan">Menunggu Penyerahan</option>
              <option value="Dipinjam">Dipinjam</option>
              <option value="Selesai">Selesai</option>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Nama Pegawai</Label>
            <Input
              placeholder="Cari nama pegawai..."
              value={borrowerSearch}
              onChange={(e) => setBorrowerSearch(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Summary Strip */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-5'}`}>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Peminjaman</p>
          <p className="mt-1 text-xl font-bold text-brand-navy">{filtered.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Pengembalian</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">{totalCompleted}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Terlambat</p>
          <p className="mt-1 text-xl font-bold text-red-600">{totalOverdue}</p>
        </Card>
        {!isAdmin && (
          <>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Dokumen Terpopuler</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">{topDoc}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Pegawai Teraktif</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">{topBorrower}</p>
            </Card>
          </>
        )}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Pegawai</th>
                  <th className="px-4 py-3">Petugas</th>
                  <th className="px-4 py-3">Dokumen</th>
                  <th className="px-4 py-3">Penyerahan / Kembali</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Memuat laporan...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada data transaksi pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filtered.map((trx) => (
                    <tr key={trx.id}>
                      <td className="px-4 py-3 font-semibold text-brand-navy">{trx.transaction_number}</td>
                      <td className="px-4 py-3">{trx.borrower?.full_name}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {trx.handover_officer?.full_name ?? trx.approver?.full_name ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {(trx.items ?? []).map((i) => i.document?.document_number).join(', ')}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>Serah: {formatDateTime(trx.handed_over_at)}</p>
                        <p>Kembali: {trx.actual_return_date ? formatDateTime(trx.actual_return_date) : formatDate(trx.planned_return_date)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={getStatusBadgeVariant(trx.status)}>{trx.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
