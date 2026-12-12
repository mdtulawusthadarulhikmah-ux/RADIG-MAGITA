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
import {normalizeCompareText, parseNumberSafe, pickField} from '../../utils/excelTemplate';
import {
  calculateAttendanceStats,
  createId,
  getAvailableKelas,
  getHariEfektif,
  getStudentAttendanceSummary,
  SEMESTER_MONTHS,
} from '../../utils/raportHelpers';
import {ImportSummaryResult, TemplateImportModal} from '../TemplateImportModal';

interface AbsensiCatatanViewProps {
  data: AppData;
  session: AuthSession;
  onUpdateData: (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ) => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface DraftMonthly {
  sakit: string;
  izin: string;
  alpa: string;
}

interface DraftSemesterNote {
  sakit: string;
  izin: string;
  alpa: string;
  sikapSpiritual: string;
  sikapSosial: string;
  catatanWali: string;
  keputusanNaik: string;
}

const parseDaysNum = (raw: string): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.min(366, Math.max(0, Math.round(n)));
};

export function AbsensiCatatanView({
  data,
  session,
  onUpdateData,
  onNotify,
}: AbsensiCatatanViewProps) {
  const isGuru = session.role === 'guru_mapel';
  const isOperator = session.role === 'operator';
  const canEditSemesterNotes = session.role === 'operator' || session.role === 'wali_kelas';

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
  const [selectedMonth, setSelectedMonth] = useState<string>(
    SEMESTER_MONTHS[data.settings.semesterAktif][0],
  );

  const [monthlyDrafts, setMonthlyDrafts] = useState<Record<string, DraftMonthly>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, DraftSemesterNote>>({});
  const [templateOpen, setTemplateOpen] = useState(false);
  const [hariEfektifInput, setHariEfektifInput] = useState<string>(() =>
    String(getHariEfektif(data, data.settings.semesterAktif)),
  );

  const monthsInSemester = SEMESTER_MONTHS[semester];
  const isRekapMode = selectedMonth === 'REKAP';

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

  useEffect(() => {
    setHariEfektifInput(String(getHariEfektif(data, semester)));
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
          sakit: rec ? String(rec.sakit) : '',
          izin: rec ? String(rec.izin) : '',
          alpa: rec ? String(rec.alpa) : '',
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
        sakit: existing || sum.hasMonthly ? String(sum.sakit) : '',
        izin: existing || sum.hasMonthly ? String(sum.izin) : '',
        alpa: existing || sum.hasMonthly ? String(sum.alpa) : '',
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

  const cleanNumericInput = (val: string): string => {
    const digits = val.replace(/[^0-9]/g, '');
    if (digits === '') return '';
    return String(Math.min(366, Math.max(0, Number(digits))));
  };

  const updateMonthlyField = (studentId: string, field: keyof DraftMonthly, val: string) => {
    const cleaned = cleanNumericInput(val);
    setMonthlyDrafts((prev) => {
      const cur = prev[studentId] || {sakit: '', izin: '', alpa: ''};
      return {...prev, [studentId]: {...cur, [field]: cleaned}};
    });
  };

  const updateNoteField = (
    studentId: string,
    field: keyof DraftSemesterNote,
    val: string,
  ) => {
    setNoteDrafts((prev) => {
      const cur = prev[studentId] || {
        sakit: '',
        izin: '',
        alpa: '',
        sikapSpiritual: 'Baik',
        sikapSosial: 'Baik',
        catatanWali: '',
        keputusanNaik: '',
      };
      if (field === 'sakit' || field === 'izin' || field === 'alpa') {
        return {...prev, [studentId]: {...cur, [field]: cleanNumericInput(val)}};
      }
      return {...prev, [studentId]: {...cur, [field]: val}};
    });
  };

  const handleSaveMonthly = () => {
    onUpdateData((prev) => {
      const nextMonthly = [...(prev.monthlyAttendance || [])];
      const nextNotes = [...prev.attendanceNotes];

      for (const st of studentsInClass) {
        const d = monthlyDrafts[st.id] || {sakit: '', izin: '', alpa: ''};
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
          sakit: parseDaysNum(d.sakit),
          izin: parseDaysNum(d.izin),
          alpa: parseDaysNum(d.alpa),
        };
        if (idx >= 0) nextMonthly[idx] = item;
        else nextMonthly.push(item);

        // Hanya Operator & Wali Kelas yang menulis catatan/rekap privat ke attendanceNotes
        if (canEditSemesterNotes) {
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
      }

      return canEditSemesterNotes
        ? {...prev, monthlyAttendance: nextMonthly, attendanceNotes: nextNotes}
        : {...prev, monthlyAttendance: nextMonthly};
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
        const dSakit = parseDaysNum(d.sakit);
        const dIzin = parseDaysNum(d.izin);
        const dAlpa = parseDaysNum(d.alpa);
        const diffFromMonthly =
          monthlyRows.length > 0 && (dSakit !== mSakit || dIzin !== mIzin || dAlpa !== mAlpa);

        const item: AttendanceNote = {
          id: idx >= 0 ? nextNotes[idx].id : createId('att'),
          studentId: st.id,
          semester,
          tahunAjaran: prev.settings.tahunAjaran,
          sakit: dSakit,
          izin: dIzin,
          alpa: dAlpa,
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
    setHariEfektifInput(String(cleanVal));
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
      const draft = noteDrafts[st.id];
      const fallback = getStudentAttendanceSummary(data, st.id, semester, data.settings.tahunAjaran);
      const d = draft
        ? {
            sakit: parseDaysNum(draft.sakit),
            izin: parseDaysNum(draft.izin),
            alpa: parseDaysNum(draft.alpa),
          }
        : fallback;
      const stats = calculateAttendanceStats(
        d.sakit,
        d.izin,
        d.alpa,
        parseDaysNum(hariEfektifInput),
      );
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

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportSummaryResult> => {
    let updated = 0;
    let skipped = 0;

    const findStudent = (row: Record<string, string>) => {
      const nis = pickField(row, ['nis', 'no induk'], ['nisn']).trim();
      const namaRef = normalizeCompareText(
        pickField(row, ['nama santri (referensi)', 'nama santri', 'nama']),
      );
      return (
        (nis ? studentsInClass.find((s) => s.nis.trim() === nis) : undefined) ||
        (namaRef
          ? studentsInClass.find((s) => normalizeCompareText(s.nama) === namaRef)
          : undefined)
      );
    };

    try {
      if (!isRekapMode) {
        const nextMonthlyDrafts = {...monthlyDrafts};
        const importedByStudent = new Map<string, {sakit: number; izin: number; alpa: number}>();
        for (const row of rows) {
          const st = findStudent(row);
          if (!st) {
            skipped++;
            continue;
          }
          const entry = {
            sakit: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['sakit']), 0))),
            izin: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['izin']), 0))),
            alpa: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['alpa']), 0))),
          };
          nextMonthlyDrafts[st.id] = {
            sakit: String(entry.sakit),
            izin: String(entry.izin),
            alpa: String(entry.alpa),
          };
          importedByStudent.set(st.id, entry);
          updated++;
        }

        if (importedByStudent.size > 0) {
          await onUpdateData(
            (prev) => {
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

                if (canEditSemesterNotes) {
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
                      keputusanNaik:
                        semester === 'Ganjil' ? 'Lanjut ke Semester 2' : 'Naik Kelas / Lulus',
                    });
                  }
                }
              }
              return canEditSemesterNotes
                ? {...prev, monthlyAttendance: nextMonthly, attendanceNotes: nextNotes}
                : {...prev, monthlyAttendance: nextMonthly};
            },
            {rethrow: true},
          );
          setMonthlyDrafts(nextMonthlyDrafts);
        }

        onNotify(
          'success',
          `Absensi Bulan ${selectedMonth} diimpor & disimpan`,
          `${updated} santri diperbarui otomatis.`,
        );
        return {added: 0, updated, skipped};
      }

      if (!canEditSemesterNotes) {
        return {added: 0, updated: 0, skipped: rows.length};
      }

      const nextNotesDraft = {...noteDrafts};
      const importedNotes = new Map<
        string,
        {
          sakit: number;
          izin: number;
          alpa: number;
          sikapSpiritual: string;
          sikapSosial: string;
          catatanWali: string;
          keputusanNaik: string;
        }
      >();
      for (const row of rows) {
        const st = findStudent(row);
        if (!st) {
          skipped++;
          continue;
        }
        const noteNums = {
          sakit: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['sakit']), 0))),
          izin: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['izin']), 0))),
          alpa: Math.max(0, Math.round(parseNumberSafe(pickField(row, ['alpa']), 0))),
          sikapSpiritual: pickField(row, ['sikap spiritual']) || 'Baik',
          sikapSosial: pickField(row, ['sikap sosial']) || 'Baik',
          catatanWali: pickField(row, ['catatan wali kelas', 'catatan']),
          keputusanNaik: pickField(row, ['keputusan']),
        };
        nextNotesDraft[st.id] = {
          ...noteNums,
          sakit: String(noteNums.sakit),
          izin: String(noteNums.izin),
          alpa: String(noteNums.alpa),
        };
        importedNotes.set(st.id, noteNums);
        updated++;
      }

      if (importedNotes.size > 0) {
        await onUpdateData(
          (prev) => {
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
          },
          {rethrow: true},
        );
        setNoteDrafts(nextNotesDraft);
      }

      onNotify(
        'success',
        'Rekap Semester diimpor & disimpan',
        `${updated} santri diperbarui otomatis.`,
      );
      return {added: 0, updated, skipped};
    } catch (err) {
      return {
        added: 0,
        updated: 0,
        skipped: rows.length,
        error: err instanceof Error ? err.message : 'Gagal menyimpan data absensi ke database.',
      };
    }
  };

  const customTemplateRows = useMemo(() => {
    if (!isRekapMode) {
      return studentsInClass.map((st) => {
        const d = monthlyDrafts[st.id] || {sakit: '', izin: '', alpa: ''};
        return [st.nis, st.nama, parseDaysNum(d.sakit), parseDaysNum(d.izin), parseDaysNum(d.alpa)];
      });
    }
    return studentsInClass.map((st) => {
      const d = noteDrafts[st.id] || {
        sakit: '',
        izin: '',
        alpa: '',
        sikapSpiritual: 'Baik',
        sikapSosial: 'Baik',
        catatanWali: '',
        keputusanNaik: '',
      };
      return [
        st.nis,
        st.nama,
        parseDaysNum(d.sakit),
        parseDaysNum(d.izin),
        parseDaysNum(d.alpa),
        d.sikapSpiritual,
        d.sikapSosial,
        d.catatanWali,
        d.keputusanNaik,
      ];
    });
  }, [isRekapMode, studentsInClass, monthlyDrafts, noteDrafts]);

  return (
    <div className="space-y-4">
      {/* Filter Marhalah, Kelas & Semester */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-end xl:justify-between">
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
              <option value="Ula" hidden={!allowedJenjangList.includes('Ula')}>
                MDT. Ula (1–6)
              </option>
              <option value="Wustho" hidden={!allowedJenjangList.includes('Wustho')}>
                MDT. Wustho (1–3)
              </option>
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
              <option value="Ganjil">Semester 1 (Ganjil: Jul–Des)</option>
              <option value="Genap">Semester 2 (Genap: Jan–Jun)</option>
            </select>
          </div>
        </div>

        {!(isRekapMode && !canEditSemesterNotes) ? (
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
        ) : null}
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
          {canEditSemesterNotes ? 'Rekap Semester & Catatan Wali' : 'Rekap Kehadiran (%)'}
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
        {isOperator ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={hariEfektifInput}
                placeholder="120"
                onChange={(e) => setHariEfektifInput(cleanNumericInput(e.target.value))}
                aria-label="Jumlah Hari Efektif Semester"
                className="font-mono-tabular min-h-[40px] w-24 rounded-lg border border-[#0B5D3B]/30 bg-white px-2.5 text-center text-sm font-bold text-[#0B5D3B] placeholder:text-slate-300"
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
        ) : (
          <div className="font-mono-tabular rounded-lg border border-[#0B5D3B]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#0B5D3B]">
            {parseDaysNum(hariEfektifInput)} Hari Efektif
          </div>
        )}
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
                  const d = monthlyDrafts[st.id] || {sakit: '', izin: '', alpa: ''};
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
                    parseDaysNum(hariEfektifInput),
                  );
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="font-mono-tabular px-4 py-3 text-xs text-slate-500">{st.nis}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{st.nama}</td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.sakit}
                          placeholder="0"
                          onChange={(e) => updateMonthlyField(st.id, 'sakit', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.izin}
                          placeholder="0"
                          onChange={(e) => updateMonthlyField(st.id, 'izin', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.alpa}
                          placeholder="0"
                          onChange={(e) => updateMonthlyField(st.id, 'alpa', e.target.value)}
                          className="font-mono-tabular min-h-[40px] w-20 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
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
                    const d = noteDrafts[st.id] || {sakit: '', izin: '', alpa: ''};
                    const nSakit = parseDaysNum(d.sakit);
                    const nIzin = parseDaysNum(d.izin);
                    const nAlpa = parseDaysNum(d.alpa);
                    const stats = calculateAttendanceStats(
                      nSakit,
                      nIzin,
                      nAlpa,
                      parseDaysNum(hariEfektifInput),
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
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{nSakit}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{nIzin}</td>
                        <td className="font-mono-tabular px-3 py-2.5 text-center">{nAlpa}</td>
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

          {canEditSemesterNotes
            ? studentsInClass.map((st) => {
            const d = noteDrafts[st.id] || {
              sakit: '',
              izin: '',
              alpa: '',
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
            const stats = calculateAttendanceStats(
              parseDaysNum(d.sakit),
              parseDaysNum(d.izin),
              parseDaysNum(d.alpa),
              parseDaysNum(hariEfektifInput),
            );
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
                        type="text"
                        inputMode="numeric"
                        value={d.sakit}
                        placeholder="0"
                        onChange={(e) => updateNoteField(st.id, 'sakit', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Total Izin
                      <input
                        type="text"
                        inputMode="numeric"
                        value={d.izin}
                        placeholder="0"
                        onChange={(e) => updateNoteField(st.id, 'izin', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Total Alpa
                      <input
                        type="text"
                        inputMode="numeric"
                        value={d.alpa}
                        placeholder="0"
                        onChange={(e) => updateNoteField(st.id, 'alpa', e.target.value)}
                        className="font-mono-tabular ml-1.5 min-h-[38px] w-16 rounded-lg border border-slate-200 px-2 text-center text-sm placeholder:text-slate-300"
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
          })
            : null}
        </div>
      )}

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
