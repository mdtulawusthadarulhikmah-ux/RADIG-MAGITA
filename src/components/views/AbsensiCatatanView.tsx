import {CalendarDays, Download, FileSpreadsheet, Save} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import * as XLSX from 'xlsx';
import {
  AppData,
  AttendanceNote,
  AuthSession,
  Jenjang,
  MonthlyAttendance,
  Semester,
} from '../../types/madita';
import {pickField} from '../../utils/excelTemplate';
import {
  calculateAttendanceStats,
  createId,
  getAvailableKelas,
  getHariEfektif,
  getStudentAttendanceSummary,
  SEMESTER_MONTHS,
} from '../../utils/raportHelpers';
import {TemplateImportModal} from '../TemplateImportModal';

interface AbsensiCatatanViewProps {
  data: AppData;
  session: AuthSession;
  onUpdateData: (updater: (prev: AppData) => AppData) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface DraftMonthly {
  sakit: number;
  izin: number;
  alpa: number;
}

interface DraftSemesterNote {
  sakit: number;
  izin: number;
  alpa: number;
  sikapSpiritual: string;
  sikapSosial: string;
  catatanWali: string;
  keputusanNaik: string;
}

export function AbsensiCatatanView({
  data,
  session,
  onUpdateData,
  onNotify,
}: AbsensiCatatanViewProps) {
  const [jenjang, setJenjang] = useState<Jenjang>(
    session.role === 'wali_kelas' && session.jenjang ? session.jenjang : 'Ula',
  );
  const [kelas, setKelas] = useState<number>(
    session.role === 'wali_kelas' && session.kelas ? session.kelas : 1,
  );
  const [semester, setSemester] = useState<Semester>(data.settings.semesterAktif);
  const [selectedMonth, setSelectedMonth] = useState<string>(
    SEMESTER_MONTHS[data.settings.semesterAktif][0],
  );

  const [monthlyDrafts, setMonthlyDrafts] = useState<Record<string, DraftMonthly>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, DraftSemesterNote>>({});
  const [templateOpen, setTemplateOpen] = useState(false);
  const [hariEfektifInput, setHariEfektifInput] = useState<number>(() =>
    getHariEfektif(data, data.settings.semesterAktif),
  );

  const monthsInSemester = SEMESTER_MONTHS[semester];
  const isRekapMode = selectedMonth === 'REKAP';

  useEffect(() => {
    setHariEfektifInput(getHariEfektif(data, semester));
  }, [data, semester]);

  // Pastikan pilihan bulan valid saat semester berpindah
  useEffect(() => {
    if (selectedMonth !== 'REKAP' && !monthsInSemester.includes(selectedMonth)) {
      setSelectedMonth(monthsInSemester[0]);
    }
  }, [semester, selectedMonth, monthsInSemester]);

  const studentsInClass = useMemo(
    () =>
      data.students
        .filter((s) => s.jenjang === jenjang && s.kelas === kelas)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [data.students, jenjang, kelas],
  );

  // Sinkronkan draft bulanan & catatan semester
  useEffect(() => {
    const nextMonthly: Record<string, DraftMonthly> = {};
    const nextNotes: Record<string, DraftSemesterNote> = {};

    for (const st of studentsInClass) {
      if (!isRekapMode) {
        const rec = (data.monthlyAttendance || []).find(
          (m) =>
            m.studentId === st.id &&
            m.semester === semester &&
            m.tahunAjaran === data.settings.tahunAjaran &&
            m.bulan === selectedMonth,
        );
        nextMonthly[st.id] = {
          sakit: rec?.sakit ?? 0,
          izin: rec?.izin ?? 0,
          alpa: rec?.alpa ?? 0,
        };
      }

      const existing = data.attendanceNotes.find(
        (n) =>
          n.studentId === st.id &&
          n.semester === semester &&
          n.tahunAjaran === data.settings.tahunAjaran,
      );
      const sum = getStudentAttendanceSummary(data, st.id, semester, data.settings.tahunAjaran);

      nextNotes[st.id] = {
        sakit: sum.sakit,
        izin: sum.izin,
        alpa: sum.alpa,
        sikapSpiritual: existing?.sikapSpiritual ?? 'Baik',
        sikapSosial: existing?.sikapSosial ?? 'Baik',
        catatanWali: existing?.catatanWali ?? '',
        keputusanNaik:
          existing?.keputusanNaik ??
          (semester === 'Ganjil' ? 'Lanjut ke Semester 2' : 'Naik Kelas / Lulus'),
      };
    }

    setMonthlyDrafts(nextMonthly);
    setNoteDrafts(nextNotes);
  }, [
    studentsInClass,
    data,
    semester,
    selectedMonth,
    isRekapMode,
  ]);

  const updateMonthlyField = (studentId: string, field: keyof DraftMonthly, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setMonthlyDrafts((prev) => {
      const cur = prev[studentId] || {sakit: 0, izin: 0, alpa: 0};
      return {...prev, [studentId]: {...cur, [field]: num}};
    });
  };

  const updateNoteField = (
    studentId: string,
    field: keyof DraftSemesterNote,
    val: string | number,
  ) => {
    setNoteDrafts((prev) => {
      const cur = prev[studentId] || {
        sakit: 0,
        izin: 0,
        alpa: 0,
        sikapSpiritual: 'Baik',
        sikapSosial: 'Baik',
        catatanWali: '',
        keputusanNaik: '',
      };
      if (field === 'sakit' || field === 'izin' || field === 'alpa') {
        return {...prev, [studentId]: {...cur, [field]: Math.max(0, Number(val) || 0)}};
      }
      return {...prev, [studentId]: {...cur, [field]: String(val)}};
    });
  };

  const handleSaveMonthly = () => {
    onUpdateData((prev) => {
      const nextMonthly = [...(prev.monthlyAttendance || [])];
      const nextNotes = [...prev.attendanceNotes];

      for (const st of studentsInClass) {
        const d = monthlyDrafts[st.id] || {sakit: 0, izin: 0, alpa: 0};
        const idx = nextMonthly.findIndex(
          (m) =>
            m.studentId === st.id &&
            m.semester === semester &&
            m.tahunAjaran === prev.settings.tahunAjaran &&
            m.bulan === selectedMonth,
        );
        const item: MonthlyAttendance = {
          id: idx >= 0 ? nextMonthly[idx].id : createId('ma'),
          studentId: st.id,
          semester,
          tahunAjaran: prev.settings.tahunAjaran,
          bulan: selectedMonth,
          sakit: d.sakit,
          izin: d.izin,
          alpa: d.alpa,
        };
        if (idx >= 0) nextMonthly[idx] = item;
        else nextMonthly.push(item);

        // Hitung ulang total semester otomatis & simpan ke attendanceNotes
        const allForSem = nextMonthly.filter(
          (m) =>
            m.studentId === st.id &&
            m.semester === semester &&
            m.tahunAjaran === prev.settings.tahunAjaran &&
            monthsInSemester.includes(m.bulan),
        );
        const totSakit = allForSem.reduce((s, r) => s + r.sakit, 0);
        const totIzin = allForSem.reduce((s, r) => s + r.izin, 0);
        const totAlpa = allForSem.reduce((s, r) => s + r.alpa, 0);

        const noteIdx = nextNotes.findIndex(
          (n) =>
            n.studentId === st.id &&
            n.semester === semester &&
            n.tahunAjaran === prev.settings.tahunAjaran,
        );
        if (noteIdx >= 0) {
          nextNotes[noteIdx] = {
            ...nextNotes[noteIdx],
            sakit: totSakit,
            izin: totIzin,
            alpa: totAlpa,
            manualTotal: false,
          };
        } else {
          nextNotes.push({
            id: createId('att'),
            studentId: st.id,
            semester,
            tahunAjaran: prev.settings.tahunAjaran,
            sakit: totSakit,
            izin: totIzin,
            alpa: totAlpa,
            manualTotal: false,
            sikapSpiritual: 'Baik',
            sikapSosial: 'Baik',
            catatanWali: '',
            keputusanNaik: semester === 'Ganjil' ? 'Lanjut ke Semester 2' : 'Naik Kelas / Lulus',
          });
        }
      }

      return {...prev, monthlyAttendance: nextMonthly, attendanceNotes: nextNotes};
    });

    onNotify(
      'success',
      `Absensi Bulan ${selectedMonth} tersimpan`,
      `Semester ${semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'} · Rekap semester otomatis diperbarui.`,
    );
  };

  const handleSaveSemesterNotes = () => {
    onUpdateData((prev) => {
      const nextNotes = [...prev.attendanceNotes];
      for (const st of studentsInClass) {
        const d = noteDrafts[st.id];
        if (!d) continue;
        const monthlyRows = (prev.monthlyAttendance || []).filter(
          (m) =>
            m.studentId === st.id &&
            m.semester === semester &&
            m.tahunAjaran === prev.settings.tahunAjaran &&
            monthsInSemester.includes(m.bulan),
        );
        const mSakit = monthlyRows.reduce((s, r) => s + (Number(r.sakit) || 0), 0);
        const mIzin = monthlyRows.reduce((s, r) => s + (Number(r.izin) || 0), 0);
        const mAlpa = monthlyRows.reduce((s, r) => s + (Number(r.alpa) || 0), 0);

        const idx = nextNotes.findIndex(
          (n) =>
            n.studentId === st.id &&
            n.semester === semester &&
            n.tahunAjaran === prev.settings.tahunAjaran,
        );
        const wasManual = idx >= 0 && Boolean(nextNotes[idx].manualTotal);
        const diffFromMonthly =
          monthlyRows.length > 0 && (d.sakit !== mSakit || d.izin !== mIzin || d.alpa !== mAlpa);

        const item: AttendanceNote = {
          id: idx >= 0 ? nextNotes[idx].id : createId('att'),
          studentId: st.id,
          semester,
          tahunAjaran: prev.settings.tahunAjaran,
          sakit: d.sakit,
          izin: d.izin,
          alpa: d.alpa,
          manualTotal: diffFromMonthly || wasManual,
          sikapSpiritual: d.sikapSpiritual.trim() || 'Baik',
          sikapSosial: d.sikapSosial.trim() || 'Baik',
          catatanWali: d.catatanWali.trim(),
          keputusanNaik: d.keputusanNaik.trim(),
        };
        if (idx >= 0) nextNotes[idx] = item;
        else nextNotes.push(item);
      }
      return {...prev, attendanceNotes: nextNotes};
    });

    onNotify(
      'success',
      `Rekap & Catatan Semester ${semester === 'Ganjil' ? '1' : '2'} disimpan`,
      `MDT. ${jenjang} Kelas ${kelas}`,
    );
  };

  const handleSaveHariEfektif = () => {
    const cleanVal = Math.max(0, Math.round(Number(hariEfektifInput) || 0));
    setHariEfektifInput(cleanVal);
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        hariEfektifPerSemester: {
          Ganjil: prev.settings.hariEfektifPerSemester?.Ganjil ?? 120,
          Genap: prev.settings.hariEfektifPerSemester?.Genap ?? 120,
          [semester]: cleanVal,
        },
      },
    }));
    onNotify(
      'success',
      `Hari Efektif Semester ${semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'} disimpan`,
      `${cleanVal} hari efektif · Persentase kehadiran otomatis diperbarui.`,
    );
  };

  const handleExportRekapSemester = () => {
    const rows = studentsInClass.map((st, idx) => {
      const d = noteDrafts[st.id] || getStudentAttendanceSummary(data, st.id, semester, data.settings.tahunAjaran);
      const stats = calculateAttendanceStats(d.sakit, d.izin, d.alpa, hariEfektifInput);
      return {
        No: idx + 1,
        NIS: st.nis,
        'Nama Santri': st.nama,
        Sakit: d.sakit,
        Izin: d.izin,
        Alpa: d.alpa,
        'Total Tidak Hadir': stats.totalTidakHadir,
        'Hari Efektif': stats.hariEfektif,
        'Jumlah Hadir': stats.jumlahHadir,
        'Persentase Kehadiran': stats.persentaseLabel,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');
    XLSX.writeFile(wb, `Rekap_Absensi_${jenjang}_Kls_${kelas}_Sem_${semester}.xlsx`);
    onNotify('success', 'Rekap Absensi Per Semester diunduh');
  };

  const handleImportRows = (rows: Record<string, string>[]) => {
    let updated = 0;
    let skipped = 0;

    if (!isRekapMode) {
      const nextMonthlyDrafts = {...monthlyDrafts};
      const importedByStudent = new Map<string, DraftMonthly>();
      for (const row of rows) {
        const nis = pickField(row, ['nis']);
        const st = studentsInClass.find((s) => s.nis === nis);
        if (!st) {
          skipped++;
          continue;
        }
        const entry = {
          sakit: Math.max(0, Number(pickField(row, ['sakit'])) || 0),
          izin: Math.max(0, Number(pickField(row, ['izin'])) || 0),
          alpa: Math.max(0, Number(pickField(row, ['alpa'])) || 0),
        };
        nextMonthlyDrafts[st.id] = entry;
        importedByStudent.set(st.id, entry);
        updated++;
      }
      setMonthlyDrafts(nextMonthlyDrafts);

      if (importedByStudent.size > 0) {
        onUpdateData((prev) => {
          const nextMonthly = [...(prev.monthlyAttendance || [])];
          const nextNotes = [...prev.attendanceNotes];
          for (const [studentId, d] of importedByStudent.entries()) {
            const idx = nextMonthly.findIndex(
              (m) =>
                m.studentId === studentId &&
                m.semester === semester &&
                m.tahunAjaran === prev.settings.tahunAjaran &&
                m.bulan === selectedMonth,
            );
            const item: MonthlyAttendance = {
              id: idx >= 0 ? nextMonthly[idx].id : createId('ma'),
              studentId,
              semester,
              tahunAjaran: prev.settings.tahunAjaran,
              bulan: selectedMonth,
              sakit: d.sakit,
              izin: d.izin,
              alpa: d.alpa,
            };
            if (idx >= 0) nextMonthly[idx] = item;
            else nextMonthly.push(item);

            const allForSem = nextMonthly.filter(
              (m) =>
                m.studentId === studentId &&
                m.semester === semester &&
                m.tahunAjaran === prev.settings.tahunAjaran &&
                monthsInSemester.includes(m.bulan),
            );
            const totSakit = allForSem.reduce((s, r) => s + r.sakit, 0);
            const totIzin = allForSem.reduce((s, r) => s + r.izin, 0);
            const totAlpa = allForSem.reduce((s, r) => s + r.alpa, 0);

            const noteIdx = nextNotes.findIndex(
              (n) =>
                n.studentId === studentId &&
                n.semester === semester &&
                n.tahunAjaran === prev.settings.tahunAjaran,
            );
            if (noteIdx >= 0) {
              nextNotes[noteIdx] = {
                ...nextNotes[noteIdx],
                sakit: totSakit,
                izin: totIzin,
                alpa: totAlpa,
                manualTotal: false,
              };
            } else {
              nextNotes.push({
                id: createId('att'),
                studentId,
                semester,
                tahunAjaran: prev.settings.tahunAjaran,
                sakit: totSakit,
                izin: totIzin,
                alpa: totAlpa,
                manualTotal: false,
                sikapSpiritual: 'Baik',
                sikapSosial: 'Baik',
                catatanWali: '',
                keputusanNaik: semester === 'Ganjil' ? 'Lanjut ke Semester 2' : 'Naik Kelas / Lulus',
              });
            }
          }
          return {...prev, monthlyAttendance: nextMonthly, attendanceNotes: nextNotes};
        });
      }

      onNotify(
        'success',
        `Absensi Bulan ${selectedMonth} diimpor & disimpan`,
        `${updated} santri diperbarui otomatis.`,
      );
      return {added: 0, updated, skipped};
    }

    const nextNotesDraft = {...noteDrafts};
    const importedNotes = new Map<string, DraftSemesterNote>();
    for (const row of rows) {
      const nis = pickField(row, ['nis']);
      const st = studentsInClass.find((s) => s.nis === nis);
      if (!st) {
        skipped++;
        continue;
      }
      const noteItem: DraftSemesterNote = {
        sakit: Math.max(0, Number(pickField(row, ['sakit'])) || 0),
        izin: Math.max(0, Number(pickField(row, ['izin'])) || 0),
        alpa: Math.max(0, Number(pickField(row, ['alpa'])) || 0),
        sikapSpiritual: pickField(row, ['sikap spiritual']) || 'Baik',
        sikapSosial: pickField(row, ['sikap sosial']) || 'Baik',
        catatanWali: pickField(row, ['catatan wali kelas', 'catatan']),
        keputusanNaik: pickField(row, ['keputusan']),
      };
      nextNotesDraft[st.id] = noteItem;
      importedNotes.set(st.id, noteItem);
      updated++;
    }

    setNoteDrafts(nextNotesDraft);
    if (importedNotes.size > 0) {
      onUpdateData((prev) => {
        const nextNotes = [...prev.attendanceNotes];
        for (const [studentId, d] of importedNotes.entries()) {
          const idx = nextNotes.findIndex(
            (n) =>
              n.studentId === studentId &&
              n.semester === semester &&
              n.tahunAjaran === prev.settings.tahunAjaran,
          );
          const item: AttendanceNote = {
            id: idx >= 0 ? nextNotes[idx].id : createId('att'),
            studentId,
            semester,
            tahunAjaran: prev.settings.tahunAjaran,
            sakit: d.sakit,
            izin: d.izin,
            alpa: d.alpa,
            manualTotal: true,
            sikapSpiritual: d.sikapSpiritual.trim() || 'Baik',
            sikapSosial: d.sikapSosial.trim() || 'Baik',
            catatanWali: d.catatanWali.trim(),
            keputusanNaik: d.keputusanNaik.trim(),
          };
          if (idx >= 0) nextNotes[idx] = item;
          else nextNotes.push(item);
        }
        return {...prev, attendanceNotes: nextNotes};
      });
    }

    onNotify('success', 'Rekap Semester diimpor & disimpan', `${updated} santri diperbarui otomatis.`);
    return {added: 0, updated, skipped};
  };

  const customTemplateRows = useMemo(() => {
    if (!isRekapMode) {
      return studentsInClass.map((st) => {
        const d = monthlyDrafts[st.id] || {sakit: 0, izin: 0, alpa: 0};
        return [st.nis, st.nama, d.sakit, d.izin, d.alpa];
      });
    }
    return studentsInClass.map((st) => {
      const d = noteDrafts[st.id] || {
        sakit: 0,
        izin: 0,
        alpa: 0,
        sikapSpiritual: 'Baik',
        sikapSosial: 'Baik',
        catatanWali: '',
        keputusanNaik: '',
      };
      return [
        st.nis,
        st.nama,
        d.sakit,
        d.izin,
        d.alpa,
        d.sikapSpiritual,
        d.sikapSosial,
        d.catatanWali,
        d.keputusanNaik,
      ];
    });
  }, [isRekapMode, studentsInClass, monthlyDrafts, noteDrafts]);

  return (
    <div className="space-y-4">
      {/* Filter Marhalah, Kelas, Semester & Bulan */}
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
                setKelas((k) => Math.min(k, maxK));
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium disabled:opacity-60"
            >
              <option value="Ula">MDT. Ula (1–6)</option>
              <option value="Wustho">MDT. Wustho (1–3)</option>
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
              {getAvailableKelas(jenjang).map((k) => (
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
              <option value="Ganjil">Semester 1 (Ganjil: Jul–Des)</option>
              <option value="Genap">Semester 2 (Genap: Jan–Jun)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0B5D3B]">
              Bulan / Mode Isian
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#0B5D3B]/40 bg-[#0B5D3B]/5 px-3 text-sm font-semibold text-[#0B5D3B]"
            >
              {monthsInSemester.map((bln) => (
                <option key={bln} value={bln}>
                  Bulan {bln} (Input Bulanan)
                </option>
              ))}
              <option value="REKAP">Rekap Semester &amp; Catatan Wali</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={studentsInClass.length === 0}
            onClick={() => setTemplateOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0B5D3B]" />
            Template {isRekapMode ? 'Rekap Semester' : `Bulan ${selectedMonth}`}
          </button>

          <button
            type="button"
            disabled={studentsInClass.length === 0}
            onClick={isRekapMode ? handleSaveSemesterNotes : handleSaveMonthly}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0B5D3B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094C30] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            {isRekapMode ? 'Simpan Rekap & Catatan' : `Simpan Bulan ${selectedMonth}`}
          </button>
        </div>
      </div>

      {/* Tab Cepat Bulan Semester */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
        <CalendarDays className="mx-1.5 h-4 w-4 text-[#0B5D3B]" />
        {monthsInSemester.map((bln) => {
          const active = selectedMonth === bln;
          return (
            <button
              key={bln}
              type="button"
              onClick={() => setSelectedMonth(bln)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0B5D3B] text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {bln}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSelectedMonth('REKAP')}
          className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            isRekapMode
              ? 'border-[#C9A227] bg-[#C9A227]/20 text-[#0B5D3B]'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Rekap Semester &amp; Catatan Wali
        </button>
      </div>

      {/* Pengaturan Manual Jumlah Hari Efektif Per Semester */}
      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold text-[#0B5D3B]">
            Jumlah Hari Efektif — Semester {semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Rumus Persentase Kehadiran = ((Hari Efektif &minus; (Sakit + Izin + Alpa)) &divide; Hari
            Efektif) &times; 100%
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={366}
              value={hariEfektifInput}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value) || 0);
                setHariEfektifInput(val);
                onUpdateData((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    hariEfektifPerSemester: {
                      Ganjil: prev.settings.hariEfektifPerSemester?.Ganjil ?? 120,
                      Genap: prev.settings.hariEfektifPerSemester?.Genap ?? 120,
                      [semester]: val,
                    },
                  },
                }));
              }}
              aria-label="Jumlah Hari Efektif Semester"
              className="font-mono-tabular min-h-[40px] w-24 rounded-lg border border-[#0B5D3B]/30 bg-white px-2.5 text-center text-sm font-bold text-[#0B5D3B]"
            />
            <span className="text-xs font-semibold text-slate-600">Hari</span>
          </div>
          <button
            type="button"
            onClick={handleSaveHariEfektif}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0B5D3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#094C30] whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-[#F5DC8E]" />
            Simpan Hari Efektif
          </button>
        </div>
      </div>

      {studentsInClass.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada santri di MDT. {jenjang} Kelas {kelas}.
        </div>
      ) : !isRekapMode ? (
        /* MODE INPUT ABSENSI PER BULAN */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">NIS</th>
                  <th className="px-4 py-3">Nama Santri</th>
                  <th className="w-32 px-3 py-3 text-center">Sakit ({selectedMonth})</th>
                  <th className="w-32 px-3 py-3 text-center">Izin ({selectedMonth})</th>
                  <th className="w-32 px-3 py-3 text-center">Alpa ({selectedMonth})</th>
                  <th className="px-4 py-3 text-center">Total Semester (S/I/A)</th>
                  <th className="px-4 py-3 text-center">Kehadiran (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentsInClass.map((st) => {
                  const d = monthlyDrafts[st.id] || {sakit: 0, izin: 0, alpa: 0};
                  const sum = getStudentAttendanceSummary(
                    data,
                    st.id,
                    semester,
                    data.settings.tahunAjaran,
                  );
                  const stats = calculateAttendanceStats(
                    sum.sakit,
                    sum.izin,
                    sum.alpa,
                    hariEfektifInput,
                  );
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="font-mono-tabular px-4 py-3 text-xs text-slate-500">{st.nis}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{st.nama}</td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={d.sakit}
                          onChange={(e) => updateMonthlyField(st.id, 'sakit', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={d.izin}
                          onChange={(e) => updateMonthlyField(st.id, 'izin', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={d.alpa}
                          onChange={(e) => updateMonthlyField(st.id, 'alpa', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm"
                        />
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-center text-xs font-semibold text-[#0B5D3B]">
                        {sum.sakit} / {sum.izin} / {sum.alpa}
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-center text-xs font-bold">
                        <span
                          className={
                            stats.persentaseKehadiran >= 90
                              ? 'text-emerald-700'
                              : stats.persentaseKehadiran >= 75
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {stats.persentaseLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* MODE REKAP SEMESTER & CATATAN WALI */
        <div className="space-y-4">
          {/* Tabel Hasil Rekap Absensi Per Semester & Persentase Kehadiran */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Hasil Rekap Absensi Per Semester — MDT. {jenjang} Kelas {kelas} (Semester{' '}
                  {semester === 'Ganjil' ? '1 / Ganjil' : '2 / Genap'})
                </h4>
                <p className="text-xs text-slate-500">
                  Acuan: <strong>{hariEfektifInput} Hari Efektif</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportRekapSemester}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#0B5D3B]" />
                Unduh Rekap Excel
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="w-12 px-4 py-2.5 text-center">No</th>
                    <th className="px-4 py-2.5">NIS</th>
                    <th className="px-4 py-2.5">Nama Santri</th>
                    <th className="px-3 py-2.5 text-center">Sakit</th>
                    <th className="px-3 py-2.5 text-center">Izin</th>
                    <th className="px-3 py-2.5 text-center">Alpa</th>
                    <th className="px-3 py-2.5 text-center">Tidak Hadir</th>
                    <th className="px-3 py-2.5 text-center">Hari Efektif</th>
                    <th className="px-3 py-2.5 text-center">Hadir</th>
                    <th className="px-4 py-2.5 text-center">Persentase Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentsInClass.map((st, idx) => {
                    const d = noteDrafts[st.id] || {sakit: 0, izin: 0, alpa: 0};
                    const stats = calculateAttendanceStats(
                      d.sakit,
                      d.izin,
                      d.alpa,
                      hariEfektifInput,
                    );
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="font-mono-tabular px-4 py-2.5 text-center text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-xs text-slate-500">
                          {st.nis}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{st.nama}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{d.sakit}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{d.izin}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{d.alpa}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center font-semibold text-slate-700">
                          {stats.totalTidakHadir}
                        </td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center text-slate-600">
                          {stats.hariEfektif}
                        </td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center font-semibold text-[#0B5D3B]">
                          {stats.jumlahHadir}
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-center font-bold">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs ${
                              stats.persentaseKehadiran >= 90
                                ? 'bg-emerald-100 text-emerald-800'
                                : stats.persentaseKehadiran >= 75
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {stats.persentaseLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {studentsInClass.map((st) => {
            const d = noteDrafts[st.id] || {
              sakit: 0,
              izin: 0,
              alpa: 0,
              sikapSpiritual: 'Baik',
              sikapSosial: 'Baik',
              catatanWali: '',
              keputusanNaik: '',
            };
            const hasMonthly = getStudentAttendanceSummary(
              data,
              st.id,
              semester,
              data.settings.tahunAjaran,
            ).hasMonthly;
            const stats = calculateAttendanceStats(d.sakit, d.izin, d.alpa, hariEfektifInput);
            return (
              <div
                key={st.id}
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{st.nama}</h4>
                      <span className="font-mono-tabular rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[#0B5D3B]">
                        Hadir {stats.jumlahHadir}/{stats.hariEfektif} ({stats.persentaseLabel})
                      </span>
                    </div>
                    <p className="font-mono-tabular text-xs text-slate-500">
                      NIS {st.nis} · Wali: {st.namaWali}
                      {hasMonthly ? ' · Terakumulasi dari absensi bulanan' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs font-medium text-slate-600">
                      Total Sakit
                      <input
                        type="number"
                        min={0}
                        value={d.sakit}
                        onChange={(e) => updateNoteField(st.id, 'sakit', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Total Izin
                      <input
                        type="number"
                        min={0}
                        value={d.izin}
                        onChange={(e) => updateNoteField(st.id, 'izin', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Total Alpa
                      <input
                        type="number"
                        min={0}
                        value={d.alpa}
                        onChange={(e) => updateNoteField(st.id, 'alpa', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                      />
                    </label>
                  </div>
                </div>

                {/* Rincian Bulanan Mini */}
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {monthsInSemester.map((bln) => {
                    const mRec = (data.monthlyAttendance || []).find(
                      (m) =>
                        m.studentId === st.id &&
                        m.semester === semester &&
                        m.tahunAjaran === data.settings.tahunAjaran &&
                        m.bulan === bln,
                    );
                    return (
                      <div
                        key={bln}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-center"
                      >
                        <div className="text-[11px] font-semibold text-slate-600">{bln}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-800">
                          {mRec ? `${mRec.sakit}/${mRec.izin}/${mRec.alpa}` : '0/0/0'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Sikap Spiritual
                    </label>
                    <input
                      type="text"
                      value={d.sikapSpiritual}
                      onChange={(e) => updateNoteField(st.id, 'sikapSpiritual', e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Sikap Sosial
                    </label>
                    <input
                      type="text"
                      value={d.sikapSosial}
                      onChange={(e) => updateNoteField(st.id, 'sikapSosial', e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Keputusan Semester {semester === 'Ganjil' ? '1' : '2'}
                    </label>
                    <input
                      type="text"
                      value={d.keputusanNaik}
                      onChange={(e) => updateNoteField(st.id, 'keputusanNaik', e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Catatan Wali Kelas
                  </label>
                  <input
                    type="text"
                    value={d.catatanWali}
                    onChange={(e) => updateNoteField(st.id, 'catatanWali', e.target.value)}
                    placeholder="Tulis motivasi dan catatan perkembangan santri..."
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 px-3 text-xs sm:text-sm"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {studentsInClass.length > 0 ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={isRekapMode ? handleSaveSemesterNotes : handleSaveMonthly}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0B5D3B] to-[#117A50] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:brightness-105 whitespace-nowrap"
          >
            <Save className="h-4 w-4 text-[#F5DC8E]" />
            {isRekapMode ? 'Simpan Rekap & Catatan' : `Simpan Bulan ${selectedMonth}`}
          </button>
        </div>
      ) : null}

      <TemplateImportModal
        open={templateOpen}
        kind={isRekapMode ? 'absensi' : 'absensi_bulanan'}
        customRows={customTemplateRows}
        customFileSuffix={`${jenjang}_kls_${kelas}_sem_${semester}_${selectedMonth}`}
        onClose={() => setTemplateOpen(false)}
        onImportRows={handleImportRows}
      />
    </div>
  );
}
