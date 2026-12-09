import {
  BookOpen,
  CalendarCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PenLine,
  Printer,
  Settings,
  TableProperties,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {ReactNode, useEffect, useRef, useState} from 'react';
import {ConfirmModal} from './components/ConfirmModal';
import {ToastBanner} from './components/ToastBanner';
import {AbsensiCatatanView} from './components/views/AbsensiCatatanView';
import {DashboardOverview} from './components/views/DashboardOverview';
import {GuruView} from './components/views/GuruView';
import {InputNilaiView} from './components/views/InputNilaiView';
import {LegerNilaiView} from './components/views/LegerNilaiView';
import {LoginView} from './components/views/LoginView';
import {MapelView} from './components/views/MapelView';
import {PengaturanSpreadsheetView} from './components/views/PengaturanSpreadsheetView';
import {RaportPrintView} from './components/views/RaportPrintView';
import {SiswaView} from './components/views/SiswaView';
import {WaliKelasView} from './components/views/WaliKelasView';
import {INITIAL_APP_DATA} from './data/seedData';
import {ActiveTab, AppData, AuthSession, Jenjang, Role, ToastMessage} from './types/madita';
import {createId, mergeAppDataWithDefaults} from './utils/raportHelpers';
import {
  fetchPublicSpreadsheetConfig,
  loadSyncConfig,
  pullDataFromSpreadsheet,
  pushDataToSpreadsheet,
  saveSyncConfig,
} from './utils/spreadsheetSync';

const STORAGE_DATA_KEY = 'radig_madita_v2_data';
const STORAGE_SESSION_KEY = 'radig_madita_v2_session';

interface NavItem {
  id: ActiveTab;
  label: string;
  roles: Role[];
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Beranda',
    roles: ['operator', 'wali_kelas', 'guru_mapel'],
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    id: 'absensi',
    label: 'Absensi',
    roles: ['operator', 'wali_kelas', 'guru_mapel'],
    icon: <CalendarCheck className="h-4 w-4" />,
  },
  {
    id: 'input_nilai',
    label: 'Nilai',
    roles: ['operator', 'wali_kelas', 'guru_mapel'],
    icon: <PenLine className="h-4 w-4" />,
  },
  {
    id: 'leger',
    label: 'Leger',
    roles: ['operator', 'wali_kelas', 'guru_mapel'],
    icon: <TableProperties className="h-4 w-4" />,
  },
  {
    id: 'raport',
    label: 'Raport',
    roles: ['operator', 'wali_kelas', 'guru_mapel'],
    icon: <Printer className="h-4 w-4" />,
  },
  {
    id: 'siswa',
    label: 'Data Santri',
    roles: ['operator'],
    icon: <GraduationCap className="h-4 w-4" />,
  },
  {
    id: 'mapel',
    label: 'Mata Pelajaran',
    roles: ['operator'],
    icon: <BookOpen className="h-4 w-4" />,
  },
  {
    id: 'wali_kelas',
    label: 'Data Wali Kelas',
    roles: ['operator'],
    icon: <UserCheck className="h-4 w-4" />,
  },
  {
    id: 'guru',
    label: 'Guru & Penugasan Mapel',
    roles: ['operator'],
    icon: <Users className="h-4 w-4" />,
  },
  {
    id: 'pengaturan',
    label: 'Identitas & Sync',
    roles: ['operator'],
    icon: <Settings className="h-4 w-4" />,
  },
];

