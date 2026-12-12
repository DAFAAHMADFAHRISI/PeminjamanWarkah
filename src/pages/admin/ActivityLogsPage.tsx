import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/adminService';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/utils/format';

export function ActivityLogsPage() {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['activity-logs-full'],
    queryFn: () => adminService.getActivityLogs(100),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Monitoring Aktivitas Pengguna</h1>
        <p className="text-sm text-slate-500">Jejak audit seluruh aktivitas penting pada sistem arsip.</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">Aksi</th>
                  <th className="px-4 py-3">Entitas</th>
                  <th className="px-4 py-3">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Memuat log aktivitas...
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(log.created_at)}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{log.actor?.full_name ?? 'Sistem'}</td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary">{log.action}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{log.entity_type}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 font-mono">
                        {JSON.stringify(log.details)}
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
