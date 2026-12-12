import {DEFAULT_IDENTITAS_PER_MARHALAH} from '../data/seedData';
import {
  AppData,
  AttendanceNote,
  Guru,
  Jenjang,
  MarhalahIdentitas,
  MonthlyAttendance,
  OperatorUser,
  ScoreEntry,
  Semester,
  Student,
  Subject,
  TeachingAssignment,
  WaliKelas,
} from '../types/madita';
import {calculateNilaiAkhir, getPredikat, mergeAppDataWithDefaults} from './raportHelpers';

export const GOOGLE_APPS_SCRIPT_CODE = `// =========================================================================
// RADIG-MADITA — GOOGLE APPS SCRIPT BACKEND (REVISI LENGKAP)
// Madrasah Diniyyah Takmiliyyah Ula & Wustho Darul Hikmah
// =========================================================================
// Petunjuk Deploy:
// 1. Buka Google Spreadsheet -> Ekstensi -> Apps Script
// 2. Ganti seluruh kode di Code.gs dengan script ini
// 3. Klik Terapkan (Deploy) -> Deployment Baru -> Jenis: Aplikasi Web
// 4. Jalankan sebagai: Saya (Me) | Yang memiliki akses: Siapa saja (Anyone)
// 5. Salin URL Web App lalu tempelkan pada menu Pengaturan Spreadsheet di RADIG-MADITA
// =========================================================================

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('RADIG-MADITA')
      .addItem('Siapkan Semua Tab Sheet', 'setupAllSheets_')
      .addToUi();
  } catch (err) {
    // Abaikan jika dipanggil di luar konteks UI Spreadsheet
  }
}

function setupAllSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_HEADERS).forEach(function (name) {
    getOrCreateSheet_(ss, name);
  });
}

function doGet(e) {
  return handleRequest_(e, null);
}

function doPost(e) {
  var body = null;
  try {
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    return jsonResponse_({ status: 'error', message: 'JSON tidak valid: ' + err.message });
  }
  return handleRequest_(e, body);
}

function handleRequest_(e, body) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var action = (body && body.action) || (e && e.parameter && e.parameter.action) || 'getAllData';
    if (action === 'ping') {
      return jsonResponse_({
        status: 'ok',
        app: 'RADIG-MADITA',
        spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName(),
        timestamp: new Date().toISOString()
      });
    }
    if (action === 'getAllData') {
      return jsonResponse_(getAllData_());
    }
    locked = lock.tryLock(15000);
    if (!locked) {
      return jsonResponse_({ status: 'error', message: 'Spreadsheet sedang sibuk, silakan coba beberapa detik lagi.' });
    }
    if (action === 'syncAll') {
      syncAll_(body);
      return jsonResponse_({ status: 'ok', message: 'Semua data berhasil disinkronkan ke Spreadsheet.' });
    }
    if (action === 'saveUser') {
      return jsonResponse_(saveUser_(body.user));
    }
    if (action === 'deleteUser') {
      return jsonResponse_(deleteUser_(body.idUser, body.role));
    }
    return jsonResponse_({ status: 'error', message: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ status: 'error', message: err.toString() });
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

var SHEET_HEADERS = {
  Pengaturan: ['Key', 'Value'],
  Users: ['ID_User', 'Role', 'Username', 'Password', 'Nama_Lengkap', 'NIP', 'NIK', 'Jenjang', 'Kelas', 'No_HP'],
  WaliKelas: ['ID_Wali', 'Nama_Lengkap', 'NIP', 'NIK', 'Username', 'Password', 'Jenjang', 'Kelas', 'No_HP'],
  Guru: ['ID_Guru', 'Nama_Lengkap', 'NIP', 'NIK', 'Username', 'Password', 'No_HP'],
  Siswa: ['ID_Siswa', 'NIS', 'NISN', 'Nama_Lengkap', 'JK', 'Jenjang', 'Kelas', 'Nama_Wali'],
  Mapel: ['ID_Mapel', 'Nama_Mapel', 'Kelompok', 'Jenjang', 'Kelas', 'KKM'],
  Penugasan_Guru: ['ID_Penugasan', 'ID_Guru', 'Jenjang', 'Kelas', 'ID_Mapel'],
  Nilai: ['ID_Nilai', 'ID_Siswa', 'ID_Mapel', 'Jenjang', 'Kelas', 'Semester', 'Tahun_Ajaran', 'Harian', 'UTS', 'UAS', 'Nilai_Akhir', 'Predikat', 'Catatan'],
  Absensi_Bulanan: ['ID_Bulanan', 'ID_Siswa', 'Semester', 'Tahun_Ajaran', 'Bulan', 'Sakit', 'Izin', 'Alpa'],
  Absensi_Catatan: ['ID_Catatan', 'ID_Siswa', 'Semester', 'Tahun_Ajaran', 'Sakit', 'Izin', 'Alpa', 'Manual_Total', 'Sikap_Spiritual', 'Sikap_Sosial', 'Catatan_Wali', 'Keputusan']
};

function getOrCreateSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  var expected = SHEET_HEADERS[name];
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (expected && expected.length) {
      sheet.getRange(1, 1, 1, expected.length).setValues([expected]).setFontWeight('bold');
    }
    return sheet;
  }
  migrateHeadersIfNeeded_(sheet, expected);
  return sheet;
}

// Migrasi otomatis header lama agar Nama_Lengkap tidak pernah bergeser ke kolom Password
function migrateHeadersIfNeeded_(sheet, expected) {
  if (!expected || expected.length === 0) return;
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    sheet.getRange(1, 1, 1, expected.length).setValues([expected]).setFontWeight('bold');
    return;
  }
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var same = currentHeaders.length === expected.length && expected.every(function (h, idx) {
    return currentHeaders[idx] === h;
  });
  if (same) return;

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var migrated = [expected];
  for (var r = 1; r < values.length; r++) {
    var rowMap = {};
    for (var c = 0; c < currentHeaders.length; c++) {
      if (currentHeaders[c]) rowMap[currentHeaders[c]] = values[r][c];
    }
    var newRow = expected.map(function (colName) {
      return rowMap[colName] !== undefined ? rowMap[colName] : '';
    });
    migrated.push(newRow);
  }
  sheet.clearContents();
  sheet.getRange(1, 1, migrated.length, expected.length).setValues(migrated);
  sheet.getRange(1, 1, 1, expected.length).setFontWeight('bold');
}

function writeObjectsByHeaders_(sheet, headers, objects) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  if (!objects || objects.length === 0) return;
  var rows = objects.map(function (obj) {
    return headers.map(function (h) {
      var val = obj[h];
      return val === undefined || val === null ? '' : val;
    });
  });
  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function readSheetObjects_(ss, name) {
  var sheet = getOrCreateSheet_(ss, name);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var result = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var hasValue = row.some(function (cell) { return cell !== '' && cell !== null; });
    if (!hasValue) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = row[c];
    }
    result.push(obj);
  }
  return result;
}

function saveUser_(user) {
  if (!user || !user.Username) throw new Error('Username wajib diisi.');
  if (String(user.Username).indexOf(' ') !== -1) throw new Error('Username tidak boleh mengandung spasi.');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet_(ss, 'Users');
  var rows = readSheetObjects_(ss, 'Users');
  var idTarget = String(user.ID_User || '');
  var roleTarget = String(user.Role || 'guru_mapel');
  var found = false;
  var updated = rows.map(function (r) {
    if (String(r.ID_User) === idTarget && String(r.Role) === roleTarget) {
      found = true;
      return user;
    }
    return r;
  });
  if (!found) updated.push(user);
  writeObjectsByHeaders_(sheet, SHEET_HEADERS.Users, updated);
  return { status: 'ok', user: user };
}

function deleteUser_(idUser, role) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet_(ss, 'Users');
  var rows = readSheetObjects_(ss, 'Users');
  var filtered = rows.filter(function (r) {
    if (role) {
      return !(String(r.ID_User) === String(idUser) && String(r.Role) === String(role));
    }
    return String(r.ID_User) !== String(idUser);
  });
  writeObjectsByHeaders_(sheet, SHEET_HEADERS.Users, filtered);
  return { status: 'ok', removedCount: rows.length - filtered.length };
}

function getAllData_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var settingsRows = readSheetObjects_(ss, 'Pengaturan');
  var settingsObj = {};
  settingsRows.forEach(function (r) {
    if (r.Key) settingsObj[String(r.Key)] = r.Value;
  });

  return {
    status: 'ok',
    settings: settingsObj,
    users: readSheetObjects_(ss, 'Users'),
    waliKelas: readSheetObjects_(ss, 'WaliKelas'),
    guru: readSheetObjects_(ss, 'Guru'),
    siswa: readSheetObjects_(ss, 'Siswa'),
    mapel: readSheetObjects_(ss, 'Mapel'),
    penugasan: readSheetObjects_(ss, 'Penugasan_Guru'),
    nilai: readSheetObjects_(ss, 'Nilai'),
    absensiBulanan: readSheetObjects_(ss, 'Absensi_Bulanan'),
    absensi: readSheetObjects_(ss, 'Absensi_Catatan')
  };
}

function syncAll_(payload) {
  if (!payload) throw new Error('Payload sinkronisasi kosong.');
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var pengaturanRows = [];
  var st = payload.settings || {};
  pengaturanRows.push({ Key: 'Tahun_Ajaran', Value: st.Tahun_Ajaran || '2026/2027' });
  pengaturanRows.push({ Key: 'Semester_Aktif', Value: st.Semester_Aktif || 'Ganjil' });
  pengaturanRows.push({ Key: 'Auto_Sync', Value: st.Auto_Sync === false ? 'TIDAK' : 'YA' });
  var he = st.hariEfektifPerSemester || {};
  pengaturanRows.push({ Key: 'Hari_Efektif_Ganjil', Value: he.Ganjil !== undefined ? he.Ganjil : 120 });
  pengaturanRows.push({ Key: 'Hari_Efektif_Genap', Value: he.Genap !== undefined ? he.Genap : 120 });

  var idJenjang = st.identitasPerMarhalah || {};
  var logoUla = (idJenjang.Ula && idJenjang.Ula.logoDataUrl) ? idJenjang.Ula.logoDataUrl : '';
  var logoWustho = (idJenjang.Wustho && idJenjang.Wustho.logoDataUrl) ? idJenjang.Wustho.logoDataUrl : '';

  var cleanUla = Object.assign({}, idJenjang.Ula || {});
  var cleanWustho = Object.assign({}, idJenjang.Wustho || {});
  delete cleanUla.logoDataUrl;
  delete cleanWustho.logoDataUrl;

  pengaturanRows.push({ Key: 'Identitas_Jenjang', Value: JSON.stringify({ Ula: cleanUla, Wustho: cleanWustho }) });
  pengaturanRows.push({ Key: 'Logo_Ula', Value: logoUla });
  pengaturanRows.push({ Key: 'Logo_Wustho', Value: logoWustho });

  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Pengaturan'), SHEET_HEADERS.Pengaturan, pengaturanRows);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Users'), SHEET_HEADERS.Users, payload.users || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'WaliKelas'), SHEET_HEADERS.WaliKelas, payload.waliKelas || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Guru'), SHEET_HEADERS.Guru, payload.guru || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Siswa'), SHEET_HEADERS.Siswa, payload.siswa || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Mapel'), SHEET_HEADERS.Mapel, payload.mapel || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Penugasan_Guru'), SHEET_HEADERS.Penugasan_Guru, payload.penugasan || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Nilai'), SHEET_HEADERS.Nilai, payload.nilai || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Absensi_Bulanan'), SHEET_HEADERS.Absensi_Bulanan, payload.absensiBulanan || []);
  writeObjectsByHeaders_(getOrCreateSheet_(ss, 'Absensi_Catatan'), SHEET_HEADERS.Absensi_Catatan, payload.absensi || []);
}
`;

