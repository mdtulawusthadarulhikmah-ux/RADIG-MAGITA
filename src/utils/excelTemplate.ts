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
      'Username tidak boleh mengandung spasi (gunakan huruf, angka, titik, atau garis bawah).',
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
      'Satu akun Guru Mapel dapat ditugaskan mengajar di berbagai kelas dan lintas Marhalah (Ula & Wustho).',
      'Username wajib unik untuk keperluan login Guru Mapel.',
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

export function normalizeJenjang(val: unknown): Jenjang {
  const s = String(val ?? '').trim().toLowerCase();
  if (s.includes('wustho') || s === 'w') return 'Wustho';
  return 'Ula';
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

export async function parseSpreadsheetFile(file: File): Promise<Record<string, string>[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, {type: 'array'});
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const ws = wb.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {defval: ''});

  return rawRows
    .map((row) => {
      const normalized: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        const cleanKey = k.trim().toLowerCase();
        normalized[cleanKey] = String(v ?? '').trim();
      }
      return normalized;
    })
    .filter((row) => Object.values(row).some((val) => val !== ''));
}

export function pickField(row: Record<string, string>, candidates: string[]): string {
  for (const c of candidates) {
    const lc = c.toLowerCase();
    if (row[lc] !== undefined && row[lc] !== '') return row[lc];
  }
  const entries = Object.entries(row);
  for (const c of candidates) {
    const lc = c.toLowerCase();
    const match = entries.find(([k]) => k.includes(lc));
    if (match && match[1] !== '') return match[1];
  }
  return '';
}
