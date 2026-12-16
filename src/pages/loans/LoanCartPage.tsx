import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FileText, Info, Plus, Send, ShoppingCart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { LoanDetailsDialog } from '@/components/loans/LoanDetailsDialog';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useLoanCart } from '@/hooks/useLoanCart';
import { documentService } from '@/services/documentService';
import { loanService } from '@/services/loanService';
import { loanDate } from '@/utils/loanCart';

export function LoanCartPage() {
  const { user } = useAuth();
  const { items, remove } = useLoanCart();
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const ids = items.map((item) => item.documentId).sort();
  const { data: statuses } = useQuery({
    queryKey: ['cart-document-statuses', ids],
    queryFn: () => documentService.getDocumentStatuses(ids),
    enabled: ids.length > 0,
    staleTime: 0,
  });
  const quotaKey = ['user-quota', user?.id] as const;
  const { data: quota, isLoading: isQuotaLoading } = useQuery({
    queryKey: quotaKey,
    queryFn: () => loanService.getUserQuotaStatus(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 0,
  });
  const preview = items.find((item) => item.documentId === previewId);
  const chosen = items.filter((item) => !excluded.has(item.documentId));
  const remainingQuota = quota ? Math.max(0, quota.max - quota.used) : null;
  const overQuota = remainingQuota !== null && chosen.length > remainingQuota;
  const today = loanDate();
  const invalid = chosen.some((item) => (
    item.plannedReturnDate < today || (statuses && statuses[item.documentId] !== 'Tersedia')
  ));

  const submit = useMutation({
    mutationFn: loanService.submitLoanCart,
    onSuccess: (requestId, sent) => {
      remove(sent.map((item) => item.documentId));
      for (const key of ['loan-requests', 'my-loan-requests', 'documents-search', 'cart-document-statuses']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      void queryClient.invalidateQueries({ queryKey: quotaKey });
      toast.success(`${sent.length} surat berhasil dikirim dalam satu pengajuan.`);
      navigate(`/loans/requests?ref=${encodeURIComponent(requestId)}`);
    },
    onError: (error: { code?: string; message?: string }) => {
      toast.error('Gagal mengirim pengajuan', {
        description: error.code === 'PGRST202'
          ? 'Pembaruan database keranjang belum diterapkan di Supabase.'
          : error.message || 'Surat tetap tersimpan di keranjang. Silakan coba lagi.',
      });
      void queryClient.invalidateQueries({ queryKey: ['cart-document-statuses'] });
      void queryClient.invalidateQueries({ queryKey: quotaKey });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Keranjang Peminjaman</h1>
          <p className="mt-1 text-sm text-slate-500">Pilih surat yang ingin diajukan sekaligus.</p>
        </div>
        <Button asChild variant="outline"><Link to="/documents/search"><Plus className="h-4 w-4" />Tambah Surat Lain</Link></Button>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-sky-100 bg-sky-50 p-3.5 text-sm text-brand-navy">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p><strong>Klik surat untuk melihat data yang tersimpan.</strong> Centang surat yang ingin diajukan, lalu klik Kirim Pengajuan.</p>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Daftar surat</h2>
          <Badge variant="secondary">{items.length} surat</Badge>
        </div>
        {items.length === 0 ? (
          <div className="space-y-3 border-t border-slate-200 p-8 text-center">
            <ShoppingCart className="mx-auto h-8 w-8 text-slate-400" />
            <p className="font-medium text-slate-800">Keranjang Anda masih kosong</p>
            <p className="text-sm text-slate-500">Cari surat dan simpan formulir peminjamannya ke keranjang.</p>
            <Button asChild variant="gold"><Link to="/documents/search">Cari Surat</Link></Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-200 bg-slate-50 px-5 py-3 text-sm text-slate-600">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-navy"
                  checked={chosen.length === items.length}
                  ref={(input) => { if (input) input.indeterminate = chosen.length > 0 && chosen.length < items.length; }}
                  disabled={submit.isPending}
                  onChange={(event) => setExcluded(new Set(event.target.checked ? [] : ids))}
                />
                Pilih semua surat
              </label>
              <span>{chosen.length} surat dipilih</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const id = item.documentId;
                const status = statuses?.[id];
                const expired = item.plannedReturnDate < today;
                return (
                  <li key={id} className="flex items-start gap-2 px-4 py-4 sm:gap-4 sm:px-5">
                    <input
                      type="checkbox"
                      className="mt-4 h-4 w-4 shrink-0 accent-brand-navy"
                      aria-label={`Pilih surat ${item.number}`}
                      checked={!excluded.has(id)}
                      disabled={submit.isPending}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setExcluded((current) => {
                          const next = new Set(current);
                          if (checked) next.delete(id); else next.add(id);
                          return next;
                        });
                      }}
                    />
                    <button
                      type="button"
                      className="group flex min-w-0 flex-1 items-start gap-3 rounded-lg p-1 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-navy"
                      aria-haspopup="dialog"
                      aria-label={`Lihat detail surat ${item.number}`}
                      onClick={() => setPreviewId(id)}
                    >
                      <span className="hidden shrink-0 rounded-lg bg-sky-50 p-2.5 text-brand-navy sm:inline-flex"><FileText className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                          {item.title} {item.category && <Badge variant="secondary">{item.category}</Badge>}
                        </span>
                        <span className="block break-words text-sm font-medium text-brand-navy group-hover:underline">{item.number}</span>
                        <span className="block text-xs text-slate-500">{[item.village, item.district].filter(Boolean).join(' · ')}</span>
                        <span className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500">
                          {status ? <Badge variant={getStatusBadgeVariant(status)}>{status}</Badge>
                            : statuses && <Badge variant="danger">Tidak tersedia</Badge>}
                          {item.rack && <span>Rak {item.rack}</span>}
                        </span>
                        {expired && <span className="block text-xs text-red-600">Tanggal pengembalian lewat. Hapus dan tambahkan ulang surat ini.</span>}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 self-center text-xs font-medium text-brand-navy">
                        <Eye className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Lihat Detail</span>
                      </span>
                    </button>
                    <Button type="button" variant="ghost" size="icon" disabled={submit.isPending} className="shrink-0 text-slate-500 hover:text-red-600" aria-label={`Hapus surat ${item.number} dari keranjang`} onClick={() => remove([id])}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-semibold text-slate-800">{chosen.length} surat dipilih</p>
                <p className="text-xs text-slate-500">Surat yang tidak dicentang tetap tersimpan.</p>
                {isQuotaLoading && <p className="mt-1 text-xs text-slate-500">Memuat sisa kuota…</p>}
                {remainingQuota !== null && (
                  <p className={`mt-1 text-xs ${overQuota ? 'text-red-600' : 'text-slate-500'}`}>
                    Sisa kuota: {remainingQuota} surat.{overQuota ? ' Kurangi jumlah surat yang dicentang.' : ''}
                  </p>
                )}
                {invalid && <p className="mt-1 text-xs text-red-600">Lepas centang surat yang tidak tersedia atau yang tanggalnya sudah lewat.</p>}
              </div>
              <Button type="button" variant="gold" disabled={submit.isPending || isQuotaLoading || !chosen.length || invalid || overQuota} onClick={() => submit.mutate(chosen)}>
                <Send className="h-4 w-4" />{submit.isPending ? 'Mengirim...' : 'Kirim Pengajuan'}
              </Button>
            </div>
          </>
        )}
      </Card>

      <LoanDetailsDialog
        details={preview ? { ...preview, location: [preview.village, preview.district].filter(Boolean).join(' · ') } : null}
        onClose={() => setPreviewId(null)}
      />
    </div>
  );
}
