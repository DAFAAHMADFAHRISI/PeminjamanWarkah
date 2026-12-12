import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { adminService } from '@/services/adminService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: settings = [] } = useQuery({
    queryKey: ['app-settings'],
    queryFn: () => adminService.getAppSettings(),
  });

  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const map: Record<string, string> = {};
    settings.forEach((s) => {
      map[s.key] = typeof s.value === 'string' ? s.value : JSON.stringify(s.value);
    });
    setValues(map);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      for (const s of settings) {
        const raw = values[s.key] ?? '';
        const parsed = /^\d+$/.test(raw) ? Number(raw) : raw;
        await adminService.updateAppSetting(s.key, parsed, user!.id);
      }
    },
    onSuccess: () => {
      toast.success('Pengaturan aplikasi disimpan');
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
    },
    onError: (err: Error) => toast.error('Gagal menyimpan pengaturan', { description: err.message }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan Aplikasi</h1>
        <p className="text-sm text-slate-500">Konfigurasi identitas instansi dan aturan peminjaman arsip.</p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Parameter Sistem</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {settings.map((s) => (
            <div key={s.key} className="space-y-1.5">
              <Label className="capitalize">{s.key.replace(/_/g, ' ')}</Label>
              <Input
                value={values[s.key] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [s.key]: e.target.value }))}
              />
              {s.description && <p className="text-xs text-slate-400">{s.description}</p>}
            </div>
          ))}

          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
