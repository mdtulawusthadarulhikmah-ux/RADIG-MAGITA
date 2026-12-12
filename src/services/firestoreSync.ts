import {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import {DEFAULT_IDENTITAS_PER_MARHALAH, INITIAL_APP_DATA} from '../data/seedData';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AppData,
  AppSettings,
  AttendanceNote,
  AuthSession,
  Guru,
  Jenjang,
  MarhalahIdentitas,
  MonthlyAttendance,
  OperatorUser,
  Role,
  ScoreEntry,
  Semester,
  Student,
  Subject,
  TeachingAssignment,
  WaliKelas,
} from '../types/madita';
import {calculateNilaiAkhir, getPredikat} from '../utils/raportHelpers';

export class InvalidCredentialsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCredentialsError';
  }
}

export function makeSafeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  const trimmed = cleaned.slice(0, 120);
  return trimmed.length > 0 ? trimmed : 'doc';
}

function utf8ToHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function makeAccountLookupDocId(role: Role, username: string): string {
  const hex = utf8ToHex(username.trim().toLowerCase());
  return makeSafeDocId(`${role}__${hex}`);
}

export function normalizeJenjangStrict(raw: unknown): Jenjang {
  const s = String(raw ?? '').trim().toLowerCase();
  return s === 'wustho' || s.includes('wusth') ? 'Wustho' : 'Ula';
}

export function clampKelasStrict(jenjang: Jenjang, rawKelas: unknown): number {
  const maxK = jenjang === 'Wustho' ? 3 : 6;
  const num = Number(rawKelas);
  if (!Number.isFinite(num)) return 1;
  return Math.min(maxK, Math.max(1, Math.round(num)));
}

export function makeClassKey(jenjang: Jenjang, kelas: number): string {
  const safeJ = normalizeJenjangStrict(jenjang);
  const clamped = clampKelasStrict(safeJ, kelas);
  return `${safeJ}_${clamped}`;
}

export function makeAssignmentKey(jenjang: Jenjang, kelas: number, mapelId: string): string {
  return `${makeClassKey(jenjang, kelas)}_${makeSafeDocId(mapelId)}`;
}

export function makeScoreDocId(sc: ScoreEntry): string {
  return makeSafeDocId(`sc_${sc.tahunAjaran}_${sc.semester}_${sc.studentId}_${sc.mapelId}`);
}

export function makeMonthlyDocId(ma: MonthlyAttendance): string {
  return makeSafeDocId(`ma_${ma.tahunAjaran}_${ma.semester}_${ma.bulan}_${ma.studentId}`);
}

export function makeAttendanceNoteDocId(att: AttendanceNote): string {
  return makeSafeDocId(`att_${att.tahunAjaran}_${att.semester}_${att.studentId}`);
}

