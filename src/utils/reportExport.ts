import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { LoanTransaction } from '@/types/database';
import { formatDate, formatDateTime, isOverdue } from './format';

export function exportTransactionsToExcel(transactions: LoanTransaction[], filename = 'Laporan-Peminjaman-Arsip.xlsx') {
  const rows = transactions.map((trx, index) => ({
    No: index + 1,
    'No. Transaksi': trx.transaction_number,
    'No. Pengajuan': trx.loan_request?.request_number ?? '-',
    'Pegawai Peminjam': trx.borrower?.full_name ?? '-',
    'Unit Kerja': trx.borrower?.unit_kerja ?? '-',
    'Petugas Penyerah': trx.handover_officer?.full_name ?? trx.approver?.full_name ?? '-',
    'Daftar Dokumen': (trx.items ?? [])
      .map((i) => `${i.document?.category?.code ?? ''} ${i.document?.document_number ?? ''}`.trim())
      .join(', '),
    'Tgl Persetujuan': formatDateTime(trx.approved_at),
    'Tgl Penyerahan': formatDateTime(trx.handed_over_at),
    'Rencana Kembali': formatDate(trx.planned_return_date),
    'Tgl Kembali Aktual': formatDateTime(trx.actual_return_date),
    Status: isOverdue(trx.planned_return_date, trx.status) ? `${trx.status} (Terlambat)` : trx.status,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Peminjaman');
  XLSX.writeFile(workbook, filename);
}

export function exportTransactionsToPdf(transactions: LoanTransaction[], filename = 'Laporan-Peminjaman-Arsip.pdf') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(0, 60, 119);
  doc.rect(0, 0, 297, 20, 'F');
  doc.setFillColor(255, 194, 23);
  doc.rect(0, 20, 297, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN TRANSAKSI PEMINJAMAN ARSIP PERTANAHAN', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Dicetak: ${formatDateTime(new Date().toISOString())} | Total Transaksi: ${transactions.length}`, 220, 12);

  const body = transactions.map((trx, idx) => [
    String(idx + 1),
    trx.transaction_number,
    trx.borrower?.full_name ?? '-',
    (trx.items ?? []).map((i) => i.document?.document_number ?? '-').join(', '),
    formatDate(trx.handed_over_at),
    formatDate(trx.planned_return_date),
    formatDate(trx.actual_return_date),
    isOverdue(trx.planned_return_date, trx.status) ? `${trx.status} (Terlambat)` : trx.status,
  ]);

  autoTable(doc, {
    startY: 27,
    head: [['No', 'No. Transaksi', 'Peminjam', 'Dokumen', 'Diserahkan', 'Rencana Kembali', 'Kembali Aktual', 'Status']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [0, 60, 119], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  doc.save(filename);
}
