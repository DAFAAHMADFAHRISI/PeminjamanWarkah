import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { LoanTransaction, Profile, VerifiedReceipt } from '@/types/database';
import { formatDate, formatDateTime } from './format';

const title = 'TANDA TERIMA PEMINJAMAN DOKUMEN';

interface ReceiptPdfData {
  receiptNumber: string;
  transactionNumber: string;
  requestNumber?: string;
  handedOverAt: string | null;
  plannedReturnDate: string;
  borrowerName: string;
  borrowerNip?: string;
  borrowerUnit?: string | null;
  officerName: string;
  purpose?: string;
  necessity?: string;
  verificationToken?: string;
  fullDetails: boolean;
  documents: { code: string; name: string; number: string; location: string; landReference?: string }[];
}

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function verificationUrl(token: string): string {
  const path = `/verify-receipt/${encodeURIComponent(token)}?format=pdf`;
  const configured = import.meta.env.VITE_PUBLIC_APP_ORIGIN?.trim();
  if (configured) {
    try {
      const origin = new URL(configured);
      if (origin.protocol === 'https:' || origin.protocol === 'http:') return new URL(path, origin).href;
    } catch { /* Gunakan alamat aplikasi yang sedang dibuka. */ }
  }
  return new URL(path, window.location.origin).href;
}