export async function computeVerifierHash(
  role: Role,
  username: string,
  password: string,
): Promise<string> {
  const normalized = `RADIG-MADITA:${role}:${username.trim().toLowerCase()}:${password.trim()}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeIdentitasMap(raw: MarhalahIdentitas, fallback: MarhalahIdentitas): MarhalahIdentitas {
  return {
    logoDataUrl: String(raw?.logoDataUrl ?? fallback.logoDataUrl ?? '').slice(0, 100000),
    yayasan: String(raw?.yayasan ?? fallback.yayasan ?? '').slice(0, 160),
    judulRaport: String(raw?.judulRaport ?? fallback.judulRaport ?? '').slice(0, 160),
    namaMadrasah: String(raw?.namaMadrasah ?? fallback.namaMadrasah ?? '').slice(0, 160),
    desaKecamatan: String(raw?.desaKecamatan ?? fallback.desaKecamatan ?? '').slice(0, 160),
    tahunAjaranLabel: String(raw?.tahunAjaranLabel ?? fallback.tahunAjaranLabel ?? '').slice(0, 120),
    alamat: String(raw?.alamat ?? fallback.alamat ?? '').slice(0, 300),
    tempat: String(raw?.tempat ?? fallback.tempat ?? '').slice(0, 80),
    tanggalRaport: String(raw?.tanggalRaport ?? fallback.tanggalRaport ?? '').slice(0, 80),
    judulOrtu: String(raw?.judulOrtu ?? fallback.judulOrtu ?? '').slice(0, 80),
    judulWaliKelas: String(raw?.judulWaliKelas ?? fallback.judulWaliKelas ?? '').slice(0, 80),
    kataPengesah: String(raw?.kataPengesah ?? fallback.kataPengesah ?? '').slice(0, 120),
    jabatanKepala: String(raw?.jabatanKepala ?? fallback.jabatanKepala ?? '').slice(0, 120),
    labelNip: String(raw?.labelNip ?? fallback.labelNip ?? '').slice(0, 40),
    namaKepala: String(raw?.namaKepala ?? fallback.namaKepala ?? '').slice(0, 120),
    nipKepala: String(raw?.nipKepala ?? fallback.nipKepala ?? '').slice(0, 60),
  };
}

interface BatchOp {
  type: 'set' | 'delete';
  ref: ReturnType<typeof doc>;
  data?: Record<string, unknown>;
}

async function commitOpsInBatches(ops: BatchOp[]): Promise<void> {
  // Deduplicate ops by exact document path (last write/delete wins) so a WriteBatch never touches the same path twice.
  const dedupedMap = new Map<string, BatchOp>();
  for (const op of ops) {
    const key = op.ref.path;
    if (dedupedMap.has(key)) {
      dedupedMap.delete(key);
    }
    dedupedMap.set(key, op);
  }
  const uniqueOps = Array.from(dedupedMap.values());

  const CHUNK_SIZE = 250;
  for (let i = 0; i < uniqueOps.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = uniqueOps.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slice[0]?.ref.path || 'batch');
    }
  }
}

function buildGuruScopePayload(guruId: string, assignments: TeachingAssignment[]) {
  const mine = assignments.filter((a) => a.guruId === guruId);
  const classKeys = Array.from(new Set(mine.map((a) => makeClassKey(a.jenjang, a.kelas)))).slice(0, 30);
  const mapelKeys = Array.from(
    new Set(mine.map((a) => makeAssignmentKey(a.jenjang, a.kelas, a.mapelId))),
  ).slice(0, 100);
  return {
    guruId: makeSafeDocId(guruId),
    active: true,
    assignedClassKeys: classKeys,
    assignedMapelKeys: mapelKeys,
    updatedAt: serverTimestamp(),
  };
}

async function buildAccountWriteOps(
  role: Role,
  account:
    | {type: 'operator'; item: OperatorUser}
    | {type: 'wali_kelas'; item: WaliKelas}
    | {type: 'guru_mapel'; item: Guru},
  assignments: TeachingAssignment[],
): Promise<BatchOp[]> {
  const ops: BatchOp[] = [];

  if (account.type === 'operator') {
    const op = account.item;
    const id = makeSafeDocId(op.id);
    const uname = (op.username || '').trim() || 'admin';
    const pwd = (op.password || '').trim() || '123';
    const nama = (op.nama || '').trim() || 'Operator Madrasah';
    const lookupId = makeAccountLookupDocId('operator', uname);
    const verifierHash = await computeVerifierHash('operator', uname, pwd);

    ops.push({
      type: 'set',
      ref: doc(db, 'operatorProfiles', id),
      data: {
        id,
        username: uname.slice(0, 80),
        nama: nama.slice(0, 120),
        nip: (op.nip || '').trim().slice(0, 60),
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'accountSecrets', lookupId),
      data: {
        role: 'operator',
        accountId: id,
        usernameLower: uname.toLowerCase().slice(0, 80),
        verifierHash,
        jenjang: '',
        kelas: 0,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'operatorVault', id),
      data: {
        accountId: id,
        role: 'operator',
        username: uname.slice(0, 80),
        password: pwd.slice(0, 120),
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'publicDirectory', lookupId),
      data: {
        accountId: id,
        role: 'operator',
        nama: nama.slice(0, 120),
        jenjang: '',
        kelas: 0,
        updatedAt: serverTimestamp(),
      },
    });
    return ops;
  }

  if (account.type === 'wali_kelas') {
    const wk = account.item;
    const id = makeSafeDocId(wk.id);
    const uname = String(wk.username || '').trim() || `wali.${id}`;
    const pwd = String(wk.password || '').trim() || '123';
    const nama = String(wk.nama || '').trim() || 'Wali Kelas';
    const safeJ = normalizeJenjangStrict(wk.jenjang);
    const safeK = clampKelasStrict(safeJ, wk.kelas);
    const classKey = makeClassKey(safeJ, safeK);
    const lookupId = makeAccountLookupDocId('wali_kelas', uname);
    const verifierHash = await computeVerifierHash('wali_kelas', uname, pwd);

    ops.push({
      type: 'set',
      ref: doc(db, 'waliProfiles', id),
      data: {
        id,
        nama: nama.slice(0, 120),
        nip: String(wk.nip || '').trim().slice(0, 60),
        nik: String(wk.nik || '').trim().slice(0, 40),
        username: uname.slice(0, 80),
        jenjang: safeJ,
        kelas: safeK,
        classKey,
        noHp: String(wk.noHp || '').trim().slice(0, 32),
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'waliPublic', classKey),
      data: {
        nama: nama.slice(0, 120),
        nip: String(wk.nip || '').trim().slice(0, 60),
        jenjang: safeJ,
        kelas: safeK,
        classKey,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'waliScopes', id),
      data: {
        waliId: id,
        active: true,
        jenjang: safeJ,
        kelas: safeK,
        classKey,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'accountSecrets', lookupId),
      data: {
        role: 'wali_kelas',
        accountId: id,
        usernameLower: uname.toLowerCase().slice(0, 80),
        verifierHash,
        jenjang: safeJ,
        kelas: safeK,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'operatorVault', id),
      data: {
        accountId: id,
        role: 'wali_kelas',
        username: uname.slice(0, 80),
        password: pwd.slice(0, 120),
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'publicDirectory', lookupId),
      data: {
        accountId: id,
        role: 'wali_kelas',
        nama: nama.slice(0, 120),
        jenjang: safeJ,
        kelas: safeK,
        updatedAt: serverTimestamp(),
      },
    });
    return ops;
  }

  const gr = account.item;
  const id = makeSafeDocId(gr.id);
  const uname = (gr.username || '').trim() || `guru.${id}`;
  const pwd = (gr.password || '').trim() || '123';
  const nama = (gr.nama || '').trim() || 'Guru Mapel';
  const lookupId = makeAccountLookupDocId('guru_mapel', uname);
  const verifierHash = await computeVerifierHash('guru_mapel', uname, pwd);

  ops.push({
    type: 'set',
    ref: doc(db, 'guruProfiles', id),
    data: {
      id,
      nama: nama.slice(0, 120),
      nip: (gr.nip || '').trim().slice(0, 60),
      nik: (gr.nik || '').trim().slice(0, 40),
      username: uname.slice(0, 80),
      noHp: (gr.noHp || '').trim().slice(0, 32),
      updatedAt: serverTimestamp(),
    },
  });
  ops.push({
    type: 'set',
    ref: doc(db, 'guruScopes', id),
    data: buildGuruScopePayload(id, assignments),
  });
  ops.push({
    type: 'set',
    ref: doc(db, 'accountSecrets', lookupId),
    data: {
      role,
      accountId: id,
      usernameLower: uname.toLowerCase().slice(0, 80),
      verifierHash,
      jenjang: '',
      kelas: 0,
      updatedAt: serverTimestamp(),
    },
  });
  ops.push({
    type: 'set',
    ref: doc(db, 'operatorVault', id),
    data: {
      accountId: id,
      role: 'guru_mapel',
      username: uname.slice(0, 80),
      password: pwd.slice(0, 120),
      updatedAt: serverTimestamp(),
    },
  });
  ops.push({
    type: 'set',
    ref: doc(db, 'publicDirectory', lookupId),
    data: {
      accountId: id,
      role: 'guru_mapel',
      nama: nama.slice(0, 120),
      jenjang: '',
      kelas: 0,
      updatedAt: serverTimestamp(),
    },
  });
  return ops;
}

function safeTahunAjaran(raw: string | undefined): string {
  const clean = (raw || '').trim();
  return clean.length >= 4 ? clean.slice(0, 32) : '2026/2027';
}

export async function ensureDatabaseBootstrapped(
  user: User,
  seedSource: AppData,
): Promise<void> {
  const isAdmin =
    (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  if (!isAdmin) return;

  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'madrasahSettings', 'global'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'madrasahSettings/global');
  }

  if (settingsSnap.exists() && settingsSnap.data()?.initialized === true) {
    try {
      const opCheck = await getDocs(query(collection(db, 'operatorProfiles'), limit(1)));
      if (opCheck.empty) {
        const defaultOp =
          seedSource.operatorUsers[0] || INITIAL_APP_DATA.operatorUsers[0];
        const opOps = await buildAccountWriteOps('operator', {type: 'operator', item: defaultOp}, []);
        await commitOpsInBatches(opOps);
      }
    } catch {
      // Abaikan jika gagal memeriksa operatorProfiles
    }
    return;
  }

  const normalizedOps: OperatorUser[] =
    seedSource.operatorUsers.length > 0
      ? seedSource.operatorUsers
      : [...INITIAL_APP_DATA.operatorUsers];

  const ops: BatchOp[] = [];
  ops.push({
    type: 'set',
    ref: doc(db, 'madrasahSettings', 'global'),
    data: {
      tahunAjaran: safeTahunAjaran(seedSource.settings.tahunAjaran),
      semesterAktif: seedSource.settings.semesterAktif === 'Genap' ? 'Genap' : 'Ganjil',
      hariEfektifGanjil: Math.min(
        366,
        Math.max(0, Number(seedSource.settings.hariEfektifPerSemester?.Ganjil ?? 120)),
      ),
      hariEfektifGenap: Math.min(
        366,
        Math.max(0, Number(seedSource.settings.hariEfektifPerSemester?.Genap ?? 120)),
      ),
      identitasUla: sanitizeIdentitasMap(
        seedSource.settings.identitasPerMarhalah.Ula,
        DEFAULT_IDENTITAS_PER_MARHALAH.Ula,
      ),
      identitasWustho: sanitizeIdentitasMap(
        seedSource.settings.identitasPerMarhalah.Wustho,
        DEFAULT_IDENTITAS_PER_MARHALAH.Wustho,
      ),
      initialized: true,
      updatedAt: serverTimestamp(),
    },
  });

  for (const op of normalizedOps) {
    ops.push(...(await buildAccountWriteOps('operator', {type: 'operator', item: op}, [])));
  }
  for (const wk of seedSource.waliKelasList) {
    ops.push(...(await buildAccountWriteOps('wali_kelas', {type: 'wali_kelas', item: wk}, [])));
  }
  for (const gr of seedSource.guruList) {
    ops.push(
      ...(await buildAccountWriteOps(
        'guru_mapel',
        {type: 'guru_mapel', item: gr},
        seedSource.assignments,
      )),
    );
  }

  const studentMap = new Map<string, Student>();
  for (const st of seedSource.students) {
    const id = makeSafeDocId(st.id);
    const classKey = makeClassKey(st.jenjang, st.kelas);
    studentMap.set(st.id, st);
    ops.push({
      type: 'set',
      ref: doc(db, 'students', id),
      data: {
        id,
        nis: (st.nis.trim() || id).slice(0, 40),
        nisn: (st.nisn || '').trim().slice(0, 40),
        nama: (st.nama.trim() || 'Santri').slice(0, 120),
        jenisKelamin: st.jenisKelamin === 'P' ? 'P' : 'L',
        jenjang: st.jenjang,
        kelas: Number(st.kelas) || 1,
        classKey,
        namaWali: (st.namaWali || '-').trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const mp of seedSource.subjects) {
    const id = makeSafeDocId(mp.id);
    ops.push({
      type: 'set',
      ref: doc(db, 'subjects', id),
      data: {
        id,
        nama: (mp.nama.trim() || 'Mapel').slice(0, 120),
        kelompok: (mp.kelompok.trim() || 'Umum').slice(0, 60),
        jenjang: mp.jenjang,
        kelas: Number(mp.kelas) || 1,
        classKey: makeClassKey(mp.jenjang, mp.kelas),
        kkm: Math.min(100, Math.max(0, Number(mp.kkm) || 75)),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const asg of seedSource.assignments) {
    const id = makeSafeDocId(asg.id);
    ops.push({
      type: 'set',
      ref: doc(db, 'assignments', id),
      data: {
        id,
        guruId: makeSafeDocId(asg.guruId),
        jenjang: asg.jenjang,
        kelas: Number(asg.kelas) || 1,
        classKey: makeClassKey(asg.jenjang, asg.kelas),
        mapelId: makeSafeDocId(asg.mapelId),
        assignmentKey: makeAssignmentKey(asg.jenjang, asg.kelas, asg.mapelId),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const sc of seedSource.scores) {
    const docId = makeScoreDocId(sc);
    const na = calculateNilaiAkhir(sc.nilaiHarian, sc.nilaiUts, sc.nilaiUas);
    ops.push({
      type: 'set',
      ref: doc(db, 'scores', docId),
      data: {
        id: docId,
        studentId: makeSafeDocId(sc.studentId),
        mapelId: makeSafeDocId(sc.mapelId),
        jenjang: sc.jenjang,
        kelas: Number(sc.kelas) || 1,
        classKey: makeClassKey(sc.jenjang, sc.kelas),
        assignmentKey: makeAssignmentKey(sc.jenjang, sc.kelas, sc.mapelId),
        semester: sc.semester === 'Genap' ? 'Genap' : 'Ganjil',
        tahunAjaran: safeTahunAjaran(sc.tahunAjaran),
        nilaiHarian: Math.min(100, Math.max(0, Number(sc.nilaiHarian) || 0)),
        nilaiUts: Math.min(100, Math.max(0, Number(sc.nilaiUts) || 0)),
        nilaiUas: Math.min(100, Math.max(0, Number(sc.nilaiUas) || 0)),
        nilaiAkhir: na,
        predikat: getPredikat(na),
        catatan: (sc.catatan || '').trim().slice(0, 400),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const ma of seedSource.monthlyAttendance || []) {
    const st = studentMap.get(ma.studentId);
    if (!st) continue;
    const docId = makeMonthlyDocId(ma);
    ops.push({
      type: 'set',
      ref: doc(db, 'monthlyAttendance', docId),
      data: {
        id: docId,
        studentId: makeSafeDocId(ma.studentId),
        jenjang: st.jenjang,
        kelas: st.kelas,
        classKey: makeClassKey(st.jenjang, st.kelas),
        semester: ma.semester === 'Genap' ? 'Genap' : 'Ganjil',
        tahunAjaran: safeTahunAjaran(ma.tahunAjaran),
        bulan: (ma.bulan.trim() || 'Juli').slice(0, 24),
        sakit: Math.max(0, Number(ma.sakit) || 0),
        izin: Math.max(0, Number(ma.izin) || 0),
        alpa: Math.max(0, Number(ma.alpa) || 0),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const att of seedSource.attendanceNotes) {
    const st = studentMap.get(att.studentId);
    if (!st) continue;
    const docId = makeAttendanceNoteDocId(att);
    ops.push({
      type: 'set',
      ref: doc(db, 'attendanceNotes', docId),
      data: {
        id: docId,
        studentId: makeSafeDocId(att.studentId),
        jenjang: st.jenjang,
        kelas: st.kelas,
        classKey: makeClassKey(st.jenjang, st.kelas),
        semester: att.semester === 'Genap' ? 'Genap' : 'Ganjil',
        tahunAjaran: safeTahunAjaran(att.tahunAjaran),
        sakit: Math.max(0, Number(att.sakit) || 0),
        izin: Math.max(0, Number(att.izin) || 0),
        alpa: Math.max(0, Number(att.alpa) || 0),
        manualTotal: Boolean(att.manualTotal),
        sikapSpiritual: (att.sikapSpiritual || '').slice(0, 300),
        sikapSosial: (att.sikapSosial || '').slice(0, 300),
        catatanWali: (att.catatanWali || '').slice(0, 600),
        keputusanNaik: (att.keputusanNaik || '').slice(0, 120),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      },
    });
  }

  await commitOpsInBatches(ops);
}

export async function resetOperatorCredentialsByAdmin(user: User): Promise<void> {
  const isAdmin =
    (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  if (!isAdmin) {
    throw new Error('Hanya email Google pengelola madrasah yang dapat mereset akun Operator.');
  }

  const ops: BatchOp[] = [];
  let baseOp: OperatorUser = {...INITIAL_APP_DATA.operatorUsers[0], username: 'admin', password: '123'};

  const opSnap = await getDocs(query(collection(db, 'operatorProfiles'), limit(10)));
  if (!opSnap.empty) {
    const first = opSnap.docs[0].data();
    const oldUsername = String(first.username || '').trim();
    const oldId = makeSafeDocId(String(first.id || opSnap.docs[0].id || 'op-1'));
    baseOp = {
      id: oldId,
      nama: String(first.nama || 'Operator Madrasah'),
      nip: String(first.nip || ''),
      username: 'admin',
      password: '123',
    };
    if (oldUsername && oldUsername.toLowerCase() !== 'admin') {
      const oldLookup = makeAccountLookupDocId('operator', oldUsername);
      ops.push({type: 'delete', ref: doc(db, 'accountSecrets', oldLookup)});
      ops.push({type: 'delete', ref: doc(db, 'publicDirectory', oldLookup)});
    }
  }

  ops.push(...(await buildAccountWriteOps('operator', {type: 'operator', item: baseOp}, [])));
  await commitOpsInBatches(ops);
}

export async function resolveExistingBindingSession(user: User): Promise<AuthSession | null> {
  try {
    const snap = await getDoc(doc(db, 'userBindings', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const role = d.role as Role;
    const accountId = String(d.accountId || '');

    if (role === 'wali_kelas') {
      const scopeSnap = await getDoc(doc(db, 'waliScopes', accountId));
      if (!scopeSnap.exists() || scopeSnap.data()?.active !== true) return null;
      return {
        userId: accountId,
        role: 'wali_kelas',
        username: String(d.usernameLower || ''),
        nama: String(d.nama || 'Wali Kelas'),
        jenjang: scopeSnap.data()?.jenjang as Jenjang,
        kelas: Number(scopeSnap.data()?.kelas) || 1,
      };
    }

    if (role === 'guru_mapel') {
      const scopeSnap = await getDoc(doc(db, 'guruScopes', accountId));
      if (!scopeSnap.exists() || scopeSnap.data()?.active !== true) return null;
      return {
        userId: accountId,
        role: 'guru_mapel',
        username: String(d.usernameLower || ''),
        nama: String(d.nama || 'Guru Mapel'),
      };
    }

    return {
      userId: accountId || 'op-1',
      role: 'operator',
      username: String(d.usernameLower || 'admin'),
      nama: String(d.nama || 'Operator Madrasah'),
    };
  } catch {
    return null;
  }
}

export async function clearUserBinding(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'userBindings', uid));
  } catch {
    // Abaikan jika dokumen belum ada
  }
}

export async function loginAndBindWithCredentials(
  user: User,
  role: Role,
  username: string,
  password: string,
): Promise<AuthSession> {
  const unameLower = username.trim().toLowerCase();
  const pwd = password.trim();
  if (!unameLower || !pwd) {
    throw new InvalidCredentialsError('Username dan password wajib diisi.');
  }

  const lookupId = makeAccountLookupDocId(role, unameLower);
  let dirSnap;
  try {
    dirSnap = await getDoc(doc(db, 'publicDirectory', lookupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicDirectory/${lookupId}`);
  }

  if (!dirSnap.exists()) {
    // Jangan pernah membocorkan keberadaan akun Operator dari form login publik Guru/Wali Kelas
    if (role !== 'operator') {
      const publicRoles: {role: Role; label: string}[] = [
        {role: 'wali_kelas', label: 'Wali Kelas'},
        {role: 'guru_mapel', label: 'Guru Mapel'},
      ];
      for (const candidate of publicRoles) {
        if (candidate.role === role) continue;
        const otherSnap = await getDoc(
          doc(db, 'publicDirectory', makeAccountLookupDocId(candidate.role, unameLower)),
        ).catch(() => null);
        if (otherSnap && otherSnap.exists()) {
          throw new InvalidCredentialsError(
            `Akun ini terdaftar sebagai ${candidate.label}. Silakan pilih tab ${candidate.label} di atas.`,
          );
        }
      }
    }
    throw new InvalidCredentialsError('Username atau password tidak cocok.');
  }

  const dir = dirSnap.data();
  const accountId = String(dir.accountId || '');
  const jenjang = String(dir.jenjang || '');
  const kelas = Number(dir.kelas) || 0;
  const nama = String(dir.nama || unameLower);
  const verifierHash = await computeVerifierHash(role, unameLower, pwd);

  // Verifikasi ketat hash Operator meski menggunakan email Google admin (mencegah bypass password)
  const isAdmin =
    (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  if (role === 'operator' && isAdmin) {
    try {
      const secretSnap = await getDoc(doc(db, 'accountSecrets', lookupId));
      if (!secretSnap.exists() || secretSnap.data()?.verifierHash !== verifierHash) {
        throw new InvalidCredentialsError('Username atau password Operator tidak cocok.');
      }
    } catch (error) {
      if (error instanceof InvalidCredentialsError) throw error;
      handleFirestoreError(error, OperationType.GET, `accountSecrets/${lookupId}`);
    }
  }

  try {
    await setDoc(doc(db, 'userBindings', user.uid), {
      uid: user.uid,
      email: (user.email || 'user@madrasah.local').slice(0, 160),
      role,
      accountId,
      secretDocId: lookupId,
      usernameLower: unameLower.slice(0, 80),
      nama: nama.slice(0, 120),
      jenjang,
      kelas,
      verifierHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
      throw new InvalidCredentialsError('Username atau password tidak cocok.');
    }
    handleFirestoreError(error, OperationType.WRITE, `userBindings/${user.uid}`);
  }

  if (role === 'wali_kelas') {
    return {
      userId: accountId,
      role: 'wali_kelas',
      username: unameLower,
      nama,
      jenjang: (jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
      kelas: Math.max(1, kelas),
    };
  }
  if (role === 'guru_mapel') {
    return {
      userId: accountId,
      role: 'guru_mapel',
      username: unameLower,
      nama,
    };
  }
  return {
    userId: accountId,
    role: 'operator',
    username: unameLower,
    nama,
  };
}

export interface ScopedFirestoreState {
  settings?: Partial<AppSettings>;
  operatorUsers?: OperatorUser[];
  waliKelasList?: WaliKelas[];
  guruList?: Guru[];
  students?: Student[];
  subjects?: Subject[];
  assignments?: TeachingAssignment[];
  scores?: ScoreEntry[];
  monthlyAttendance?: MonthlyAttendance[];
  attendanceNotes?: AttendanceNote[];
}

export function subscribeScopedFirestoreData(
  session: AuthSession,
  onPatch: (patch: ScopedFirestoreState) => void,
  onFatalError: (err: Error) => void,
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  let active = true;

  const reportError = (error: unknown, op: OperationType, path: string) => {
    if (!active) return;
    try {
      handleFirestoreError(error, op, path);
    } catch (wrapped) {
      onFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  // 1. Settings (shared academic period, hari efektif, kop/logo)
  unsubs.push(
    onSnapshot(
      doc(db, 'madrasahSettings', 'global'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        onPatch({
          settings: {
            tahunAjaran: String(d.tahunAjaran || '2026/2027'),
            semesterAktif: (d.semesterAktif === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
            hariEfektifPerSemester: {
              Ganjil: Number(d.hariEfektifGanjil ?? 120),
              Genap: Number(d.hariEfektifGenap ?? 120),
            },
            identitasPerMarhalah: {
              Ula: sanitizeIdentitasMap(d.identitasUla, DEFAULT_IDENTITAS_PER_MARHALAH.Ula),
              Wustho: sanitizeIdentitasMap(d.identitasWustho, DEFAULT_IDENTITAS_PER_MARHALAH.Wustho),
            },
          },
        });
      },
      (err) => reportError(err, OperationType.GET, 'madrasahSettings/global'),
    ),
  );

  if (session.role === 'operator') {
    const vaultMap = new Map<string, {username: string; password: string}>();
    let vaultReady = false;
    let opProfilesReady = false;
    let wkProfilesReady = false;
    let grProfilesReady = false;
    let opProfiles: OperatorUser[] = [];
    let wkProfiles: WaliKelas[] = [];
    let grProfiles: Guru[] = [];

    const emitAccounts = () => {
      if (!vaultReady) return;
      const patch: ScopedFirestoreState = {};
      if (opProfilesReady && opProfiles.length > 0) {
        patch.operatorUsers = opProfiles.map((op) => ({
          ...op,
          password: (vaultMap.get(op.id)?.password || '').trim() || op.password || '123',
        }));
      }
      if (wkProfilesReady) {
        patch.waliKelasList = wkProfiles.map((wk) => ({
          ...wk,
          password: (vaultMap.get(wk.id)?.password || '').trim() || wk.password || '123',
        }));
      }
      if (grProfilesReady) {
        patch.guruList = grProfiles.map((gr) => ({
          ...gr,
          password: (vaultMap.get(gr.id)?.password || '').trim() || gr.password || '123',
        }));
      }
      if (Object.keys(patch).length > 0) {
        onPatch(patch);
      }
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'operatorVault'), limit(500)),
        (snap) => {
          vaultMap.clear();
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            vaultMap.set(String(d.accountId || docSnap.id), {
              username: String(d.username || ''),
              password: String(d.password || '').trim() || '123',
            });
          });
          vaultReady = true;
          emitAccounts();
        },
        (err) => reportError(err, OperationType.LIST, 'operatorVault'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'operatorProfiles'), limit(20)),
        (snap) => {
          opProfiles = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const id = String(d.id || docSnap.id);
            return {
              id,
              username: String(d.username || 'admin'),
              password: (vaultMap.get(id)?.password || '').trim() || '123',
              nama: String(d.nama || 'Operator Madrasah'),
              nip: String(d.nip || ''),
            };
          });
          opProfilesReady = true;
          emitAccounts();
        },
        (err) => reportError(err, OperationType.LIST, 'operatorProfiles'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'waliProfiles'), limit(100)),
        (snap) => {
          wkProfiles = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const id = String(d.id || docSnap.id);
            return {
              id,
              nama: String(d.nama || ''),
              nip: String(d.nip || ''),
              nik: String(d.nik || ''),
              username: String(d.username || ''),
              password: (vaultMap.get(id)?.password || '').trim() || '123',
              jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
              kelas: Number(d.kelas) || 1,
              noHp: String(d.noHp || ''),
            };
          });
          wkProfilesReady = true;
          emitAccounts();
        },
        (err) => reportError(err, OperationType.LIST, 'waliProfiles'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'guruProfiles'), limit(300)),
        (snap) => {
          grProfiles = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const id = String(d.id || docSnap.id);
            return {
              id,
              nama: String(d.nama || ''),
              nip: String(d.nip || ''),
              nik: String(d.nik || ''),
              username: String(d.username || ''),
              password: (vaultMap.get(id)?.password || '').trim() || '123',
              noHp: String(d.noHp || ''),
            };
          });
          grProfilesReady = true;
          emitAccounts();
        },
        (err) => reportError(err, OperationType.LIST, 'guruProfiles'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'students'), limit(3000)),
        (snap) => {
          onPatch({
            students: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                nis: String(d.nis || ''),
                nisn: String(d.nisn || ''),
                nama: String(d.nama || ''),
                jenisKelamin: d.jenisKelamin === 'P' ? 'P' : 'L',
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                namaWali: String(d.namaWali || '-'),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'students'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'subjects'), limit(1000)),
        (snap) => {
          onPatch({
            subjects: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                nama: String(d.nama || ''),
                kelompok: String(d.kelompok || 'Umum'),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                kkm: Number(d.kkm) || 75,
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'subjects'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'assignments'), limit(2000)),
        (snap) => {
          onPatch({
            assignments: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                guruId: String(d.guruId || ''),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                mapelId: String(d.mapelId || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'assignments'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'scores'), limit(5000)),
        (snap) => {
          onPatch({
            scores: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                mapelId: String(d.mapelId || ''),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                nilaiHarian: Number(d.nilaiHarian) || 0,
                nilaiUts: Number(d.nilaiUts) || 0,
                nilaiUas: Number(d.nilaiUas) || 0,
                nilaiAkhir: Number(d.nilaiAkhir) || 0,
                predikat: (['A', 'B', 'C', 'D'].includes(String(d.predikat))
                  ? String(d.predikat)
                  : 'D') as 'A' | 'B' | 'C' | 'D',
                catatan: String(d.catatan || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'scores'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'monthlyAttendance'), limit(5000)),
        (snap) => {
          onPatch({
            monthlyAttendance: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                bulan: String(d.bulan || 'Juli'),
                sakit: Number(d.sakit) || 0,
                izin: Number(d.izin) || 0,
                alpa: Number(d.alpa) || 0,
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'monthlyAttendance'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'attendanceNotes'), limit(3000)),
        (snap) => {
          onPatch({
            attendanceNotes: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                sakit: Number(d.sakit) || 0,
                izin: Number(d.izin) || 0,
                alpa: Number(d.alpa) || 0,
                manualTotal: Boolean(d.manualTotal),
                sikapSpiritual: String(d.sikapSpiritual || ''),
                sikapSosial: String(d.sikapSosial || ''),
                catatanWali: String(d.catatanWali || ''),
                keputusanNaik: String(d.keputusanNaik || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'attendanceNotes'),
      ),
    );

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }

  if (session.role === 'wali_kelas') {
    const classKey = makeClassKey(session.jenjang || 'Ula', session.kelas || 1);

    // Hanya profil diri sendiri (privasi terjaga)
    unsubs.push(
      onSnapshot(
        doc(db, 'waliProfiles', makeSafeDocId(session.userId)),
        (docSnap) => {
          if (!docSnap.exists()) return;
          const d = docSnap.data();
          onPatch({
            operatorUsers: [],
            guruList: [],
            waliKelasList: [
              {
                id: String(d.id || docSnap.id),
                nama: String(d.nama || session.nama),
                nip: String(d.nip || ''),
                nik: String(d.nik || ''),
                username: String(d.username || session.username),
                password: '',
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                noHp: String(d.noHp || ''),
              },
            ],
          });
        },
        (err) => reportError(err, OperationType.GET, `waliProfiles/${session.userId}`),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'students'), where('classKey', '==', classKey), limit(200)),
        (snap) => {
          onPatch({
            students: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                nis: String(d.nis || ''),
                nisn: String(d.nisn || ''),
                nama: String(d.nama || ''),
                jenisKelamin: d.jenisKelamin === 'P' ? 'P' : 'L',
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                namaWali: String(d.namaWali || '-'),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'students'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'subjects'), where('classKey', '==', classKey), limit(100)),
        (snap) => {
          onPatch({
            subjects: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                nama: String(d.nama || ''),
                kelompok: String(d.kelompok || 'Umum'),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                kkm: Number(d.kkm) || 75,
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'subjects'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'assignments'), where('classKey', '==', classKey), limit(100)),
        (snap) => {
          onPatch({
            assignments: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                guruId: String(d.guruId || ''),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                mapelId: String(d.mapelId || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'assignments'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'scores'), where('classKey', '==', classKey), limit(1000)),
        (snap) => {
          onPatch({
            scores: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                mapelId: String(d.mapelId || ''),
                jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                kelas: Number(d.kelas) || 1,
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                nilaiHarian: Number(d.nilaiHarian) || 0,
                nilaiUts: Number(d.nilaiUts) || 0,
                nilaiUas: Number(d.nilaiUas) || 0,
                nilaiAkhir: Number(d.nilaiAkhir) || 0,
                predikat: (['A', 'B', 'C', 'D'].includes(String(d.predikat))
                  ? String(d.predikat)
                  : 'D') as 'A' | 'B' | 'C' | 'D',
                catatan: String(d.catatan || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'scores'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'monthlyAttendance'), where('classKey', '==', classKey), limit(1000)),
        (snap) => {
          onPatch({
            monthlyAttendance: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                bulan: String(d.bulan || 'Juli'),
                sakit: Number(d.sakit) || 0,
                izin: Number(d.izin) || 0,
                alpa: Number(d.alpa) || 0,
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'monthlyAttendance'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'attendanceNotes'), where('classKey', '==', classKey), limit(300)),
        (snap) => {
          onPatch({
            attendanceNotes: snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: String(d.id || docSnap.id),
                studentId: String(d.studentId || ''),
                semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                sakit: Number(d.sakit) || 0,
                izin: Number(d.izin) || 0,
                alpa: Number(d.alpa) || 0,
                manualTotal: Boolean(d.manualTotal),
                sikapSpiritual: String(d.sikapSpiritual || ''),
                sikapSosial: String(d.sikapSosial || ''),
                catatanWali: String(d.catatanWali || ''),
                keputusanNaik: String(d.keputusanNaik || ''),
              };
            }),
          });
        },
        (err) => reportError(err, OperationType.LIST, 'attendanceNotes'),
      ),
    );

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }

  // GURU MAPEL: hanya profil diri sendiri, penugasan sendiri, siswa & absensi di kelas yg diampu, serta nilai mapel yg diampu!
  const guruId = makeSafeDocId(session.userId);
  let dynamicUnsubs: Unsubscribe[] = [];

  const clearDynamicSubs = () => {
    dynamicUnsubs.forEach((u) => u());
    dynamicUnsubs = [];
  };

  unsubs.push(
    onSnapshot(
      doc(db, 'guruProfiles', guruId),
      (docSnap) => {
        if (!docSnap.exists()) return;
        const d = docSnap.data();
        onPatch({
          operatorUsers: [],
          waliKelasList: [],
          attendanceNotes: [],
          guruList: [
            {
              id: String(d.id || docSnap.id),
              nama: String(d.nama || session.nama),
              nip: String(d.nip || ''),
              nik: String(d.nik || ''),
              username: String(d.username || session.username),
              password: '',
              noHp: String(d.noHp || ''),
            },
          ],
        });
      },
      (err) => reportError(err, OperationType.GET, `guruProfiles/${guruId}`),
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'assignments'), where('guruId', '==', guruId), limit(100)),
      (snap) => {
        onPatch({
          assignments: snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: String(d.id || docSnap.id),
              guruId: String(d.guruId || ''),
              jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
              kelas: Number(d.kelas) || 1,
              mapelId: String(d.mapelId || ''),
            };
          }),
        });
      },
      (err) => reportError(err, OperationType.LIST, 'assignments'),
    ),
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'guruScopes', guruId),
      (scopeSnap) => {
        clearDynamicSubs();
        if (!scopeSnap.exists() || scopeSnap.data()?.active !== true) {
          onPatch({students: [], subjects: [], scores: [], monthlyAttendance: [], attendanceNotes: []});
          return;
        }
        const classKeys: string[] = Array.isArray(scopeSnap.data()?.assignedClassKeys)
          ? scopeSnap.data().assignedClassKeys
          : [];
        const mapelKeys: string[] = Array.isArray(scopeSnap.data()?.assignedMapelKeys)
          ? scopeSnap.data().assignedMapelKeys
          : [];

        if (classKeys.length === 0) {
          onPatch({students: [], subjects: [], scores: [], monthlyAttendance: []});
          return;
        }

        const classSlice = classKeys.slice(0, 30);

        dynamicUnsubs.push(
          onSnapshot(
            query(collection(db, 'students'), where('classKey', 'in', classSlice), limit(300)),
            (snap) => {
              onPatch({
                students: snap.docs.map((docSnap) => {
                  const d = docSnap.data();
                  return {
                    id: String(d.id || docSnap.id),
                    nis: String(d.nis || ''),
                    nisn: String(d.nisn || ''),
                    nama: String(d.nama || ''),
                    jenisKelamin: d.jenisKelamin === 'P' ? 'P' : 'L',
                    jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                    kelas: Number(d.kelas) || 1,
                    namaWali: String(d.namaWali || '-'),
                  };
                }),
              });
            },
            (err) => reportError(err, OperationType.LIST, 'students'),
          ),
        );

        dynamicUnsubs.push(
          onSnapshot(
            query(collection(db, 'subjects'), where('classKey', 'in', classSlice), limit(200)),
            (snap) => {
              onPatch({
                subjects: snap.docs.map((docSnap) => {
                  const d = docSnap.data();
                  return {
                    id: String(d.id || docSnap.id),
                    nama: String(d.nama || ''),
                    kelompok: String(d.kelompok || 'Umum'),
                    jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                    kelas: Number(d.kelas) || 1,
                    kkm: Number(d.kkm) || 75,
                  };
                }),
              });
            },
            (err) => reportError(err, OperationType.LIST, 'subjects'),
          ),
        );

        dynamicUnsubs.push(
          onSnapshot(
            query(collection(db, 'monthlyAttendance'), where('classKey', 'in', classSlice), limit(1000)),
            (snap) => {
              onPatch({
                monthlyAttendance: snap.docs.map((docSnap) => {
                  const d = docSnap.data();
                  return {
                    id: String(d.id || docSnap.id),
                    studentId: String(d.studentId || ''),
                    semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                    tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                    bulan: String(d.bulan || 'Juli'),
                    sakit: Number(d.sakit) || 0,
                    izin: Number(d.izin) || 0,
                    alpa: Number(d.alpa) || 0,
                  };
                }),
              });
            },
            (err) => reportError(err, OperationType.LIST, 'monthlyAttendance'),
          ),
        );

        if (mapelKeys.length === 0) {
          onPatch({scores: []});
        } else {
          const scoreChunks = new Map<number, ScoreEntry[]>();
          const CHUNK = 30;
          for (let idx = 0; idx < mapelKeys.length; idx += CHUNK) {
            const chunkIdx = Math.floor(idx / CHUNK);
            const slice = mapelKeys.slice(idx, idx + CHUNK);
            dynamicUnsubs.push(
              onSnapshot(
                query(collection(db, 'scores'), where('assignmentKey', 'in', slice), limit(1000)),
                (snap) => {
                  scoreChunks.set(
                    chunkIdx,
                    snap.docs.map((docSnap) => {
                      const d = docSnap.data();
                      return {
                        id: String(d.id || docSnap.id),
                        studentId: String(d.studentId || ''),
                        mapelId: String(d.mapelId || ''),
                        jenjang: (d.jenjang === 'Wustho' ? 'Wustho' : 'Ula') as Jenjang,
                        kelas: Number(d.kelas) || 1,
                        semester: (d.semester === 'Genap' ? 'Genap' : 'Ganjil') as Semester,
                        tahunAjaran: String(d.tahunAjaran || '2026/2027'),
                        nilaiHarian: Number(d.nilaiHarian) || 0,
                        nilaiUts: Number(d.nilaiUts) || 0,
                        nilaiUas: Number(d.nilaiUas) || 0,
                        nilaiAkhir: Number(d.nilaiAkhir) || 0,
                        predikat: (['A', 'B', 'C', 'D'].includes(String(d.predikat))
                          ? String(d.predikat)
                          : 'D') as 'A' | 'B' | 'C' | 'D',
                        catatan: String(d.catatan || ''),
                      };
                    }),
                  );
                  const merged = Array.from(scoreChunks.values()).flat();
                  onPatch({scores: merged});
                },
                (err) => reportError(err, OperationType.LIST, 'scores'),
              ),
            );
          }
        }
      },
      (err) => reportError(err, OperationType.GET, `guruScopes/${guruId}`),
    ),
  );

  return () => {
    active = false;
    clearDynamicSubs();
    unsubs.forEach((u) => u());
  };
}

function jsonEq(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function commitAppDataDeltaToFirestore(
  prevData: AppData,
  nextData: AppData,
  session: AuthSession,
  uid: string,
): Promise<void> {
  const ops: BatchOp[] = [];
  const studentMap = new Map<string, Student>(nextData.students.map((s) => [s.id, s]));
  let primaryOpBindingRefresh: OperatorUser | null = null;

  // 1. Settings (Operator only)
  if (session.role === 'operator') {
    const prevSettingsComparable = {
      tahunAjaran: prevData.settings.tahunAjaran,
      semesterAktif: prevData.settings.semesterAktif,
      hariEfektifPerSemester: prevData.settings.hariEfektifPerSemester,
      identitasPerMarhalah: prevData.settings.identitasPerMarhalah,
    };
    const nextSettingsComparable = {
      tahunAjaran: nextData.settings.tahunAjaran,
      semesterAktif: nextData.settings.semesterAktif,
      hariEfektifPerSemester: nextData.settings.hariEfektifPerSemester,
      identitasPerMarhalah: nextData.settings.identitasPerMarhalah,
    };
    if (!jsonEq(prevSettingsComparable, nextSettingsComparable)) {
      ops.push({
        type: 'set',
        ref: doc(db, 'madrasahSettings', 'global'),
        data: {
          tahunAjaran: safeTahunAjaran(nextData.settings.tahunAjaran),
          semesterAktif: nextData.settings.semesterAktif === 'Genap' ? 'Genap' : 'Ganjil',
          hariEfektifGanjil: Math.min(
            366,
            Math.max(0, Number(nextData.settings.hariEfektifPerSemester?.Ganjil ?? 120)),
          ),
          hariEfektifGenap: Math.min(
            366,
            Math.max(0, Number(nextData.settings.hariEfektifPerSemester?.Genap ?? 120)),
          ),
          identitasUla: sanitizeIdentitasMap(
            nextData.settings.identitasPerMarhalah.Ula,
            DEFAULT_IDENTITAS_PER_MARHALAH.Ula,
          ),
          identitasWustho: sanitizeIdentitasMap(
            nextData.settings.identitasPerMarhalah.Wustho,
            DEFAULT_IDENTITAS_PER_MARHALAH.Wustho,
          ),
          initialized: true,
          updatedAt: serverTimestamp(),
        },
      });
    }

    // 2. Operator accounts
    const prevOps = new Map(prevData.operatorUsers.map((o) => [o.id, o]));
    for (const op of nextData.operatorUsers) {
      const old = prevOps.get(op.id);
      if (!old || !jsonEq(old, op)) {
        if (old && old.username.trim().toLowerCase() !== op.username.trim().toLowerCase()) {
          const oldLookup = makeAccountLookupDocId('operator', old.username);
          ops.push({type: 'delete', ref: doc(db, 'accountSecrets', oldLookup)});
          ops.push({type: 'delete', ref: doc(db, 'publicDirectory', oldLookup)});
        }
        ops.push(...(await buildAccountWriteOps('operator', {type: 'operator', item: op}, [])));
        if (nextData.operatorUsers[0]?.id === op.id) {
          primaryOpBindingRefresh = op;
        }
      }
    }

    // 3. Wali Kelas accounts
    const prevWali = new Map(prevData.waliKelasList.map((w) => [w.id, w]));
    const nextWaliIds = new Set(nextData.waliKelasList.map((w) => w.id));
    for (const old of prevData.waliKelasList) {
      if (!nextWaliIds.has(old.id)) {
        const id = makeSafeDocId(old.id);
        const lookup = makeAccountLookupDocId('wali_kelas', old.username);
        ops.push({type: 'delete', ref: doc(db, 'waliProfiles', id)});
        ops.push({type: 'delete', ref: doc(db, 'waliScopes', id)});
        ops.push({type: 'delete', ref: doc(db, 'waliPublic', makeClassKey(old.jenjang, old.kelas))});
        ops.push({type: 'delete', ref: doc(db, 'accountSecrets', lookup)});
        ops.push({type: 'delete', ref: doc(db, 'publicDirectory', lookup)});
        ops.push({type: 'delete', ref: doc(db, 'operatorVault', id)});
      }
    }
    for (const wk of nextData.waliKelasList) {
      const old = prevWali.get(wk.id);
      if (!old || !jsonEq(old, wk)) {
        if (old && old.username.trim().toLowerCase() !== wk.username.trim().toLowerCase()) {
          const oldLookup = makeAccountLookupDocId('wali_kelas', old.username);
          ops.push({type: 'delete', ref: doc(db, 'accountSecrets', oldLookup)});
          ops.push({type: 'delete', ref: doc(db, 'publicDirectory', oldLookup)});
        }
        if (old && (old.jenjang !== wk.jenjang || old.kelas !== wk.kelas)) {
          ops.push({
            type: 'delete',
            ref: doc(db, 'waliPublic', makeClassKey(old.jenjang, old.kelas)),
          });
        }
        ops.push(...(await buildAccountWriteOps('wali_kelas', {type: 'wali_kelas', item: wk}, [])));
      }
    }

    // 4. Guru accounts & Assignments -> Scopes
    const prevGuru = new Map(prevData.guruList.map((g) => [g.id, g]));
    const nextGuruIds = new Set(nextData.guruList.map((g) => g.id));
    for (const old of prevData.guruList) {
      if (!nextGuruIds.has(old.id)) {
        const id = makeSafeDocId(old.id);
        const lookup = makeAccountLookupDocId('guru_mapel', old.username);
        ops.push({type: 'delete', ref: doc(db, 'guruProfiles', id)});
        ops.push({type: 'delete', ref: doc(db, 'guruScopes', id)});
        ops.push({type: 'delete', ref: doc(db, 'accountSecrets', lookup)});
        ops.push({type: 'delete', ref: doc(db, 'publicDirectory', lookup)});
        ops.push({type: 'delete', ref: doc(db, 'operatorVault', id)});
      }
    }
    for (const gr of nextData.guruList) {
      const old = prevGuru.get(gr.id);
      if (!old || !jsonEq(old, gr)) {
        if (old && old.username.trim().toLowerCase() !== gr.username.trim().toLowerCase()) {
          const oldLookup = makeAccountLookupDocId('guru_mapel', old.username);
          ops.push({type: 'delete', ref: doc(db, 'accountSecrets', oldLookup)});
          ops.push({type: 'delete', ref: doc(db, 'publicDirectory', oldLookup)});
        }
        ops.push(
          ...(await buildAccountWriteOps(
            'guru_mapel',
            {type: 'guru_mapel', item: gr},
            nextData.assignments,
          )),
        );
      }
    }

    // 5. Assignments + update guruScopes if assignments changed
    const prevAssignMap = new Map(prevData.assignments.map((a) => [a.id, a]));
    const nextAssignIds = new Set(nextData.assignments.map((a) => a.id));
    const affectedGuruIds = new Set<string>();

    for (const old of prevData.assignments) {
      if (!nextAssignIds.has(old.id)) {
        ops.push({type: 'delete', ref: doc(db, 'assignments', makeSafeDocId(old.id))});
        affectedGuruIds.add(old.guruId);
      }
    }
    for (const asg of nextData.assignments) {
      const old = prevAssignMap.get(asg.id);
      if (!old || !jsonEq(old, asg)) {
        const id = makeSafeDocId(asg.id);
        const safeJ = normalizeJenjangStrict(asg.jenjang);
        const safeK = clampKelasStrict(safeJ, asg.kelas);
        ops.push({
          type: 'set',
          ref: doc(db, 'assignments', id),
          data: {
            id,
            guruId: makeSafeDocId(asg.guruId),
            jenjang: safeJ,
            kelas: safeK,
            classKey: makeClassKey(safeJ, safeK),
            mapelId: makeSafeDocId(asg.mapelId),
            assignmentKey: makeAssignmentKey(safeJ, safeK, asg.mapelId),
            updatedAt: serverTimestamp(),
          },
        });
        affectedGuruIds.add(asg.guruId);
      }
    }
    for (const gid of affectedGuruIds) {
      if (nextGuruIds.has(gid)) {
        const safeGid = makeSafeDocId(gid);
        ops.push({
          type: 'set',
          ref: doc(db, 'guruScopes', safeGid),
          data: buildGuruScopePayload(safeGid, nextData.assignments),
        });
      }
    }

    // 6. Students
    const prevStudentMap = new Map(prevData.students.map((s) => [s.id, s]));
    const nextStudentIds = new Set(nextData.students.map((s) => s.id));
    for (const old of prevData.students) {
      if (!nextStudentIds.has(old.id)) {
        ops.push({type: 'delete', ref: doc(db, 'students', makeSafeDocId(old.id))});
      }
    }
    for (const st of nextData.students) {
      const old = prevStudentMap.get(st.id);
      if (!old || !jsonEq(old, st)) {
        const id = makeSafeDocId(st.id);
        const safeJ = normalizeJenjangStrict(st.jenjang);
        const safeK = clampKelasStrict(safeJ, st.kelas);
        ops.push({
          type: 'set',
          ref: doc(db, 'students', id),
          data: {
            id,
            nis: (String(st.nis ?? '').trim() || id).slice(0, 40),
            nisn: String(st.nisn ?? '').trim().slice(0, 40),
            nama: (String(st.nama ?? '').trim() || 'Santri').slice(0, 120),
            jenisKelamin: st.jenisKelamin === 'P' ? 'P' : 'L',
            jenjang: safeJ,
            kelas: safeK,
            classKey: makeClassKey(safeJ, safeK),
            namaWali: (String(st.namaWali ?? '').trim() || '-').slice(0, 120),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    // 7. Subjects
    const prevSubjectMap = new Map(prevData.subjects.map((m) => [m.id, m]));
    const nextSubjectIds = new Set(nextData.subjects.map((m) => m.id));
    for (const old of prevData.subjects) {
      if (!nextSubjectIds.has(old.id)) {
        ops.push({type: 'delete', ref: doc(db, 'subjects', makeSafeDocId(old.id))});
      }
    }
    for (const mp of nextData.subjects) {
      const old = prevSubjectMap.get(mp.id);
      if (!old || !jsonEq(old, mp)) {
        const id = makeSafeDocId(mp.id);
        const safeJ = normalizeJenjangStrict(mp.jenjang);
        const safeK = clampKelasStrict(safeJ, mp.kelas);
        ops.push({
          type: 'set',
          ref: doc(db, 'subjects', id),
          data: {
            id,
            nama: (String(mp.nama ?? '').trim() || 'Mapel').slice(0, 120),
            kelompok: (String(mp.kelompok ?? '').trim() || 'Umum').slice(0, 60),
            jenjang: safeJ,
            kelas: safeK,
            classKey: makeClassKey(safeJ, safeK),
            kkm: Math.min(100, Math.max(0, Math.round(Number(mp.kkm) || 75))),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
  }

  // 8. Scores (Operator, Wali Kelas for own class, Guru Mapel for assigned mapel)
  const safeActorUid = makeSafeDocId(uid);
  const prevScoresByDoc = new Map(prevData.scores.map((s) => [makeScoreDocId(s), s]));
  const nextScoresByDoc = new Map(nextData.scores.map((s) => [makeScoreDocId(s), s]));
  if (session.role === 'operator') {
    for (const [docId] of prevScoresByDoc.entries()) {
      if (!nextScoresByDoc.has(docId)) {
        ops.push({type: 'delete', ref: doc(db, 'scores', docId)});
      }
    }
  }
  for (const [docId, sc] of nextScoresByDoc.entries()) {
    const old = prevScoresByDoc.get(docId);
    if (!old || !jsonEq(old, sc)) {
      const na = calculateNilaiAkhir(sc.nilaiHarian, sc.nilaiUts, sc.nilaiUas);
      const safeJ = normalizeJenjangStrict(sc.jenjang);
      const safeK = clampKelasStrict(safeJ, sc.kelas);
      ops.push({
        type: 'set',
        ref: doc(db, 'scores', docId),
        data: {
          id: docId,
          studentId: makeSafeDocId(sc.studentId),
          mapelId: makeSafeDocId(sc.mapelId),
          jenjang: safeJ,
          kelas: safeK,
          classKey: makeClassKey(safeJ, safeK),
          assignmentKey: makeAssignmentKey(safeJ, safeK, sc.mapelId),
          semester: sc.semester === 'Genap' ? 'Genap' : 'Ganjil',
          tahunAjaran: safeTahunAjaran(sc.tahunAjaran),
          nilaiHarian: Math.min(100, Math.max(0, Number(sc.nilaiHarian) || 0)),
          nilaiUts: Math.min(100, Math.max(0, Number(sc.nilaiUts) || 0)),
          nilaiUas: Math.min(100, Math.max(0, Number(sc.nilaiUas) || 0)),
          nilaiAkhir: na,
          predikat: getPredikat(na),
          catatan: String(sc.catatan ?? '').trim().slice(0, 400),
          updatedBy: safeActorUid,
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  // 9. Monthly Attendance (Operator, Wali Kelas, Guru Mapel)
  const prevMaByDoc = new Map((prevData.monthlyAttendance || []).map((m) => [makeMonthlyDocId(m), m]));
  const nextMaByDoc = new Map((nextData.monthlyAttendance || []).map((m) => [makeMonthlyDocId(m), m]));
  for (const [docId, ma] of nextMaByDoc.entries()) {
    const old = prevMaByDoc.get(docId);
    if (!old || !jsonEq(old, ma)) {
      const st = studentMap.get(ma.studentId);
      if (!st) continue;
      const safeJ = normalizeJenjangStrict(st.jenjang);
      const safeK = clampKelasStrict(safeJ, st.kelas);
      const safeBulan = (String(ma.bulan ?? '').trim() || 'Juli').slice(0, 24);
      ops.push({
        type: 'set',
        ref: doc(db, 'monthlyAttendance', docId),
        data: {
          id: docId,
          studentId: makeSafeDocId(ma.studentId),
          jenjang: safeJ,
          kelas: safeK,
          classKey: makeClassKey(safeJ, safeK),
          semester: ma.semester === 'Genap' ? 'Genap' : 'Ganjil',
          tahunAjaran: safeTahunAjaran(ma.tahunAjaran),
          bulan: safeBulan.length >= 3 ? safeBulan : 'Juli',
          sakit: Math.max(0, Math.round(Number(ma.sakit) || 0)),
          izin: Math.max(0, Math.round(Number(ma.izin) || 0)),
          alpa: Math.max(0, Math.round(Number(ma.alpa) || 0)),
          updatedBy: safeActorUid,
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  // 10. Attendance Notes (Hanya Operator & Wali Kelas — Guru Mapel tidak menulis ke koleksi privat Wali Kelas)
  if (session.role === 'operator' || session.role === 'wali_kelas') {
    const prevAttByDoc = new Map(prevData.attendanceNotes.map((a) => [makeAttendanceNoteDocId(a), a]));
    const nextAttByDoc = new Map(nextData.attendanceNotes.map((a) => [makeAttendanceNoteDocId(a), a]));
    if (session.role === 'operator') {
      for (const [docId] of prevAttByDoc.entries()) {
        if (!nextAttByDoc.has(docId)) {
          ops.push({type: 'delete', ref: doc(db, 'attendanceNotes', docId)});
        }
      }
    }
    for (const [docId, att] of nextAttByDoc.entries()) {
      const old = prevAttByDoc.get(docId);
      if (!old || !jsonEq(old, att)) {
        const st = studentMap.get(att.studentId);
        if (!st) continue;
        const safeJ = normalizeJenjangStrict(st.jenjang);
        const safeK = clampKelasStrict(safeJ, st.kelas);
        ops.push({
          type: 'set',
          ref: doc(db, 'attendanceNotes', docId),
          data: {
            id: docId,
            studentId: makeSafeDocId(att.studentId),
            jenjang: safeJ,
            kelas: safeK,
            classKey: makeClassKey(safeJ, safeK),
            semester: att.semester === 'Genap' ? 'Genap' : 'Ganjil',
            tahunAjaran: safeTahunAjaran(att.tahunAjaran),
            sakit: Math.max(0, Math.round(Number(att.sakit) || 0)),
            izin: Math.max(0, Math.round(Number(att.izin) || 0)),
            alpa: Math.max(0, Math.round(Number(att.alpa) || 0)),
            manualTotal: Boolean(att.manualTotal),
            sikapSpiritual: String(att.sikapSpiritual ?? '').slice(0, 300),
            sikapSosial: String(att.sikapSosial ?? '').slice(0, 300),
            catatanWali: String(att.catatanWali ?? '').slice(0, 600),
            keputusanNaik: String(att.keputusanNaik ?? '').slice(0, 120),
            updatedBy: safeActorUid,
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
  }

  if (ops.length > 0) {
    await commitOpsInBatches(ops);
  }

  // Perbarui userBindings/{uid} SETELAH accountSecrets berhasil dikomit ke Firestore
  if (session.role === 'operator' && primaryOpBindingRefresh) {
    const accountId = makeSafeDocId(primaryOpBindingRefresh.id || 'op-1');
    const uname = (primaryOpBindingRefresh.username || '').trim() || 'admin';
    const pwd = (primaryOpBindingRefresh.password || '').trim() || '123';
    const unameLower = uname.toLowerCase();
    const nama = (primaryOpBindingRefresh.nama || '').trim() || 'Operator Madrasah';
    const verifierHash = await computeVerifierHash('operator', uname, pwd);
    const email = (auth.currentUser?.email || 'operator@madrasah.local').slice(0, 160);
    try {
      await setDoc(doc(db, 'userBindings', uid), {
        uid,
        email,
        role: 'operator',
        accountId,
        secretDocId: makeAccountLookupDocId('operator', unameLower),
        usernameLower: unameLower.slice(0, 80),
        nama: nama.slice(0, 120),
        jenjang: '',
        kelas: 0,
        verifierHash,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `userBindings/${uid}`);
    }
  }
}
