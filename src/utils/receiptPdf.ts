import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { LoanTransaction } from '@/types/database';
import { formatDate, formatDateTime } from './format';

export async function generateReceiptPdf(
  transaction: LoanTransaction,
  institutionName = 'Kantor Pertanahan Kabupaten/Kota',
  institutionAddress = 'Jl. Jenderal Sudirman No. 1, Pusat Pemerintahan'
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Official Navy (#003C77) & Gold (#FFC217) top header bar
  doc.setFillColor(0, 60, 119);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(255, 194, 23);
  doc.rect(0, 26, pageWidth, 2.2, 'F');

  // Header text
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(institutionName.toUpperCase(), 15, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(institutionAddress, 15, 17);
  doc.text('Sistem Informasi Peminjaman Arsip Pertanahan (SIPAP)', 15, 22);

  // Document Title
  doc.setTextColor(0, 60, 119);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('TANDA TERIMA PEMINJAMAN DOKUMEN', pageWidth / 2, 39, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.line(15, 42, pageWidth - 15, 42);

  // Metadata grid
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);

  const receiptNum = transaction.receipt?.receipt_number ?? '-';
  const leftMeta = [
    ['No. Tanda Terima', `: ${receiptNum}`],
    ['No. Transaksi', `: ${transaction.transaction_number}`],
    ['No. Pengajuan', `: ${transaction.loan_request?.request_number ?? '-'}`],
    ['Tanggal Penyerahan', `: ${formatDateTime(transaction.handed_over_at)}`],
    ['Rencana Kembali', `: ${formatDate(transaction.planned_return_date)}`],
  ];

  const rightMeta = [
    ['Pegawai Peminjam', `: ${transaction.borrower?.full_name ?? '-'}`],
    ['NIP / Unit Kerja', `: ${transaction.borrower?.nip ?? '-'} / ${transaction.borrower?.unit_kerja ?? '-'}`],
    ['Petugas Penyerah', `: ${transaction.handover_officer?.full_name ?? transaction.approver?.full_name ?? '-'}`],
    ['Tujuan Peminjaman', `: ${transaction.loan_request?.purpose ?? '-'}`],
    ['Keperluan', `: ${transaction.loan_request?.necessity ?? '-'}`],
  ];

  let y = 50;
  for (let i = 0; i < leftMeta.length; i++) {
    doc.setFont('helvetica', 'bold');
    doc.text(leftMeta[i][0], 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(leftMeta[i][1], 48, y);

    doc.setFont('helvetica', 'bold');
    doc.text(rightMeta[i][0], 108, y);
    doc.setFont('helvetica', 'normal');
    doc.text(rightMeta[i][1].slice(0, 38), 140, y);
    y += 6;
  }

  // Table of documents
  const rows = (transaction.items ?? []).map((item, idx) => [
    String(idx + 1),
    item.document?.category?.code ?? '-',
    item.document?.category?.name ?? '-',
    item.document?.document_number ?? '-',
    [item.document?.hak_number, item.document?.bidang_number].filter(Boolean).join(' / ') || '-',
    `${item.document?.desa_kelurahan ?? '-'}, ${item.document?.kecamatan ?? '-'}`,
  ]);

  autoTable(doc, {
    startY: y + 4,
    head: [['No', 'Kode', 'Jenis Dokumen', 'Nomor Dokumen', 'No. Hak / Bidang', 'Desa / Kecamatan']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [0, 60, 119],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 14, halign: 'center' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Statement note
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Dokumen arsip pertanahan tersebut di atas telah diserahkan dalam kondisi baik dan menjadi tanggung jawab peminjam hingga dikembalikan.',
    15,
    finalY,
    { maxWidth: pageWidth - 30 }
  );

  // QR Code for verification
  const token = transaction.receipt?.verification_token;
  const verifyUrl = token
    ? `${window.location.origin}/verify-receipt/${token}`
    : `${window.location.origin}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 140, margin: 1 });

  const sigY = finalY + 14;
  doc.addImage(qrDataUrl, 'PNG', pageWidth / 2 - 14, sigY, 28, 28);
  doc.setFontSize(7.5);
  doc.text('Pindai QR untuk verifikasi', pageWidth / 2, sigY + 32, { align: 'center' });

  // Manual signature columns
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Petugas Arsip yang Menyerahkan,', 20, sigY + 2);
  doc.text('Pegawai Peminjam,', pageWidth - 65, sigY + 2);

  doc.setFont('helvetica', 'bold');
  doc.text(transaction.handover_officer?.full_name ?? '(....................................)', 20, sigY + 30);
  doc.text(transaction.borrower?.full_name ?? '(....................................)', pageWidth - 65, sigY + 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dicetak pada ${formatDateTime(new Date().toISOString())} • Tanda tangan basah diperlukan pada dokumen cetak`,
    pageWidth / 2,
    285,
    { align: 'center' }
  );

  return doc;
}
