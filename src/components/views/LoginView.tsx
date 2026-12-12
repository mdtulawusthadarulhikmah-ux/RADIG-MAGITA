import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import {FormEvent, useState} from 'react';
import {Role} from '../../types/madita';
import {AnimatedSantriHero} from '../AnimatedSantriHero';

interface LoginViewProps {
  authBusy: boolean;
  onCredentialLogin: (role: Role, username: string, password: string) => Promise<void>;
}

const PORTAL_THEMES: Record<
  Role,
  {
    label: string;
    subtitle: string;
    placeholderUser: string;
    helperNote: string;
    activeCard: string;
    activeIcon: string;
    idleIcon: string;
    submitBtn: string;
  }
> = {
  guru_mapel: {
    label: 'Guru Mapel',
    subtitle: 'Input nilai kitab & mapel',
    placeholderUser: 'Username Guru Mapel',
    helperNote:
      'Cukup 1 kali login untuk mengisi seluruh mata pelajaran yang diampu di MDT. Ula & Wustho.',
    activeCard:
      'border-emerald-600 bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-[0_14px_28px_-10px_rgba(5,150,105,0.55)]',
    activeIcon: 'bg-white/20 text-[#FEF08A]',
    idleIcon: 'bg-emerald-50 text-emerald-700',
    submitBtn: 'from-[#059669] via-[#0B6E4F] to-[#0D9488]',
  },
  wali_kelas: {
    label: 'Wali Kelas',
    subtitle: 'Absensi & cetak raport',
    placeholderUser: 'Username Wali Kelas',
    helperNote:
      'Akun Wali Kelas terpisah dari akun Guru Mapel demi menjaga privasi data kelas binaan.',
    activeCard:
      'border-sky-600 bg-gradient-to-br from-[#0284C7] to-[#2563EB] text-white shadow-[0_14px_28px_-10px_rgba(37,99,235,0.5)]',
    activeIcon: 'bg-white/20 text-[#FEF08A]',
    idleIcon: 'bg-sky-50 text-sky-700',
    submitBtn: 'from-[#0284C7] via-[#1D4ED8] to-[#2563EB]',
  },
  operator: {
    label: 'Operator',
    subtitle: 'Data induk & pengaturan',
    placeholderUser: 'Username Operator',
    helperNote:
      'Masuk dengan username dan password Operator untuk mengelola data induk, guru, santri, dan pengaturan.',
    activeCard:
      'border-amber-600 bg-gradient-to-br from-[#D97706] to-[#B45309] text-white shadow-[0_14px_28px_-10px_rgba(217,119,6,0.55)]',
    activeIcon: 'bg-white/20 text-[#FEF9C3]',
    idleIcon: 'bg-amber-50 text-amber-700',
    submitBtn: 'from-[#D97706] via-[#C26208] to-[#B45309]',
  },
};

export function LoginView({authBusy, onCredentialLogin}: LoginViewProps) {
  const [role, setRole] = useState<Role>(() => {
    if (typeof window === 'undefined') return 'guru_mapel';
    const params = new URLSearchParams(window.location.search);
    if (params.get('operator') === '1' || params.get('admin') === '1') {
      return 'operator';
    }
    return 'guru_mapel';
  });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const busy = authBusy || submitting;
  const activeTheme = PORTAL_THEMES[role];

  const handleSelectRole = (nextRole: Role) => {
    setRole(nextRole);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const uname = username.trim().toLowerCase();
    const pwd = password.trim();

    if (!uname || !pwd) {
      setError('Username dan password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      await onCredentialLogin(role, uname, pwd);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Username atau password tidak cocok.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#EAF8F1] via-[#FCF9ED] to-[#E6F3FB] text-slate-900">
      {/* Lapisan cahaya warna lembut di latar belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-sky-300/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-amber-300/25 blur-3xl"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <AnimatedSantriHero variant="login" />

        <div className="relative w-full overflow-hidden rounded-3xl border border-white/80 bg-white/95 p-6 shadow-[0_24px_56px_-22px_rgba(11,93,59,0.22)] backdrop-blur-sm sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[4px] bg-gradient-to-r from-[#059669] via-[#F59E0B] to-[#0284C7]"
          />

          {/* Satu Pilihan Portal & Satu Form Login untuk Semua Peran (Guru Mapel, Wali Kelas, Operator) */}
          <div>
            <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                Pilih Portal Masuk
              </h2>
              <span className="text-xs font-medium text-slate-500">
                Ketuk peran Anda lalu isi akun di bawah
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {(
                [
                  {id: 'guru_mapel' as Role, Icon: BookOpen},
                  {id: 'wali_kelas' as Role, Icon: GraduationCap},
                  {id: 'operator' as Role, Icon: ShieldCheck},
                ] as const
              ).map(({id, Icon}) => {
                const cfg = PORTAL_THEMES[id];
                const isSelected = role === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectRole(id)}
                    className={`group flex min-h-[88px] items-center gap-3.5 rounded-2xl border p-4 text-left transition-all duration-200 ${
                      isSelected
                        ? cfg.activeCard
                        : 'border-slate-200/90 bg-slate-50/70 text-slate-800 hover:-translate-y-0.5 hover:border-emerald-400/60 hover:bg-white hover:shadow-sm'
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all duration-200 group-hover:scale-105 ${
                        isSelected ? cfg.activeIcon : cfg.idleIcon
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-semibold leading-tight">
                        {cfg.label}
                      </div>
                      <p
                        className={`mt-1 text-xs ${
                          isSelected ? 'text-white/90' : 'text-slate-500'
                        }`}
                      >
                        {cfg.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Username {activeTheme.label}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={activeTheme.placeholderUser}
                    autoComplete="username"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0B5D3B] focus:ring-2 focus:ring-[#0B5D3B]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0B5D3B] focus:ring-2 focus:ring-[#0B5D3B]/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Lihat atau sembunyikan password"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r ${activeTheme.submitBtn} px-5 py-3 text-sm font-semibold text-white shadow-md transition-all hover:brightness-105 disabled:opacity-60 whitespace-nowrap`}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin text-[#FEF08A]" /> : null}
              {busy ? 'Memverifikasi...' : `Masuk sebagai ${activeTheme.label}`}
              {!busy ? <ArrowRight className="h-4 w-4 text-[#FEF08A]" /> : null}
            </button>

            <p className="text-center text-xs leading-relaxed text-slate-500">
              {activeTheme.helperNote}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
