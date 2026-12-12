import {CheckCircle2, FileSpreadsheet, Save} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {AppData, AuthSession, Jenjang, ScoreEntry, Semester} from '../../types/madita';
import {normalizeCompareText, parseNumberSafe, pickField} from '../../utils/excelTemplate';
import {
  calculateNilaiAkhir,
  calculateNilaiSum,
  createId,
  getAvailableKelas,
  getPredikat,
} from '../../utils/raportHelpers';
import {ImportSummaryResult, TemplateImportModal} from '../TemplateImportModal';

interface InputNilaiViewProps {
  data: AppData;
  session: AuthSession;
  initialTarget?: {jenjang: Jenjang; kelas: number; mapelId: string} | null;
  onUpdateData: (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ) => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface DraftRow {
  harian: string;
  uts: string;
  uas: string;
  catatan: string;
}

const parseScoreNum = (raw: string): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
};

export function InputNilaiView({
  data,
  session,
  initialTarget,
  onUpdateData,
  onNotify,
}: InputNilaiViewProps) {
  const guruAssignments = useMemo(() => {
    if (session.role !== 'guru_mapel') return [];
    return data.assignments
      .filter((a) => a.guruId === session.userId)
      .map((a) => ({
        ...a,
        subject: data.subjects.find((m) => m.id === a.mapelId),
      }))
      .filter((a) => !!a.subject);
  }, [data.assignments, data.subjects, session.role, session.userId]);

  const defaultJenjang: Jenjang =
    initialTarget?.jenjang ||
    (session.role === 'wali_kelas' && session.jenjang
      ? session.jenjang
      : guruAssignments[0]?.jenjang || 'Ula');

  const defaultKelas: number =
    initialTarget?.kelas ||
    (session.role === 'wali_kelas' && session.kelas
      ? session.kelas
      : guruAssignments[0]?.kelas || 1);

  const [jenjang, setJenjang] = useState<Jenjang>(defaultJenjang);
  const [kelas, setKelas] = useState<number>(defaultKelas);
  const [semester, setSemester] = useState<Semester>(data.settings.semesterAktif);
  const [mapelId, setMapelId] = useState<string>(initialTarget?.mapelId || '');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [templateOpen, setTemplateOpen] = useState(false);

  useEffect(() => {
    if (initialTarget) {
      setJenjang(initialTarget.jenjang);
      setKelas(initialTarget.kelas);
      setMapelId(initialTarget.mapelId);
    }
  }, [initialTarget]);

  const allowedJenjangList = useMemo<Jenjang[]>(() => {
    if (session.role !== 'guru_mapel') return ['Ula', 'Wustho'];
    const set = Array.from(new Set(guruAssignments.map((a) => a.jenjang)));
    return set.length > 0 ? set : ['Ula'];
  }, [session.role, guruAssignments]);

  const allowedKelasList = useMemo<number[]>(() => {
    if (session.role !== 'guru_mapel') return getAvailableKelas(jenjang);
    const list = Array.from(
      new Set(guruAssignments.filter((a) => a.jenjang === jenjang).map((a) => a.kelas)),
    ).sort((a, b) => a - b);
    return list.length > 0 ? list : [1];
  }, [session.role, guruAssignments, jenjang]);

  useEffect(() => {
    if (session.role === 'guru_mapel' && guruAssignments.length > 0) {
      if (!allowedJenjangList.includes(jenjang)) {
        const nextJ = allowedJenjangList[0];
        setJenjang(nextJ);
        const firstK = guruAssignments.find((a) => a.jenjang === nextJ)?.kelas ?? 1;
        setKelas(firstK);
      } else if (!allowedKelasList.includes(kelas)) {
        setKelas(allowedKelasList[0]);
      }
    }
  }, [session.role, guruAssignments, allowedJenjangList, allowedKelasList, jenjang, kelas]);

  const availableSubjects = useMemo(() => {
    if (session.role === 'guru_mapel') {
      return guruAssignments
        .filter((a) => a.jenjang === jenjang && a.kelas === kelas)
        .map((a) => a.subject!);
    }
    return data.subjects.filter((m) => m.jenjang === jenjang && m.kelas === kelas);
  }, [data.subjects, guruAssignments, jenjang, kelas, session.role]);

  useEffect(() => {
    if (availableSubjects.length === 0) {
      setMapelId('');
      return;
    }
    if (!availableSubjects.some((m) => m.id === mapelId)) {
      setMapelId(availableSubjects[0].id);
    }
  }, [availableSubjects, mapelId]);

  const studentsInClass = useMemo(
    () =>
      data.students
        .filter((s) => s.jenjang === jenjang && s.kelas === kelas)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [data.students, jenjang, kelas],
  );

  // Sync draft rows when class / mapel / semester / stored scores change
  useEffect(() => {
    const next: Record<string, DraftRow> = {};
    for (const st of studentsInClass) {
      const existing = data.scores.find(
        (sc) =>
          sc.studentId === st.id &&
          sc.mapelId === mapelId &&
          sc.semester === semester &&
          sc.tahunAjaran === data.settings.tahunAjaran,
      );
      next[st.id] = {
        harian: existing ? String(existing.nilaiHarian) : '',
        uts: existing ? String(existing.nilaiUts) : '',
        uas: existing ? String(existing.nilaiUas) : '',
        catatan: existing?.catatan ?? '',
      };
    }
    setDrafts(next);
  }, [
    studentsInClass,
    mapelId,
    semester,
    data.scores,
    data.settings.tahunAjaran,
  ]);

  const handleFieldChange = (
    studentId: string,
    field: keyof DraftRow,
    val: string,
  ) => {
    setDrafts((prev) => {
      const cur = prev[studentId] || {harian: '', uts: '', uas: '', catatan: ''};
      if (field === 'catatan') {
        return {...prev, [studentId]: {...cur, catatan: val}};
      }
      const digitsOnly = val.replace(/[^0-9]/g, '');
      if (digitsOnly === '') {
        return {...prev, [studentId]: {...cur, [field]: ''}};
      }
      const num = Math.min(100, Math.max(0, Number(digitsOnly)));
      return {...prev, [studentId]: {...cur, [field]: String(num)}};
    });
  };

  const handleSaveAll = () => {
    if (!mapelId) {
      onNotify('error', 'Pilih Mata Pelajaran terlebih dahulu');
      return;
    }

    onUpdateData((prev) => {
      const nextScores = [...prev.scores];
      for (const st of studentsInClass) {
        const d = drafts[st.id];
        if (!d) continue;
        const harian = parseScoreNum(d.harian);
        const uts = parseScoreNum(d.uts);
        const uas = parseScoreNum(d.uas);
        const na = calculateNilaiAkhir(harian, uts, uas);
        const pred = getPredikat(na);
        const idx = nextScores.findIndex(
          (sc) =>
            sc.studentId === st.id &&
            sc.mapelId === mapelId &&
            sc.semester === semester &&
            sc.tahunAjaran === prev.settings.tahunAjaran,
        );
        const entry: ScoreEntry = {
          id: idx >= 0 ? nextScores[idx].id : createId('sc'),
          studentId: st.id,
          mapelId,
          jenjang,
          kelas,
          semester,
          tahunAjaran: prev.settings.tahunAjaran,
          nilaiHarian: harian,
          nilaiUts: uts,
          nilaiUas: uas,
          nilaiAkhir: na,
          predikat: pred,
          catatan: d.catatan.trim(),
        };
        if (idx >= 0) {
          nextScores[idx] = entry;
        } else {
          nextScores.push(entry);
        }
      }
      return {...prev, scores: nextScores};
    });

    const selectedSubject = data.subjects.find((m) => m.id === mapelId);
    onNotify(
      'success',
      'Nilai santri tersimpan',
      `${selectedSubject?.nama || 'Mapel'} · MDT. ${jenjang} Kelas ${kelas}`,
    );
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportSummaryResult> => {
    let updated = 0;
    let skipped = 0;
    const nextDrafts = {...drafts};
    const importedByStudent = new Map<string, {harian: number; uts: number; uas: number; catatan: string}>();

    for (const row of rows) {
      const nis = pickField(row, ['nis', 'no induk'], ['nisn']).trim();
      const namaRef = normalizeCompareText(
        pickField(row, ['nama santri (referensi)', 'nama santri', 'nama']),
      );
      const st =
        (nis ? studentsInClass.find((s) => s.nis.trim() === nis) : undefined) ||
        (namaRef
          ? studentsInClass.find((s) => normalizeCompareText(s.nama) === namaRef)
          : undefined);
      if (!st) {
        skipped++;
        continue;
      }
      const clamp100 = (n: number) => Math.min(100, Math.max(0, n));
      const harian = clamp100(parseNumberSafe(pickField(row, ['nilai harian', 'harian']), 0));
      const uts = clamp100(parseNumberSafe(pickField(row, ['nilai uts', 'uts']), 0));
      const uas = clamp100(parseNumberSafe(pickField(row, ['nilai uas', 'uas']), 0));
      const catatan = pickField(row, ['catatan mapel', 'catatan']);
      nextDrafts[st.id] = {
        harian: String(harian),
        uts: String(uts),
        uas: String(uas),
        catatan,
      };
      importedByStudent.set(st.id, {harian, uts, uas, catatan});
      updated++;
    }

    try {
      if (mapelId && importedByStudent.size > 0) {
        await onUpdateData(
          (prev) => {
            const nextScores = [...prev.scores];
            for (const [studentId, d] of importedByStudent.entries()) {
              const na = calculateNilaiAkhir(d.harian, d.uts, d.uas);
              const pred = getPredikat(na);
              const idx = nextScores.findIndex(
                (sc) =>
                  sc.studentId === studentId &&
                  sc.mapelId === mapelId &&
                  sc.semester === semester &&
                  sc.tahunAjaran === prev.settings.tahunAjaran,
              );
              const item: ScoreEntry = {
                id: idx >= 0 ? nextScores[idx].id : createId('sc'),
                studentId,
                mapelId,
                jenjang,
                kelas,
                semester,
                tahunAjaran: prev.settings.tahunAjaran,
                nilaiHarian: d.harian,
                nilaiUts: d.uts,
                nilaiUas: d.uas,
                nilaiAkhir: na,
                predikat: pred,
                catatan: d.catatan.trim(),
              };
              if (idx >= 0) nextScores[idx] = item;
              else nextScores.push(item);
            }
            return {...prev, scores: nextScores};
          },
          {rethrow: true},
        );
      }
      setDrafts(nextDrafts);
      onNotify(
        'success',
        'Nilai dari template diimpor & disimpan',
        `${updated} nilai santri langsung tersimpan.`,
      );
      return {added: 0, updated, skipped};
    } catch (err) {
      return {
        added: 0,
        updated: 0,
        skipped: rows.length,
        error: err instanceof Error ? err.message : 'Gagal menyimpan nilai santri ke database.',
      };
    }
  };

  const customTemplateRows = useMemo(
    () =>
      studentsInClass.map((st) => {
        const d = drafts[st.id] || {harian: '', uts: '', uas: '', catatan: ''};
        return [
          st.nis,
          st.nama,
          parseScoreNum(d.harian),
          parseScoreNum(d.uts),
          parseScoreNum(d.uas),
          d.catatan,
        ];
      }),
    [studentsInClass, drafts],
  );

  return (
    <div className="space-y-4">
      {/* Akses Cepat Penugasan Lintas Marhalah Khusus Guru Mapel (1x Login) */}
      {session.role === 'guru_mapel' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pindah Cepat Mata Pelajaran &amp; Marhalah (Tanpa Login Ulang)
              </h3>
              <p className="text-xs text-slate-500">
                Pilih langsung jadwal yang Anda ampu di MDT. Ula maupun MDT. Wustho:
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#0B5D3B]">
              {guruAssignments.length} Mapel Diampu
            </span>
          </div>

          {guruAssignments.length === 0 ? (
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Belum ada mata pelajaran yang ditugaskan untuk akun Anda. Hubungi Operator Madrasah.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {guruAssignments.map((a) => {
                const isActive =
                  a.jenjang === jenjang && a.kelas === kelas && a.mapelId === mapelId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setJenjang(a.jenjang);
                      setKelas(a.kelas);
                      setMapelId(a.mapelId);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-[#0B5D3B] bg-[#0B5D3B] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#C9A227] hover:bg-[#0B5D3B]/5'
                    }`}
                  >
                    <span>
                      MDT. {a.jenjang} Kls {a.kelas} · {a.subject?.nama}
                    </span>
                    {isActive ? <CheckCircle2 className="h-3.5 w-3.5 text-[#C9A227]" /> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Filter & Aksi */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Marhalah</label>
            <select
              value={jenjang}
              disabled={session.role === 'wali_kelas'}
              onChange={(e) => {
                const j = e.target.value as Jenjang;
                const maxK = j === 'Wustho' ? 3 : 6;
                setJenjang(j);
                setKelas((prev) => Math.min(prev, maxK));
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 disabled:opacity-60"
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
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 disabled:opacity-60"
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
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800"
            >
              <option value="Ganjil">Semester 1 (Ganjil)</option>
              <option value="Genap">Semester 2 (Genap)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mata Pelajaran / Kitab
            </label>
            <select
              value={mapelId}
              onChange={(e) => setMapelId(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800"
            >
              {availableSubjects.length === 0 ? (
                <option value="">Tidak ada mapel tersedia</option>
              ) : (
                availableSubjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama} (KKM {m.kkm})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!mapelId || studentsInClass.length === 0}
            onClick={() => setTemplateOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0B5D3B]" />
            Template Excel / CSV
          </button>
          <button
            type="button"
            disabled={!mapelId || studentsInClass.length === 0}
            onClick={handleSaveAll}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0B5D3B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094C30] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            Simpan Semua Nilai
          </button>
        </div>
      </div>

      {/* Tabel Penilaian */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">NIS</th>
                <th className="px-4 py-3">Nama Santri</th>
                <th className="w-24 px-3 py-3 text-center">Harian</th>
                <th className="w-24 px-3 py-3 text-center">UTS</th>
                <th className="w-24 px-3 py-3 text-center">UAS</th>
                <th className="w-24 px-3 py-3 text-center">Jumlah</th>
                <th className="w-28 px-3 py-3 text-center text-[#0B5D3B]">
                  Rata-rata (Leger)
                </th>
                <th className="w-20 px-3 py-3 text-center">Predikat</th>
                <th className="min-w-[200px] px-4 py-3">Catatan Capaian Santri</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {studentsInClass.length === 0 || !mapelId ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    {!mapelId
                      ? 'Tidak ada mata pelajaran yang diampu untuk kelas & marhalah ini.'
                      : `Belum ada santri di MDT. ${jenjang} Kelas ${kelas}.`}
                  </td>
                </tr>
              ) : (
                studentsInClass.map((st) => {
                  const d = drafts[st.id] || {harian: '', uts: '', uas: '', catatan: ''};
                  const numH = parseScoreNum(d.harian);
                  const numUts = parseScoreNum(d.uts);
                  const numUas = parseScoreNum(d.uas);
                  const sum = calculateNilaiSum(numH, numUts, numUas);
                  const na = calculateNilaiAkhir(numH, numUts, numUas);
                  const pred = getPredikat(na);
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="font-mono-tabular px-4 py-3 text-xs text-slate-600">{st.nis}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{st.nama}</td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.harian}
                          placeholder="0"
                          onChange={(e) => handleFieldChange(st.id, 'harian', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.uts}
                          placeholder="0"
                          onChange={(e) => handleFieldChange(st.id, 'uts', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.uas}
                          placeholder="0"
                          onChange={(e) => handleFieldChange(st.id, 'uas', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="font-mono-tabular px-3 py-3 text-center text-xs font-semibold text-slate-600">
                        {sum}
                      </td>
                      <td className="font-mono-tabular px-3 py-3 text-center font-bold text-[#0B5D3B]">
                        {na}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-emerald-800">{pred}</td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={d.catatan}
                          onChange={(e) => handleFieldChange(st.id, 'catatan', e.target.value)}
                          placeholder="Catatan capaian materi..."
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TemplateImportModal
        open={templateOpen}
        kind="nilai"
        customRows={customTemplateRows}
        customFileSuffix={`${jenjang}_kelas_${kelas}`}
        onClose={() => setTemplateOpen(false)}
        onImportRows={handleImportRows}
      />
    </div>
  );
}
