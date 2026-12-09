import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Home,
  PenLine,
  Printer,
  TableProperties,
  Users,
} from 'lucide-react';
import {ActiveTab, AppData, AuthSession, Jenjang} from '../../types/madita';
import {AnimatedSantriHero} from '../AnimatedSantriHero';

interface DashboardOverviewProps {
  data: AppData;
  session: AuthSession;
  onNavigate: (tab: ActiveTab) => void;
  onSelectGuruAssignment: (target: {jenjang: Jenjang; kelas: number; mapelId: string}) => void;
}

export function DashboardOverview({
  data,
  session,
  onNavigate,
  onSelectGuruAssignment,
}: DashboardOverviewProps) {
  const ulaStudents = data.students.filter((s) => s.jenjang === 'Ula').length;
  const wusthoStudents = data.students.filter((s) => s.jenjang === 'Wustho').length;

  const myAssignments =
    session.role === 'guru_mapel'
      ? data.assignments
          .filter((a) => a.guruId === session.userId)
          .map((a) => {
            const subject = data.subjects.find((m) => m.id === a.mapelId);
            const classStudents = data.students.filter(
              (st) => st.jenjang === a.jenjang && st.kelas === a.kelas,
            );
            const scoredCount = classStudents.filter((st) =>
              data.scores.some(
                (sc) =>
                  sc.studentId === st.id &&
                  sc.mapelId === a.mapelId &&
                  sc.semester === data.settings.semesterAktif &&
                  sc.tahunAjaran === data.settings.tahunAjaran,
              ),
            ).length;
            return {
              assignment: a,
              subjectName: subject?.nama || 'Mapel Terhapus',
              totalSantri: classStudents.length,
              scoredCount,
            };
          })
      : [];

  const bigMenuCards: {
    id: ActiveTab;
    title: string;
    icon: typeof Home;
  }[] = [
    {id: 'dashboard', title: 'Beranda', icon: Home},
    {id: 'absensi', title: 'Absensi', icon: CalendarCheck},
    {id: 'input_nilai', title: 'Nilai', icon: PenLine},
    {id: 'leger', title: 'Leger', icon: TableProperties},
    {id: 'raport', title: 'Raport', icon: Printer},
  ];

  return (
    <div className="space-y-6">
      <AnimatedSantriHero />

      {/* 5 MENU KARTU BESAR: Beranda, Absensi, Nilai, Leger, Raport */}
      <section aria-label="Menu Utama">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {bigMenuCards.map((card) => {
            const IconComp = card.icon;
            const isHome = card.id === 'dashboard';
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className={`group flex min-h-[116px] flex-col items-center justify-center gap-3 rounded-2xl border p-5 text-center transition-all hover:-translate-y-0.5 ${
                  isHome
                    ? 'border-[#C9A227]/60 bg-gradient-to-br from-[#0B5D3B] to-[#117A50] text-white shadow-md'
                    : 'border-[#0B5D3B]/15 bg-gradient-to-b from-white to-[#F4F9F6] text-slate-900 shadow-xs hover:border-[#C9A227] hover:shadow-md'
                }`}
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl transition-all ${
                    isHome
                      ? 'bg-[#C9A227] text-[#063824]'
                      : 'bg-gradient-to-br from-[#0B5D3B] to-[#117A50] text-[#F5DC8E] group-hover:scale-105'
                  }`}
                >
                  <IconComp className="h-5 w-5" />
                </div>
                <div className="text-base font-bold tracking-wide">{card.title}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ringkasan Angka Operator (Bersih tanpa kalimat panjang) */}
      {session.role === 'operator' ? (
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#0B5D3B]/10 bg-gradient-to-br from-white to-[#F2F8F4] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Santri Ula</span>
              <Users className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0B5D3B]">{ulaStudents}</p>
          </div>
          <div className="rounded-2xl border border-[#0B5D3B]/10 bg-gradient-to-br from-white to-[#F2F8F4] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Santri Wustho</span>
              <GraduationCap className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0B5D3B]">
              {wusthoStudents}
            </p>
          </div>
          <div className="rounded-2xl border border-[#0B5D3B]/10 bg-gradient-to-br from-white to-[#F2F8F4] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Mapel</span>
              <BookOpen className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0B5D3B]">
              {data.subjects.length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9A227]/30 bg-gradient-to-br from-white to-[#FCF9EE] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Guru &amp; Wali</span>
              <ClipboardList className="h-4 w-4 text-[#C9A227]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0B5D3B]">
              {data.guruList.length + data.waliKelasList.length}
            </p>
          </div>
        </section>
      ) : null}

      {/* Daftar Langsung Penugasan Guru Mapel (1x Login Lintas Ula & Wustho) */}
      {session.role === 'guru_mapel' && myAssignments.length > 0 ? (
        <section className="rounded-2xl border border-[#0B5D3B]/15 bg-white p-5 shadow-xs">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {myAssignments.map(({assignment, subjectName, totalSantri, scoredCount}) => (
              <div
                key={assignment.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-gradient-to-r from-[#F6FAF7] to-white p-4 transition-colors hover:border-[#C9A227]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B5D3B]">
                    MDT. {assignment.jenjang} · Kelas {assignment.kelas}
                  </p>
                  <h4 className="truncate text-sm font-bold text-slate-900">{subjectName}</h4>
                  <p className="font-mono-tabular mt-1 text-xs text-slate-500">
                    {scoredCount}/{totalSantri} santri
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSelectGuruAssignment({
                      jenjang: assignment.jenjang,
                      kelas: assignment.kelas,
                      mapelId: assignment.mapelId,
                    })
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0B5D3B] to-[#117A50] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  Nilai
                  <ArrowRight className="h-3.5 w-3.5 text-[#F5DC8E]" />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