export default function App() {
  const [data, setData] = useState<AppData>(() => {
    const syncCfg = loadSyncConfig();
    let baseData = INITIAL_APP_DATA;
    try {
      const saved = localStorage.getItem(STORAGE_DATA_KEY);
      if (saved) {
        baseData = mergeAppDataWithDefaults(JSON.parse(saved), INITIAL_APP_DATA);
      }
    } catch {
      baseData = INITIAL_APP_DATA;
    }

    const resolvedUrl = syncCfg.fromQuery
      ? syncCfg.appsScriptUrl
      : baseData.settings.appsScriptUrl || syncCfg.appsScriptUrl || '';
    const resolvedAutoSync = syncCfg.fromQuery
      ? syncCfg.autoSync
      : baseData.settings.autoSync ?? syncCfg.autoSync ?? true;

    if (resolvedUrl) {
      saveSyncConfig(resolvedUrl, resolvedAutoSync);
    }

    return {
      ...baseData,
      settings: {
        ...baseData.settings,
        appsScriptUrl: resolvedUrl,
        autoSync: resolvedAutoSync,
      },
    };
  });

  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SESSION_KEY);
      return saved ? (JSON.parse(saved) as AuthSession) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [guruTarget, setGuruTarget] = useState<{
    jenjang: Jenjang;
    kelas: number;
    mapelId: string;
  } | null>(null);
  const [raportTarget, setRaportTarget] = useState<{
    jenjang: Jenjang;
    kelas: number;
    studentId?: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const hasLocalEditRef = useRef(false);
  const skipNextAutoPushRef = useRef(false);
  const isPushingRef = useRef(false);
  const lastPullAtRef = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  const updateAppData = (updater: (prev: AppData) => AppData) => {
    hasLocalEditRef.current = true;
    setData(updater);
  };

  const replaceAppData = (next: AppData, skipAutoPush = false) => {
    if (skipAutoPush) {
      skipNextAutoPushRef.current = true;
      hasLocalEditRef.current = false;
    } else {
      hasLocalEditRef.current = true;
    }
    setData(next);
  };

  const pullLatestFromSpreadsheet = async (force = false) => {
    const endpoint = dataRef.current.settings.appsScriptUrl.trim();
    const autoEnabled = dataRef.current.settings.autoSync !== false;
    if (!endpoint || !autoEnabled) return;
    if (hasLocalEditRef.current || isPushingRef.current) return;
    const now = Date.now();
    if (!force && now - lastPullAtRef.current < 10000) return;
    lastPullAtRef.current = now;
    try {
      const pulled = await pullDataFromSpreadsheet(endpoint, dataRef.current, {skipIfEmpty: true});
      if (hasLocalEditRef.current || isPushingRef.current) return;
      skipNextAutoPushRef.current = true;
      setData(pulled);
    } catch {
      // Abaikan jika perangkat sedang offline
    }
  };

  useEffect(() => {
    saveSyncConfig(data.settings.appsScriptUrl, data.settings.autoSync !== false);
    try {
      localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(data));
    } catch {
      // Abaikan jika kuota browser penuh (konfigurasi URL tetap aman di radig_madita_sync_config)
    }
  }, [data]);

  // Tarik konfigurasi publik (public/spreadsheet-config.json) & data terbaru saat aplikasi dibuka
  useEffect(() => {
    let cancelled = false;
    const bootstrapSync = async () => {
      const syncCfg = loadSyncConfig();
      let endpoint = (dataRef.current.settings.appsScriptUrl || syncCfg.appsScriptUrl || '').trim();
      let autoEnabled = dataRef.current.settings.autoSync !== false;

      if (!endpoint) {
        const publicCfg = await fetchPublicSpreadsheetConfig();
        if (cancelled) return;
        if (publicCfg && publicCfg.appsScriptUrl) {
          endpoint = publicCfg.appsScriptUrl;
          autoEnabled = publicCfg.autoSync;
          saveSyncConfig(endpoint, autoEnabled);
          skipNextAutoPushRef.current = true;
          setData((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              appsScriptUrl: endpoint,
              autoSync: autoEnabled,
            },
          }));
        }
      }

      if (!endpoint || !autoEnabled || cancelled) return;
      lastPullAtRef.current = Date.now();
      try {
        const pulled = await pullDataFromSpreadsheet(endpoint, dataRef.current, {skipIfEmpty: true});
        if (cancelled || hasLocalEditRef.current) return;
        skipNextAutoPushRef.current = true;
        setData(pulled);
      } catch {
        // Jangan mengganggu tampilan awal jika offline atau endpoint belum siap
      }
    };

    void bootstrapSync();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sinkron otomatis saat berpindah tab/aplikasi atau kembali membuka halaman di perangkat lain
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pullLatestFromSpreadsheet(false);
      } else if (
        document.visibilityState === 'hidden' &&
        hasLocalEditRef.current &&
        dataRef.current.settings.appsScriptUrl.trim() &&
        dataRef.current.settings.autoSync !== false
      ) {
        const snapshot = dataRef.current;
        hasLocalEditRef.current = false;
        isPushingRef.current = true;
        void pushDataToSpreadsheet(snapshot.settings.appsScriptUrl.trim(), snapshot).finally(() => {
          isPushingRef.current = false;
        });
      }
    };

    const handlePageHide = () => {
      if (
        hasLocalEditRef.current &&
        dataRef.current.settings.appsScriptUrl.trim() &&
        dataRef.current.settings.autoSync !== false
      ) {
        const snapshot = dataRef.current;
        hasLocalEditRef.current = false;
        void pushDataToSpreadsheet(snapshot.settings.appsScriptUrl.trim(), snapshot);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  // Kirim pembaruan (tambah, ubah, hapus) otomatis ke Spreadsheet (debounce 500ms)
  useEffect(() => {
    if (!hasLocalEditRef.current) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      hasLocalEditRef.current = false;
      return;
    }

    const endpoint = data.settings.appsScriptUrl.trim();
    if (!endpoint || data.settings.autoSync === false) return;

    const timer = window.setTimeout(() => {
      const snapshot = dataRef.current;
      hasLocalEditRef.current = false;
      isPushingRef.current = true;
      pushDataToSpreadsheet(endpoint, snapshot)
        .then(() => {
          skipNextAutoPushRef.current = true;
          setData((prev) => ({
            ...prev,
            settings: {...prev.settings, lastSyncAt: new Date().toISOString()},
          }));
        })
        .catch(() => {
          // Biarkan pengguna tetap bekerja dan sinkron di percobaan berikutnya
        })
        .finally(() => {
          isPushingRef.current = false;
        });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(STORAGE_SESSION_KEY);
      }
    } catch {
      // Abaikan
    }
  }, [session]);

  const notify = (type: 'success' | 'error' | 'info', title: string, description?: string) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), {id, type, title, description}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  if (!session) {
    return (
      <>
        <LoginView
          data={data}
          onLoginSuccess={(nextSession) => {
            setSession(nextSession);
            setActiveTab('dashboard');
            setGuruTarget(null);
            setRaportTarget(null);
            notify('success', `Selamat datang, ${nextSession.nama}`);
            void pullLatestFromSpreadsheet(true);
          }}
        />
        <ToastBanner
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(session.role));
  const currentTabItem = allowedNav.find((n) => n.id === activeTab) || allowedNav[0];
  const resolvedTab = currentTabItem.id;

  const roleDisplay =
    session.role === 'operator'
      ? 'Operator Madrasah'
      : session.role === 'wali_kelas'
        ? `Wali Kelas ${session.jenjang} ${session.kelas}`
        : 'Guru Mapel (Ula & Wustho)';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF3EE] via-[#F6FAF7] to-[#E6F1EB] text-slate-900 lg:flex print:block print:bg-white">
      {/* Overlay Sidebar Mobile */}
      {mobileMenuOpen ? (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      ) : null}

      {/* Sidebar Navigasi Gradasi Mewah (#063824 -> #0B5D3B + #C9A227 tanpa logo) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#052D1C] bg-gradient-to-b from-[#063824] via-[#0B5D3B] to-[#0D6A44] text-white shadow-lg transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-start justify-between border-b border-white/15 px-5 py-5">
          <div>
            <div className="text-base font-extrabold tracking-widest text-[#F5DC8E]">
              RADIG-MADITA
            </div>
            <div className="mt-0.5 text-[11px] leading-snug font-semibold text-white/85">
              RAPORT DIGITAL MADRASAH DINIYYAH TAKMILIYYAH
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {allowedNav.map((item) => {
            const active = resolvedTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#C9A227] to-[#E3BF4E] font-bold text-[#063824] shadow-xs'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/15 p-4">
          <div className="rounded-xl border border-white/15 bg-black/20 p-3">
            <p className="truncate text-xs font-bold text-[#F6DFA0]">{session.nama}</p>
            <p className="mt-0.5 text-[11px] text-white/75">{roleDisplay}</p>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600/80"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar Akun
            </button>
          </div>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-[#0B5D3B] hover:bg-slate-50 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#0B5D3B] sm:text-lg">
                {currentTabItem.label}
              </h1>
              <p className="truncate text-xs text-slate-500">
                TA {data.settings.tahunAjaran} · Semester{' '}
                {data.settings.semesterAktif === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden text-xs font-medium text-slate-600 sm:inline">
              {session.nama}
            </span>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 print:max-w-none print:p-0">
          {resolvedTab === 'dashboard' ? (
            <DashboardOverview
              data={data}
              session={session}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectGuruAssignment={(target) => {
                setGuruTarget(target);
                setActiveTab('input_nilai');
              }}
            />
          ) : null}

          {resolvedTab === 'absensi' ? (
            <AbsensiCatatanView
              data={data}
              session={session}
              onUpdateData={updateAppData}
              onNotify={notify}
            />
          ) : null}

          {resolvedTab === 'input_nilai' ? (
            <InputNilaiView
              data={data}
              session={session}
              initialTarget={guruTarget}
              onUpdateData={updateAppData}
              onNotify={notify}
            />
          ) : null}

          {resolvedTab === 'leger' ? (
            <LegerNilaiView
              data={data}
              session={session}
              onOpenRaportStudent={(target) => {
                setRaportTarget(target);
                setActiveTab('raport');
              }}
              onNotify={notify}
            />
          ) : null}

          {resolvedTab === 'raport' ? (
            <RaportPrintView
              data={data}
              session={session}
              initialTarget={raportTarget}
              onNotify={notify}
            />
          ) : null}

          {resolvedTab === 'siswa' ? (
            <SiswaView data={data} onUpdateData={updateAppData} onNotify={notify} />
          ) : null}

          {resolvedTab === 'mapel' ? (
            <MapelView data={data} onUpdateData={updateAppData} onNotify={notify} />
          ) : null}

          {resolvedTab === 'wali_kelas' ? (
            <WaliKelasView
              data={data}
              onUpdateData={updateAppData}
              onNotify={notify}
            />
          ) : null}

          {resolvedTab === 'guru' ? (
            <GuruView data={data} onUpdateData={updateAppData} onNotify={notify} />
          ) : null}

          {resolvedTab === 'pengaturan' ? (
            <PengaturanSpreadsheetView
              data={data}
              onUpdateData={updateAppData}
              onReplaceAllData={replaceAppData}
              onNotify={notify}
            />
          ) : null}
        </main>
      </div>

      <ConfirmModal
        open={confirmLogout}
        title="Keluar dari Akun?"
        description="Sesi Anda akan ditutup dan kembali ke halaman masuk RADIG-MADITA."
        confirmLabel="Ya, Keluar"
        danger={false}
        onConfirm={() => {
          setConfirmLogout(false);
          setSession(null);
        }}
        onCancel={() => setConfirmLogout(false)}
      />

      <ToastBanner
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
