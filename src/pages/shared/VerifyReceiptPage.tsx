import { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Download, FileWarning, Printer, ShieldCheck, ArrowLeft } from 'lucide-react';
import { loanService } from '@/services/loanService';
import { generateReceiptPdf } from '@/utils/receiptPdf';
import type { LoanTransaction } from '@/types/database';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

function toTransactionModel(r: VerifiedReceipt, token: string): LoanTransaction {
  return {
    id: token,
    transaction_number: r.transaction_number,
    loan_request_id: '',
    borrower_id: '',
    approved_by: '',
    handed_over_by: null,
    approved_at: r.issued_at,
    handed_over_at: r.handed_over_at,
    planned_return_date: r.planned_return_date,
    actual_return_date: null,
    status: (r.transaction_status as LoanTransaction['status']) || 'Dipinjam',
    notes: null,
    created_at: r.issued_at,
    updated_at: r.issued_at,
    borrower: {
      id: '',
      full_name: r.borrower_name,
      nip: null,
      email: '',
      role: 'pegawai',
      unit_kerja: r.borrower_unit,
      phone: null,
      avatar_path: null,
      is_active: true,
      created_at: r.issued_at,
      updated_at: r.issued_at,
    },
    handover_officer: {
      id: '',
      full_name: r.officer_name,
      nip: null,
      email: '',
      role: 'petugas',
      unit_kerja: null,
      phone: null,
      avatar_path: null,
      is_active: true,
      created_at: r.issued_at,
      updated_at: r.issued_at,
    },
    receipt: {
      id: '',
      receipt_number: r.receipt_number,
      loan_transaction_id: '',
      issued_by: '',
      issued_at: r.issued_at,
      verification_token: token,
      pdf_path: null,
      created_at: r.issued_at,
    },
    items: (r.documents ?? []).map((d, idx) => ({
      id: String(idx),
      loan_transaction_id: '',
      document_id: '',
      item_status: 'Dipinjam',
      created_at: r.issued_at,
      document: {
        id: String(idx),
        category_id: '',
        desa_id: null,
        document_number: d.document_number,
        hak_number: null,
        bidang_number: null,
        desa_kelurahan: d.desa_kelurahan,
        kecamatan: d.kecamatan,
        document_year: null,
        storage_location: '-',
        status: 'Dipinjam',
        notes: null,
        created_by: null,
        created_at: r.issued_at,
        updated_at: r.issued_at,
        category: {
          id: '',
          code: d.category_code as 'SU' | 'BT' | 'GU' | 'PBT',
          name: d.category_name,
          description: null,
          created_at: r.issued_at,
          updated_at: r.issued_at,
        },
      },
    })),
  };
}

export function VerifyReceiptPage() {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const showPdfDirect = searchParams.get('format') === 'pdf';
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['verify-receipt', token],
    queryFn: () => loanService.verifyReceiptToken(token!),
    enabled: Boolean(token),
  });

  const receipt = (data as unknown as VerifiedReceipt | null) ?? null;

  useEffect(() => {
    if (receipt && token && showPdfDirect) {
      generateReceiptPdf(toTransactionModel(receipt, token)).then((doc) => {
        setPdfUrl(doc.output('bloburl').toString());
      });
    }
  }, [receipt, token, showPdfDirect]);

  const handleDownloadPdf = async () => {
    if (!receipt || !token) return;
    const doc = await generateReceiptPdf(toTransactionModel(receipt, token));
    doc.save(`${receipt.receipt_number}.pdf`);
  };

  const handlePrintPdf = async () => {
    if (!receipt || !token) return;
    const doc = await generateReceiptPdf(toTransactionModel(receipt, token));
    doc.autoPrint();
    window.open(doc.output('bloburl').toString(), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-brand-navy">
            <ShieldCheck className="h-6 w-6" />
            <span className="font-bold">Verifikasi & PDF Tanda Terima — Kantah Sampang</span>
          </div>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:underline">
            <ArrowLeft className="h-4 w-4" />
            Ke Halaman Utama
          </Link>
        </div>

        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
            <CardTitle>Hasil Verifikasi Dokumen</CardTitle>
            {receipt && (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={handlePrintPdf}>
                  <Printer className="h-4 w-4" />
                  Cetak PDF
                </Button>
                <Button size="sm" variant="default" onClick={handleDownloadPdf}>
                  <Download className="h-4 w-4" />
                  Unduh PDF
                </Button>
              </div>
            )}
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

                {pdfUrl && (
                  <iframe
                    src={pdfUrl}
                    title="Tanda Terima PDF"
                    className="h-[520px] w-full rounded-lg border border-slate-200"
                  />
                )}

                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 rounded-lg border border-slate-200 p-4">
                  <div>
                    <p className="text-xs text-slate-500">No. Peminjaman</p>
                    <p className="font-semibold text-slate-900">{receipt.transaction_number}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Status</p>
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
                    <p className="text-xs text-slate-500">Waktu Pengembalian</p>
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
