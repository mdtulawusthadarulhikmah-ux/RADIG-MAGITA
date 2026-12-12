import {
  onAuthStateChanged,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PenLine,
  Printer,
  RefreshCw,
  Settings,
  TableProperties,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {ReactNode, useCallback, useEffect, useRef, useState} from 'react';
import mascotEmblemImg from './assets/images/mascot_santri_emblem_1796962937511.jpg';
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
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  formatFirestoreErrorMessage,
  googleProvider,
} from './firebase';
import {
  clearUserBinding,
  commitAppDataDeltaToFirestore,
  ensureDatabaseBootstrapped,
  loginAndBindWithCredentials,
  resolveExistingBindingSession,
  ScopedFirestoreState,
  subscribeScopedFirestoreData,
} from './services/firestoreSync';
import {ActiveTab, AppData, AuthSession, Jenjang, Role, ToastMessage} from './types/madita';
import {createId, mergeAppDataWithDefaults} from './utils/raportHelpers';
import {
  fetchPublicSpreadsheetConfig,
  loadSyncConfig,
  pushDataToSpreadsheet,
  saveSyncConfig,
} from './utils/spreadsheetSync';

const STORAGE_DATA_KEY = 'radig_madita_v2_data';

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
    roles: ['operator', 'wali_kelas'],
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

function createEmptyScopedData(prevSettings: AppData['settings']): AppData {
  return {
    settings: prevSettings,
    operatorUsers: [],
    waliKelasList: [],
    guruList: [],
    students: [],
    subjects: [],
    assignments: [],
    scores: [],
    monthlyAttendance: [],
    attendanceNotes: [],
  };
}