export interface SpreadsheetSyncPayload {
  action: 'syncAll';
  settings: {
    Tahun_Ajaran: string;
    Semester_Aktif: Semester;
    Auto_Sync: boolean;
    hariEfektifPerSemester: Record<Semester, number>;
    identitasPerMarhalah: Record<Jenjang, MarhalahIdentitas>;
  };
  users: Record<string, string | number>[];
  waliKelas: Record<string, string | number>[];
  guru: Record<string, string | number>[];
  siswa: Record<string, string | number>[];
  mapel: Record<string, string | number>[];
  penugasan: Record<string, string | number>[];
  nilai: Record<string, string | number>[];
  absensiBulanan: Record<string, string | number>[];
  absensi: Record<string, string | number>[];
}

export function buildSpreadsheetPayload(data: AppData): SpreadsheetSyncPayload {
  const users: Record<string, string | number>[] = [
    ...data.operatorUsers.map((op) => ({
      ID_User: op.id,
      Role: 'operator',
      Username: op.username,
      Password: op.password,
      Nama_Lengkap: op.nama,
      NIP: op.nip || '',
      NIK: '',
      Jenjang: '',
      Kelas: '',
      No_HP: '',
    })),
    ...data.waliKelasList.map((wk) => ({
      ID_User: wk.id,
      Role: 'wali_kelas',
      Username: wk.username,
      Password: wk.password,
      Nama_Lengkap: wk.nama,
      NIP: wk.nip || '',
      NIK: wk.nik || '',
      Jenjang: wk.jenjang,
      Kelas: wk.kelas,
      No_HP: wk.noHp || '',
    })),
    ...data.guruList.map((gr) => ({
      ID_User: gr.id,
      Role: 'guru_mapel',
      Username: gr.username,
      Password: gr.password,
      Nama_Lengkap: gr.nama,
      NIP: gr.nip || '',
      NIK: gr.nik || '',
      Jenjang: '',
      Kelas: '',
      No_HP: gr.noHp || '',
    })),
  ];

  return {
    action: 'syncAll',
    settings: {
      Tahun_Ajaran: data.settings.tahunAjaran,
      Semester_Aktif: data.settings.semesterAktif,
      Auto_Sync: data.settings.autoSync !== false,
      hariEfektifPerSemester: data.settings.hariEfektifPerSemester || {Ganjil: 120, Genap: 120},
      identitasPerMarhalah: data.settings.identitasPerMarhalah,
    },
    users,
    waliKelas: data.waliKelasList.map((wk) => ({
      ID_Wali: wk.id,
      Nama_Lengkap: wk.nama,
      NIP: wk.nip || '',
      NIK: wk.nik || '',
      Username: wk.username,
      Password: wk.password,
      Jenjang: wk.jenjang,
      Kelas: wk.kelas,
      No_HP: wk.noHp || '',
    })),
    guru: data.guruList.map((gr) => ({
      ID_Guru: gr.id,
      Nama_Lengkap: gr.nama,
      NIP: gr.nip || '',
      NIK: gr.nik || '',
      Username: gr.username,
      Password: gr.password,
      No_HP: gr.noHp || '',
    })),
    siswa: data.students.map((st) => ({
      ID_Siswa: st.id,
      NIS: st.nis,
      NISN: st.nisn,
      Nama_Lengkap: st.nama,
      JK: st.jenisKelamin,
      Jenjang: st.jenjang,
      Kelas: st.kelas,
      Nama_Wali: st.namaWali,
    })),
    mapel: data.subjects.map((mp) => ({
      ID_Mapel: mp.id,
      Nama_Mapel: mp.nama,
      Kelompok: mp.kelompok,
      Jenjang: mp.jenjang,
      Kelas: mp.kelas,
      KKM: mp.kkm,
    })),
    penugasan: data.assignments.map((asg) => ({
      ID_Penugasan: asg.id,
      ID_Guru: asg.guruId,
      Jenjang: asg.jenjang,
      Kelas: asg.kelas,
      ID_Mapel: asg.mapelId,
    })),
    nilai: data.scores.map((sc) => ({
      ID_Nilai: sc.id,
      ID_Siswa: sc.studentId,
      ID_Mapel: sc.mapelId,
      Jenjang: sc.jenjang,
      Kelas: sc.kelas,
      Semester: sc.semester,
      Tahun_Ajaran: sc.tahunAjaran,
      Harian: sc.nilaiHarian,
      UTS: sc.nilaiUts,
      UAS: sc.nilaiUas,
      Nilai_Akhir: sc.nilaiAkhir,
      Predikat: sc.predikat,
      Catatan: sc.catatan || '',
    })),
    absensiBulanan: (data.monthlyAttendance || []).map((ma) => ({
      ID_Bulanan: ma.id,
      ID_Siswa: ma.studentId,
      Semester: ma.semester,
      Tahun_Ajaran: ma.tahunAjaran,
      Bulan: ma.bulan,
      Sakit: ma.sakit,
      Izin: ma.izin,
      Alpa: ma.alpa,
    })),
    absensi: data.attendanceNotes.map((att) => ({
      ID_Catatan: att.id,
      ID_Siswa: att.studentId,
      Semester: att.semester,
      Tahun_Ajaran: att.tahunAjaran,
      Sakit: att.sakit,
      Izin: att.izin,
      Alpa: att.alpa,
      Manual_Total: att.manualTotal ? 'YA' : '',
      Sikap_Spiritual: att.sikapSpiritual,
      Sikap_Sosial: att.sikapSosial,
      Catatan_Wali: att.catatanWali,
      Keputusan: att.keputusanNaik || '',
    })),
  };
}

