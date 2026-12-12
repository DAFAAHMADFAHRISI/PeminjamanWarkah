import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Archive, CheckSquare, Clock, FileCheck2, RotateCcw } from 'lucide-react';
import { loanService } from '@/services/loanService';
import { StatCard } from '@/components/dashboard/StatCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate, isOverdue } from '@/utils/format';

export function OfficerDashboard() {
  const { data: requests = [] } = useQuery({
    queryKey: ['loan-requests'],
    queryFn: () => loanService.getLoanRequests(),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['loan-transactions'],
    queryFn: () => loanService.getLoanTransactions(),
  });

  const { data: returns = [] } = useQuery({
    queryKey: ['document-returns'],
    queryFn: () => loanService.getDocumentReturns(),
  });

  const pendingApproval = requests.filter((r) => r.status === 'Menunggu Persetujuan');
  const waitingHandover = transactions.filter((t) => t.status === 'Menunggu Penyerahan');
  const activeLoans = transactions.filter((t) => t.status === 'Dipinjam');
  const overdueLoans = activeLoans.filter((t) => isOverdue(t.planned_return_date, t.status));

  const todayStr = new Date().toISOString().slice(0, 10);
  const returnsToday = returns.filter((r) => r.returned_at.slice(0, 10) === todayStr);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Petugas Arsip</h1>
          <p className="text-sm text-slate-500">Pantau pengajuan masuk, penyerahan dokumen, dan pengembalian.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/loans/requests">Kelola Pengajuan</Link>
          </Button>
          <Button asChild variant="gold">
            <Link to="/loans/returns">Proses Pengembalian</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Menunggu Persetujuan" value={pendingApproval.length} icon={Clock} tone="amber" />
        <StatCard title="Menunggu Penyerahan" value={waitingHandover.length} icon={FileCheck2} tone="sky" />
        <StatCard title="Sedang Dipinjam" value={activeLoans.length} icon={Archive} tone="navy" />
        <StatCard title="Pengembalian Hari Ini" value={returnsToday.length} icon={RotateCcw} tone="emerald" />
        <StatCard title="Pengembalian Terlambat" value={overdueLoans.length} icon={AlertTriangle} tone="red" />
        <StatCard title="Total Pengajuan" value={requests.length} icon={CheckSquare} tone="gold" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Pengajuan Terbaru</CardTitle>
            <Link to="/loans/requests" className="text-xs font-medium text-brand-navy hover:underline">
              Lihat semua
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.slice(0, 6).map((req) => (
              <div key={req.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {req.request_number} — {req.requester?.full_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {req.items?.length ?? 0} dokumen • Rencana kembali {formatDate(req.planned_return_date)}
                  </p>
                </div>
                <Badge variant={getStatusBadgeVariant(req.status)}>{req.status}</Badge>
              </div>
            ))}
            {requests.length === 0 && <p className="text-sm text-slate-400">Belum ada pengajuan.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Transaksi Aktif & Penyerahan</CardTitle>
            <Link to="/loans/transactions" className="text-xs font-medium text-brand-navy hover:underline">
              Lihat semua
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {transactions.slice(0, 6).map((trx) => (
              <div key={trx.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {trx.transaction_number} — {trx.borrower?.full_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    Rencana kembali {formatDate(trx.planned_return_date)}
                  </p>
                </div>
                <Badge variant={isOverdue(trx.planned_return_date, trx.status) ? 'danger' : getStatusBadgeVariant(trx.status)}>
                  {isOverdue(trx.planned_return_date, trx.status) ? 'Terlambat' : trx.status}
                </Badge>
              </div>
            ))}
            {transactions.length === 0 && <p className="text-sm text-slate-400">Belum ada transaksi.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
