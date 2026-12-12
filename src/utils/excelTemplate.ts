import * as XLSX from 'xlsx';
import {Jenjang} from '../types/madita';

export type TemplateEntityKind =
  | 'siswa'
  | 'mapel'
  | 'wali_kelas'
  | 'guru'
  | 'penugasan'
  | 'nilai'
  | 'absensi'
  | 'absensi_bulanan';

export interface TemplateConfig {
  kind: TemplateEntityKind;
  title: string;
  fileNameBase: string;
  headers: string[];
  sampleRows: (string | number)[][];
  instructions: string[];
}

export const TEMPLATE_CONFIGS: Record<TemplateEntityKind, TemplateConfig> = {
  siswa: {
    kind: 'siswa',
    title: 'Template Data Santri / Siswa',
    fileNameBase: 'template_santri_radig_madita',
    headers: ['NIS', 'NISN', 'Nama Santri', 'L/P', 'Marhalah (Ula/Wustho)', 'Kelas', 'Nama Orang Tua/Wali'],
    sampleRows: [
      ['2601010', '0154200110', 'Ahmad Zaki Al-Fatih', 'L', 'Ula', 1, 'Bpk. H. Sulaiman'],
      ['2611010', '0103401110', 'Aisyah Humairoh', 'P', 'Wustho', 1, 'Bpk. Muh. Ridwan'],
    ],
    instructions: [
      'Kolom L/P diisi huruf L (Laki-laki) atau P (Perempuan).',
      'Kolom Marhalah diisi Ula (Kelas 1–6) atau Wustho (Kelas 1–3).',
      'NIS wajib unik untuk setiap santri.',
    ],
  },
  mapel: {
    kind: 'mapel',
    title: 'Template Mata Pelajaran (Tanpa Kode Mapel)',
    fileNameBase: 'template_mapel_radig_madita',
    headers: ['Nama Mata Pelajaran', 'Kelompok', 'Marhalah (Ula/Wustho)', 'Kelas', 'KKM'],
    sampleRows: [
      ['Fiqih Ibadah', 'Syariah', 'Ula', 1, 75],
      ['Nahwu Jurumiyyah', 'Alat', 'Ula', 4, 72],
      ['Fathul Qarib', 'Syariah', 'Wustho', 1, 75],
    ],
    instructions: [
      'Kode Mapel sudah dihapus sesuai ketentuan — cukup isi Nama Mata Pelajaran.',
      'Kelompok bisa diisi: Al-Quran, Hadits, Syariah, Akhlak, Alat, Bahasa, atau Sejarah.',
      'KKM diisi angka 0–100 (contoh: 75).',
    ],
  },
  wali_kelas: {
    kind: 'wali_kelas',
    title: 'Template Akun & Data Wali Kelas',
    fileNameBase: 'template_wali_kelas_radig_madita',
    headers: [
      'Nama Lengkap & Gelar',
      'NIP',
      'NIK',
      'Username',
      'Password',
      'Marhalah (Ula/Wustho)',
      'Kelas',
      'No HP',
    ],
    sampleRows: [
      ['Ust. Ahmad Hanafi, S.Pd.I', '198706122014021005', '3529151206870001', 'wali.ula2', '123456', 'Ula', 2, '085231001102'],
      ['Ustdh. Maulidah, S.Ag', '199004052018012002', '3529154504900003', 'wali.wustho2', '123456', 'Wustho', 2, '085231002102'],
    ],
    instructions: [
      'Kolom NIP dan NIK terpisah. Kolom NIP akan otomatis dicetak pada tanda tangan Raport.',
      'Username tidak boleh mengandung spasi dan harus berbeda dari username akun Guru Mapel.',
      'Pastikan kombinasi Marhalah & Kelas belum ditempati wali kelas lain.',
    ],
  },
  guru: {
    kind: 'guru',
    title: 'Template Akun Guru Mapel',
    fileNameBase: 'template_guru_mapel_radig_madita',
    headers: ['Nama Lengkap & Gelar', 'NIP', 'NIK', 'Username', 'Password', 'No HP'],
    sampleRows: [
      ['Ust. Saifullah, S.Pd.I', '198802112015011004', '3529151102880002', 'guru.saifullah', '123456', '085232008001'],
      ['Ustdh. Zahrotul Jannah, S.Pd', '199311252020032005', '3529156511930001', 'guru.zahro', '123456', '085232008002'],
    ],
    instructions: [
      'Satu akun Guru Mapel cukup 1x login untuk mengajar banyak mapel di berbagai kelas & lintas Marhalah (Ula & Wustho).',
      'Username Guru Mapel harus unik dan berbeda dari username akun Wali Kelas.',
    ],
  },
  penugasan: {
    kind: 'penugasan',
    title: 'Template Penugasan Guru Mapel',
    fileNameBase: 'template_penugasan_guru_radig_madita',
    headers: ['Username Guru', 'Nama Guru (Referensi)', 'Marhalah (Ula/Wustho)', 'Kelas', 'Nama Mata Pelajaran'],
    sampleRows: [
      ['guru.abdurrahman', 'Ust. Abdurrahman, S.Pd.I', 'Ula', 1, 'Fiqih Ibadah'],
      ['guru.abdurrahman', 'Ust. Abdurrahman, S.Pd.I', 'Wustho', 1, 'Fathul Qarib (Fiqih)'],
    ],
    instructions: [
      'Isi Username Guru sesuai akun guru yang sudah terdaftar di Data Guru.',
      'Nama Mata Pelajaran harus cocok dengan Mapel di Marhalah & Kelas yang bersangkutan.',
      'Satu guru dapat memiliki banyak baris penugasan lintas kelas maupun lintas Marhalah Ula & Wustho.',
    ],
  },
  nilai: {
    kind: 'nilai',
    title: 'Template Input Nilai Santri',
    fileNameBase: 'template_nilai_santri_radig_madita',
    headers: ['NIS', 'Nama Santri (Referensi)', 'Nilai Harian', 'Nilai UTS', 'Nilai UAS', 'Catatan Mapel'],
    sampleRows: [
      ['2601001', 'Ahmad Muzammil', 88, 86, 90, 'Bacaan tajwid tartil dan makhroj baik.'],
      ['2601002', 'Siti Fatimatuz Zahro', 92, 90, 94, 'Sangat aktif menghafal dan disiplin.'],
    ],
    instructions: [
      'Gunakan tombol Download Template dari halaman Input Nilai agar NIS dan Nama Santri otomatis terisi sesuai kelas aktif.',
      'Rentang Nilai Harian, UTS, dan UAS adalah angka 0–100.',
    ],
  },
  absensi: {
    kind: 'absensi',
    title: 'Template Absensi & Catatan Wali Kelas',
    fileNameBase: 'template_absensi_catatan_radig_madita',
    headers: [
      'NIS',
      'Nama Santri (Referensi)',
      'Sakit',
      'Izin',
      'Alpa',
      'Sikap Spiritual',
      'Sikap Sosial',
      'Catatan Wali Kelas',
      'Keputusan',
    ],
    sampleRows: [
      [
        '2601001',
        'Ahmad Muzammil',
        1,
        0,
        0,
        'Sangat Baik (Istiqamah shalat berjamaah)',
        'Baik (Sopan dan peduli sesama)',
        'Pertahankan semangat mengaji dan murojaah di rumah.',
        'Lanjut ke Semester Genap',
      ],
    ],
    instructions: [
      'Gunakan Download Template dari halaman Absensi & Catatan untuk mengisi daftar santri kelas terpilih secara otomatis.',
      'Kolom Sakit, Izin, Alpa diisi angka bulat (>= 0).',
    ],
  },
  absensi_bulanan: {
    kind: 'absensi_bulanan',
    title: 'Template Absensi Bulanan Santri',
    fileNameBase: 'template_absensi_bulanan_radig_madita',
    headers: ['NIS', 'Nama Santri (Referensi)', 'Sakit', 'Izin', 'Alpa'],
    sampleRows: [
      ['2601001', 'Ahmad Muzammil', 1, 0, 0],
      ['2601002', 'Siti Fatimatuz Zahro', 0, 0, 0],
    ],
    instructions: [
      'Pilih Semester dan Bulan terlebih dahulu di halaman Absensi sebelum mengimpor file ini.',
      'Kolom Sakit, Izin, dan Alpa diisi angka bulat (>= 0). Rekap semester otomatis dijumlahkan dari seluruh bulan.',
    ],
  },
};

