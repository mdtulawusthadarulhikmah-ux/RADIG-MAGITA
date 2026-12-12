import {Download, Printer} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import * as XLSX from 'xlsx';
import {AppData, AuthSession, Jenjang, Semester} from '../../types/madita';
import {
  computeStudentSummaries,
  getAvailableKelas,
  getStudentAttendanceSummary,
} from '../../utils/raportHelpers';

interface LegerNilaiViewProps {
  data: AppData;
  session: AuthSession;
  onOpenRaportStudent?: (target: {jenjang: Jenjang; kelas: number; studentId: string}) => void;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function LegerNilaiView({
  data,
  session,
  onOpenRaportStudent,
  onNotify,
}: LegerNilaiViewProps) {
  const isGuru = session.role === 'guru_mapel';
  const myAssignments = useMemo(
    () => (isGuru ? data.assignments.filter((a) => a.guruId === session.userId) : []),
    [isGuru, data.assignments, session.userId],
  );

  const [jenjang, setJenjang] = useState<Jenjang>(
    session.role === 'wali_kelas' && session.jenjang
      ? session.jenjang
      : myAssignments[0]?.jenjang || 'Ula',
  );
  const [kelas, setKelas] = useState<number>(
    session.role === 'wali_kelas' && session.kelas
      ? session.kelas
      : myAssignments[0]?.kelas || 1,
  );
  const [semester, setSemester] = useState<Semester>(data.settings.semesterAktif);

  const allowedJenjangList = useMemo<Jenjang[]>(() => {
    if (!isGuru) return ['Ula', 'Wustho'];
    const list = Array.from(new Set(myAssignments.map((a) => a.jenjang)));
    return list.length > 0 ? list : ['Ula'];
  }, [isGuru, myAssignments]);

  const allowedKelasList = useMemo<number[]>(() => {
    if (!isGuru) return getAvailableKelas(jenjang);
    const list = Array.from(
      new Set(myAssignments.filter((a) => a.jenjang === jenjang).map((a) => a.kelas)),
    ).sort((a, b) => a - b);
    return list.length > 0 ? list : [1];
  }, [isGuru, myAssignments, jenjang]);

  useEffect(() => {
    if (isGuru && myAssignments.length > 0) {
      if (!allowedJenjangList.includes(jenjang)) {
        const nextJ = allowedJenjangList[0];
        setJenjang(nextJ);
        setKelas(myAssignments.find((a) => a.jenjang === nextJ)?.kelas ?? 1);
      } else if (!allowedKelasList.includes(kelas)) {
        setKelas(allowedKelasList[0]);
      }
    }
  }, [isGuru, myAssignments, allowedJenjangList, allowedKelasList, jenjang, kelas]);

  const studentsInClass = useMemo(
    () =>
      data.students
        .filter((s) => s.jenjang === jenjang && s.kelas === kelas)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [data.students, jenjang, kelas],
  );

  const subjectsInClass = useMemo(() => {
    const all = data.subjects.filter((m) => m.jenjang === jenjang && m.kelas === kelas);
    if (!isGuru) return all;
    const assignedIds = new Set(
      myAssignments
        .filter((a) => a.jenjang === jenjang && a.kelas === kelas)
        .map((a) => a.mapelId),
    );
    return all.filter((m) => assignedIds.has(m.id));
  }, [data.subjects, myAssignments, jenjang, kelas, isGuru]);

  const summaries = useMemo(
    () => computeStudentSummaries(data, semester, data.settings.tahunAjaran),
    [data, semester],
  );

  const sortedStudents = useMemo(
    () =>
      isGuru
        ? studentsInClass
        : [...studentsInClass].sort(
            (a, b) => (summaries[b.id]?.jumlahNilai ?? 0) - (summaries[a.id]?.jumlahNilai ?? 0),
          ),
    [isGuru, studentsInClass, summaries],
  );

  const handleExportExcel = () => {
    try {
      const headers = isGuru
        ? ['NIS', 'Nama Santri', ...subjectsInClass.map((m) => m.nama), 'Sakit', 'Izin', 'Alpa']
        : [
            'NIS',
            'Nama Santri',
            ...subjectsInClass.map((m) => m.nama),
            'Jumlah Nilai',
            'Rata-rata',
            'Peringkat Kelas',
            'Peringkat Marhalah',
            'Sakit',
            'Izin',
            'Alpa',
          ];

      const rows = sortedStudents.map((st) => {
        const sum = summaries[st.id];
        const att = getStudentAttendanceSummary(data, st.id, semester, data.settings.tahunAjaran);
        const mapelScores = subjectsInClass.map((mp) => {
          const sc = data.scores.find(
            (item) =>
              item.studentId === st.id &&
              item.mapelId === mp.id &&
              item.semester === semester &&
              item.tahunAjaran === data.settings.tahunAjaran,
          );
          return sc ? sc.nilaiAkhir : '-';
        });
        if (isGuru) {
          return [st.nis, st.nama, ...mapelScores, att.sakit, att.izin, att.alpa];
        }
        return [
          st.nis,
          st.nama,
          ...mapelScores,
          sum?.jumlahNilai ?? 0,
          sum?.rataRata ?? 0,
          sum?.peringkatKelas ?? '-',
          sum?.peringkatMarhalah ?? '-',
          att.sakit,
          att.izin,
          att.alpa,
        ];
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, `Leger_${jenjang}_Kls_${kelas}`);
      const fileName = `Leger_MDT_${jenjang}_Kelas_${kelas}_Sem_${semester}.xlsx`;
      XLSX.writeFile(wb, fileName);
      onNotify?.('success', 'Leger Excel diunduh', fileName);
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal mengunduh Leger',
        err instanceof Error ? err.message : 'Silakan buka aplikasi di tab baru browser.',
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Marhalah</label>
            <select
              value={jenjang}
              disabled={session.role === 'wali_kelas'}
              onChange={(e) => {
                const j = e.target.value as Jenjang;
                const maxK = j === 'Wustho' ? 3 : 6;
                setJenjang(j);
                setKelas((k) => Math.min(k, maxK));
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium disabled:opacity-60"
            >
              {allowedJenjangList.map((j) => (
                <option key={j} value={j}>
                  MDT. {j} ({j === 'Ula' ? '1–6' : '1–3'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Kelas</label>
            <select
              value={kelas}
              disabled={session.role === 'wali_kelas'}
              onChange={(e) => setKelas(Number(e.target.value))}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium disabled:opacity-60"
            >
              {allowedKelasList.map((k) => (
                <option key={k} value={k}>
                  Kelas {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as Semester)}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium"
            >
              <option value="Ganjil">Semester 1 (Ganjil)</option>
              <option value="Genap">Semester 2 (Genap)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={sortedStudents.length === 0}
          onClick={handleExportExcel}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#0B5D3B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094C30] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Unduh Leger Excel (.xlsx)
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-[#0B5D3B]/5 text-xs font-semibold text-slate-700">
              <tr>
                {!isGuru ? <th className="px-3 py-3 text-center">Rank</th> : null}
                <th className="px-3 py-3">NIS</th>
                <th className="min-w-[180px] px-3 py-3">Nama Santri</th>
                {subjectsInClass.map((mp) => (
                  <th key={mp.id} className="min-w-[90px] px-2.5 py-3 text-center">
                    {mp.nama}
                  </th>
                ))}
                {!isGuru ? (
                  <>
                    <th className="px-3 py-3 text-center">Jumlah</th>
                    <th className="px-3 py-3 text-center">Rata²</th>
                  </>
                ) : null}
                <th className="px-3 py-3 text-center">S/I/A</th>
                {!isGuru && onOpenRaportStudent ? (
                  <th className="px-3 py-3 text-right">Raport</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={subjectsInClass.length + (isGuru ? 4 : 7)}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    {isGuru && myAssignments.length === 0
                      ? 'Belum ada penugasan mata pelajaran untuk akun Anda.'
                      : `Belum ada santri di MDT. ${jenjang} Kelas ${kelas}.`}
                  </td>
                </tr>
              ) : (
                sortedStudents.map((st) => {
                  const sum = summaries[st.id];
                  const att = getStudentAttendanceSummary(
                    data,
                    st.id,
                    semester,
                    data.settings.tahunAjaran,
                  );
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      {!isGuru ? (
                        <td className="font-mono-tabular px-3 py-3 text-center font-bold text-[#0B5D3B]">
                          #{sum?.peringkatKelas ?? '-'}
                        </td>
                      ) : null}
                      <td className="font-mono-tabular px-3 py-3 text-xs text-slate-500">
                        {st.nis}
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-900">{st.nama}</td>
                      {subjectsInClass.map((mp) => {
                        const sc = data.scores.find(
                          (item) =>
                            item.studentId === st.id &&
                            item.mapelId === mp.id &&
                            item.semester === semester &&
                            item.tahunAjaran === data.settings.tahunAjaran,
                        );
                        const belowKkm = sc && sc.nilaiAkhir < mp.kkm;
                        return (
                          <td
                            key={mp.id}
                            className={`font-mono-tabular px-2.5 py-3 text-center font-semibold ${
                              belowKkm ? 'text-red-600' : 'text-slate-800'
                            }`}
                          >
                            {sc ? sc.nilaiAkhir : '-'}
                          </td>
                        );
                      })}
                      {!isGuru ? (
                        <>
                          <td className="font-mono-tabular px-3 py-3 text-center font-bold text-slate-900">
                            {sum?.jumlahNilai ?? 0}
                          </td>
                          <td className="font-mono-tabular px-3 py-3 text-center font-semibold text-slate-700">
                            {sum?.rataRata ?? 0}
                          </td>
                        </>
                      ) : null}
                      <td className="font-mono-tabular px-3 py-3 text-center text-xs text-slate-600">
                        {att.sakit}/{att.izin}/{att.alpa}
                      </td>
                      {!isGuru && onOpenRaportStudent ? (
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRaportStudent({jenjang, kelas, studentId: st.id})
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#0B5D3B]/30 bg-[#0B5D3B]/5 px-2.5 py-1 text-xs font-semibold text-[#0B5D3B] hover:bg-[#0B5D3B]/15 whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Raport
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
