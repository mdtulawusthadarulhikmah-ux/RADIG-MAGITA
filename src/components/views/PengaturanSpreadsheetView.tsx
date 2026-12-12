import {User as FirebaseUser} from 'firebase/auth';
import {
  Check,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {ChangeEvent, useEffect, useState} from 'react';
import {DEFAULT_IDENTITAS_PER_MARHALAH} from '../../data/seedData';
import {AppData, Jenjang, MarhalahIdentitas, Semester} from '../../types/madita';
import {mergeAppDataWithDefaults} from '../../utils/raportHelpers';
import {
  buildShareableSpreadsheetAppUrl,
  GOOGLE_APPS_SCRIPT_CODE,
  pullDataFromSpreadsheet,
  pushDataToSpreadsheet,
  resolveShareableAppBaseUrl,
  saveSyncConfig,
  testSpreadsheetConnection,
} from '../../utils/spreadsheetSync';

interface PengaturanSpreadsheetViewProps {
  data: AppData;
  firebaseUser?: FirebaseUser | null;
  authBusy?: boolean;
  onSwitchGoogleAccount?: () => Promise<void>;
  onUpdateData: (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ) => Promise<void> | void;
  onReplaceAllData: (
    next: AppData,
    options?: {skipSpreadsheetPush?: boolean},
  ) => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const trySizes = [200, 150, 120];
        for (const maxSide of trySizes) {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const pngUrl = canvas.toDataURL('image/png');
          if (pngUrl.length <= 45000) {
            resolve(pngUrl);
            return;
          }
        }

        // Jika PNG masih melebihi batas sel Spreadsheet (50.000 karakter),
        // isi latar belakang putih (#FFFFFF) terlebih dahulu sebelum konversi JPEG agar pinggir logo tidak hitam.
        const maxSide = 220;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
    reader.readAsDataURL(file);
  });
}