export function normalizeCompareText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u2018\u2019\u201B\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeJenjang(val: unknown): Jenjang {
  const s = normalizeCompareText(val);
  if (
    s.includes('wustho') ||
    s.includes('wustha') ||
    s.includes('wusto') ||
    s.includes('wusta') ||
    s === 'w'
  ) {
    return 'Wustho';
  }
  return 'Ula';
}

export function parseKelasNumber(val: unknown, jenjang: Jenjang): number {
  const maxK = jenjang === 'Wustho' ? 3 : 6;
  const raw = String(val ?? '').trim().toUpperCase();
  if (!raw) return 1;

  const digitMatch = raw.match(/\d+/);
  if (digitMatch) {
    const n = Number(digitMatch[0]);
    if (Number.isFinite(n) && n >= 1) {
      return Math.min(maxK, Math.max(1, Math.round(n)));
    }
  }

  const romanMap: Record<string, number> = {
    VI: 6,
    V: 5,
    IV: 4,
    III: 3,
    II: 2,
    I: 1,
  };
  const tokens = raw.split(/[\s\-_./()]+/);
  for (const t of tokens) {
    if (romanMap[t] !== undefined) {
      return Math.min(maxK, Math.max(1, romanMap[t]));
    }
  }

  return 1;
}

export function parseNumberSafe(val: unknown, fallback = 0): number {
  const raw = String(val ?? '')
    .trim()
    .replace(',', '.')
    .replace(/[^\d.-]/g, '');
  if (!raw) return fallback;
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

export function downloadExcelTemplate(
  kind: TemplateEntityKind,
  customRows?: (string | number)[][],
  customFileSuffix?: string,
) {
  const cfg = TEMPLATE_CONFIGS[kind];
  const rows = customRows && customRows.length > 0 ? customRows : cfg.sampleRows;
  const aoa = [cfg.headers, ...rows];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!cols'] = cfg.headers.map((h, i) => {
    const maxDataLen = rows.reduce((m, r) => Math.max(m, String(r[i] ?? '').length), 0);
    return {wch: Math.max(h.length + 4, maxDataLen + 4, 14)};
  });

  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  const fileName = `${cfg.fileNameBase}${customFileSuffix ? `_${customFileSuffix}` : ''}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function downloadCsvTemplate(
  kind: TemplateEntityKind,
  customRows?: (string | number)[][],
  customFileSuffix?: string,
) {
  const cfg = TEMPLATE_CONFIGS[kind];
  const rows = customRows && customRows.length > 0 ? customRows : cfg.sampleRows;
  const allRows = [cfg.headers, ...rows];
  const csv = allRows
    .map((row) =>
      row
        .map((cell) => {
          const str = String(cell ?? '');
          return /[",\n;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(','),
    )
    .join('\n');

  const blob = new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${cfg.fileNameBase}${customFileSuffix ? `_${customFileSuffix}` : ''}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const HEADER_KEYWORDS = [
  'nis',
  'nisn',
  'nama',
  'santri',
  'siswa',
  'kelas',
  'marhalah',
  'jenjang',
  'mapel',
  'mata pelajaran',
  'kitab',
  'kelompok',
  'kkm',
  'username',
  'password',
  'nip',
  'nik',
  'guru',
  'wali',
  'harian',
  'uts',
  'uas',
  'sakit',
  'izin',
  'alpa',
];

function scoreHeaderRow(cells: string[]): number {
  let score = 0;
  for (const cell of cells) {
    const norm = normalizeCompareText(cell);
    if (!norm) continue;
    if (HEADER_KEYWORDS.some((kw) => norm === kw || norm.includes(kw))) {
      score += 3;
    } else if (norm.length <= 40 && !/^\d+$/.test(norm)) {
      score += 0.2;
    }
  }
  return score;
}

function parseDelimitedTextToMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLines = clean.split(/\r?\n/).slice(0, 5).join('\n');
  const semiCount = (firstLines.match(/;/g) || []).length;
  const commaCount = (firstLines.match(/,/g) || []).length;
  const tabCount = (firstLines.match(/\t/g) || []).length;

  let delimiter = ',';
  if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';
  else if (semiCount > commaCount) delimiter = ';';

  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(current.trim());
      current = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(current.trim());
      rows.push(row);
      row = [];
      current = '';
    } else if (ch === '\n') {
      row.push(current.trim());
      rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    rows.push(row);
  }

  return rows;
}

function matrixToRecords(matrix: unknown[][]): {records: Record<string, string>[]; headerScore: number} {
  const strRows = matrix
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
    .filter((r) => r.some((c) => c !== ''));

  if (strRows.length < 2) {
    return {records: [], headerScore: 0};
  }

  let bestIdx = 0;
  let bestScore = -1;
  const scanLimit = Math.min(strRows.length - 1, 15);
  for (let i = 0; i < scanLimit; i++) {
    const nonEmptyCount = strRows[i].filter((c) => c !== '').length;
    if (nonEmptyCount < 2) continue;
    const sc = scoreHeaderRow(strRows[i]);
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }

  const rawHeaders = strRows[bestIdx];
  const seenKeys = new Map<string, number>();
  const headers = rawHeaders.map((h, idx) => {
    const base = normalizeCompareText(h) || `kolom_${idx + 1}`;
    const count = seenKeys.get(base) || 0;
    seenKeys.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const records: Record<string, string>[] = [];
  for (let r = bestIdx + 1; r < strRows.length; r++) {
    const cells = strRows[r];
    const obj: Record<string, string> = {};
    let nonEmptyNonNo = 0;
    for (let c = 0; c < headers.length; c++) {
      const val = String(cells[c] ?? '').trim();
      obj[headers[c]] = val;
      if (val !== '' && headers[c] !== 'no' && headers[c] !== 'no.' && headers[c] !== 'nomor') {
        nonEmptyNonNo++;
      }
    }
    if (nonEmptyNonNo > 0) {
      records.push(obj);
    }
  }

  return {records, headerScore: bestScore};
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, string>[]> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
    const text = await file.text();
    const matrix = parseDelimitedTextToMatrix(text);
    const {records} = matrixToRecords(matrix);
    return records;
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, {type: 'array'});
  if (!wb.SheetNames || wb.SheetNames.length === 0) return [];

  let bestRecords: Record<string, string>[] = [];
  let bestScore = -1;

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: false,
      defval: '',
    });
    const {records, headerScore} = matrixToRecords(matrix);
    if (
      records.length > 0 &&
      (headerScore > bestScore || (headerScore === bestScore && records.length > bestRecords.length))
    ) {
      bestScore = headerScore;
      bestRecords = records;
    }
  }

  return bestRecords;
}

function normalizeHeaderSlug(key: string): string {
  return key
    .toLowerCase()
    .replace(/[_./\\()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickField(
  row: Record<string, string>,
  candidates: string[],
  excludeSubstrings: string[] = [],
): string {
  const entries = Object.entries(row);
  const excludes = excludeSubstrings.map((e) => e.toLowerCase());

  const isExcluded = (k: string) => {
    const kl = k.toLowerCase();
    return excludes.some((ex) => kl.includes(ex));
  };

  // 1. Exact key match (case-insensitive)
  for (const c of candidates) {
    const lc = normalizeCompareText(c);
    if (row[lc] !== undefined && row[lc] !== '' && !isExcluded(lc)) {
      return row[lc].trim();
    }
  }

  // 2. Normalized slug exact match (e.g. "Nama_Lengkap" == "Nama Lengkap")
  for (const c of candidates) {
    const targetSlug = normalizeHeaderSlug(c);
    const match = entries.find(
      ([k, v]) => v !== '' && !isExcluded(k) && normalizeHeaderSlug(k) === targetSlug,
    );
    if (match) return match[1].trim();
  }

  // 3. Partial substring match (respecting excludes)
  for (const c of candidates) {
    const targetSlug = normalizeHeaderSlug(c);
    const match = entries.find(([k, v]) => {
      if (v === '' || isExcluded(k)) return false;
      const slug = normalizeHeaderSlug(k);
      return slug.includes(targetSlug) || k.toLowerCase().includes(c.toLowerCase());
    });
    if (match) return match[1].trim();
  }

  return '';
}
