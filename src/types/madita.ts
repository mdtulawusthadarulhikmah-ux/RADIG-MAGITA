export type Jenjang = 'Ula' | 'Wustho';
export type Semester = 'Ganjil' | 'Genap';
export type Role = 'operator' | 'wali_kelas' | 'guru_mapel';

export interface AuthSession {
  userId: string;
  role: Role;
  username: string;
  nama: string;
  nip?: string;
  jenjang?: Jenjang;
  kelas?: number;
}

export interface OperatorUser {
  id: string;
  username: string;
  password: string;
  nama: string;
  nip?: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  jenjang: Jenjang;
  kelas: number;
  namaWali: string;
}

export interface Subject {
  id: string;
  nama: string;
  kelompok: string;
  jenjang: Jenjang;
  kelas: number;
  kkm: number;
}

export interface WaliKelas {
  id: string;
  nama: string;
  nip: string;
  nik: string;
  username: string;
  password: string;
  jenjang: Jenjang;
  kelas: number;
  noHp?: string;
}

export interface Guru {
  id: string;
  nama: string;
  nip: string;
  nik: string;
  username: string;
  password: string;
  noHp?: string;
}

export interface TeachingAssignment {
  id: string;
  guruId: string;
  jenjang: Jenjang;
  kelas: number;
  mapelId: string;
}

export interface ScoreEntry {
  id: string;
  studentId: string;
  mapelId: string;
  jenjang: Jenjang;
  kelas: number;
  semester: Semester;
  tahunAjaran: string;
  nilaiHarian: number;
  nilaiUts: number;
  nilaiUas: number;
  nilaiAkhir: number;
  predikat: 'A' | 'B' | 'C' | 'D';
  catatan?: string;
}

export interface MonthlyAttendance {
  id: string;
  studentId: string;
  semester: Semester;
  tahunAjaran: string;
  bulan: string;
  sakit: number;
  izin: number;
  alpa: number;
}

export interface AttendanceNote {
  id: string;
  studentId: string;
  semester: Semester;
  tahunAjaran: string;
  sakit: number;
  izin: number;
  alpa: number;
  manualTotal?: boolean;
  sikapSpiritual: string;
  sikapSosial: string;
  catatanWali: string;
  keputusanNaik?: string;
}

export interface MarhalahIdentitas {
  logoDataUrl: string;
  yayasan: string;
  judulRaport: string;
  namaMadrasah: string;
  desaKecamatan: string;
  tahunAjaranLabel: string;
  alamat: string;
  tempat: string;
  tanggalRaport: string;
  judulOrtu: string;
  judulWaliKelas: string;
  kataPengesah: string;
  jabatanKepala: string;
  labelNip: string;
  namaKepala: string;
  nipKepala: string;
}

export interface AppSettings {
  tahunAjaran: string;
  semesterAktif: Semester;
  appsScriptUrl: string;
  autoSync?: boolean;
  lastSyncAt?: string;
  hariEfektifPerSemester?: Record<Semester, number>;
  identitasPerMarhalah: Record<Jenjang, MarhalahIdentitas>;
}

export interface AppData {
  students: Student[];
  subjects: Subject[];
  waliKelasList: WaliKelas[];
  guruList: Guru[];
  assignments: TeachingAssignment[];
  scores: ScoreEntry[];
  monthlyAttendance: MonthlyAttendance[];
  attendanceNotes: AttendanceNote[];
  operatorUsers: OperatorUser[];
  settings: AppSettings;
}

export type ActiveTab =
  | 'dashboard'
  | 'absensi'
  | 'input_nilai'
  | 'leger'
  | 'raport'
  | 'siswa'
  | 'mapel'
  | 'wali_kelas'
  | 'guru'
  | 'pengaturan';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