function loadOperatorSeedData(): AppData {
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
    operatorUsers: baseData.operatorUsers,
    settings: {
      ...baseData.settings,
      appsScriptUrl: resolvedUrl,
      autoSync: resolvedAutoSync,
    },
  };
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadOperatorSeedData());
  const [session, setSession] = useState<AuthSession | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);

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

  const manualLogoutRef = useRef(false);
  const credentialLoginInFlightRef = useRef(false);
  const hasLocalEditRef = useRef(false);
  const skipNextAutoPushRef = useRef(false);
  const isPushingRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeWriteCountRef = useRef(0);
  const pendingSnapshotPatchRef = useRef<ScopedFirestoreState | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-3), {id, type, title, description}]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const activateSession = useCallback(
    (nextSession: AuthSession, silent = false) => {
      manualLogoutRef.current = false;
      if (nextSession.role !== 'operator') {
        skipNextAutoPushRef.current = true;
        hasLocalEditRef.current = false;
        setData((prev) => createEmptyScopedData(prev.settings));
      } else {
        const seeded = loadOperatorSeedData();
        skipNextAutoPushRef.current = true;
        setData((prev) => ({
          ...seeded,
          settings: {
            ...seeded.settings,
            ...prev.settings,
            appsScriptUrl: seeded.settings.appsScriptUrl || prev.settings.appsScriptUrl,
          },
        }));
      }
      setSession(nextSession);
      setActiveTab('dashboard');
      setGuruTarget(null);
      setRaportTarget(null);
      if (!silent) {
        notify('success', `Selamat datang, ${nextSession.nama}`);
      }
    },
    [notify],
  );

  // Pantau status sinkronisasi akun Google secara senyap di latar belakang
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user || !user.emailVerified) {
        if (!credentialLoginInFlightRef.current) {
          setSession(null);
        }
        return;
      }

      if (credentialLoginInFlightRef.current) {
        return;
      }

      const isAdminEmail =
        (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      setAuthBusy(true);
      try {
        if (isAdminEmail) {
          const seedSrc = loadOperatorSeedData();
          await ensureDatabaseBootstrapped(user, seedSrc);
        }
        const boundSession = await resolveExistingBindingSession(user);
        if (boundSession && !manualLogoutRef.current) {
          activateSession(boundSession, true);
        }
        setSyncError(null);
      } catch (err) {
        const msg = formatFirestoreErrorMessage(err);
        setSyncError(msg);
        notify('error', 'Sinkronisasi awal bermasalah', msg);
      } finally {
        setAuthBusy(false);
      }
    });

    return () => unsub();
  }, [activateSession, notify]);

  const applyPatchToState = useCallback((patch: ScopedFirestoreState) => {
    skipNextAutoPushRef.current = true;
    setData((prev) => {
      const next: AppData = {
        ...prev,
        ...(patch.settings ? {settings: {...prev.settings, ...patch.settings}} : {}),
        ...(patch.operatorUsers !== undefined ? {operatorUsers: patch.operatorUsers} : {}),
        ...(patch.waliKelasList !== undefined ? {waliKelasList: patch.waliKelasList} : {}),
        ...(patch.guruList !== undefined ? {guruList: patch.guruList} : {}),
        ...(patch.students !== undefined ? {students: patch.students} : {}),
        ...(patch.subjects !== undefined ? {subjects: patch.subjects} : {}),
        ...(patch.assignments !== undefined ? {assignments: patch.assignments} : {}),
        ...(patch.scores !== undefined ? {scores: patch.scores} : {}),
        ...(patch.monthlyAttendance !== undefined
          ? {monthlyAttendance: patch.monthlyAttendance}
          : {}),
        ...(patch.attendanceNotes !== undefined ? {attendanceNotes: patch.attendanceNotes} : {}),
      };
      dataRef.current = next;
      return next;
    });
  }, []);

  // Sinkronisasi Real-Time Firestore sesuai hak akses peran (Operator / Wali Kelas / Guru Mapel)
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !session) return;

    const handleIncomingPatch = (patch: ScopedFirestoreState) => {
      setSyncError(null);
      if (activeWriteCountRef.current > 0) {
        pendingSnapshotPatchRef.current = {
          ...(pendingSnapshotPatchRef.current || {}),
          ...patch,
          ...(patch.settings
            ? {
                settings: {
                  ...(pendingSnapshotPatchRef.current?.settings || {}),
                  ...patch.settings,
                },
              }
            : {}),
        };
        return;
      }
      applyPatchToState(patch);
    };

    const unsub = subscribeScopedFirestoreData(session, handleIncomingPatch, (err) => {
      const msg = formatFirestoreErrorMessage(err);
      setSyncError(msg);
      notify('error', 'Gangguan sinkronisasi Firebase', msg);
    });

    return () => unsub();
  }, [
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    session?.role,
    session?.userId,
    session?.jenjang,
    session?.kelas,
    syncRetryNonce,
    applyPatchToState,
    notify,
  ]);

  const enqueueFirestoreWrite = useCallback(
    async (
      prevSnapshot: AppData,
      nextSnapshot: AppData,
      activeSession: AuthSession,
      uid: string,
      errorTitle: string,
    ): Promise<void> => {
      activeWriteCountRef.current += 1;
      const runTask = async () => {
        try {
          await commitAppDataDeltaToFirestore(prevSnapshot, nextSnapshot, activeSession, uid);
          setSyncError(null);
        } catch (err) {
          const msg = formatFirestoreErrorMessage(err);
          setSyncError(msg);
          if (activeWriteCountRef.current <= 1) {
            skipNextAutoPushRef.current = true;
            hasLocalEditRef.current = false;
            dataRef.current = prevSnapshot;
            setData(prevSnapshot);
            pendingSnapshotPatchRef.current = null;
          }
          notify('error', errorTitle, msg);
          throw new Error(msg);
        } finally {
          activeWriteCountRef.current = Math.max(0, activeWriteCountRef.current - 1);
          if (activeWriteCountRef.current === 0 && pendingSnapshotPatchRef.current) {
            const buffered = pendingSnapshotPatchRef.current;
            pendingSnapshotPatchRef.current = null;
            applyPatchToState(buffered);
          }
        }
      };

      const chained = writeQueueRef.current.then(runTask, runTask);
      writeQueueRef.current = chained.catch(() => undefined);
      return chained;
    },
    [applyPatchToState, notify],
  );

  const updateAppData = async (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ): Promise<void> => {
    const prev = dataRef.current;
    const next = updater(prev);
    hasLocalEditRef.current = true;
    dataRef.current = next;
    setData(next);

    if (
      sessionRef.current?.role === 'operator' &&
      next.operatorUsers[0] &&
      (next.operatorUsers[0].nama !== sessionRef.current.nama ||
        next.operatorUsers[0].username !== sessionRef.current.username)
    ) {
      setSession((cur) =>
        cur && cur.role === 'operator'
          ? {
              ...cur,
              nama: next.operatorUsers[0].nama || cur.nama,
              username: next.operatorUsers[0].username || cur.username,
            }
          : cur,
      );
    }

    const activeUser = firebaseUserRef.current;
    if (sessionRef.current && activeUser && activeUser.emailVerified) {
      try {
        await enqueueFirestoreWrite(
          prev,
          next,
          sessionRef.current,
          activeUser.uid,
          'Gagal menyimpan perubahan ke server Firebase',
        );
      } catch (err) {
        if (options?.rethrow) {
          throw err;
        }
      }
    }
  };

  const replaceAppData = async (
    next: AppData,
    options?: {skipSpreadsheetPush?: boolean},
  ): Promise<void> => {
    const prev = dataRef.current;
    if (options?.skipSpreadsheetPush) {
      skipNextAutoPushRef.current = true;
      hasLocalEditRef.current = false;
    } else {
      hasLocalEditRef.current = true;
    }
    dataRef.current = next;
    setData(next);

    const activeUser = firebaseUserRef.current;
    if (sessionRef.current && activeUser && activeUser.emailVerified) {
      await enqueueFirestoreWrite(
        prev,
        next,
        sessionRef.current,
        activeUser.uid,
        'Gagal menyimpan pemulihan data ke server Firebase',
      );
    }
  };

  // Simpan cadangan lokal & link Spreadsheet hanya untuk Operator
  useEffect(() => {
    if (session?.role !== 'operator') return;
    saveSyncConfig(data.settings.appsScriptUrl, data.settings.autoSync !== false);
    try {
      localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(data));
    } catch {
      // Abaikan jika kuota browser penuh
    }
  }, [data, session?.role]);

  // Muat URL Spreadsheet bawaan hanya jika appsScriptUrl masih kosong (tidak pernah menimpa data Firebase)
  useEffect(() => {
    if (session?.role !== 'operator') return;
    let cancelled = false;
    const bootstrapSpreadsheetUrl = async () => {
      const syncCfg = loadSyncConfig();
      const endpoint = (dataRef.current.settings.appsScriptUrl || syncCfg.appsScriptUrl || '').trim();
      if (endpoint) return;
      const publicCfg = await fetchPublicSpreadsheetConfig();
      if (cancelled) return;
      if (publicCfg && publicCfg.appsScriptUrl) {
        saveSyncConfig(publicCfg.appsScriptUrl, publicCfg.autoSync);
        skipNextAutoPushRef.current = true;
        setData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            appsScriptUrl: publicCfg.appsScriptUrl,
            autoSync: publicCfg.autoSync,
          },
        }));
      }
    };

    void bootstrapSpreadsheetUrl();
    return () => {
      cancelled = true;
    };
  }, [session?.role]);

  // Sinkron otomatis satu arah (Aplikasi -> Google Spreadsheet) ketika ada perubahan lokal Operator
  useEffect(() => {
    if (session?.role !== 'operator') return;

    const handleVisibilityOrHide = () => {
      if (
        document.visibilityState === 'hidden' &&
        hasLocalEditRef.current &&
        dataRef.current.settings.appsScriptUrl.trim() &&
        dataRef.current.settings.autoSync !== false
      ) {
        const snapshot = dataRef.current;
        hasLocalEditRef.current = false;
        isPushingRef.current = true;
        void pushDataToSpreadsheet(snapshot.settings.appsScriptUrl.trim(), snapshot).finally(
          () => {
            isPushingRef.current = false;
          },
        );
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

    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [session?.role]);

  useEffect(() => {
    if (session?.role !== 'operator') return;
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
  }, [data, session?.role]);

  const handleCredentialLogin = async (role: Role, username: string, password: string) => {
    credentialLoginInFlightRef.current = true;
    setAuthBusy(true);
    try {
      let activeUser = auth.currentUser;
      if (!activeUser || !activeUser.emailVerified) {
        try {
          const cred = await signInWithPopup(auth, googleProvider);
          activeUser = cred.user;
        } catch (popupErr: unknown) {
          const code =
            typeof popupErr === 'object' && popupErr && 'code' in popupErr
              ? String((popupErr as {code?: unknown}).code || '')
              : '';
          if (code === 'auth/popup-blocked') {
            throw new Error(
              'Jendela masuk Google diblokir oleh browser. Jika membuka link dari WhatsApp, pilih "Buka di Chrome / Browser" lalu coba lagi.',
            );
          }
          if (code === 'auth/unauthorized-domain') {
            const host = typeof window !== 'undefined' ? window.location.hostname : '';
            throw new Error(
              `Domain "${host}" belum diizinkan pada Firebase Authentication. Hubungi Operator untuk menambahkan domain ini.`,
            );
          }
          if (code === 'auth/network-request-failed') {
            throw new Error(
              'Koneksi internet terganggu saat menghubungkan sinkronisasi. Periksa jaringan Anda lalu coba lagi.',
            );
          }
          throw new Error(
            'Verifikasi akun Google diperlukan untuk menyinkronkan data madrasah. Izinkan jendela Google lalu coba masuk kembali.',
          );
        }
      }
      if (!activeUser || !activeUser.emailVerified) {
        throw new Error('Akun Google belum terverifikasi. Silakan pilih akun Google yang aktif.');
      }

      setFirebaseUser(activeUser);
      const isAdmin =
        (activeUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      if (isAdmin) {
        const seedSrc = loadOperatorSeedData();
        await ensureDatabaseBootstrapped(activeUser, seedSrc);
      }

      const bound = await loginAndBindWithCredentials(activeUser, role, username, password);
      activateSession(bound);
    } finally {
      credentialLoginInFlightRef.current = false;
      setAuthBusy(false);
    }
  };

  const handleSwitchGoogleFromSettings = async () => {
    credentialLoginInFlightRef.current = true;
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const nextUser = cred.user;
      if (!nextUser || !nextUser.emailVerified) {
        throw new Error('Akun Google yang dipilih belum terverifikasi.');
      }

      setFirebaseUser(nextUser);
      const isAdmin =
        (nextUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      if (isAdmin) {
        await ensureDatabaseBootstrapped(nextUser, dataRef.current);
      }

      const activeOp = dataRef.current.operatorUsers[0] || {
        username: sessionRef.current?.username || 'admin',
        password: '123',
      };
      await loginAndBindWithCredentials(
        nextUser,
        'operator',
        activeOp.username,
        activeOp.password,
      );
      setSyncRetryNonce((n) => n + 1);
      notify(
        'success',
        'Akun Google & Firebase sinkronisasi diperbarui',
        nextUser.email ? `Terhubung ke ${nextUser.email}` : undefined,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengganti akun Google. Pastikan jendela pop-up diizinkan.';
      notify('error', 'Penggantian akun Google dibatalkan', msg);
    } finally {
      credentialLoginInFlightRef.current = false;
      setAuthBusy(false);
    }
  };

  if (!session) {
    return (
      <>
        <LoginView authBusy={authBusy} onCredentialLogin={handleCredentialLogin} />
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
    <div className="min-h-screen bg-[#F7F8F5] text-slate-900 lg:flex print:block print:bg-white">
      {/* Overlay Sidebar Mobile */}
      {mobileMenuOpen ? (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      ) : null}

      {/* Sidebar Navigasi Tenang & Rapi */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#063420] bg-[#08442B] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={mascotEmblemImg}
              alt="RADIG-MADITA"
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-xl border border-[#E8C55A]/45 bg-[#F6F8F4] object-cover"
            />
            <div className="min-w-0">
              <div className="font-display truncate text-lg font-bold tracking-wide text-[#F5DC8E]">
                RADIG-MADITA
              </div>
              <div className="truncate text-[11px] font-medium text-emerald-100/75">
                Madrasah Diniyah Takmiliyah
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden"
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
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E9C966] font-semibold text-[#063824]'
                    : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
            <p className="truncate text-xs font-semibold text-[#F6DFA0]">{session.nama}</p>
            <p className="mt-0.5 text-[11px] text-white/75">{roleDisplay}</p>
          </div>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 py-3.5 backdrop-blur-xs sm:px-6">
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
              <h1 className="font-display truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                {currentTabItem.label}
              </h1>
              <p className="truncate text-xs text-slate-500">
                TA {data.settings.tahunAjaran} · Semester{' '}
                {data.settings.semesterAktif === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden text-xs font-medium text-slate-600 sm:inline">
              {session.nama}
            </span>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 print:max-w-none print:p-0">
          {syncError ? (
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <p className="font-bold">Gangguan Sinkronisasi Firebase</p>
                  <p className="mt-0.5 leading-relaxed">{syncError}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSyncError(null);
                    setSyncRetryNonce((n) => n + 1);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Coba Hubungkan Ulang
                </button>
                <button
                  type="button"
                  onClick={() => setSyncError(null)}
                  className="inline-flex min-h-[34px] items-center rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-100"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : null}

          {resolvedTab === 'dashboard' ? (
            <DashboardOverview
              data={data}
              session={session}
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
              firebaseUser={firebaseUser}
              authBusy={authBusy}
              onSwitchGoogleAccount={handleSwitchGoogleFromSettings}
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
          manualLogoutRef.current = true;
          setSession(null);
          if (firebaseUser) {
            void clearUserBinding(firebaseUser.uid);
          }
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
