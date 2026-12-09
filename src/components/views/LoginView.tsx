import {ArrowRight, Eye, EyeOff, Lock, User} from 'lucide-react';
import {FormEvent, useState} from 'react';
import {AppData, AuthSession, Role} from '../../types/madita';
import {AnimatedSantriHero} from '../AnimatedSantriHero';

interface LoginViewProps {
  data: AppData;
  onLoginSuccess: (session: AuthSession) => void;
}

export function LoginView({data, onLoginSuccess}: LoginViewProps) {
  const [role, setRole] = useState<Role>('guru_mapel');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const uname = username.trim().toLowerCase();
    const pwd = password;

    if (!uname || !pwd) {
      setError('Username dan password wajib diisi.');
      return;
    }

    if (role === 'operator') {
      const found = data.operatorUsers.find(
        (u) => u.username.trim().toLowerCase() === uname && u.password === pwd,
      );
      if (!found) {
        setError('Username atau password tidak cocok.');
        return;
      }
      onLoginSuccess({
        userId: found.id,
        role: 'operator',
        username: found.username,
        nama: found.nama,
        nip: found.nip,
      });
      return;
    }

    if (role === 'wali_kelas') {
      const found = data.waliKelasList.find(
        (u) => u.username.trim().toLowerCase() === uname && u.password === pwd,
      );
      if (!found) {
        setError('Username atau password tidak cocok.');
        return;
      }
      onLoginSuccess({
        userId: found.id,
        role: 'wali_kelas',
        username: found.username,
        nama: found.nama,
        nip: found.nip,
        jenjang: found.jenjang,
        kelas: found.kelas,
      });
      return;
    }

    const foundGuru = data.guruList.find(
      (u) => u.username.trim().toLowerCase() === uname && u.password === pwd,
    );
    if (!foundGuru) {
      setError('Username atau password tidak cocok.');
      return;
    }
    onLoginSuccess({
      userId: foundGuru.id,
      role: 'guru_mapel',
      username: foundGuru.username,
      nama: foundGuru.nama,
      nip: foundGuru.nip,
    });
  };

  const fillDemo = (targetRole: Role) => {
    setRole(targetRole);
    setError('');
    if (targetRole === 'operator') {
      const firstOp = data.operatorUsers[0];
      setUsername(firstOp?.username || 'admin');
      setPassword(firstOp?.password || '123');
    } else if (targetRole === 'wali_kelas') {
      const firstWali = data.waliKelasList[0];
      setUsername(firstWali?.username || 'wali.ula1');
      setPassword(firstWali?.password || '123');
    } else {
      const firstGuru = data.guruList[0];
      setUsername(firstGuru?.username || 'guru.abdurrahman');
      setPassword(firstGuru?.password || '123');
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#DDF0E6] via-[#F5FBF7] to-[#D7ECE1] text-slate-900">
      {/* Cahaya gradasi dekoratif lembut di latar belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#159360]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-[#C9A227]/15 blur-3xl"
      />

      {/* Lebar Kolom Atas (Hero) & Kolom Bawah (Login) Sama Persis: max-w-3xl */}
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-9">
        <AnimatedSantriHero />

        <div className="relative w-full overflow-hidden rounded-3xl border border-[#C9A227]/40 bg-gradient-to-b from-white via-[#FAFDFB] to-[#EEF7F2] p-6 shadow-[0_22px_50px_-14px_rgba(11,93,59,0.22)] sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0B5D3B] via-[#E8C55A] to-[#0B5D3B]"
          />

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#0B5D3B]/10 bg-[#E8F3ED] p-1.5">
            <button
              type="button"
              onClick={() => {
                setRole('guru_mapel');
                setError('');
              }}
              className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-bold transition-all sm:text-sm whitespace-nowrap ${
                role === 'guru_mapel'
                  ? 'bg-gradient-to-r from-[#074129] via-[#0B5D3B] to-[#128456] text-white shadow-sm ring-1 ring-[#E8C55A]/40'
                  : 'text-slate-600 hover:bg-white/60 hover:text-[#0B5D3B]'
              }`}
            >
              Guru Mapel
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('wali_kelas');
                setError('');
              }}
              className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-bold transition-all sm:text-sm whitespace-nowrap ${
                role === 'wali_kelas'
                  ? 'bg-gradient-to-r from-[#074129] via-[#0B5D3B] to-[#128456] text-white shadow-sm ring-1 ring-[#E8C55A]/40'
                  : 'text-slate-600 hover:bg-white/60 hover:text-[#0B5D3B]'
              }`}
            >
              Wali Kelas
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('operator');
                setError('');
              }}
              className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-bold transition-all sm:text-sm whitespace-nowrap ${
                role === 'operator'
                  ? 'bg-gradient-to-r from-[#074129] via-[#0B5D3B] to-[#128456] text-white shadow-sm ring-1 ring-[#E8C55A]/40'
                  : 'text-slate-600 hover:bg-white/60 hover:text-[#0B5D3B]'
              }`}
            >
              Operator
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold tracking-wide text-[#08452C]">
                  Username
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0B5D3B]/65" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    autoComplete="username"
                    className="min-h-[46px] w-full rounded-xl border border-[#0B5D3B]/20 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-[#0B5D3B] focus:ring-2 focus:ring-[#C9A227]/30 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold tracking-wide text-[#08452C]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0B5D3B]/65" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="min-h-[46px] w-full rounded-xl border border-[#0B5D3B]/20 bg-white pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-[#0B5D3B] focus:ring-2 focus:ring-[#C9A227]/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-emerald-50 hover:text-[#0B5D3B]"
                    aria-label="Lihat atau sembunyikan password"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#063824] via-[#0B5D3B] to-[#138758] px-5 py-2.5 text-sm font-bold tracking-wide text-white shadow-md ring-1 ring-[#E8C55A]/40 transition-all hover:brightness-110 whitespace-nowrap"
            >
              Masuk
              <ArrowRight className="h-4 w-4 text-[#F5DC8E]" />
            </button>
          </form>

          {/* Pintasan Demo Minimal */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 border-t border-[#0B5D3B]/10 pt-4">
            <button
              type="button"
              onClick={() => fillDemo('guru_mapel')}
              className="min-h-[36px] rounded-lg border border-[#0B5D3B]/20 bg-white px-3.5 text-xs font-semibold text-[#0B5D3B] transition-colors hover:border-[#C9A227] hover:bg-[#FDF8E8]"
            >
              Demo Guru
            </button>
            <button
              type="button"
              onClick={() => fillDemo('wali_kelas')}
              className="min-h-[36px] rounded-lg border border-[#0B5D3B]/20 bg-white px-3.5 text-xs font-semibold text-[#0B5D3B] transition-colors hover:border-[#C9A227] hover:bg-[#FDF8E8]"
            >
              Demo Wali
            </button>
            <button
              type="button"
              onClick={() => fillDemo('operator')}
              className="min-h-[36px] rounded-lg border border-[#0B5D3B]/20 bg-white px-3.5 text-xs font-semibold text-[#0B5D3B] transition-colors hover:border-[#C9A227] hover:bg-[#FDF8E8]"
            >
              Demo Operator
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
