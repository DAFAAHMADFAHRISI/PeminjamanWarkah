import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileText,
  Map,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { supabase } from '@/lib/supabase';
import { loanService } from '@/services/loanService';
import { adminService } from '@/services/adminService';
import { wilayahService } from '@/services/wilayahService';
import { Select } from '@/components/ui/select';
import { StatCard } from '@/components/dashboard/StatCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { formatDateTime, isOverdue } from '@/utils/format';

const CHART_COLORS = ['#003C77', '#FFC217', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444'];

export function AdminDashboard() {
  const [filterKecId, setFilterKecId] = useState('');
  const [filterDesaId, setFilterDesaId] = useState('');

  const { data: kecamatanList = [] } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
  });

  const { data: desaOptions = [] } = useQuery({
    queryKey: ['wilayah-desa-options', filterKecId],
    queryFn: () => wilayahService.getDesaList(filterKecId),
    enabled: Boolean(filterKecId),
  });

  const { data: docs = [] } = useQuery({
    queryKey: ['dashboard-all-docs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documents')
        .select('id, status, desa_id, category:document_categories(code, name), desa:desa(id, nama_desa, kecamatan_id, kecamatan:kecamatan(id, nama_kecamatan))');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: requests = [] } = useQuery({
    queryKey: ['loan-requests'],
    queryFn: () => loanService.getLoanRequests(),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['loan-transactions'],
    queryFn: () => loanService.getLoanTransactions(),
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['activity-logs'],
    queryFn: () => adminService.getActivityLogs(8),
  });

  const countByCat = (code: string) =>
    docs.filter((d) => (d.category as unknown as { code: string } | null)?.code === code).length;

  const totalAvailable = docs.filter((d) => d.status === 'Tersedia').length;
  const totalBorrowed = docs.filter((d) => d.status === 'Dipinjam').length;
  const totalOverdue = transactions.filter((t) => isOverdue(t.planned_return_date, t.status)).length;

  const categoryChartData = [
    { name: 'Surat Ukur (SU)', jumlah: countByCat('SU') },
    { name: 'Buku Tanah (BT)', jumlah: countByCat('BT') },
    { name: 'Gambar Ukur (GU)', jumlah: countByCat('GU') },
    { name: 'Peta Bidang (PBT)', jumlah: countByCat('PBT') },
  ];

  const requestStatusCounts = requests.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});
  const requestStatusData = Object.entries(requestStatusCounts).map(([name, value]) => ({ name, value }));

  // Monthly borrowing chart
  const monthlyMap = transactions.reduce<Record<string, number>>((acc, t) => {
    const dt = new Date(t.created_at);
    const label = dt.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});
  const monthlyData = Object.entries(monthlyMap).map(([bulan, total]) => ({ bulan, total }));

  const filteredTransactions = useMemo(() => {
    if (!filterKecId && !filterDesaId) return transactions;
    return transactions.filter((trx) =>
      (trx.items ?? []).some((item) => {
        if (filterDesaId) return item.document?.desa_id === filterDesaId;
        if (filterKecId) return item.document?.desa?.kecamatan_id === filterKecId;
        return true;
      })
    );
  }, [transactions, filterKecId, filterDesaId]);

  const wilayahStats = useMemo(() => {
    const kecMap: Record<string, number> = {};
    const desaMap: Record<string, number> = {};
    filteredTransactions.forEach((trx) => {
      (trx.items ?? []).forEach((item) => {
        const kecName = item.document?.desa?.kecamatan?.nama_kecamatan ?? item.document?.kecamatan ?? 'Lainnya';
        const desaName = item.document?.desa?.nama_desa ?? item.document?.desa_kelurahan ?? 'Lainnya';
        kecMap[kecName] = (kecMap[kecName] || 0) + 1;
        desaMap[desaName] = (desaMap[desaName] || 0) + 1;
      });
    });
    return {
      byKecamatan: Object.entries(kecMap)
        .map(([name, jumlah]) => ({ name, jumlah }))
        .sort((a, b) => b.jumlah - a.jumlah)
        .slice(0, 8),
      byDesa: Object.entries(desaMap)
        .map(([name, jumlah]) => ({ name, jumlah }))
        .sort((a, b) => b.jumlah - a.jumlah)
        .slice(0, 8),
    };
  }, [filteredTransactions]);

  const pendingRequests = requests.filter((r) => r.status === 'Menunggu Persetujuan').slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Administrator</h1>
          <p className="text-sm text-slate-500">
            Ringkasan menyeluruh pengelolaan arsip pertanahan dan transaksi peminjaman.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={filterKecId}
            onChange={(e) => {
              setFilterKecId(e.target.value);
              setFilterDesaId('');
            }}
            className="h-9 w-48 text-xs"
          >
            <option value="">Semua Kecamatan</option>
            {kecamatanList.map((k) => (
              <option key={k.id} value={k.id}>
                Kec. {k.nama_kecamatan}
              </option>
            ))}
          </Select>
          <Select
            value={filterDesaId}
            disabled={!filterKecId}
            onChange={(e) => setFilterDesaId(e.target.value)}
            className="h-9 w-48 text-xs"
          >
            <option value="">{filterKecId ? 'Semua Desa' : 'Pilih Kecamatan'}</option>
            {desaOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nama_desa}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Dokumen" value={docs.length} icon={Archive} tone="navy" subtitle={`${totalAvailable} tersedia`} />
        <StatCard title="Dokumen Dipinjam" value={totalBorrowed} icon={ClipboardList} tone="sky" />
        <StatCard title="Total Pengajuan" value={requests.length} icon={FileText} tone="gold" subtitle={`${pendingRequests.length} menunggu persetujuan`} />
        <StatCard title="Pengembalian Terlambat" value={totalOverdue} icon={AlertTriangle} tone="red" />
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Surat Ukur (SU)" value={countByCat('SU')} icon={FileText} tone="navy" />
        <StatCard title="Buku Tanah (BT)" value={countByCat('BT')} icon={BookOpen} tone="gold" />
        <StatCard title="Gambar Ukur (GU)" value={countByCat('GU')} icon={Compass} tone="emerald" />
        <StatCard title="Peta Bidang (PBT)" value={countByCat('PBT')} icon={Map} tone="amber" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Statistik Peminjaman Bulanan</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {monthlyData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Belum ada data transaksi bulanan
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="bulan" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="total" name="Transaksi" fill="#003C77" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Distribusi Jenis Dokumen</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryChartData} dataKey="jumlah" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {categoryChartData.map((_, index) => (
                    <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Status Pengajuan, Pending Requests, Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Status Pengajuan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {requestStatusData.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada pengajuan.</p>
            ) : (
              requestStatusData.map((item) => (
                <div key={item.name} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                  <Badge variant={getStatusBadgeVariant(item.name)}>{item.name}</Badge>
                  <span className="text-sm font-semibold text-slate-800">{item.value}</span>
                </div>
              ))
            )}
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Ketersediaan Arsip
              </span>
              <strong>{docs.length ? Math.round((totalAvailable / docs.length) * 100) : 0}% Tersedia</strong>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pengajuan Menunggu Persetujuan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingRequests.length === 0 ? (
              <p className="text-sm text-slate-400">Tidak ada pengajuan menunggu.</p>
            ) : (
              pendingRequests.map((req) => (
                <div key={req.id} className="rounded-lg border border-slate-100 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-brand-navy">{req.request_number}</span>
                    <Badge variant="warning">Menunggu</Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-800">{req.requester?.full_name}</p>
                  <p className="text-xs text-slate-500">{req.purpose}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Aktivitas Terbaru</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {logs.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada aktivitas tercatat.</p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="border-l-2 border-brand-gold pl-3 py-0.5">
                  <p className="text-xs font-semibold text-slate-800">{log.action.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-slate-500">
                    {log.actor?.full_name ?? 'Sistem'} • {formatDateTime(log.created_at)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Wilayah Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Statistik Peminjaman per Kecamatan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {wilayahStats.byKecamatan.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada data peminjaman wilayah.</p>
            ) : (
              wilayahStats.byKecamatan.map((w) => (
                <div key={w.name} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                  <span className="font-medium text-slate-700">{w.name}</span>
                  <Badge variant="default">{w.jumlah} dok</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Statistik Peminjaman per Desa</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {wilayahStats.byDesa.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada data peminjaman desa.</p>
            ) : (
              wilayahStats.byDesa.map((w) => (
                <div key={w.name} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                  <span className="font-medium text-slate-700">{w.name}</span>
                  <Badge variant="gold">{w.jumlah} dok</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat Peminjaman Wilayah</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {filteredTransactions.length === 0 ? (
              <p className="text-sm text-slate-400">Tidak ada transaksi pada filter wilayah ini.</p>
            ) : (
              filteredTransactions.slice(0, 6).map((trx) => (
                <div key={trx.id} className="rounded-lg border border-slate-100 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-brand-navy">{trx.transaction_number}</span>
                    <Badge variant={getStatusBadgeVariant(trx.status)}>{trx.status}</Badge>
                  </div>
                  <p className="mt-1 text-slate-600">{trx.borrower?.full_name}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
