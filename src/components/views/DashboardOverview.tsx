import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Users,
} from 'lucide-react';
import {AppData, AuthSession, Jenjang} from '../../types/madita';
import {AnimatedSantriHero} from '../AnimatedSantriHero';

interface DashboardOverviewProps {
  data: AppData;
  session: AuthSession;
  onSelectGuruAssignment: (target: {jenjang: Jenjang; kelas: number; mapelId: string}) => void;
}

export function DashboardOverview({
  data,
  session,
  onSelectGuruAssignment,
}: DashboardOverviewProps) {
  const ulaStudents = data.students.filter((s) => s.jenjang === 'Ula').length;
  const wusthoStudents = data.students.filter((s) => s.jenjang === 'Wustho').length;

  const waliStudents =
    session.role === 'wali_kelas' && session.jenjang && session.kelas
      ? data.students.filter((s) => s.jenjang === session.jenjang && s.kelas === session.kelas)
      : [];
  const waliSubjects =
    session.role === 'wali_kelas' && session.jenjang && session.kelas
      ? data.subjects.filter((m) => m.jenjang === session.jenjang && m.kelas === session.kelas)
      : [];
  const waliCompletedScores =
    session.role === 'wali_kelas'
      ? data.scores.filter(
          (sc) =>
            sc.semester === data.settings.semesterAktif &&
            sc.tahunAjaran === data.settings.tahunAjaran &&
            waliStudents.some((st) => st.id === sc.studentId),
        ).length
      : 0;
  const waliExpectedScores = waliStudents.length * waliSubjects.length;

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

  const roleLabel =
    session.role === 'operator'
      ? 'Operator Madrasah'
      : session.role === 'wali_kelas'
        ? `Wali Kelas MDT. ${session.jenjang} Kelas ${session.kelas}`
        : 'Guru Mata Pelajaran';

  const semesterLabel = `TA ${data.settings.tahunAjaran} · Semester ${
    data.settings.semesterAktif === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'
  }`;

  return (
    <div className="space-y-6">
      <AnimatedSantriHero
        variant="dashboard"
        userName={session.nama}
        roleLabel={roleLabel}
        semesterLabel={semesterLabel}
      />

      {/* Ringkasan Angka Operator */}
      {session.role === 'operator' ? (
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Santri Ula</span>
              <Users className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {ulaStudents}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Santri Wustho</span>
              <GraduationCap className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {wusthoStudents}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Mata Pelajaran</span>
              <BookOpen className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {data.subjects.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Guru &amp; Wali</span>
              <ClipboardList className="h-4 w-4 text-[#B88A1E]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {data.guruList.length + data.waliKelasList.length}
            </p>
          </div>
        </section>
      ) : null}

      {/* Ringkasan Kelas Binaan Wali Kelas */}
      {session.role === 'wali_kelas' ? (
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Santri Kelas Binaan</span>
              <Users className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {waliStudents.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              MDT. {session.jenjang} Kelas {session.kelas}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Mata Pelajaran Kelas</span>
              <BookOpen className="h-4 w-4 text-[#0B5D3B]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {waliSubjects.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Kurikulum aktif kelas ini</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Nilai Terisi Semester Ini</span>
              <ClipboardCheck className="h-4 w-4 text-[#B88A1E]" />
            </div>
            <p className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900">
              {waliCompletedScores}
              <span className="text-sm font-normal text-slate-400"> / {waliExpectedScores}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Rekap otomatis dari Guru Mapel</p>
          </div>
        </section>
      ) : null}

      {/* Daftar Langsung Penugasan Guru Mapel */}
      {session.role === 'guru_mapel' && myAssignments.length > 0 ? (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Daftar Kelas &amp; Mata Pelajaran Diampu
              </h3>
              <p className="text-xs text-slate-500">
                Pilih mata pelajaran di bawah ini untuk langsung mengisi nilai santri.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {myAssignments.map(({assignment, subjectName, totalSantri, scoredCount}) => (
              <div
                key={assignment.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#FAFBFA] p-4 transition-colors hover:border-[#0B5D3B]/45 hover:bg-white"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#0B5D3B]">
                    MDT. {assignment.jenjang} · Kelas {assignment.kelas}
                  </p>
                  <h4 className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                    {subjectName}
                  </h4>
                  <p className="font-mono-tabular mt-1 text-xs text-slate-500">
                    {scoredCount}/{totalSantri} santri dinilai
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B5D3B] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#094C30] whitespace-nowrap shrink-0"
                >
                  Isi Nilai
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