export async function testSpreadsheetConnection(url: string): Promise<{spreadsheet: string; timestamp: string}> {
  const endpoint = url.trim();
  if (!endpoint) throw new Error('URL Web App Apps Script belum diisi.');
  const separator = endpoint.includes('?') ? '&' : '?';
  const response = await fetch(`${endpoint}${separator}action=ping`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat menghubungi Web App Apps Script.`);
  }
  const json = await response.json();
  if (!json || json.status !== 'ok') {
    throw new Error(json?.message || 'Respons ping Apps Script tidak valid.');
  }
  return {
    spreadsheet: String(json.spreadsheet || 'Google Spreadsheet'),
    timestamp: String(json.timestamp || new Date().toISOString()),
  };
}

export async function pushDataToSpreadsheet(url: string, data: AppData): Promise<void> {
  const endpoint = url.trim();
  if (!endpoint) throw new Error('URL Web App Apps Script belum diisi.');
  const payload = buildSpreadsheetPayload(data);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengirim data ke Spreadsheet.`);
  }
  const resJson = await response.json().catch(() => null);
  if (resJson && resJson.status === 'error') {
    throw new Error(resJson.message || 'Gagal menyimpan data di Google Apps Script.');
  }
}

const SYNC_CONFIG_STORAGE_KEY = 'radig_madita_sync_config';

