import {DEFAULT_IDENTITAS_PER_MARHALAH} from '../data/seedData';
import {AppData, Jenjang, ScoreEntry, Semester} from '../types/madita';

export const SEMESTER_MONTHS: Record<Semester, string[]> = {
  Ganjil: ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  Genap: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'],
};

export function getAvailableKelas(jenjang: Jenjang): number[] {
  return jenjang === 'Ula' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];
}

export function calculateNilaiSum(harian: number, uts: number, uas: number): number {
  const h = Number.isFinite(harian) ? Math.min(100, Math.max(0, harian)) : 0;
  const t = Number.isFinite(uts) ? Math.min(100, Math.max(0, uts)) : 0;
  const a = Number.isFinite(uas) ? Math.min(100, Math.max(0, uas)) : 0;
  return Number((h + t + a).toFixed(2));
}

export function calculateNilaiAkhir(harian: number, uts: number, uas: number): number {
  const h = Number.isFinite(harian) ? Math.min(100, Math.max(0, harian)) : 0;
  const t = Number.isFinite(uts) ? Math.min(100, Math.max(0, uts)) : 0;
  const a = Number.isFinite(uas) ? Math.min(100, Math.max(0, uas)) : 0;
  return Math.round((h + t + a) / 3);
}

export function getPredikat(nilaiAkhir: number): 'A' | 'B' | 'C' | 'D' {
  if (nilaiAkhir >= 87) return 'A';
  if (nilaiAkhir >= 75) return 'B';
  if (nilaiAkhir >= 65) return 'C';
  return 'D';
}

export function getPredikatLabel(predikat: 'A' | 'B' | 'C' | 'D'): string {
  switch (predikat) {
    case 'A':
      return 'Mumtaz / Sangat Baik';
    case 'B':
      return 'Jayyid / Baik';
    case 'C':
      return 'Maqbul / Cukup';
    default:
      return 'Perlu Bimbingan';
  }
}

let idSeq = 0;

