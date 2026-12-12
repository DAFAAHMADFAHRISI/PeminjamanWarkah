import { useState } from 'react';
import { toast } from 'sonner';
import { UserCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [unitKerja, setUnitKerja] = useState(profile?.unit_kerja ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, unit_kerja: unitKerja, phone })
      .eq('id', profile.id);
    setSaving(false);

    if (error) {
      toast.error('Gagal memperbarui profil', { description: error.message });
    } else {
      await refreshProfile();
      toast.success('Profil berhasil diperbarui');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profil Pengguna</h1>
        <p className="text-sm text-slate-500">Kelola informasi akun dan identitas kepegawaian Anda.</p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-navy text-lg font-bold text-brand-gold">
                {(profile?.full_name ?? 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <CardTitle>{profile?.full_name}</CardTitle>
                <CardDescription>{profile?.email}</CardDescription>
              </div>
            </div>
            <Badge variant="gold" className="uppercase">{profile?.role}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Nama Lengkap</Label>
                <Input id="prof-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-nip">NIP</Label>
                <Input id="prof-nip" value={profile?.nip ?? '-'} disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-unit">Unit Kerja</Label>
                <Input id="prof-unit" value={unitKerja} onChange={(e) => setUnitKerja(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-phone">Nomor Telepon</Label>
                <Input id="prof-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              <UserCheck className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
