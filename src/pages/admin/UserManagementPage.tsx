import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Shield } from 'lucide-react';
import { adminService } from '@/services/adminService';
import type { UserRole } from '@/types/database';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function UserManagementPage() {
  const queryClient = useQueryClient();

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['all-profiles'],
    queryFn: () => adminService.getAllProfiles(),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, role, is_active }: { id: string; role?: UserRole; is_active?: boolean }) =>
      adminService.updateProfileRoleAndStatus(id, { role, is_active }),
    onSuccess: () => {
      toast.success('Data pengguna diperbarui');
      queryClient.invalidateQueries({ queryKey: ['all-profiles'] });
    },
    onError: (err: Error) => toast.error('Gagal memperbarui pengguna', { description: err.message }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manajemen Pengguna & Petugas</h1>
        <p className="text-sm text-slate-500">
          Atur role akses (Admin, Petugas Arsip, Pegawai) serta status keaktifan akun.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nama & Email</th>
                  <th className="px-4 py-3">NIP</th>
                  <th className="px-4 py-3">Unit Kerja</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Memuat daftar pengguna...
                    </td>
                  </tr>
                ) : (
                  profiles.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.full_name}</p>
                        <p className="text-xs text-slate-500">{p.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.nip || '-'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.unit_kerja || '-'}</td>
                      <td className="px-4 py-3">
                        <Select
                          value={p.role}
                          onChange={(e) =>
                            updateMutation.mutate({ id: p.id, role: e.target.value as UserRole })
                          }
                          className="h-8 w-36 text-xs"
                        >
                          <option value="pegawai">Pegawai</option>
                          <option value="petugas">Petugas Arsip</option>
                          <option value="admin">Admin</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.is_active ? 'success' : 'danger'}>
                          {p.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => updateMutation.mutate({ id: p.id, is_active: !p.is_active })}
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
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