export function saveSyncConfig(appsScriptUrl: string, autoSync: boolean): void {
  try {
    const cleanUrl = appsScriptUrl.trim();
    localStorage.setItem(
      SYNC_CONFIG_STORAGE_KEY,
      JSON.stringify({appsScriptUrl: cleanUrl, autoSync}),
    );
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

export function loadSyncConfig(): {appsScriptUrl: string; autoSync: boolean; fromQuery: boolean} {
  let savedUrl = '';
  let savedAutoSync = true;
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {appsScriptUrl?: string; autoSync?: boolean};
      if (typeof parsed.appsScriptUrl === 'string') savedUrl = parsed.appsScriptUrl.trim();
      if (typeof parsed.autoSync === 'boolean') savedAutoSync = parsed.autoSync;
    }
  } catch {
    // Abaikan
  }

  let fromQuery = false;
  try {
    const params = new URLSearchParams(window.location.search);
    const sheetParam = params.get('sheet')?.trim();
    const autoParam = params.get('autosync');
    if (sheetParam) {
      savedUrl = sheetParam;
      fromQuery = true;
    }
    if (autoParam === '0' || autoParam === 'false') {
      savedAutoSync = false;
    } else if (autoParam === '1' || autoParam === 'true') {
      savedAutoSync = true;
    }
    if (fromQuery) {
      saveSyncConfig(savedUrl, savedAutoSync);
    }
  } catch {
    // Abaikan
  }

  return {appsScriptUrl: savedUrl, autoSync: savedAutoSync, fromQuery};
}

