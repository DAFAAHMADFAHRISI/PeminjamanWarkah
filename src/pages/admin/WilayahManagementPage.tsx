import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertTriangle, Building, Edit, MapPin, Plus, Search } from 'lucide-react';
import { wilayahService } from '@/services/wilayahService';
import type { Desa, Kecamatan } from '@/types/database';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const kecSchema = z.object({
  kode_kecamatan: z.string().min(4, 'Kode kecamatan wajib diisi'),
  nama_kecamatan: z.string().min(2, 'Nama kecamatan wajib diisi'),
  needs_verification: z.boolean().optional(),
  verification_note: z.string().optional(),
});

const desaSchema = z.object({
  kode_desa: z.string().min(6, 'Kode desa wajib diisi'),
  nama_desa: z.string().min(2, 'Nama desa wajib diisi'),
  kecamatan_id: z.string().min(1, 'Kecamatan wajib dipilih'),
  needs_verification: z.boolean().optional(),
  verification_note: z.string().optional(),
});

type KecValues = z.infer<typeof kecSchema>;
type DesaValues = z.infer<typeof desaSchema>;

export function WilayahManagementPage() {
  const queryClient = useQueryClient();
  const [selectedKecId, setSelectedKecId] = useState<string>('');
  const [desaKeyword, setDesaKeyword] = useState('');

  const [kecModalOpen, setKecModalOpen] = useState(false);
  const [editingKec, setEditingKec] = useState<Kecamatan | null>(null);

  const [desaModalOpen, setDesaModalOpen] = useState(false);
  const [editingDesa, setEditingDesa] = useState<Desa | null>(null);

  const { data: kecamatanList = [], isLoading: loadingKec } = useQuery({
    queryKey: ['wilayah-kecamatan'],
    queryFn: () => wilayahService.getKecamatanList(),
  });

  const { data: desaList = [], isLoading: loadingDesa } = useQuery({
    queryKey: ['wilayah-desa', selectedKecId, desaKeyword],
    queryFn: () =>
      desaKeyword.trim()
        ? wilayahService.searchDesa(desaKeyword)
        : wilayahService.getDesaList(selectedKecId || undefined),
  });

  const kecForm = useForm<KecValues>({ resolver: zodResolver(kecSchema) });
  const desaForm = useForm<DesaValues>({ resolver: zodResolver(desaSchema) });

  const openCreateKec = () => {
    setEditingKec(null);
    kecForm.reset({ kode_kecamatan: '', nama_kecamatan: '', needs_verification: false, verification_note: '' });
    setKecModalOpen(true);
  };

  const openEditKec = (kec: Kecamatan) => {
    setEditingKec(kec);
    kecForm.reset({
      kode_kecamatan: kec.kode_kecamatan,
      nama_kecamatan: kec.nama_kecamatan,
      needs_verification: kec.needs_verification,
      verification_note: kec.verification_note ?? '',
    });
    setKecModalOpen(true);
  };

  const openCreateDesa = () => {
    setEditingDesa(null);
    desaForm.reset({
      kode_desa: '',
      nama_desa: '',
      kecamatan_id: selectedKecId || kecamatanList[0]?.id || '',
      needs_verification: false,
      verification_note: '',
    });
    setDesaModalOpen(true);
  };

  const openEditDesa = (d: Desa) => {
    setEditingDesa(d);
    desaForm.reset({
      kode_desa: d.kode_desa,
      nama_desa: d.nama_desa,
      kecamatan_id: d.kecamatan_id,
      needs_verification: d.needs_verification,
      verification_note: d.verification_note ?? '',
    });
    setDesaModalOpen(true);
  };

  const saveKecMutation = useMutation({
    mutationFn: (v: KecValues) =>
      editingKec
        ? wilayahService.updateKecamatan(editingKec.id, {
            kode_kecamatan: v.kode_kecamatan.trim(),
            nama_kecamatan: v.nama_kecamatan.trim(),
            needs_verification: Boolean(v.needs_verification),
            verification_note: v.verification_note?.trim() || null,
          })
        : wilayahService.createKecamatan({
            kode_kecamatan: v.kode_kecamatan.trim(),
            nama_kecamatan: v.nama_kecamatan.trim(),
            needs_verification: Boolean(v.needs_verification),
            verification_note: v.verification_note?.trim() || null,
          }),
    onSuccess: () => {
      toast.success(editingKec ? 'Kecamatan diperbarui' : 'Kecamatan ditambahkan');
      queryClient.invalidateQueries({ queryKey: ['wilayah-kecamatan'] });
      queryClient.invalidateQueries({ queryKey: ['wilayah-desa'] });
      setKecModalOpen(false);
    },
    onError: (err: Error) => toast.error('Gagal menyimpan kecamatan', { description: err.message }),
  });

  const saveDesaMutation = useMutation({
    mutationFn: (v: DesaValues) =>
      editingDesa
        ? wilayahService.updateDesa(editingDesa.id, {
            kode_desa: v.kode_desa.trim(),
            nama_desa: v.nama_desa.trim(),
            kecamatan_id: v.kecamatan_id,
            needs_verification: Boolean(v.needs_verification),
            verification_note: v.verification_note?.trim() || null,
          })
        : wilayahService.createDesa({
            kode_desa: v.kode_desa.trim(),
            nama_desa: v.nama_desa.trim(),
            kecamatan_id: v.kecamatan_id,
            needs_verification: Boolean(v.needs_verification),
            verification_note: v.verification_note?.trim() || null,
          }),
    onSuccess: () => {
      toast.success(editingDesa ? 'Desa diperbarui' : 'Desa ditambahkan');
      queryClient.invalidateQueries({ queryKey: ['wilayah-desa'] });
      queryClient.invalidateQueries({ queryKey: ['wilayah-kecamatan'] });
      setDesaModalOpen(false);
    },
    onError: (err: Error) => toast.error('Gagal menyimpan desa', { description: err.message }),
  });

  const displayedDesa =
    desaKeyword.trim() && selectedKecId
      ? desaList.filter((d) => d.kecamatan_id === selectedKecId)
      : desaList;

  const totalDesaCount = kecamatanList.reduce(
    (sum, k) => sum + (k.desa?.[0]?.count ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Data Wilayah Kabupaten Sampang</h1>
          <p className="text-sm text-slate-500">
            {kecamatanList.length} Kecamatan • {totalDesaCount} Desa/Kelurahan terdaftar
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={openCreateKec}>
            <Plus className="h-4 w-4" />
            Tambah Kecamatan
          </Button>
          <Button variant="gold" onClick={openCreateDesa}>
            <Plus className="h-4 w-4" />
            Tambah Desa
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daftar Kecamatan */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building className="h-4 w-4 text-brand-navy" />
              Daftar Kecamatan
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-[560px] space-y-1.5 overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedKecId('')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                selectedKecId === ''
                  ? 'bg-brand-navy text-white font-semibold'
                  : 'hover:bg-slate-100 text-slate-700'
              }`}
            >
              <span>Semua Kecamatan</span>
              <Badge variant={selectedKecId === '' ? 'gold' : 'secondary'}>{totalDesaCount}</Badge>
            </button>

            {loadingKec ? (
              <p className="py-4 text-center text-xs text-slate-400">Memuat kecamatan...</p>
            ) : (
              kecamatanList.map((kec) => {
                const count = kec.desa?.[0]?.count ?? 0;
                const active = selectedKecId === kec.id;
                return (
                  <div
                    key={kec.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                      active ? 'bg-brand-navy text-white' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedKecId(kec.id)}
                      className="flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={active ? 'font-semibold' : 'font-medium'}>
                          {kec.nama_kecamatan}
                        </span>
                        {kec.needs_verification && (
                          <span title={kec.verification_note ?? 'Perlu verifikasi'}>
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] ${active ? 'text-sky-200' : 'text-slate-400'}`}>
                        Kode: {kec.kode_kecamatan}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={active ? 'gold' : 'secondary'}>{count} desa</Badge>
                      <button
                        type="button"
                        onClick={() => openEditKec(kec)}
                        className={`rounded p-1 ${active ? 'hover:bg-white/15' : 'hover:bg-slate-200'}`}
                        title="Edit Kecamatan"
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Daftar Desa */}
        <Card className="lg:col-span-8">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="h-4 w-4 text-brand-navy" />
                Daftar Desa ({displayedDesa.length})
              </CardTitle>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={desaKeyword}
                  onChange={(e) => setDesaKeyword(e.target.value)}
                  placeholder="Cari nama desa atau kode desa..."
                  className="h-9 pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[560px] overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Kode Desa</th>
                    <th className="px-4 py-3">Nama Desa</th>
                    <th className="px-4 py-3">Kecamatan</th>
                    <th className="px-4 py-3">Status Data</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingDesa ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Memuat daftar desa...
                      </td>
                    </tr>
                  ) : displayedDesa.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Tidak ada data desa ditemukan.
                      </td>
                    </tr>
                  ) : (
                    displayedDesa.map((d) => {
                      const needsVer = d.needs_verification || d.kecamatan?.needs_verification;
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-brand-navy">
                            {d.kode_desa}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{d.nama_desa}</td>
                          <td className="px-4 py-2.5 text-slate-600">{d.kecamatan?.nama_kecamatan ?? '-'}</td>
                          <td className="px-4 py-2.5">
                            {needsVer ? (
                              <Badge variant="warning">Perlu Verifikasi</Badge>
                            ) : (
                              <Badge variant="success">Terverifikasi</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button variant="outline" size="sm" onClick={() => openEditDesa(d)}>
                              <Edit className="h-3.5 w-3.5" />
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
      </div>

      {/* Modal Kecamatan */}
      <Dialog open={kecModalOpen} onOpenChange={setKecModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingKec ? 'Edit Kecamatan' : 'Tambah Kecamatan'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={kecForm.handleSubmit((v) => saveKecMutation.mutate(v))} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Kode Kecamatan</Label>
              <Input placeholder="121401" {...kecForm.register('kode_kecamatan')} />
            </div>
            <div className="space-y-1">
              <Label>Nama Kecamatan</Label>
              <Input placeholder="Sampang" {...kecForm.register('nama_kecamatan')} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...kecForm.register('needs_verification')} />
              Tandai perlu verifikasi dokumen asli
            </label>
            <div className="space-y-1">
              <Label>Catatan Verifikasi (Opsional)</Label>
              <Input {...kecForm.register('verification_note')} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setKecModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saveKecMutation.isPending}>
                Simpan
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Desa */}
      <Dialog open={desaModalOpen} onOpenChange={setDesaModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingDesa ? 'Edit Desa' : 'Tambah Desa'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={desaForm.handleSubmit((v) => saveDesaMutation.mutate(v))} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Kecamatan</Label>
              <Select {...desaForm.register('kecamatan_id')}>
                {kecamatanList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kecamatan} ({k.kode_kecamatan})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Kode Desa</Label>
              <Input placeholder="12140101" {...desaForm.register('kode_desa')} />
            </div>
            <div className="space-y-1">
              <Label>Nama Desa</Label>
              <Input placeholder="Noreh" {...desaForm.register('nama_desa')} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDesaModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saveDesaMutation.isPending}>
                Simpan
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
