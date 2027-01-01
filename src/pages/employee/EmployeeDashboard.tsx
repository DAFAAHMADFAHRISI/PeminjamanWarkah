import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Archive, CheckCircle2, Clock, FilePlus2, FileText } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { loanService } from '@/services/loanService';
import { StatCard } from '@/components/dashboard/StatCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate, isOverdue } from '@/utils/format';

export function EmployeeDashboard() {
  const { user, profile } = useAuth();

  const { data: myRequests = [] } = useQuery({
    queryKey: ['my-loan-requests', user?.id],
    queryFn: () => loanService.getLoanRequests(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: myTransactions = [] } = useQuery({
    queryKey: ['my-loan-transactions', user?.id],
    queryFn: () => loanService.getLoanTransactions(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: quota = { used: 0, max: 5 } } = useQuery({
    queryKey: ['user-quota', user?.id],
    queryFn: () => loanService.getUserQuotaStatus(user!.id),
    enabled: Boolean(user?.id),
  });

  const inProgress = myRequests.filter((r) =>
    ['Menunggu Persetujuan', 'Menunggu Penyerahan', 'Disetujui'].includes(r.status)
  );
  const activeLoans = myTransactions.filter((t) => t.status === 'Dipinjam');
  const completedLoans = myTransactions.filter((t) => t.status === 'Selesai');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Selamat Datang, {profile?.full_name ?? 'Pegawai'}
          </h1>
          <p className="text-sm text-slate-500">
            Pantau status pengajuan dan jadwal pengembalian dokumen arsip Anda.
          </p>
        </div>
        <Button asChild variant="gold">
          <Link to="/loans/request">
            <FilePlus2 className="h-4 w-4" />
            Ajukan Peminjaman
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Pengajuan Saya" value={myRequests.length} icon={FileText} tone="navy" />
        <StatCard title="Pengajuan Diproses" value={inProgress.length} icon={Clock} tone="amber" />
        <StatCard title="Peminjaman Aktif" value={activeLoans.length} icon={Archive} tone="sky" subtitle={`Terpakai: ${quota.used} dokumen • Kuota: Unlimited`} />
        <StatCard title="Sudah Dikembalikan" value={completedLoans.length} icon={CheckCircle2} tone="emerald" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Dokumen Sedang Dipinjam & Jadwal Kembali</CardTitle>
            <Link to="/loans/transactions" className="text-xs font-medium text-brand-navy hover:underline">
              Detail transaksi
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeLoans.length === 0 ? (
              <p className="text-sm text-slate-400">Tidak ada dokumen yang sedang Anda pinjam.</p>
            ) : (
              activeLoans.map((trx) => {
                const overdue = isOverdue(trx.planned_return_date, trx.status);
                return (
                  <div key={trx.id} className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-brand-navy">{trx.transaction_number}</span>
                      <Badge variant={overdue ? 'danger' : 'info'}>
                        {overdue ? 'Terlambat' : `Kembali ${formatDate(trx.planned_return_date)}`}
                      </Badge>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {(trx.items ?? []).map((item) => (
                        <li key={item.id}>
                          • {item.document?.category?.code} {item.document?.document_number} ({item.document?.desa_kelurahan})
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Status Pengajuan Terbaru</CardTitle>
            <Link to="/loans/requests" className="text-xs font-medium text-brand-navy hover:underline">
              Semua pengajuan
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {myRequests.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada pengajuan peminjaman.</p>
            ) : (
              myRequests.slice(0, 5).map((req) => (
                <div key={req.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{req.request_number}</p>
                    <p className="text-xs text-slate-500">
                      {req.purpose} • {req.items?.length ?? 0} dokumen
                    </p>
                  </div>
                  <Badge variant={getStatusBadgeVariant(req.status)}>{req.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