export function resolveShareableAppBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-');
  const pathname = window.location.pathname === '/index.html' ? '/' : window.location.pathname;
  return `${origin}${pathname}`;
}

export function buildShareableSpreadsheetAppUrl(appsScriptUrl: string, autoSync: boolean): string {
  const cleanUrl = appsScriptUrl.trim();
  const baseUrl = resolveShareableAppBaseUrl();
  if (!cleanUrl) return baseUrl;
  return `${baseUrl}?sheet=${encodeURIComponent(cleanUrl)}&autosync=${autoSync ? '1' : '0'}`;
}

export async function fetchPublicSpreadsheetConfig(): Promise<{
  appsScriptUrl: string;
  autoSync: boolean;
} | null> {
  try {
    const res = await fetch(`./spreadsheet-config.json?_t=${Date.now()}`);
    if (!res.ok) return null;
    const json = (await res.json()) as {appsScriptUrl?: string; autoSync?: boolean};
    const url = typeof json?.appsScriptUrl === 'string' ? json.appsScriptUrl.trim() : '';
    if (!url) return null;
    return {
      appsScriptUrl: url,
      autoSync: typeof json.autoSync === 'boolean' ? json.autoSync : true,
    };
  } catch {
    return null;
  }
}

export async function pullDataFromSpreadsheet(
  url: string,
  currentData: AppData,
  options?: {skipIfEmpty?: boolean; preserveOperatorAuth?: boolean},
): Promise<AppData> {
  const endpoint = url.trim();
  if (!endpoint) throw new Error('URL Web App Apps Script belum diisi.');
  const separator = endpoint.includes('?') ? '&' : '?';
  const response = await fetch(`${endpoint}${separator}action=getAllData&_t=${Date.now()}`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat membaca data dari Spreadsheet.`);
  }
  const json = await response.json();
  if (!json || json.status === 'error') {
    throw new Error(json?.message || 'Respons Apps Script tidak valid.');
  }

  let parsedIdentitas: Partial<Record<Jenjang, Partial<MarhalahIdentitas>>> = {};
  if (json.settings?.Identitas_Jenjang) {
    try {
      parsedIdentitas = JSON.parse(String(json.settings.Identitas_Jenjang));
    } catch {
      parsedIdentitas = {};
    }
  }

  const hasLogoUlaKey =
    json.settings && Object.prototype.hasOwnProperty.call(json.settings, 'Logo_Ula');
  const hasLogoWusthoKey =
    json.settings && Object.prototype.hasOwnProperty.call(json.settings, 'Logo_Wustho');
  const logoUla = hasLogoUlaKey
    ? String(json.settings.Logo_Ula || '')
    : currentData.settings.identitasPerMarhalah.Ula.logoDataUrl;
  const logoWustho = hasLogoWusthoKey
    ? String(json.settings.Logo_Wustho || '')
    : currentData.settings.identitasPerMarhalah.Wustho.logoDataUrl;

  const usersArr = Array.isArray(json.users) ? json.users : [];
  const operatorUsers: OperatorUser[] = usersArr
    .filter((u: Record<string, unknown>) => String(u.Role || '').toLowerCase() === 'operator')
    .map((u: Record<string, unknown>, idx: number) => ({
      id: String(u.ID_User || `op-${idx + 1}`),
      username: String(u.Username || 'admin'),
      password: String(u.Password || '123'),
      nama: String(u.Nama_Lengkap || 'Operator Madrasah'),
      nip: String(u.NIP || ''),
    }));

  const waliRows = Array.isArray(json.waliKelas) && json.waliKelas.length > 0
    ? json.waliKelas
    : usersArr.filter((u: Record<string, unknown>) => String(u.Role || '').toLowerCase() === 'wali_kelas');

  const waliKelasList: WaliKelas[] = waliRows.map((w: Record<string, unknown>, idx: number) => ({
    id: String(w.ID_Wali || w.ID_User || `wk-${idx + 1}`),
    nama: String(w.Nama_Lengkap || ''),
    nip: String(w.NIP || ''),
    nik: String(w.NIK || ''),
    username: String(w.Username || ''),
    password: String(w.Password || ''),
    jenjang: String(w.Jenjang || '').toLowerCase().includes('wustho') ? 'Wustho' : 'Ula',
    kelas: Number(w.Kelas) || 1,
    noHp: String(w.No_HP || ''),
  }));

  const guruRows = Array.isArray(json.guru) && json.guru.length > 0
    ? json.guru
    : usersArr.filter((u: Record<string, unknown>) => String(u.Role || '').toLowerCase() === 'guru_mapel');

  const guruList: Guru[] = guruRows.map((g: Record<string, unknown>, idx: number) => ({
    id: String(g.ID_Guru || g.ID_User || `gr-${idx + 1}`),
    nama: String(g.Nama_Lengkap || ''),
    nip: String(g.NIP || ''),
    nik: String(g.NIK || ''),
    username: String(g.Username || ''),
    password: String(g.Password || ''),
    noHp: String(g.No_HP || ''),
  }));

  const students: Student[] = (Array.isArray(json.siswa) ? json.siswa : []).map(
    (s: Record<string, unknown>, idx: number) => ({
      id: String(s.ID_Siswa || `st-${idx + 1}`),
      nis: String(s.NIS || ''),
      nisn: String(s.NISN || ''),
      nama: String(s.Nama_Lengkap || ''),
      jenisKelamin: String(s.JK || 'L').toUpperCase() === 'P' ? 'P' : 'L',
      jenjang: String(s.Jenjang || '').toLowerCase().includes('wustho') ? 'Wustho' : 'Ula',
      kelas: Number(s.Kelas) || 1,
      namaWali: String(s.Nama_Wali || ''),
    }),
  );

  const subjects: Subject[] = (Array.isArray(json.mapel) ? json.mapel : []).map(
    (m: Record<string, unknown>, idx: number) => ({
      id: String(m.ID_Mapel || `mp-${idx + 1}`),
      nama: String(m.Nama_Mapel || ''),
      kelompok: String(m.Kelompok || 'Umum'),
      jenjang: String(m.Jenjang || '').toLowerCase().includes('wustho') ? 'Wustho' : 'Ula',
      kelas: Number(m.Kelas) || 1,
      kkm: Number(m.KKM) || 75,
    }),
  );

  const assignments: TeachingAssignment[] = (Array.isArray(json.penugasan) ? json.penugasan : []).map(
    (p: Record<string, unknown>, idx: number) => ({
      id: String(p.ID_Penugasan || `as-${idx + 1}`),
      guruId: String(p.ID_Guru || ''),
      jenjang: String(p.Jenjang || '').toLowerCase().includes('wustho') ? 'Wustho' : 'Ula',
      kelas: Number(p.Kelas) || 1,
      mapelId: String(p.ID_Mapel || ''),
    }),
  );

  const scores: ScoreEntry[] = (Array.isArray(json.nilai) ? json.nilai : []).map(
    (n: Record<string, unknown>, idx: number) => {
      const h = Number(n.Harian) || 0;
      const u = Number(n.UTS) || 0;
      const a = Number(n.UAS) || 0;
      const na = Number(n.Nilai_Akhir) || calculateNilaiAkhir(h, u, a);
      return {
        id: String(n.ID_Nilai || `sc-${idx + 1}`),
        studentId: String(n.ID_Siswa || ''),
        mapelId: String(n.ID_Mapel || ''),
        jenjang: String(n.Jenjang || '').toLowerCase().includes('wustho') ? 'Wustho' : 'Ula',
        kelas: Number(n.Kelas) || 1,
        semester: String(n.Semester || '') === 'Genap' ? 'Genap' : 'Ganjil',
        tahunAjaran: String(n.Tahun_Ajaran || currentData.settings.tahunAjaran),
        nilaiHarian: h,
        nilaiUts: u,
        nilaiUas: a,
        nilaiAkhir: na,
        predikat: (['A', 'B', 'C', 'D'].includes(String(n.Predikat))
          ? String(n.Predikat)
          : getPredikat(na)) as 'A' | 'B' | 'C' | 'D',
        catatan: String(n.Catatan || ''),
      };
    },
  );

  const monthlyAttendance: MonthlyAttendance[] = (
    Array.isArray(json.absensiBulanan) ? json.absensiBulanan : []
  ).map((m: Record<string, unknown>, idx: number) => ({
    id: String(m.ID_Bulanan || `ma-${idx + 1}`),
    studentId: String(m.ID_Siswa || ''),
    semester: String(m.Semester || '') === 'Genap' ? 'Genap' : 'Ganjil',
    tahunAjaran: String(m.Tahun_Ajaran || currentData.settings.tahunAjaran),
    bulan: String(m.Bulan || 'Juli'),
    sakit: Number(m.Sakit) || 0,
    izin: Number(m.Izin) || 0,
    alpa: Number(m.Alpa) || 0,
  }));

  const attendanceNotes: AttendanceNote[] = (Array.isArray(json.absensi) ? json.absensi : []).map(
    (a: Record<string, unknown>, idx: number) => ({
      id: String(a.ID_Catatan || `att-${idx + 1}`),
      studentId: String(a.ID_Siswa || ''),
      semester: String(a.Semester || '') === 'Genap' ? 'Genap' : 'Ganjil',
      tahunAjaran: String(a.Tahun_Ajaran || currentData.settings.tahunAjaran),
      sakit: Number(a.Sakit) || 0,
      izin: Number(a.Izin) || 0,
      alpa: Number(a.Alpa) || 0,
      manualTotal:
        String(a.Manual_Total || '').toUpperCase() === 'YA' || a.Manual_Total === true,
      sikapSpiritual: String(a.Sikap_Spiritual || ''),
      sikapSosial: String(a.Sikap_Sosial || ''),
      catatanWali: String(a.Catatan_Wali || ''),
      keputusanNaik: String(a.Keputusan || ''),
    }),
  );

  const isSpreadsheetEmpty =
    students.length === 0 &&
    subjects.length === 0 &&
    guruList.length === 0 &&
    waliKelasList.length === 0 &&
    operatorUsers.length === 0;

  if (isSpreadsheetEmpty) {
    if (options?.skipIfEmpty) {
      return {
        ...currentData,
        settings: {
          ...currentData.settings,
          appsScriptUrl: endpoint,
        },
      };
    }
    throw new Error(
      'Spreadsheet masih kosong. Klik "Kirim ke Spreadsheet" terlebih dahulu untuk mengisi data awal.',
    );
  }

  const pulledAutoSync =
    json.settings?.Auto_Sync !== undefined && json.settings?.Auto_Sync !== ''
      ? String(json.settings.Auto_Sync).toUpperCase() !== 'TIDAK'
      : currentData.settings.autoSync ?? true;

  saveSyncConfig(endpoint, pulledAutoSync);

  return mergeAppDataWithDefaults(
    {
      students,
      subjects,
      waliKelasList,
      guruList,
      assignments,
      scores,
      monthlyAttendance,
      attendanceNotes,
      operatorUsers:
        options?.preserveOperatorAuth && currentData.operatorUsers.length > 0
          ? currentData.operatorUsers
          : operatorUsers.length > 0
            ? operatorUsers
            : currentData.operatorUsers,
      settings: {
        ...currentData.settings,
        appsScriptUrl: endpoint,
        autoSync: pulledAutoSync,
        tahunAjaran: String(json.settings?.Tahun_Ajaran || currentData.settings.tahunAjaran),
        semesterAktif: String(json.settings?.Semester_Aktif || '') === 'Genap' ? 'Genap' : 'Ganjil',
        hariEfektifPerSemester: {
          Ganjil:
            json.settings?.Hari_Efektif_Ganjil !== undefined &&
            json.settings?.Hari_Efektif_Ganjil !== ''
              ? Math.max(0, Number(json.settings.Hari_Efektif_Ganjil) || 0)
              : currentData.settings.hariEfektifPerSemester?.Ganjil ?? 120,
          Genap:
            json.settings?.Hari_Efektif_Genap !== undefined &&
            json.settings?.Hari_Efektif_Genap !== ''
              ? Math.max(0, Number(json.settings.Hari_Efektif_Genap) || 0)
              : currentData.settings.hariEfektifPerSemester?.Genap ?? 120,
        },
        lastSyncAt: new Date().toISOString(),
        identitasPerMarhalah: {
          Ula: {
            ...DEFAULT_IDENTITAS_PER_MARHALAH.Ula,
            ...currentData.settings.identitasPerMarhalah.Ula,
            ...(parsedIdentitas.Ula || {}),
            logoDataUrl: logoUla,
          },
          Wustho: {
            ...DEFAULT_IDENTITAS_PER_MARHALAH.Wustho,
            ...currentData.settings.identitasPerMarhalah.Wustho,
            ...(parsedIdentitas.Wustho || {}),
            logoDataUrl: logoWustho,
          },
        },
      },
    },
    currentData,
  );
}
