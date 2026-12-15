import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';

const DATA_DIR = path.resolve('data');

function parseCsv(text) {
  const rows = [];
  let cur = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        cur.push(field.trim());
        field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        cur.push(field.trim());
        field = '';
        if (cur.length > 1 || cur[0] !== '') rows.push(cur);
        cur = [];
      } else {
        field += c;
      }
    }
  }
  if (field || cur.length) {
    cur.push(field.trim());
    rows.push(cur);
  }
  return rows;
}

function extractYear(docNum) {
  if (!docNum || !docNum.includes('/')) return null;
  const part = Number(docNum.split('/').pop());
  return part >= 1900 && part <= 2100 ? part : null;
}

function loadRowsFromFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const collected = [];

  if (ext === '.csv') {
    const raw = fs.readFileSync(filePath, 'utf8');
    const rows = parseCsv(raw);
    if (rows.length > 1) {
      collected.push({ source: path.basename(filePath), rows: rows.slice(1) });
    }
  } else if (ext === '.xlsx' || ext === '.xls') {
    const wb = XLSX.readFile(filePath);
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (rows.length > 1) {
        collected.push({
          source: `${path.basename(filePath)} [${sheetName}]`,
          rows: rows.slice(1).map((r) => r.map((cell) => String(cell ?? '').trim())),
        });
      }
    }
  }
  return collected;
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--dry-run');
  const dryRun = process.argv.includes('--dry-run');

  let targetFiles = [];
  if (args.length > 0) {
    targetFiles = args.map((p) => path.resolve(p));
  } else {
    targetFiles = fs
      .readdirSync(DATA_DIR)
      .filter((f) => /\.(csv|xlsx|xls)$/i.test(f))
      .map((f) => path.join(DATA_DIR, f));
  }

  if (targetFiles.length === 0) {
    console.error('Tidak ada file .csv / .xlsx ditemukan di folder data/');
    process.exit(1);
  }

  const allSources = [];
  let totalDataRows = 0;
  for (const file of targetFiles) {
    const parts = loadRowsFromFile(file);
    for (const p of parts) {
      allSources.push(p);
      totalDataRows += p.rows.length;
      console.log(`Loaded ${p.source}: ${p.rows.length} rows`);
    }
  }

  console.log(`Total parsed across ${allSources.length} sheet/file: ${totalDataRows} rows`);
  if (dryRun) return;

  const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseUrl = rawUrl.replace(/\/(rest|auth|storage)\/v1.*$/i, '').replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceKey) {
    console.error('Set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di environment sebelum menjalankan import!');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const [catRes, desaRes] = await Promise.all([
    supabase.from('document_categories').select('id, code'),
    supabase.from('desa').select('id, kode_desa'),
  ]);

  if (catRes.error) {
    console.error('Error fetch categories:', catRes.error.message);
    process.exit(1);
  }
  if (desaRes.error) {
    console.error('Error fetch desa:', desaRes.error.message);
    process.exit(1);
  }

  const categories = catRes.data ?? [];
  const desaList = desaRes.data ?? [];

  console.log(`DB loaded: ${categories.length} categories | ${desaList.length} desa`);
  if (desaList.length === 0 || categories.length === 0) {
    console.error('Tabel document_categories atau desa masih kosong! Jalankan migrasi 004, 005, dan 006 dulu.');
    process.exit(1);
  }

  // Load all existing document keys in pages of 1000 to prevent duplicates
  const seen = new Set();
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from('documents')
      .select('category_id, desa_id, document_number, document_year')
      .range(offset, offset + 999);
    if (error) {
      console.error('Error fetch existing documents:', error.message);
      process.exit(1);
    }
    if (!data || data.length === 0) break;
    for (const d of data) {
      seen.add(`${d.category_id}|${d.desa_id}|${d.document_number}|${d.document_year ?? 0}`);
    }
    if (data.length < 1000) break;
    offset += 1000;
  }
  console.log(`Existing documents in DB: ${seen.size}`);

  const catMap = Object.fromEntries(categories.map((c) => [c.code, c.id]));
  const desaMap = Object.fromEntries(desaList.map((d) => [d.kode_desa, d.id]));

  const batch = [];
  let inserted = 0;
  let skipped = 0;

  const flushBatch = async () => {
    if (batch.length === 0) return;
    const { error } = await supabase.from('documents').insert(batch);
    if (error) {
      console.error('\nBatch error:', error.message);
    } else {
      inserted += batch.length;
      process.stdout.write(`\rInserted: ${inserted} | Skipped: ${skipped}`);
    }
    batch.length = 0;
  };

  for (const src of allSources) {
    for (const r of src.rows) {
      const kodeDesa = r[0];
      const kec = r[1];
      const desaName = r[2];
      const nomorHak = r[3] || null;
      const suratUkur = r[4] || '';
      const nib = r[5] || null;
      const kw = r[8] || '';
      const ket = r[12] || '';

      const desaId = desaMap[kodeDesa];
      if (!desaId) {
        skipped++;
        continue;
      }

      const docNumber = suratUkur || (nomorHak ? `BT-${nomorHak}` : '');
      if (!docNumber) {
        skipped++;
        continue;
      }

      const catCode = suratUkur ? 'SU' : 'BT';
      const categoryId = catMap[catCode];
      const docYear = extractYear(docNumber);

      const uniqueKey = `${categoryId}|${desaId}|${docNumber}|${docYear ?? 0}`;
      if (seen.has(uniqueKey)) {
        skipped++;
        continue;
      }
      seen.add(uniqueKey);

      batch.push({
        category_id: categoryId,
        desa_id: desaId,
        document_number: docNumber,
        hak_number: nomorHak,
        bidang_number: nib,
        document_year: docYear,
        storage_location: `Rak ${kec || 'Sampang'}-${kodeDesa.slice(-2)}`,
        status: 'Tersedia',
        notes: [kw, ket].filter(Boolean).join(' - ') || `Data KW 456 Desa ${desaName}`,
      });

      if (batch.length >= 500) {
        await flushBatch();
      }
    }
  }

  await flushBatch();
  console.log(`\nSelesai! Total inserted: ${inserted}, skipped: ${skipped}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
