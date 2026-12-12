import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileWarning, ShieldCheck, ArrowLeft } from 'lucide-react';
import { loanService } from '@/services/loanService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { formatDate, formatDateTime } from '@/utils/format';

interface VerifiedReceipt {
  receipt_number: string;
  issued_at: string;
  transaction_number: string;
  transaction_status: string;
  handed_over_at: string | null;
  planned_return_date: string;
  borrower_name: string;
  borrower_unit: string | null;
  officer_name: string;
  documents: Array<{
    document_number: string;
    category_code: string;
    category_name: string;
    desa_kelurahan: string;
    kecamatan: string;
  }> | null;
}

export function VerifyReceiptPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['verify-receipt', token],
    queryFn: () => loanService.verifyReceiptToken(token!),
    enabled: Boolean(token),
  });

  const receipt = (data as unknown as VerifiedReceipt | null) ?? null;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-brand-navy">
            <ShieldCheck className="h-6 w-6" />
            <span className="font-bold">Verifikasi Tanda Terima Digital — SIPAP</span>
          </div>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:underline">
            <ArrowLeft className="h-4 w-4" />
            Ke Halaman Utama
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Hasil Verifikasi Dokumen</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="py-8 text-center text-sm text-slate-500">Memverifikasi tanda terima...</p>
            ) : error || !receipt ? (
              <div className="flex flex-col items-center py-8 text-center">
                <FileWarning className="h-12 w-12 text-red-500 mb-3" />
                <h3 className="text-base font-semibold text-slate-900">Tanda Terima Tidak Valid</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Token verifikasi tidak ditemukan atau tanda terima tidak terdaftar dalam sistem.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Tanda Terima Terdaftar & Sah</p>
                    <p className="text-xs text-emerald-700">
                      Nomor: <strong>{receipt.receipt_number}</strong> • Diterbitkan {formatDateTime(receipt.issued_at)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 rounded-lg border border-slate-200 p-4">
                  <div>
                    <p className="text-xs text-slate-500">No. Transaksi</p>
                    <p className="font-semibold text-slate-900">{receipt.transaction_number}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Status Transaksi</p>
                    <Badge variant={getStatusBadgeVariant(receipt.transaction_status)}>
                      {receipt.transaction_status}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Pegawai Peminjam</p>
                    <p className="font-medium text-slate-900">
                      {receipt.borrower_name} {receipt.borrower_unit ? `(${receipt.borrower_unit})` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Petugas Penyerah</p>
                    <p className="font-medium text-slate-900">{receipt.officer_name}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Tanggal Penyerahan</p>
                    <p className="font-medium text-slate-900">{formatDateTime(receipt.handed_over_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Rencana Pengembalian</p>
                    <p className="font-medium text-slate-900">{formatDate(receipt.planned_return_date)}</p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-sm font-semibold text-slate-900">Daftar Dokumen</h4>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {(receipt.documents ?? []).map((doc, idx) => (
                      <div key={idx} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <div>
                          <span className="font-semibold text-brand-navy">{doc.document_number}</span>
                          <span className="ml-2 text-xs text-slate-500">({doc.category_name})</span>
                        </div>
                        <span className="text-xs text-slate-600">
                          {doc.desa_kelurahan}, {doc.kecamatan}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
