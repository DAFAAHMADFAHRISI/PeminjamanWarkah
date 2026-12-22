import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';
import XLSX from 'xlsx';

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  loadEnv();

  const rawUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!rawUrl || !supabaseKey) {
    console.error('VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY tidak ditemukan di .env');
    process.exit(1);
  }
  const supabaseUrl = new URL(rawUrl).origin;

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const loginName = process.env.STAFF_LOGIN || (await ask('Nama lengkap / Email Admin atau Petugas: '));
    const password = process.env.STAFF_PASSWORD || (await ask('Password: '));

    let email = loginName;
    if (!loginName.includes('@')) {
      const { data: resolvedEmail, error: rpcErr } = await supabase.rpc('get_email_by_fullname', {
        p_full_name: loginName,
      });
      if (rpcErr || !resolvedEmail) {
        console.error('Gagal mencari email akun:', rpcErr?.message || 'Nama tidak ditemukan');
        process.exit(1);
      }
      email = resolvedEmail;
    }

    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    if (authErr) {
      console.error('Login gagal:', authErr.message);
      process.exit(1);
    }
    console.log('Login berhasil sebagai:', email);
  }

  console.log('Mengambil kategori BT dan daftar desa...');
  const { data: btCat, error: catErr } = await supabase
    .from('document_categories')
    .select('id')
    .eq('code', 'BT')
    .single();
  if (catErr || !btCat) {
    console.error('Kategori BT tidak ditemukan:', catErr?.message);
    process.exit(1);
  }

  const { data: desaRows, error: desaErr } = await supabase
    .from('desa')
    .select('id, kode_desa')
    .limit(1000);
  if (desaErr || !desaRows) {
    console.error('Gagal mengambil daftar desa:', desaErr?.message);
    process.exit(1);
  }

  const desaMap = new Map(desaRows.map((d) => [String(d.kode_desa).trim(), d.id]));
  console.log(`Terpetakan ${desaMap.size} desa.`);

  const csvPath = path.resolve(process.cwd(), 'data/DATA KW 456 KAB SAMPANG - daftar keseluran.csv');
  console.log('Membaca CSV:', csvPath);
  const wb = XLSX.readFile(csvPath);
  const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', header: 1 }).slice(1);

  const uniqueRecords = new Map();
  let skippedNoDesa = 0;

  for (const r of rawRows) {
    const kodeDesa = String(r[0] ?? '').trim();
    const desaId = desaMap.get(kodeDesa);
    if (!desaId) {
      skippedNoDesa += 1;
      continue;
    }

    const rawHak = String(r[3] ?? '').trim();
    const hakNumber = /^\d+$/.test(rawHak) ? rawHak.padStart(5, '0') : rawHak;
    const tipeHak = String(r[11] ?? 'BT').trim() || 'BT';
    const docNumber = `${tipeHak}.${hakNumber}/${kodeDesa}`;

    if (uniqueRecords.has(docNumber)) continue;

    const rawNib = String(r[5] ?? '').trim();
    const bidangNumber =
      !rawNib || rawNib === '0' || rawNib === '#N/A'
        ? null
        : /^\d+$/.test(rawNib)
          ? rawNib.padStart(5, '0')
          : rawNib;

    const suratUkur = String(r[4] ?? '').trim();
    const yearMatch = suratUkur.match(/\/((?:19|20)\d{2})$/);
    const documentYear = yearMatch ? Number(yearMatch[1]) : null;

    uniqueRecords.set(docNumber, {
      category_id: btCat.id,
      desa_id: desaId,
      document_number: docNumber,
      hak_number: hakNumber,
      bidang_number: bidangNumber,
      document_year: documentYear,
      storage_location: 'Rak 2',
      status: 'Tersedia',
      notes: suratUkur ? `${tipeHak} • SU: ${suratUkur}` : tipeHak,
    });
  }

  const records = [...uniqueRecords.values()];
  console.log(`Siap mengimpor ${records.length} data BT unik (dilewati karena kode desa tidak cocok: ${skippedNoDesa}).`);

  const batchSize = 500;
  let inserted = 0;
  let skippedExisting = 0;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    const { error } = await supabase.from('documents').insert(batch);

    if (!error) {
      inserted += batch.length;
    } else if (error.code === '23505') {
      // Fallback per-baris jika ada duplikat document_number di batch ini
      for (const item of batch) {
        const { error: singleErr } = await supabase.from('documents').insert(item);
        if (!singleErr) inserted += 1;
        else if (singleErr.code === '23505') skippedExisting += 1;
        else {
          console.error(`\nGagal insert ${item.document_number}:`, singleErr.message);
        }
      }
    } else {
      console.error(`\nError pada batch ${i}..${i + batch.length}:`, error.message);
      process.exit(1);
    }

    const done = Math.min(i + batch.length, records.length);
    const pct = ((done / records.length) * 100).toFixed(1);
    process.stdout.write(`\rProgress: ${done}/${records.length} (${pct}%) | Baru: ${inserted} | Sudah ada: ${skippedExisting}`);
  }

  console.log('\nSelesai!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