export function createId(prefix: string): string {
  idSeq = (idSeq + 1) % 1000000;
  return `${prefix}-${Date.now().toString(36)}-${idSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getStudentAttendanceSummary(
  data: AppData,
  studentId: string,
  semester: Semester,
  tahunAjaran: string,
): {sakit: number; izin: number; alpa: number; hasMonthly: boolean} {
  const months = SEMESTER_MONTHS[semester];
  const monthlyRows = (data.monthlyAttendance || []).filter(
    (m) =>
      m.studentId === studentId &&
      m.semester === semester &&
      m.tahunAjaran === tahunAjaran &&
      months.includes(m.bulan),
  );
  const note = data.attendanceNotes.find(
    (n) => n.studentId === studentId && n.semester === semester && n.tahunAjaran === tahunAjaran,
  );
  if (note?.manualTotal) {
    return {
      sakit: Number(note.sakit) || 0,
      izin: Number(note.izin) || 0,
      alpa: Number(note.alpa) || 0,
      hasMonthly: false,
    };
  }
  if (monthlyRows.length > 0) {
    return {
      sakit: monthlyRows.reduce((s, r) => s + (Number(r.sakit) || 0), 0),
      izin: monthlyRows.reduce((s, r) => s + (Number(r.izin) || 0), 0),
      alpa: monthlyRows.reduce((s, r) => s + (Number(r.alpa) || 0), 0),
      hasMonthly: true,
    };
  }
  return {
    sakit: note?.sakit ?? 0,
    izin: note?.izin ?? 0,
    alpa: note?.alpa ?? 0,
    hasMonthly: false,
  };
}

export const DEFAULT_HARI_EFEKTIF = 120;

export function getHariEfektif(data: AppData, semester: Semester): number {
  const val = data.settings.hariEfektifPerSemester?.[semester];
  if (val === undefined || val === null || !Number.isFinite(Number(val))) {
    return DEFAULT_HARI_EFEKTIF;
  }
  return Math.max(0, Math.round(Number(val)));
}

export function calculateAttendanceStats(
  sakit: number,
  izin: number,
  alpa: number,
  hariEfektif: number,
): {
  hariEfektif: number;
  totalTidakHadir: number;
  jumlahHadir: number;
  persentaseKehadiran: number;
  persentaseLabel: string;
} {
  const he = Math.max(0, Math.round(Number(hariEfektif) || 0));
  const s = Math.max(0, Number(sakit) || 0);
  const i = Math.max(0, Number(izin) || 0);
  const a = Math.max(0, Number(alpa) || 0);
  const totalTidakHadir = s + i + a;
  const jumlahHadir = Math.max(0, he - totalTidakHadir);
  const pct = he > 0 ? Number(Math.min(100, Math.max(0, (jumlahHadir / he) * 100)).toFixed(1)) : 0;
  return {
    hariEfektif: he,
    totalTidakHadir,
    jumlahHadir,
    persentaseKehadiran: pct,
    persentaseLabel: `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`,
  };
}

export interface StudentSummary {
  studentId: string;
  jumlahNilai: number;
  rataRata: number;
  jumlahMapelDinilai: number;
  peringkatKelas: number;
  totalKelas: number;
  peringkatMarhalah: number;
  totalMarhalah: number;
}

export function computeStudentSummaries(
  data: AppData,
  semester: Semester,
  tahunAjaran: string,
): Record<string, StudentSummary> {
  const scoreMap = new Map<string, ScoreEntry[]>();
  for (const s of data.scores) {
    if (s.semester !== semester || s.tahunAjaran !== tahunAjaran) continue;
    const list = scoreMap.get(s.studentId) || [];
    list.push(s);
    scoreMap.set(s.studentId, list);
  }

  const rawList = data.students.map((st) => {
    const sc = scoreMap.get(st.id) || [];
    const total = sc.reduce((acc, item) => acc + (Number(item.nilaiAkhir) || 0), 0);
    const avg = sc.length > 0 ? Number((total / sc.length).toFixed(2)) : 0;
    return {
      student: st,
      jumlahNilai: total,
      rataRata: avg,
      jumlahMapelDinilai: sc.length,
    };
  });

  const summaries: Record<string, StudentSummary> = {};

  const jenjangs: Jenjang[] = ['Ula', 'Wustho'];
  for (const j of jenjangs) {
    const marhalahGroup = rawList
      .filter((x) => x.student.jenjang === j)
      .sort((a, b) => b.jumlahNilai - a.jumlahNilai || b.rataRata - a.rataRata);

    const kelasValues = Array.from(new Set(marhalahGroup.map((x) => x.student.kelas)));
    const kelasRanks = new Map<string, {rank: number; total: number}>();

    for (const k of kelasValues) {
      const kg = marhalahGroup
        .filter((x) => x.student.kelas === k)
        .sort((a, b) => b.jumlahNilai - a.jumlahNilai || b.rataRata - a.rataRata);
      kg.forEach((item, idx) => {
        kelasRanks.set(item.student.id, {rank: idx + 1, total: kg.length});
      });
    }

    marhalahGroup.forEach((item, idx) => {
      const kr = kelasRanks.get(item.student.id) || {rank: 1, total: 1};
      summaries[item.student.id] = {
        studentId: item.student.id,
        jumlahNilai: item.jumlahNilai,
        rataRata: item.rataRata,
        jumlahMapelDinilai: item.jumlahMapelDinilai,
        peringkatKelas: kr.rank,
        totalKelas: kr.total,
        peringkatMarhalah: idx + 1,
        totalMarhalah: marhalahGroup.length,
      };
    });
  }

  return summaries;
}

export function mergeAppDataWithDefaults(
  parsed: Partial<AppData> | null | undefined,
  fallback: AppData,
): AppData {
  if (!parsed || typeof parsed !== 'object') return fallback;

  const incomingIdentitas = parsed.settings?.identitasPerMarhalah;
  return {
    ...fallback,
    ...parsed,
    students: Array.isArray(parsed.students) ? parsed.students : fallback.students,
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : fallback.subjects,
    waliKelasList: Array.isArray(parsed.waliKelasList) ? parsed.waliKelasList : fallback.waliKelasList,
    guruList: Array.isArray(parsed.guruList) ? parsed.guruList : fallback.guruList,
    assignments: Array.isArray(parsed.assignments) ? parsed.assignments : fallback.assignments,
    scores: Array.isArray(parsed.scores)
      ? parsed.scores.map((sc) => {
          const na = calculateNilaiAkhir(sc.nilaiHarian, sc.nilaiUts, sc.nilaiUas);
          return {...sc, nilaiAkhir: na, predikat: getPredikat(na)};
        })
      : fallback.scores,
    monthlyAttendance: Array.isArray(parsed.monthlyAttendance)
      ? parsed.monthlyAttendance
      : fallback.monthlyAttendance,
    attendanceNotes: Array.isArray(parsed.attendanceNotes)
      ? parsed.attendanceNotes
      : fallback.attendanceNotes,
    operatorUsers:
      Array.isArray(parsed.operatorUsers) && parsed.operatorUsers.length > 0
        ? parsed.operatorUsers
        : fallback.operatorUsers,
    settings: {
      ...fallback.settings,
      ...(parsed.settings || {}),
      appsScriptUrl: parsed.settings?.appsScriptUrl || fallback.settings.appsScriptUrl || '',
      autoSync: parsed.settings?.autoSync ?? fallback.settings.autoSync ?? true,
      hariEfektifPerSemester: {
        Ganjil:
          parsed.settings?.hariEfektifPerSemester?.Ganjil ??
          fallback.settings.hariEfektifPerSemester?.Ganjil ??
          DEFAULT_HARI_EFEKTIF,
        Genap:
          parsed.settings?.hariEfektifPerSemester?.Genap ??
          fallback.settings.hariEfektifPerSemester?.Genap ??
          DEFAULT_HARI_EFEKTIF,
      },
      identitasPerMarhalah: {
        Ula: {
          ...DEFAULT_IDENTITAS_PER_MARHALAH.Ula,
          ...(incomingIdentitas?.Ula || {}),
        },
        Wustho: {
          ...DEFAULT_IDENTITAS_PER_MARHALAH.Wustho,
          ...(incomingIdentitas?.Wustho || {}),
        },
      },
    },
  };
}