async function renderReceiptPdf(data: ReceiptPdfData): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setProperties({ title: `${title} - ${data.receiptNumber}`, author: 'Kantor Pertanahan Kabupaten Sampang' });

  const logoDataUrl = await loadImageAsDataUrl('/logo-bpn.png');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 15, 9, 29, 29, undefined, 'FAST');
  }

  const letterheadX = logoDataUrl ? (46 + pageWidth - 15) / 2 : pageWidth / 2;
  doc.setTextColor(18, 18, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.8);
  doc.text('KEMENTERIAN AGRARIA DAN TATA RUANG /', letterheadX, 14, { align: 'center' });
  doc.text('BADAN PERTANAHAN NASIONAL', letterheadX, 20, { align: 'center' });
  doc.text('KANTOR PERTANAHAN KABUPATEN SAMPANG', letterheadX, 26, { align: 'center' });
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('Jl. Jaksa Agung Suprapto No. 1A  Telp. (0323) 321048  -  Fax. (0323) 321048', letterheadX, 32, { align: 'center' });
  doc.text('Email : bpnsampang@yahoo.co.id', letterheadX, 37, { align: 'center' });
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.45);
  doc.line(15, 41, pageWidth - 15, 41);
  doc.setLineWidth(0.2);
  doc.line(15, 42.1, pageWidth - 15, 42.1);

  // Document Title
  doc.setTextColor(0, 60, 119);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, pageWidth / 2, 52, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.line(15, 55, pageWidth - 15, 55);

  // Metadata grid
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);

  const leftMeta = [
    ['No. Tanda Terima', data.receiptNumber],
    ['No. Peminjaman', data.transactionNumber],
    ...(data.requestNumber ? [['No. Pengajuan', data.requestNumber]] : []),
    ['Tanggal Penyerahan', formatDateTime(data.handedOverAt)],
    ['Rencana Kembali', formatDate(data.plannedReturnDate)],
  ];

  const rightMeta = [
    ['Pegawai Peminjam', data.borrowerName],
    data.fullDetails ? ['NIP / Unit Kerja', `${data.borrowerNip || '-'} / ${data.borrowerUnit || '-'}`] : ['Unit Kerja', data.borrowerUnit || '-'],
    ['Petugas Penyerah', data.officerName],
    ...(data.purpose ? [['Tujuan Peminjaman', data.purpose]] : []),
    ...(data.necessity ? [['Keperluan', data.necessity]] : []),
  ];

  const renderMetadata = (entries: string[][], x: number) => {
    let y = 62;
    for (const [label, value] of entries) {
      doc.setFont('helvetica', 'bold');
      doc.text(label, x, y);
      doc.setFont('helvetica', 'normal');
      const lines: string[] = doc.splitTextToSize(`: ${value}`, 54);
      doc.text(lines, x + 33, y);
      y += Math.max(6, lines.length * 4 + 2);
    }
    return y;
  };
  const y = Math.max(renderMetadata(leftMeta, 15), renderMetadata(rightMeta, 108));

  // Table of documents
  const rows = data.documents.map((item, idx) => [
    String(idx + 1),
    item.code,
    item.name,
    item.number,
    ...(data.fullDetails ? [item.landReference || '-'] : []),
    item.location,
  ]);

  autoTable(doc, {
    startY: y + 4,
    head: [['No', 'Kode', 'Jenis Dokumen', 'Nomor Dokumen', ...(data.fullDetails ? ['No. Hak / Bidang'] : []), 'Desa / Kecamatan']],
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

  let finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  if (finalY + 53 > pageHeight - 18) {
    doc.addPage();
    finalY = 20;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`Tanda Terima ${data.receiptNumber} - Lanjutan`, 15, 13);
  }

  // Statement note
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Dokumen arsip pertanahan tersebut di atas telah diserahkan dalam kondisi baik dan menjadi tanggung jawab peminjam hingga dikembalikan.',
    15,
    finalY,
    { maxWidth: pageWidth - 30 }
  );

  const sigY = finalY + 14;
  if (data.verificationToken) {
    const url = verificationUrl(data.verificationToken);
    const qrDataUrl = await QRCode.toDataURL(url, { width: 320, margin: 4 });
    doc.addImage(qrDataUrl, 'PNG', pageWidth / 2 - 16, sigY, 32, 32, undefined, 'FAST');
    doc.link(pageWidth / 2 - 16, sigY, 32, 32, { url });
    doc.setFontSize(7.5);
    doc.text('Pindai QR untuk membuka tanda terima PDF', pageWidth / 2, sigY + 36, { align: 'center' });
  }

  // Manual signature columns
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Petugas Arsip yang Menyerahkan,', 20, sigY + 2);
  doc.text('Pegawai Peminjam,', pageWidth - 65, sigY + 2);

  doc.setFont('helvetica', 'bold');
  doc.text(data.officerName, 20, sigY + 27, { maxWidth: 51 });
  doc.text(data.borrowerName, pageWidth - 65, sigY + 27, { maxWidth: 50 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dicetak pada ${formatDateTime(new Date().toISOString())} • Tanda tangan basah diperlukan pada dokumen cetak`,
    pageWidth / 2,
    pageHeight - 12,
    { align: 'center' }
  );

  return doc;
}

export function generateReceiptPdf(transaction: LoanTransaction, currentProfile?: Profile | null): Promise<jsPDF> {
  const borrower = transaction.borrower ?? (transaction.borrower_id === currentProfile?.id ? currentProfile : null);
  return renderReceiptPdf({
    receiptNumber: transaction.receipt?.receipt_number ?? '-',
    transactionNumber: transaction.transaction_number,
    requestNumber: transaction.loan_request?.request_number,
    handedOverAt: transaction.handed_over_at,
    plannedReturnDate: transaction.planned_return_date,
    borrowerName: borrower?.full_name || '-',
    borrowerNip: borrower?.nip || undefined,
    borrowerUnit: borrower?.unit_kerja,
    officerName: transaction.handover_officer?.full_name || transaction.approver?.full_name || 'Petugas Arsip',
    purpose: transaction.loan_request?.purpose,
    necessity: transaction.loan_request?.necessity,
    verificationToken: transaction.receipt?.verification_token,
    fullDetails: true,
    documents: (transaction.items ?? []).map(({ document }) => ({
      code: document?.category?.code ?? '-',
      name: document?.category?.name ?? '-',
      number: document?.document_number ?? '-',
      landReference: [document?.hak_number, document?.bidang_number].filter(Boolean).join(' / '),
      location: `${document?.desa?.nama_desa ?? document?.desa_kelurahan ?? '-'}, ${document?.desa?.kecamatan?.nama_kecamatan ?? document?.kecamatan ?? '-'}`,
    })),
  });
}

export function generateVerifiedReceiptPdf(receipt: VerifiedReceipt, token: string): Promise<jsPDF> {
  return renderReceiptPdf({
    receiptNumber: receipt.receipt_number,
    transactionNumber: receipt.transaction_number,
    handedOverAt: receipt.handed_over_at,
    plannedReturnDate: receipt.planned_return_date,
    borrowerName: receipt.borrower_name,
    borrowerUnit: receipt.borrower_unit,
    officerName: receipt.officer_name,
    verificationToken: token,
    fullDetails: false,
    documents: (receipt.documents ?? []).map((document) => ({
      code: document.category_code,
      name: document.category_name,
      number: document.document_number,
      location: `${document.desa_kelurahan}, ${document.kecamatan}`,
    })),
  });
}
