import * as XLSX from 'xlsx';
import type { Desa, DocumentCategory, DocumentStatus } from '@/types/database';

export interface ParsedImportRow {
  rowIndex: number;
  categoryCode: string;
  categoryId: string | null;
  documentNumber: string;
  hakNumber: string | null;
  bidangNumber: string | null;
  desaId: string | null;
  desaLabel: string;
  kecamatanLabel: string;
  documentYear: number | null;
  storageLocation: string;
  status: DocumentStatus;
  notes: string | null;
  error: string | null;
}

const VALID_STATUSES: DocumentStatus[] = [
  'Tersedia',
  'Dipinjam',
  'Dalam Pemeriksaan',
  'Tidak Tersedia',
  'Arsip Nonaktif',
];

function getCell(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap: Record<string, unknown> = {};
  Object.keys(row).forEach((k) => {
    lowerMap[k.trim().toLowerCase()] = row[k];
  });
  for (const key of keys) {
    const val = lowerMap[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export function downloadDocumentImportTemplate() {
  const sampleRows = [
    {
      Jenis: 'SU',
      'Nomor Dokumen': 'SU.00125/2024',
      'Nomor Hak': 'HM-00451',
      'Nomor Bidang': 'NIB-01023',
      'Kode Desa': '12140308',
      Desa: 'Gunung Sekar',
      Kecamatan: 'Sampang',
      Tahun: 2024,
      'Lokasi Rak': 'Rak Sampang-GS-01',
      Status: 'Tersedia',
      Keterangan: 'Contoh data siap import',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Dokumen');
  XLSX.writeFile(wb, 'Template-Import-Dokumen-SIPAP.xlsx');
}

export async function parseDocumentSpreadsheet(
  file: File,
  categories: DocumentCategory[],
  desaList: Desa[]
): Promise<ParsedImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  return rawRows.map((raw, idx) => {
    const docNum = getCell(raw, ['Nomor Dokumen', 'Surat_Ukur', 'No Dokumen', 'Nomor']);
    let catCode = getCell(raw, ['Jenis', 'Kode Jenis', 'Kategori', 'Tipe_Hak']).toUpperCase();
    if (!catCode && docNum) {
      if (docNum.toUpperCase().startsWith('BT')) catCode = 'BT';
      else if (docNum.toUpperCase().startsWith('GU')) catCode = 'GU';
      else if (docNum.toUpperCase().startsWith('PBT')) catCode = 'PBT';
      else catCode = 'SU';
    }
    const category = categories.find((c) => c.code.toUpperCase() === catCode) ?? null;

    const hakNumber = getCell(raw, ['Nomor Hak', 'Nomor_Hak', 'No Hak']) || null;
    const bidangNumber = getCell(raw, ['Nomor Bidang', 'NIB', 'No Bidang']) || null;
    const kodeDesa = getCell(raw, ['Kode Desa', 'Kode_Desa', 'Kode']);
    const desaName = getCell(raw, ['Desa', 'Desa/Kelurahan', 'Nama Desa']);
    const kecName = getCell(raw, ['Kecamatan', 'Nama Kecamatan']);

    let matchedDesa: Desa | undefined;
    if (kodeDesa) {
      matchedDesa = desaList.find((d) => d.kode_desa === kodeDesa);
    }
    if (!matchedDesa && desaName) {
      matchedDesa = desaList.find((d) => {
        const desaMatch = d.nama_desa.toLowerCase() === desaName.toLowerCase();
        if (!kecName) return desaMatch;
        return desaMatch && (d.kecamatan?.nama_kecamatan ?? '').toLowerCase() === kecName.toLowerCase();
      });
    }

    const yearRaw = getCell(raw, ['Tahun', 'Tahun Dokumen']);
    let docYear: number | null = yearRaw ? Number(yearRaw) : null;
    if (!docYear && docNum.includes('/')) {
      const suffix = Number(docNum.split('/').pop());
      if (suffix >= 1900 && suffix <= 2100) docYear = suffix;
    }

    const storageLocation = getCell(raw, ['Lokasi Rak', 'Lokasi', 'Lokasi Penyimpanan']) || 'Rak Arsip Utama';
    const rawStatus = getCell(raw, ['Status']);
    const status = (VALID_STATUSES.includes(rawStatus as DocumentStatus) ? rawStatus : 'Tersedia') as DocumentStatus;
    const notes = getCell(raw, ['Keterangan', 'Catatan']) || null;

    const errors: string[] = [];
    if (!docNum) errors.push('Nomor dokumen kosong');
    if (!category) errors.push(`Jenis "${catCode || '-'}" tidak valid (gunakan SU/BT/GU/PBT)`);
    if (!matchedDesa) errors.push(`Desa "${desaName || kodeDesa || '-'}" tidak ditemukan di Master Wilayah`);

    return {
      rowIndex: idx + 2,
      categoryCode: catCode || '-',
      categoryId: category?.id ?? null,
      documentNumber: docNum,
      hakNumber,
      bidangNumber,
      desaId: matchedDesa?.id ?? null,
      desaLabel: matchedDesa?.nama_desa ?? (desaName || kodeDesa || '-'),
      kecamatanLabel: matchedDesa?.kecamatan?.nama_kecamatan ?? (kecName || '-'),
      documentYear: docYear && !Number.isNaN(docYear) ? docYear : null,
      storageLocation,
      status,
      notes,
      error: errors.length > 0 ? errors.join('; ') : null,
    };
  });
}