export function PengaturanSpreadsheetView({
  data,
  firebaseUser,
  authBusy = false,
  onSwitchGoogleAccount,
  onUpdateData,
  onReplaceAllData,
  onNotify,
}: PengaturanSpreadsheetViewProps) {
  const [activeMarhalah, setActiveMarhalah] = useState<Jenjang>('Ula');
  const [testingConn, setTestingConn] = useState(false);
  const [syncingPush, setSyncingPush] = useState(false);
  const [syncingPull, setSyncingPull] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedAppLink, setCopiedAppLink] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const shareableAppUrl = data.settings.appsScriptUrl.trim()
    ? buildShareableSpreadsheetAppUrl(
        data.settings.appsScriptUrl.trim(),
        data.settings.autoSync !== false,
      )
    : resolveShareableAppBaseUrl();

  const primaryOperator = data.operatorUsers[0] || {
    id: 'op-1',
    username: 'admin',
    password: '123',
    nama: 'Operator Madrasah',
    nip: '',
  };
  const [opNama, setOpNama] = useState(primaryOperator.nama);
  const [opNip, setOpNip] = useState(primaryOperator.nip || '');
  const [opUsername, setOpUsername] = useState(primaryOperator.username);
  const [opPassword, setOpPassword] = useState(primaryOperator.password);
  const [opFormDirty, setOpFormDirty] = useState(false);
  const [savingOperator, setSavingOperator] = useState(false);
  const [showOpPass, setShowOpPass] = useState(false);

  const [settingsDirty, setSettingsDirty] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [tahunAjaranDraft, setTahunAjaranDraft] = useState(data.settings.tahunAjaran);
  const [semesterDraft, setSemesterDraft] = useState<Semester>(data.settings.semesterAktif);
  const [identitasDrafts, setIdentitasDrafts] = useState<Record<Jenjang, MarhalahIdentitas>>(
    data.settings.identitasPerMarhalah,
  );

  useEffect(() => {
    const current = data.operatorUsers[0];
    if (current && !opFormDirty) {
      setOpNama(current.nama);
      setOpNip(current.nip || '');
      setOpUsername(current.username);
      setOpPassword(current.password);
    }
  }, [data.operatorUsers, opFormDirty]);

  useEffect(() => {
    if (!settingsDirty) {
      setTahunAjaranDraft(data.settings.tahunAjaran);
      setSemesterDraft(data.settings.semesterAktif);
      setIdentitasDrafts(data.settings.identitasPerMarhalah);
    }
  }, [
    data.settings.tahunAjaran,
    data.settings.semesterAktif,
    data.settings.identitasPerMarhalah,
    settingsDirty,
  ]);

  const handleSaveOperatorAccount = async () => {
    const cleanUser = opUsername.trim();
    const cleanPass = opPassword.trim();
    const cleanNama = opNama.trim() || 'Operator Madrasah';
    if (!cleanUser || !cleanPass) {
      onNotify('error', 'Username & Password wajib diisi');
      return;
    }
    if (/\s/.test(cleanUser)) {
      onNotify('error', 'Username tidak boleh mengandung spasi');
      return;
    }
    const lowerUser = cleanUser.toLowerCase();
    const guruConflict = data.guruList.find((g) => g.username.trim().toLowerCase() === lowerUser);
    if (guruConflict) {
      onNotify(
        'error',
        'Username sudah dipakai Guru Mapel',
        `Username "${cleanUser}" digunakan oleh Guru Mapel (${guruConflict.nama}). Pilih username lain untuk Operator.`,
      );
      return;
    }
    const waliConflict = data.waliKelasList.find(
      (w) => w.username.trim().toLowerCase() === lowerUser,
    );
    if (waliConflict) {
      onNotify(
        'error',
        'Username sudah dipakai Wali Kelas',
        `Username "${cleanUser}" digunakan oleh Wali Kelas (${waliConflict.nama}). Pilih username lain untuk Operator.`,
      );
      return;
    }

    setSavingOperator(true);
    try {
      await onUpdateData(
        (prev) => {
          const rest = prev.operatorUsers.slice(1);
          const base = prev.operatorUsers[0] || {id: 'op-1'};
          return {
            ...prev,
            operatorUsers: [
              {
                ...base,
                nama: cleanNama,
                nip: opNip.trim(),
                username: cleanUser,
                password: cleanPass,
              },
              ...rest,
            ],
          };
        },
        {rethrow: true},
      );
      setOpFormDirty(false);
      onNotify(
        'success',
        'Username & Password Operator diperbarui',
        'Perubahan tersimpan permanen dan langsung aktif untuk login Operator berikutnya.',
      );
    } catch {
      // Pesan kesalahan sudah ditampilkan oleh App
    } finally {
      setSavingOperator(false);
    }
  };

  const handleResetOperatorToDefault = async () => {
    setSavingOperator(true);
    try {
      await onUpdateData(
        (prev) => {
          const rest = prev.operatorUsers.slice(1);
          const base = prev.operatorUsers[0] || {id: 'op-1'};
          return {
            ...prev,
            operatorUsers: [
              {
                ...base,
                nama: opNama.trim() || 'Operator Madrasah',
                nip: opNip.trim(),
                username: 'admin',
                password: '123',
              },
              ...rest,
            ],
          };
        },
        {rethrow: true},
      );
      setOpUsername('admin');
      setOpPassword('123');
      setOpFormDirty(false);
      onNotify('success', 'Password Operator direset ke bawaan', 'Username: admin · Password: 123');
    } catch {
      // Pesan kesalahan sudah ditampilkan oleh App
    } finally {
      setSavingOperator(false);
    }
  };

  const handleResetAllStaffPasswords = async () => {
    setSavingOperator(true);
    try {
      await onUpdateData(
        (prev) => ({
          ...prev,
          operatorUsers: prev.operatorUsers.map((op, i) =>
            i === 0 ? {...op, username: 'admin', password: '123'} : {...op, password: '123'},
          ),
          waliKelasList: prev.waliKelasList.map((w) => ({...w, password: '123'})),
          guruList: prev.guruList.map((g) => ({...g, password: '123'})),
        }),
        {rethrow: true},
      );
      setOpUsername('admin');
      setOpPassword('123');
      setOpFormDirty(false);
      onNotify(
        'success',
        'Seluruh password akun direset ke 123',
        'Operator (admin/123), Guru Mapel, dan Wali Kelas langsung diperbarui.',
      );
    } catch {
      // Pesan kesalahan sudah ditampilkan oleh App
    } finally {
      setSavingOperator(false);
    }
  };

  const handleCopyShareableAppLink = async () => {
    if (!shareableAppUrl) return;
    try {
      await navigator.clipboard.writeText(shareableAppUrl);
      setCopiedAppLink(true);
      onNotify(
        'success',
        'Link Aplikasi RADIG-MADITA disalin!',
        'Bagikan link ini ke Guru Mapel & Wali Kelas. Setiap perubahan langsung tersinkronisasi otomatis dengan privasi terjaga.',
      );
      window.setTimeout(() => setCopiedAppLink(false), 2500);
    } catch {
      onNotify('error', 'Gagal menyalin link otomatis');
    }
  };

  const activeIdentitas: MarhalahIdentitas = {
    ...identitasDrafts[activeMarhalah],
    logoDataUrl: data.settings.identitasPerMarhalah[activeMarhalah].logoDataUrl,
  };

  const updateIdentitasField = (field: keyof MarhalahIdentitas, value: string) => {
    setSettingsDirty(true);
    setIdentitasDrafts((prev) => ({
      ...prev,
      [activeMarhalah]: {
        ...prev[activeMarhalah],
        [field]: value,
      },
    }));
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>, targetJenjang: Jenjang) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      await onUpdateData(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            identitasPerMarhalah: {
              ...prev.settings.identitasPerMarhalah,
              [targetJenjang]: {
                ...prev.settings.identitasPerMarhalah[targetJenjang],
                logoDataUrl: dataUrl,
              },
            },
          },
        }),
        {rethrow: true},
      );
      setIdentitasDrafts((prev) => ({
        ...prev,
        [targetJenjang]: {...prev[targetJenjang], logoDataUrl: dataUrl},
      }));
      onNotify('success', `Logo MDT. ${targetJenjang} disimpan`, 'Logo otomatis tampil di Cetak Raport.');
    } catch (err) {
      onNotify('error', 'Gagal mengunggah logo', err instanceof Error ? err.message : undefined);
    } finally {
      e.target.value = '';
    }
  };

  const handleResetIdentitas = () => {
    setSettingsDirty(true);
    setIdentitasDrafts((prev) => ({
      ...prev,
      [activeMarhalah]: {
        ...DEFAULT_IDENTITAS_PER_MARHALAH[activeMarhalah],
        logoDataUrl: data.settings.identitasPerMarhalah[activeMarhalah].logoDataUrl,
      },
    }));
    onNotify(
      'info',
      `Teks Identitas MDT. ${activeMarhalah} disiapkan ke bawaan`,
      'Klik "Simpan Pengaturan, Identitas & Kop Raport" di bawah untuk menerapkan.',
    );
  };

  const handleSaveIdentitasAndSettings = async () => {
    const cleanTa = tahunAjaranDraft.trim();
    if (cleanTa.length < 4) {
      onNotify('error', 'Tahun Ajaran tidak valid', 'Minimal 4 karakter, misalnya 2026/2027.');
      return;
    }
    setSavingSettings(true);
    try {
      await onUpdateData(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            tahunAjaran: cleanTa,
            semesterAktif: semesterDraft,
            identitasPerMarhalah: {
              Ula: {
                ...identitasDrafts.Ula,
                logoDataUrl: prev.settings.identitasPerMarhalah.Ula.logoDataUrl,
              },
              Wustho: {
                ...identitasDrafts.Wustho,
                logoDataUrl: prev.settings.identitasPerMarhalah.Wustho.logoDataUrl,
              },
            },
          },
        }),
        {rethrow: true},
      );
      setSettingsDirty(false);
      onNotify(
        'success',
        `Pengaturan & Identitas MDT. ${activeMarhalah} tersimpan`,
        'Perubahan Kop, Logo, Tahun Ajaran, Semester, dan Tanda Tangan langsung aktif di Cetak Raport.',
      );
    } catch {
      // Pesan kesalahan sudah ditampilkan oleh App
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Backup_RADIG_MADITA_${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Cadangan data (.json) diunduh', 'Simpan file ini sebagai arsip aman.');
  };

  const handleRestoreBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppData>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.students)) {
        throw new Error('Format file cadangan RADIG-MADITA tidak valid.');
      }
      const merged = mergeAppDataWithDefaults(parsed, data);
      await onReplaceAllData(merged);
      onNotify(
        'success',
        'Data berhasil dipulihkan',
        `${merged.students.length} santri & seluruh nilai telah dimuat dan disimpan ke server.`,
      );
    } catch (err) {
      onNotify(
        'error',
        'Gagal memulihkan file cadangan',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      e.target.value = '';
    }
  };

  const handlePush = async () => {
    setSyncingPush(true);
    try {
      await pushDataToSpreadsheet(data.settings.appsScriptUrl, data);
      onUpdateData((prev) => ({
        ...prev,
        settings: {...prev.settings, lastSyncAt: new Date().toISOString()},
      }));
      onNotify('success', 'Berhasil kirim ke Spreadsheet', 'Semua sheet & identitas tersinkron.');
    } catch (err) {
      onNotify(
        'error',
        'Gagal kirim ke Spreadsheet',
        err instanceof Error ? err.message : 'Periksa URL Web App Apps Script.',
      );
    } finally {
      setSyncingPush(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const info = await testSpreadsheetConnection(data.settings.appsScriptUrl);
      onNotify('success', 'Terhubung ke Spreadsheet', `File aktif: ${info.spreadsheet}`);
    } catch (err) {
      onNotify(
        'error',
        'Koneksi gagal',
        err instanceof Error ? err.message : 'Pastikan URL Web App berakhir /exec dan akses diset Anyone.',
      );
    } finally {
      setTestingConn(false);
    }
  };

  const handlePull = async () => {
    setSyncingPull(true);
    try {
      const pulled = await pullDataFromSpreadsheet(data.settings.appsScriptUrl, data);
      await onReplaceAllData(pulled, {skipSpreadsheetPush: true});
      onNotify(
        'success',
        'Data berhasil diambil dari Spreadsheet',
        'Seluruh data dari Spreadsheet telah disinkronkan ke database Firebase.',
      );
    } catch (err) {
      onNotify(
        'error',
        'Gagal mengambil dari Spreadsheet',
        err instanceof Error ? err.message : 'Periksa URL Web App Apps Script.',
      );
    } finally {
      setSyncingPull(false);
    }
  };

  const handleSaveAppsScriptUrl = () => {
    const cleanUrl = data.settings.appsScriptUrl.trim();
    if (!cleanUrl) {
      onNotify('error', 'URL Web App Apps Script masih kosong');
      return;
    }
    const autoEnabled = data.settings.autoSync !== false;
    saveSyncConfig(cleanUrl, autoEnabled);
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        appsScriptUrl: cleanUrl,
      },
    }));
    onNotify(
      'success',
      'Link /exec tersimpan permanen',
      'Link ini tidak akan hilang saat halaman dimuat ulang.',
    );
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      onNotify('success', 'Kode Code.gs disalin ke clipboard');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify('error', 'Gagal menyalin otomatis', 'Silakan salin manual dari kotak kode.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Bagikan Link Aplikasi Multi-Perangkat & Privasi Per Peran (Satu Link Terpadu) */}
      <section className="rounded-2xl border border-[#0B5D3B]/25 bg-gradient-to-r from-[#EEF7F2] via-white to-[#FCF9EE] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-[#0B5D3B]" />
              <h3 className="font-display text-base font-semibold text-[#063824] sm:text-lg">
                Bagikan Link Aplikasi (Sinkronisasi Langsung &amp; Privasi Terjaga)
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Bagikan satu link ini ke Guru Mapel dan Wali Kelas. Setiap nilai dan absensi yang
              mereka isi langsung terlihat di akun <strong>Operator</strong> dan{' '}
              <strong>Wali Kelas</strong>, sementara masing-masing akun tetap terjaga privasinya.
              {data.settings.appsScriptUrl.trim()
                ? ' Tautan ini otomatis membawa koneksi Spreadsheet aktif.'
                : ''}
            </p>
            <p className="mt-2 truncate rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-700">
              {shareableAppUrl}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Jika link dibuka melalui WhatsApp, sarankan penerima mengetuk ikon menu lalu memilih{' '}
              <strong>Buka di Chrome / Browser</strong> agar aplikasi terbuka penuh.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyShareableAppLink}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B5D3B] to-[#117A50] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:brightness-105 whitespace-nowrap"
          >
            {copiedAppLink ? (
              <Check className="h-4 w-4 text-[#F5DC8E]" />
            ) : (
              <Copy className="h-4 w-4 text-[#F5DC8E]" />
            )}
            {copiedAppLink ? 'Link Disalin!' : 'Salin Link Aplikasi'}
          </button>
        </div>
      </section>

      {/* Akun Google & Sinkronisasi Firebase (Terlindungi Khusus di Pengaturan Operator) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0B5D3B]" />
              <h3 className="font-display text-base font-semibold text-slate-900 sm:text-lg">
                Akun Google &amp; Sinkronisasi Firebase
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Koneksi database real-time antar-perangkat (Operator, Wali Kelas, dan Guru Mapel)
              dikelola secara aman di sini agar tidak terlihat oleh pihak luar pada halaman masuk.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              <div className="text-slate-600">
                Akun Google aktif:{' '}
                <strong className="font-semibold text-slate-900">
                  {firebaseUser?.email || 'Belum terhubung'}
                </strong>
              </div>
              <div
                className={`font-medium ${
                  firebaseUser?.emailVerified ? 'text-[#0B5D3B]' : 'text-amber-700'
                }`}
              >
                {firebaseUser?.emailVerified
                  ? 'Sinkronisasi Firebase Real-Time Aktif'
                  : 'Menunggu verifikasi akun Google'}
              </div>
            </div>
          </div>

          {onSwitchGoogleAccount ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSwitchGoogleAccount()}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#0B5D3B]/30 bg-[#F4F9F6] px-4 py-2 text-xs font-semibold text-[#08452C] transition-colors hover:border-[#0B5D3B] hover:bg-[#E7F2EC] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#0B5D3B] ${authBusy ? 'animate-spin' : ''}`} />
              {authBusy ? 'Menghubungkan...' : 'Hubungkan / Ganti Akun Google'}
            </button>
          ) : null}
        </div>
      </section>

      {/* Pengaturan Tahun Ajaran & Semester Aktif */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 sm:text-lg">
            Periode Akademik Aktif
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Disimpan bersamaan dengan pengaturan Identitas &amp; Kop Raport melalui tombol simpan di bagian Identitas Madrasah.
          </p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tahun Ajaran</label>
            <input
              type="text"
              value={tahunAjaranDraft}
              onChange={(e) => {
                setSettingsDirty(true);
                setTahunAjaranDraft(e.target.value);
              }}
              placeholder="2026/2027"
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Semester Aktif
            </label>
            <select
              value={semesterDraft}
              onChange={(e) => {
                setSettingsDirty(true);
                setSemesterDraft(e.target.value as Semester);
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>
      </section>

      {/* Akun Login Operator (Ubah & Reset Username & Password) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#0B5D3B]" />
            <h3 className="font-display text-base font-semibold text-slate-900 sm:text-lg">
              Akun Login Operator &amp; Reset Password
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={savingOperator}
              onClick={handleResetOperatorToDefault}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Operator (admin / 123)
            </button>
            <button
              type="button"
              disabled={savingOperator}
              onClick={handleResetAllStaffPasswords}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Semua Guru &amp; Wali ke 123
            </button>
            <button
              type="button"
              disabled={savingOperator}
              onClick={handleSaveOperatorAccount}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B5D3B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#094C30] disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5 text-[#F5DC8E]" />
              {savingOperator ? 'Menyimpan...' : 'Simpan Akun Operator'}
            </button>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Untuk mengganti atau mereset akun Guru Mapel buka menu{' '}
          <strong>Guru &amp; Penugasan Mapel</strong>, dan untuk Wali Kelas buka menu{' '}
          <strong>Data Wali Kelas</strong>.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Operator</label>
            <input
              type="text"
              value={opNama}
              onChange={(e) => {
                setOpFormDirty(true);
                setOpNama(e.target.value);
              }}
              placeholder="Operator Madrasah"
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              NIP / NUPTK (Opsional)
            </label>
            <input
              type="text"
              value={opNip}
              onChange={(e) => {
                setOpFormDirty(true);
                setOpNip(e.target.value);
              }}
              placeholder="-"
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Username Operator
            </label>
            <input
              type="text"
              value={opUsername}
              onChange={(e) => {
                setOpFormDirty(true);
                setOpUsername(e.target.value);
              }}
              placeholder="admin"
              className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-medium"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Password Operator
            </label>
            <div className="relative">
              <input
                type={showOpPass ? 'text' : 'password'}
                value={opPassword}
                onChange={(e) => {
                  setOpFormDirty(true);
                  setOpPassword(e.target.value);
                }}
                placeholder="Password baru"
                className="min-h-[42px] w-full rounded-lg border border-slate-200 pr-10 pl-3 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowOpPass((v) => !v)}
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                aria-label="Lihat atau sembunyikan password"
              >
                {showOpPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Identitas Madrasah, Logo Per Marhalah, Kop Raport & Tata Letak Tanda Tangan */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Identitas Madrasah, Logo, Kop Raport &amp; Validasi Tanda Tangan
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Setiap isian di bawah ini otomatis tersambung ke halaman Cetak Raport. Penulisan huruf
              besar/kecil mengikuti persis yang Anda ketik (Baris 1–5 Kop dicetak Bold, Baris 6
              Alamat Non-Bold).
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveMarhalah('Ula')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeMarhalah === 'Ula'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Identitas MDT. Ula
            </button>
            <button
              type="button"
              onClick={() => setActiveMarhalah('Wustho')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeMarhalah === 'Wustho'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Identitas MDT. Wustho
            </button>
          </div>
        </div>

        {/* Input Dua Logo Raport (Ula & Wustho) */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {(['Ula', 'Wustho'] as Jenjang[]).map((j) => {
            const logoUrl = data.settings.identitasPerMarhalah[j].logoDataUrl;
            return (
              <div
                key={j}
                className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${
                  activeMarhalah === j
                    ? 'border-emerald-300 bg-emerald-50/30'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={`Logo MDT. ${j}`}
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      <span className="text-[11px] font-medium text-slate-400">Belum ada</span>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Logo Raport MDT. {j}</p>
                    <p className="text-xs text-slate-500">
                      Otomatis muncul saat mencetak raport santri {j}.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <input
                    id={`upload-logo-${j}`}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleLogoUpload(e, j)}
                    className="hidden"
                  />
                  <label
                    htmlFor={`upload-logo-${j}`}
                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Unggah Logo
                  </label>
                  {logoUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            identitasPerMarhalah: {
                              ...prev.settings.identitasPerMarhalah,
                              [j]: {
                                ...prev.settings.identitasPerMarhalah[j],
                                logoDataUrl: '',
                              },
                            },
                          },
                        }))
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Hapus
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Form 6 Baris Kop + Tata Letak Tanda Tangan */}
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                Isian Kop Raport — MDT. {activeMarhalah}
              </h4>
              <button
                type="button"
                onClick={handleResetIdentitas}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Teks Bawaan
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 1 Kop (Bold) — Yayasan
                </label>
                <input
                  type="text"
                  value={activeIdentitas.yayasan}
                  onChange={(e) => updateIdentitasField('yayasan', e.target.value)}
                  placeholder="YAYASAN DARUL HIKMAH"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 2 Kop (Bold) — Judul Raport
                </label>
                <input
                  type="text"
                  value={activeIdentitas.judulRaport}
                  onChange={(e) => updateIdentitasField('judulRaport', e.target.value)}
                  placeholder="NILAI HASIL BELAJAR SANTRI"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 3 Kop (Bold) — Nama Madrasah
                </label>
                <input
                  type="text"
                  value={activeIdentitas.namaMadrasah}
                  onChange={(e) => updateIdentitasField('namaMadrasah', e.target.value)}
                  placeholder={`MDT. ${activeMarhalah.toUpperCase()} DARUL HIKMAH`}
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 4 Kop (Bold) — Desa / Kecamatan
                </label>
                <input
                  type="text"
                  value={activeIdentitas.desaKecamatan}
                  onChange={(e) => updateIdentitasField('desaKecamatan', e.target.value)}
                  placeholder="BELUK KENEK AMBUNTEN"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 5 Kop (Bold) — Label Tahun Ajaran
                </label>
                <input
                  type="text"
                  value={activeIdentitas.tahunAjaranLabel}
                  onChange={(e) => updateIdentitasField('tahunAjaranLabel', e.target.value)}
                  placeholder="TAHUN AJARAN 2026/2027"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Baris 6 Kop (Non-Bold) — Alamat Lengkap
                </label>
                <input
                  type="text"
                  value={activeIdentitas.alamat}
                  onChange={(e) => updateIdentitasField('alamat', e.target.value)}
                  placeholder="Jl. Gunung Pocok, Desa Beluk Kenek..."
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h4 className="mb-3 text-sm font-bold text-slate-900">
                Pengaturan Tanda Tangan / Validasi Raport — MDT. {activeMarhalah}
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tempat Penetapan Raport
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.tempat}
                    onChange={(e) => updateIdentitasField('tempat', e.target.value)}
                    placeholder="Ambunten"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Bulan Tahun Raport
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.tanggalRaport}
                    onChange={(e) => updateIdentitasField('tanggalRaport', e.target.value)}
                    placeholder="20 Juni 2026"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Label Kiri Atas (Tanpa &ldquo;Mengetahui,&rdquo;)
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.judulOrtu}
                    onChange={(e) => updateIdentitasField('judulOrtu', e.target.value)}
                    placeholder="Orang Tua/Wali,"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Label Kanan Atas (Wali Kelas)
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.judulWaliKelas}
                    onChange={(e) => updateIdentitasField('judulWaliKelas', e.target.value)}
                    placeholder="Wali Kelas,"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kata Pengesah Tengah Bawah
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.kataPengesah}
                    onChange={(e) => updateIdentitasField('kataPengesah', e.target.value)}
                    placeholder="Mengetahui/Mengesahkan,"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Jabatan Kepala Madrasah
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.jabatanKepala}
                    onChange={(e) => updateIdentitasField('jabatanKepala', e.target.value)}
                    placeholder="Kepala Madrasah,"
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Lengkap Kepala Madrasah &amp; Gelar
                  </label>
                  <input
                    type="text"
                    value={activeIdentitas.namaKepala}
                    onChange={(e) => updateIdentitasField('namaKepala', e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Label NIP
                    </label>
                    <input
                      type="text"
                      value={activeIdentitas.labelNip}
                      onChange={(e) => updateIdentitasField('labelNip', e.target.value)}
                      placeholder="NIP/NUPTK."
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 px-2.5 text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      NIP / NUPTK Kepala
                    </label>
                    <input
                      type="text"
                      value={activeIdentitas.nipKepala}
                      onChange={(e) => updateIdentitasField('nipKepala', e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleSaveIdentitasAndSettings}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0B5D3B] to-[#117A50] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
                >
                  <Save className="h-4 w-4 text-[#F5DC8E]" />
                  {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan, Identitas & Kop Raport'}
                </button>
              </div>
            </div>
          </div>

          {/* Pratinjau Mini Kop Simetris & Tanda Tangan */}
          <div className="xl:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-3 text-xs font-semibold text-slate-500">
                Pratinjau Langsung Kop Simetris &amp; Tanda Tangan MDT. {activeMarhalah}
              </p>
              <div className="font-raport-resmi rounded-lg border border-slate-300 bg-white p-4 text-black">
                <div className="grid grid-cols-[48px_1fr_48px] items-center gap-2 border-b-[3px] border-double border-black pb-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                    {activeIdentitas.logoDataUrl ? (
                      <img
                        src={activeIdentitas.logoDataUrl}
                        alt="Logo Preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-[9px] text-slate-400">LOGO</span>
                    )}
                  </div>
                  <div className="text-center leading-tight">
                    <div className="text-xs font-bold">{activeIdentitas.yayasan}</div>
                    <div className="text-xs font-bold">{activeIdentitas.judulRaport}</div>
                    <div className="text-xs font-bold">{activeIdentitas.namaMadrasah}</div>
                    <div className="text-xs font-bold">{activeIdentitas.desaKecamatan}</div>
                    <div className="text-xs font-bold">{activeIdentitas.tahunAjaranLabel}</div>
                    <div className="mt-0.5 text-[10px] font-normal text-slate-800">
                      {activeIdentitas.alamat}
                    </div>
                  </div>
                  <div className="h-12 w-12" aria-hidden="true" />
                </div>

                <div className="mt-5 flex items-start justify-between px-2 text-[11px] leading-snug">
                  <div className="w-[120px] text-center">
                    <div className="invisible">.</div>
                    <div>{activeIdentitas.judulOrtu}</div>
                    <div className="h-10" />
                    <div className="font-bold underline">Orang Tua/Wali</div>
                  </div>
                  <div className="w-[120px] text-center">
                    <div>
                      {activeIdentitas.tempat}, {activeIdentitas.tanggalRaport}
                    </div>
                    <div>{activeIdentitas.judulWaliKelas}</div>
                    <div className="h-10" />
                    <div className="font-bold underline">Wali Kelas, Gelar</div>
                    <div className="text-[10px]">
                      {activeIdentitas.labelNip} 198604152012011004
                    </div>
                  </div>
                </div>

                {semesterDraft === 'Genap' ? (
                  <div className="mt-4 flex justify-center text-center text-[11px] leading-snug">
                    <div className="w-[160px]">
                      <div>{activeIdentitas.kataPengesah}</div>
                      <div>{activeIdentitas.jabatanKepala}</div>
                      <div className="h-10" />
                      <div className="font-bold underline">{activeIdentitas.namaKepala}</div>
                      <div className="text-[10px]">
                        {activeIdentitas.labelNip} {activeIdentitas.nipKepala}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 border-t border-dashed border-slate-200 pt-2 text-center font-sans text-[10px] text-slate-500">
                    Semester 1 (Ganjil): Hanya Orang Tua/Wali &amp; Wali Kelas. Kepala Madrasah otomatis tampil pada Semester 2 (Genap).
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sinkronisasi Google Spreadsheet */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Sinkronisasi Google Spreadsheet (Code.gs)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Link <code>/exec</code> otomatis disimpan permanen di browser. Pilih mode sinkronisasi
              otomatis atau manual, dan bagikan link aplikasi terhubung agar perangkat lain tidak
              perlu menempel link <code>/exec</code> ulang.
            </p>
          </div>

          {/* Pilihan Mode Sinkronisasi: Otomatis vs Manual */}
          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                saveSyncConfig(data.settings.appsScriptUrl, true);
                onUpdateData((prev) => ({
                  ...prev,
                  settings: {...prev.settings, autoSync: true},
                }));
                onNotify('success', 'Sinkronisasi Otomatis diaktifkan');
              }}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                data.settings.autoSync !== false
                  ? 'bg-[#0B5D3B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sync Otomatis
            </button>
            <button
              type="button"
              onClick={() => {
                saveSyncConfig(data.settings.appsScriptUrl, false);
                onUpdateData((prev) => ({
                  ...prev,
                  settings: {...prev.settings, autoSync: false},
                }));
                onNotify('info', 'Sinkronisasi Manual dipilih');
              }}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                data.settings.autoSync === false
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sync Manual
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row">
          <input
            type="url"
            value={data.settings.appsScriptUrl}
            onChange={(e) => {
              const nextUrl = e.target.value;
              saveSyncConfig(nextUrl, data.settings.autoSync !== false);
              onUpdateData((prev) => ({
                ...prev,
                settings: {...prev.settings, appsScriptUrl: nextUrl},
              }));
            }}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="min-h-[44px] flex-1 rounded-lg border border-slate-200 px-3.5 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!data.settings.appsScriptUrl.trim()}
              onClick={handleSaveAppsScriptUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save className="h-4 w-4 text-[#0B5D3B]" />
              Simpan Link
            </button>
            <button
              type="button"
              disabled={testingConn || !data.settings.appsScriptUrl}
              onClick={handleTestConnection}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Link2 className="h-4 w-4" />
              {testingConn ? 'Menguji...' : 'Uji Koneksi'}
            </button>
            <button
              type="button"
              disabled={syncingPush || !data.settings.appsScriptUrl}
              onClick={handlePush}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CloudUpload className="h-4 w-4" />
              {syncingPush ? 'Mengirim...' : 'Kirim ke Spreadsheet'}
            </button>
            <button
              type="button"
              disabled={syncingPull || !data.settings.appsScriptUrl}
              onClick={handlePull}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CloudDownload className="h-4 w-4" />
              {syncingPull ? 'Mengambil...' : 'Ambil dari Spreadsheet'}
            </button>
          </div>
        </div>

        <ol className="mt-4 list-decimal space-y-1 rounded-lg border border-slate-200 bg-slate-50 py-3 pr-4 pl-8 text-xs leading-relaxed text-slate-700">
          <li>Buka Google Spreadsheet baru, lalu klik menu <strong>Ekstensi &rarr; Apps Script</strong>.</li>
          <li>Klik tombol <strong>Salin Code.gs</strong> di bawah, hapus isi lama di editor Apps Script, lalu tempel dan klik <strong>Simpan</strong>.</li>
          <li>Klik <strong>Terapkan (Deploy) &rarr; Deployment Baru</strong>, pilih jenis <strong>Aplikasi Web</strong>.</li>
          <li>Atur <em>Jalankan sebagai</em>: <strong>Saya (Me)</strong> dan <em>Yang memiliki akses</em>: <strong>Siapa saja (Anyone)</strong>, lalu klik <strong>Terapkan</strong> dan izinkan akses.</li>
          <li>Salin URL Web App (<code>.../exec</code>), tempel ke kolom di atas, klik <strong>Uji Koneksi</strong>, lalu klik <strong>Kirim ke Spreadsheet</strong>.</li>
        </ol>

        {data.settings.lastSyncAt ? (
          <p className="font-mono-tabular mt-2 text-xs text-slate-500">
            Sinkronisasi terakhir: {new Date(data.settings.lastSyncAt).toLocaleString('id-ID')}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            <Code2 className="h-4 w-4" />
            {showCode ? 'Sembunyikan Kode Code.gs' : 'Lihat Kode Code.gs Terbaru'}
          </button>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
          >
            {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedCode ? 'Tersalin!' : 'Salin Code.gs'}
          </button>
        </div>

        {showCode ? (
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
            <code>{GOOGLE_APPS_SCRIPT_CODE}</code>
          </pre>
        ) : null}
      </section>

      {/* Cadangan & Pulihkan Data Lokal (.json) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Cadangan &amp; Pulihkan Data (.json)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Data Anda tetap tersimpan otomatis di browser meski aplikasi di-deploy ulang ke GitHub.
              Gunakan fitur ini jika ingin menyimpan file cadangan tambahan atau memindahkan data ke
              perangkat lain tanpa Spreadsheet.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0B5D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#094C30] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-[#F5DC8E]" />
              Unduh Cadangan (.json)
            </button>
            <input
              id="restore-json-backup"
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreBackup}
              className="hidden"
            />
            <label
              htmlFor="restore-json-backup"
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-[#0B5D3B]" />
              Pulihkan dari File
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
