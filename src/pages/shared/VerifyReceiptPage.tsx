import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Download, FileWarning, ShieldCheck } from 'lucide-react';
import { ReceiptPdfViewer } from '@/components/loans/ReceiptPdfViewer';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { loanService } from '@/services/loanService';
import { formatDateTime } from '@/utils/format';
import { generateReceiptPdf, generateVerifiedReceiptPdf } from '@/utils/receiptPdf';

const tokenPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function VerifyReceiptPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { user, loading: authLoading } = useAuth();
  const validToken = tokenPattern.test(token);

  const verification = useQuery({
    queryKey: ['verify-receipt', token],
    queryFn: () => loanService.verifyReceiptToken(token),
    enabled: validToken,
  });
  const receipt = verification.data;
  const privateReceipt = useQuery({
    queryKey: ['receipt-transaction', token, user?.id],
    queryFn: () => loanService.getReceiptTransaction(token),
    enabled: Boolean(receipt && user && !authLoading),
    retry: false,
  });
  const transaction = privateReceipt.data;
  const waitingForAccess = authLoading || (Boolean(user) && privateReceipt.isLoading);
  const pdfKey = `${token}:${transaction?.receipt ? user?.id : 'public'}`;
  const [pdf, setPdf] = useState<{ key: string; url?: string } | null>(null);
  const activePdf = pdf?.key === pdfKey ? pdf : null;

  useEffect(() => {
    if (!receipt || waitingForAccess) return;
    let cancelled = false;
    let url: string | undefined;

    async function buildPdf() {
      try {
        const document = transaction?.receipt
          ? await generateReceiptPdf(transaction)
          : await generateVerifiedReceiptPdf(receipt!, token);
        if (cancelled) return;
        url = URL.createObjectURL(document.output('blob'));
        setPdf({ key: pdfKey, url });
      } catch {
        if (!cancelled) setPdf({ key: pdfKey });
      }
    }

    void buildPdf();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [receipt, token, transaction, pdfKey, waitingForAccess]);

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="flex items-center gap-2 text-base font-bold text-brand-navy sm:text-lg">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />Tanda Terima Peminjaman Dokumen
          </h1>
          <Link to={user ? '/dashboard' : '/login'} className="text-xs font-medium text-brand-navy hover:underline">
            Ke Halaman Utama
          </Link>
        </div>

        {verification.isLoading ? (
          <Card><p role="status" className="p-7 text-center text-sm text-slate-600">Memverifikasi tanda terima…</p></Card>
        ) : verification.isError || !receipt ? (
          <Card className="space-y-2 p-7 text-center">
            <FileWarning className="mx-auto h-8 w-8 text-red-600" aria-hidden="true" />
            <h2 className="font-semibold text-slate-900">{verification.isError ? 'Verifikasi belum dapat dilakukan' : 'Tanda terima tidak valid'}</h2>
            <p className="text-sm text-slate-600">
              {verification.isError ? 'Periksa koneksi internet Anda dan coba lagi.' : 'Kode QR tidak terdaftar. Pindai ulang kode pada tanda terima.'}
            </p>
            {verification.isError && <Button type="button" variant="outline" size="sm" onClick={() => void verification.refetch()}>Coba Lagi</Button>}
          </Card>
        ) : (
          <>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-700">Tanda Terima Terverifikasi</p>
                <p className="my-1 break-words font-bold text-slate-900">{receipt.receipt_number}</p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span>Diterbitkan {formatDateTime(receipt.issued_at)}</span>
                  <Badge variant={getStatusBadgeVariant(receipt.transaction_status)}>{receipt.transaction_status}</Badge>
                </div>
              </div>
              {activePdf?.url && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm"><a href={activePdf.url} target="_blank" rel="noopener noreferrer"><ArrowUpRight className="h-4 w-4" />Buka PDF</a></Button>
                  <Button asChild size="sm" variant="outline"><a href={activePdf.url} download={`${receipt.receipt_number}.pdf`}><Download className="h-4 w-4" />Unduh PDF</a></Button>
                </div>
              )}
            </Card>
            {activePdf?.url ? (
              <ReceiptPdfViewer url={activePdf.url} />
            ) : (
              <Card><p role="status" className="p-7 text-center text-sm text-slate-600">{activePdf ? 'PDF belum dapat dibuat. Muat ulang halaman untuk mencoba lagi.' : 'Menyiapkan tanda terima PDF…'}</p></Card>
            )}
          </>
        )}
      </div>
    </main>
  );
}
