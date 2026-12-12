import {CheckCircle2, Download, ExternalLink, FileDown, Printer, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {AppData, AuthSession, Jenjang, Semester, Student} from '../../types/madita';
import {
  computeStudentSummaries,
  getAvailableKelas,
  getPredikatLabel,
  getStudentAttendanceSummary,
} from '../../utils/raportHelpers';
import {GeneratedRaportPdfResult, generateRaportPdf} from '../../utils/raportPdf';

type PrintScope = 'per_siswa' | 'per_marhalah' | 'semua_marhalah';

interface RaportPrintViewProps {
  data: AppData;
  session: AuthSession;
  initialTarget?: {jenjang: Jenjang; kelas: number; studentId?: string} | null;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function RaportPrintView({
  data,
  session,
  initialTarget,
  onNotify,
}: RaportPrintViewProps) {
  const [printScope, setPrintScope] = useState<PrintScope>('per_siswa');
  const [jenjang, setJenjang] = useState<Jenjang>(
    initialTarget?.jenjang ||
      (session.role === 'wali_kelas' && session.jenjang ? session.jenjang : 'Ula'),
  );
  const [kelas, setKelas] = useState<number>(
    initialTarget?.kelas ||
      (session.role === 'wali_kelas' && session.kelas ? session.kelas : 1),
  );
  const [semester, setSemester] = useState<Semester>(data.settings.semesterAktif);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [lastPdf, setLastPdf] = useState<(GeneratedRaportPdfResult & {count: number}) | null>(null);
  const [showEmbeddedPdf, setShowEmbeddedPdf] = useState(false);
  const [printSandboxBlocked, setPrintSandboxBlocked] = useState(false);

  useEffect(() => {
    return () => {
      if (lastPdf?.blobUrl) {
        URL.revokeObjectURL(lastPdf.blobUrl);
      }
    };
  }, [lastPdf]);

  useEffect(() => {
    if (initialTarget) {
      setPrintScope('per_siswa');
      setJenjang(initialTarget.jenjang);
      setKelas(initialTarget.kelas);
      if (initialTarget.studentId) setSelectedStudentId(initialTarget.studentId);
    }
  }, [initialTarget]);

  const studentsInClass = useMemo(
    () =>
      data.students
        .filter((s) => s.jenjang === jenjang && s.kelas === kelas)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [data.students, jenjang, kelas],
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialTarget?.studentId || studentsInClass[0]?.id || '',
  );

  useEffect(() => {
    if (studentsInClass.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!studentsInClass.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(studentsInClass[0].id);
    }
  }, [studentsInClass, selectedStudentId]);

  const targetStudents: Student[] = useMemo(() => {
    if (printScope === 'per_siswa') {
      const one = studentsInClass.find((s) => s.id === selectedStudentId);
      return one ? [one] : [];
    }
    if (printScope === 'per_marhalah') {
      return [...data.students]
        .filter((s) => s.jenjang === jenjang)
        .sort((a, b) => a.kelas - b.kelas || a.nama.localeCompare(b.nama));
    }
    // semua_marhalah
    return [...data.students].sort((a, b) => {
      if (a.jenjang !== b.jenjang) return a.jenjang === 'Ula' ? -1 : 1;
      if (a.kelas !== b.kelas) return a.kelas - b.kelas;
      return a.nama.localeCompare(b.nama);
    });
  }, [printScope, studentsInClass, selectedStudentId, data.students, jenjang]);

  const previewStudent =
    printScope === 'per_siswa'
      ? studentsInClass.find((s) => s.id === selectedStudentId) || null
      : targetStudents[0] || null;

  const summaries = useMemo(
    () => computeStudentSummaries(data, semester, data.settings.tahunAjaran),
    [data, semester],
  );

  const populatedClasses = useMemo(() => {
    const map = new Map<string, {jenjang: Jenjang; kelas: number; count: number}>();
    for (const s of data.students) {
      const key = `${s.jenjang}-${s.kelas}`;
      const cur = map.get(key);
      if (cur) cur.count++;
      else map.set(key, {jenjang: s.jenjang, kelas: s.kelas, count: 1});
    }
    return Array.from(map.values()).sort((a, b) =>
      a.jenjang !== b.jenjang ? (a.jenjang === 'Ula' ? -1 : 1) : a.kelas - b.kelas,
    );
  }, [data.students]);

  const buildFileName = () => {
    const semLabel = semester === 'Ganjil' ? 'Sem1' : 'Sem2';
    return printScope === 'per_siswa'
      ? `Raport_${targetStudents[0].nama.replace(/\s+/g, '_')}_${semLabel}.pdf`
      : printScope === 'per_marhalah'
        ? `Raport_Seluruh_Siswa_MDT_${jenjang}_${semLabel}.pdf`
        : `Raport_Seluruh_Siswa_Semua_Marhalah_${semLabel}.pdf`;
  };

  const handleSavePdf = () => {
    if (targetStudents.length === 0) {
      onNotify?.('error', 'Tidak ada data santri', 'Pilih santri atau marhalah yang memiliki siswa.');
      return;
    }
    setGeneratingPdf(true);
    try {
      const result = generateRaportPdf({
        data,
        students: targetStudents,
        semester,
        fileName: buildFileName(),
        skipDownload: false,
      });
      setLastPdf({...result, count: targetStudents.length});
      onNotify?.(
        'success',
        'File PDF A4 berhasil disimpan',
        `${targetStudents.length} halaman raport siap dibuka.`,
      );
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal membuat PDF',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyusun PDF.',
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleBrowserPrint = () => {
    if (targetStudents.length === 0) return;
    setPrintSandboxBlocked(false);

    const isEmbeddedIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const t0 = performance.now();
    let printErrored = false;
    try {
      window.print();
    } catch {
      printErrored = true;
    }
    const elapsed = performance.now() - t0;

    // Tombol Cetak TIDAK PERNAH membuat/menampilkan PDF!
    // Hanya jika berjalan di dalam iframe pratinjau yang memblokir window.print(), tampilkan petunjuk buka tab penuh.
    if (printErrored || (isEmbeddedIframe && elapsed < 50)) {
      setPrintSandboxBlocked(true);
      onNotify?.(
        'info',
        'Dialog printer diblokir oleh mode pratinjau AI Studio',
        'Klik "Buka Tab Cetak Penuh" di layar agar tombol Cetak langsung memanggil dialog printer.',
      );
    }
  };

  const isSemester2 = semester === 'Genap';

  const renderRaportSheet = (st: Student, idx: number, total: number) => {
    const identitas = data.settings.identitasPerMarhalah[st.jenjang];
    const waliKelas =
      data.waliKelasList.find((w) => w.jenjang === st.jenjang && w.kelas === st.kelas) || null;
    const subjectsInClass = data.subjects.filter(
      (m) => m.jenjang === st.jenjang && m.kelas === st.kelas,
    );
    const studentSummary = summaries[st.id];
    const attendanceNote =
      data.attendanceNotes.find(
        (n) =>
          n.studentId === st.id &&
          n.semester === semester &&
          n.tahunAjaran === data.settings.tahunAjaran,
      ) || null;
    const attendanceTotals = getStudentAttendanceSummary(
      data,
      st.id,
      semester,
      data.settings.tahunAjaran,
    );
    const classTotal =
      studentSummary?.totalKelas ??
      data.students.filter((s) => s.jenjang === st.jenjang && s.kelas === st.kelas).length;

    return (
      <article
        key={st.id}
        className={`print-sheet font-raport-resmi mx-auto w-[210mm] min-w-[210mm] max-w-[210mm] min-h-[297mm] rounded-sm border border-slate-300 bg-white px-[15mm] py-[14mm] text-black shadow-sm ${
          idx < total - 1 ? 'print-page-break mb-6' : ''
        }`}
      >
        {/* KOP MADRASAH SIMETRIS DI TENGAH */}
        <header className="grid grid-cols-[84px_1fr_84px] items-center gap-3 border-b-[3px] border-double border-black pb-3">
          <div className="flex h-[84px] w-[84px] items-center justify-center">
            {identitas.logoDataUrl ? (
              <img
                src={identitas.logoDataUrl}
                alt={`Logo ${identitas.namaMadrasah}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="no-print flex h-20 w-20 items-center justify-center rounded border border-dashed border-slate-300 text-center text-[10px] text-slate-400">
                Logo {st.jenjang}
              </div>
            )}
          </div>

          <div className="text-center leading-snug">
            <div className="text-[15px] font-bold tracking-wide">{identitas.yayasan}</div>
            <div className="text-[15px] font-bold tracking-wide">{identitas.judulRaport}</div>
            <div className="text-[17px] font-bold tracking-wide">{identitas.namaMadrasah}</div>
            <div className="text-[13.5px] font-bold">{identitas.desaKecamatan}</div>
            <div className="text-[13.5px] font-bold">{identitas.tahunAjaranLabel}</div>
            <div className="mt-0.5 text-[11.5px] font-normal text-black">{identitas.alamat}</div>
          </div>

          <div className="h-[84px] w-[84px]" aria-hidden="true" />
        </header>

        {/* Identitas Santri Resmi */}
        <section className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-[12.5px]">
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>Nama Santri</span>
            <span>:</span>
            <span className="font-bold">{st.nama}</span>
          </div>
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>Marhalah</span>
            <span>:</span>
            <span className="font-bold">MDT. {st.jenjang}</span>
          </div>
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>NIS / NISN</span>
            <span>:</span>
            <span>
              {st.nis} / {st.nisn || '-'}
            </span>
          </div>
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>Kelas</span>
            <span>:</span>
            <span className="font-bold">Kelas {st.kelas}</span>
          </div>
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>Orang Tua / Wali</span>
            <span>:</span>
            <span>{st.namaWali}</span>
          </div>
          <div className="grid grid-cols-[120px_10px_1fr]">
            <span>Semester</span>
            <span>:</span>
            <span>
              {semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'} · {data.settings.tahunAjaran}
            </span>
          </div>
        </section>

        {/* Tabel Nilai Mata Pelajaran */}
        <section className="mt-4">
          <h2 className="mb-1.5 text-[12.5px] font-bold tracking-wide text-black">
            A. CAPAIAN HASIL BELAJAR MATA PELAJARAN
          </h2>
          <table className="w-full border-collapse border border-black text-[12px]">
            <thead>
              <tr className="bg-slate-100 text-black">
                <th className="w-10 border border-black px-2 py-1.5 text-center font-bold">No</th>
                <th className="border border-black px-2.5 py-1.5 text-left font-bold">
                  Mata Pelajaran / Kitab
                </th>
                <th className="w-14 border border-black px-2 py-1.5 text-center font-bold">KKM</th>
                <th className="w-18 border border-black px-2 py-1.5 text-center font-bold">
                  Nilai
                </th>
                <th className="w-18 border border-black px-2 py-1.5 text-center font-bold">
                  Predikat
                </th>
                <th className="border border-black px-2.5 py-1.5 text-left font-bold">
                  Keterangan Capaian
                </th>
              </tr>
            </thead>
            <tbody>
              {subjectsInClass.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-black px-3 py-4 text-center">
                    Belum ada mata pelajaran terdaftar untuk kelas ini.
                  </td>
                </tr>
              ) : (
                subjectsInClass.map((mp, mIdx) => {
                  const sc = data.scores.find(
                    (item) =>
                      item.studentId === st.id &&
                      item.mapelId === mp.id &&
                      item.semester === semester &&
                      item.tahunAjaran === data.settings.tahunAjaran,
                  );
                  const nilai = sc ? sc.nilaiAkhir : '-';
                  const pred = sc ? sc.predikat : '-';
                  const ket =
                    sc?.catatan || (sc ? getPredikatLabel(sc.predikat) : 'Belum dinilai');
                  return (
                    <tr key={mp.id}>
                      <td className="border border-black px-2 py-1.5 text-center">{mIdx + 1}</td>
                      <td className="border border-black px-2.5 py-1.5 font-semibold">{mp.nama}</td>
                      <td className="border border-black px-2 py-1.5 text-center">{mp.kkm}</td>
                      <td className="border border-black px-2 py-1.5 text-center font-bold">
                        {nilai}
                      </td>
                      <td className="border border-black px-2 py-1.5 text-center font-bold">
                        {pred}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">{ket}</td>
                    </tr>
                  );
                })
              )}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={3} className="border border-black px-2.5 py-1.5 text-right">
                  Jumlah Nilai
                </td>
                <td className="border border-black px-2 py-1.5 text-center">
                  {studentSummary?.jumlahNilai ?? 0}
                </td>
                <td colSpan={2} className="border border-black px-2.5 py-1.5">
                  Rata-rata Nilai: {studentSummary?.rataRata ?? 0}
                </td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td colSpan={3} className="border border-black px-2.5 py-1.5 text-right">
                  Peringkat Kelas / Marhalah
                </td>
                <td colSpan={3} className="border border-black px-2.5 py-1.5">
                  Peringkat ke-{studentSummary?.peringkatKelas ?? 1} dari {classTotal} santri
                  se-kelas · Peringkat ke-{studentSummary?.peringkatMarhalah ?? 1} dari{' '}
                  {studentSummary?.totalMarhalah ?? 1} santri MDT. {st.jenjang}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Sikap & Ketidakhadiran */}
        <section className="mt-3.5 grid grid-cols-2 gap-4">
          <div>
            <h2 className="mb-1 text-[12.5px] font-bold tracking-wide text-black">
              B. SIKAP &amp; KEPRIBADIAN
            </h2>
            <table className="w-full border-collapse border border-black text-[11.5px]">
              <tbody>
                <tr>
                  <td className="w-28 border border-black bg-slate-50 px-2.5 py-1.5 font-bold">
                    Sikap Spiritual
                  </td>
                  <td className="border border-black px-2.5 py-1.5">
                    {attendanceNote?.sikapSpiritual || 'Baik'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-black bg-slate-50 px-2.5 py-1.5 font-bold">
                    Sikap Sosial
                  </td>
                  <td className="border border-black px-2.5 py-1.5">
                    {attendanceNote?.sikapSosial || 'Baik'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="mb-1 text-[12.5px] font-bold tracking-wide text-black">
              C. KETIDAKHADIRAN
            </h2>
            <table className="w-full border-collapse border border-black text-[11.5px]">
              <tbody>
                <tr>
                  <td className="w-36 border border-black bg-slate-50 px-2.5 py-1.5">Sakit</td>
                  <td className="border border-black px-2.5 py-1.5">
                    {attendanceTotals.sakit} hari
                  </td>
                </tr>
                <tr>
                  <td className="border border-black bg-slate-50 px-2.5 py-1.5">Izin</td>
                  <td className="border border-black px-2.5 py-1.5">
                    {attendanceTotals.izin} hari
                  </td>
                </tr>
                <tr>
                  <td className="border border-black bg-slate-50 px-2.5 py-1.5">
                    Tanpa Keterangan
                  </td>
                  <td className="border border-black px-2.5 py-1.5">
                    {attendanceTotals.alpa} hari
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Catatan Wali Kelas & Keputusan */}
        <section className="mt-3.5">
          <h2 className="mb-1 text-[12.5px] font-bold tracking-wide text-black">
            D. CATATAN WALI KELAS &amp; KEPUTUSAN
          </h2>
          <div className="border border-black px-3 py-2 text-[12px] leading-relaxed">
            <p>
              {attendanceNote?.catatanWali ||
                'Terus tingkatkan ketekunan belajar, hafalan, serta adab terhadap guru dan orang tua.'}
            </p>
            {attendanceNote?.keputusanNaik ? (
              <p className="mt-1 font-bold">Keputusan: {attendanceNote.keputusanNaik}</p>
            ) : null}
          </div>
        </section>

        {/* TANDA TANGAN SIMETRIS:
            - Blok kiri (w-[220px] text-center) dan Blok kanan (w-[220px] text-center) berjarak persis sama dari tepi kiri & kanan
            - Blok tengah bawah Kepala Madrasah (Semester 2) tepat di tengah simetris antara Wali Siswa dan Wali Kelas */}
        <footer className="mt-8 text-[12.5px] leading-snug text-black">
          <div className="flex items-start justify-between px-4">
            {/* Kiri Atas: Orang Tua / Wali */}
            <div className="w-[220px] text-center">
              <div className="invisible select-none">.</div>
              <div>{identitas.judulOrtu}</div>
              <div className="h-16" />
              <div className="font-bold underline">{st.namaWali || '....................'}</div>
            </div>

            {/* Kanan Atas: Wali Kelas */}
            <div className="w-[220px] text-center">
              <div>
                {identitas.tempat}, {identitas.tanggalRaport}
              </div>
              <div>{identitas.judulWaliKelas}</div>
              <div className="h-16" />
              <div className="font-bold underline">
                {waliKelas?.nama || '................................'}
              </div>
              <div className="mt-0.5 text-[11.5px]">
                {identitas.labelNip} {waliKelas?.nip || '-'}
              </div>
            </div>
          </div>

          {/* Khusus Semester 2 (Genap): Kepala Madrasah simetris tepat di tengah antara Wali Siswa dan Wali Kelas */}
          {isSemester2 ? (
            <div className="mt-6 flex justify-center">
              <div className="w-[250px] text-center">
                <div>{identitas.kataPengesah}</div>
                <div>{identitas.jabatanKepala}</div>
                <div className="h-16" />
                <div className="font-bold underline">{identitas.namaKepala}</div>
                <div className="mt-0.5 text-[11.5px]">
                  {identitas.labelNip} {identitas.nipKepala || '-'}
                </div>
              </div>
            </div>
          ) : null}
        </footer>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar Pilihan Mode Cetak (Per Siswa / Setiap Marhalah / Semua Marhalah) */}
      <div className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#EEF5F1] p-1">
            <button
              type="button"
              onClick={() => setPrintScope('per_siswa')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                printScope === 'per_siswa'
                  ? 'bg-gradient-to-r from-[#0B5D3B] to-[#117A50] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Siswa
            </button>
            <button
              type="button"
              onClick={() => setPrintScope('per_marhalah')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                printScope === 'per_marhalah'
                  ? 'bg-gradient-to-r from-[#0B5D3B] to-[#117A50] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {session.role === 'wali_kelas'
                ? 'Seluruh Siswa Kelas Ini'
                : 'Seluruh Siswa Setiap Marhalah'}
            </button>
            {session.role === 'operator' ? (
              <button
                type="button"
                onClick={() => setPrintScope('semua_marhalah')}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  printScope === 'semua_marhalah'
                    ? 'bg-gradient-to-r from-[#0B5D3B] to-[#117A50] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Seluruh Siswa Semua Marhalah
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={targetStudents.length === 0}
              onClick={handleBrowserPrint}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B5D3B] to-[#117A50] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 text-[#F5DC8E]" />
              Cetak ({targetStudents.length} Santri)
            </button>

            <button
              type="button"
              disabled={targetStudents.length === 0 || generatingPdf}
              onClick={handleSavePdf}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#0B5D3B]/30 bg-white px-4 py-2 text-sm font-semibold text-[#0B5D3B] hover:bg-[#EEF5F1] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4" />
              {generatingPdf ? 'Menyusun PDF...' : 'Simpan PDF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {printScope !== 'semua_marhalah' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Marhalah</label>
              <select
                value={jenjang}
                disabled={printScope === 'per_siswa' && session.role === 'wali_kelas'}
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
          ) : null}

          {printScope === 'per_siswa' ? (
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
          ) : null}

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

          {printScope === 'per_siswa' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Santri</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium"
              >
                {studentsInClass.length === 0 ? (
                  <option value="">Kosong</option>
                ) : (
                  studentsInClass.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.nis})
                    </option>
                  ))
                )}
              </select>
            </div>
          ) : (
            <div className="flex items-end">
              <div className="flex min-h-[42px] w-full items-center gap-2 rounded-lg border border-[#C9A227]/40 bg-[#FDFBF4] px-3 text-xs font-semibold text-[#0B5D3B]">
                <Download className="h-4 w-4 shrink-0 text-[#C9A227]" />
                <span>
                  {targetStudents.length} santri siap dicetak (
                  {printScope === 'per_marhalah' ? `MDT. ${jenjang}` : 'Ula & Wustho'})
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Peringatan Khusus Jika Pratinjau AI Studio Memblokir Dialog Printer */}
      {printSandboxBlocked ? (
        <div className="no-print flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs leading-relaxed text-amber-950">
            <p className="text-sm font-bold text-amber-900">
              Dialog Printer Browser Diblokir oleh Mode Pratinjau (Iframe)
            </p>
            <p className="mt-0.5">
              Anda sedang membuka aplikasi di dalam jendela pratinjau AI Studio yang melarang akses
              langsung ke printer. Buka aplikasi di tab browser penuh agar tombol{' '}
              <strong>Cetak</strong> langsung memunculkan jendela printer:
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B5D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#094C30] whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4 text-[#F5DC8E]" />
              Buka Tab Cetak Penuh
            </a>
            <button
              type="button"
              onClick={() => setPrintSandboxBlocked(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100"
              aria-label="Tutup peringatan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Panel Unduh & Pratinjau PDF A4 Siap Cetak */}
      {lastPdf ? (
        <div className="no-print space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B5D3B]" />
              <div>
                <p className="text-sm font-bold text-[#063824]">
                  PDF A4 Siap ({lastPdf.count} Halaman) — {lastPdf.fileName}
                </p>
                <p className="text-xs text-slate-600">
                  Jika unduhan tidak otomatis masuk karena mode pratinjau, klik tombol{' '}
                  <strong>Unduh File PDF</strong> atau buka <strong>Lihat PDF</strong> di bawah ini.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={lastPdf.blobUrl}
                download={lastPdf.fileName}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B5D3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#094C30] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#F5DC8E]" />
                Unduh File PDF
              </a>
              <button
                type="button"
                onClick={() => setShowEmbeddedPdf((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {showEmbeddedPdf ? 'Tutup Penampil PDF' : 'Lihat Penampil PDF'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLastPdf(null);
                  setShowEmbeddedPdf(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white"
                aria-label="Tutup panel PDF"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showEmbeddedPdf ? (
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
              <iframe
                title="Pratinjau PDF Raport A4"
                src={lastPdf.blobUrl}
                className="h-[520px] w-full"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Pratinjau A4 & Kontainer Print (Multi-halaman saat cetak) */}
      {targetStudents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada santri terdaftar di kelas ini.
          </p>
          {populatedClasses.length > 0 && printScope === 'per_siswa' && session.role !== 'wali_kelas' ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-slate-500">Pilih kelas yang sudah memiliki santri:</span>
              {populatedClasses.map((pc) => (
                <button
                  key={`${pc.jenjang}-${pc.kelas}`}
                  type="button"
                  onClick={() => {
                    setJenjang(pc.jenjang);
                    setKelas(pc.kelas);
                  }}
                  className="rounded-lg border border-[#0B5D3B]/30 bg-[#0B5D3B]/5 px-3 py-1.5 text-xs font-semibold text-[#0B5D3B] hover:bg-[#0B5D3B]/15"
                >
                  MDT. {pc.jenjang} Kls {pc.kelas} ({pc.count})
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="print-scroll-wrapper overflow-x-auto pb-4">
          {/* Di layar tampilkan pratinjau agar cepat, dan saat browser print tampilkan seluruh targetStudents */}
          <div className="no-print">
            {previewStudent ? renderRaportSheet(previewStudent, 0, 1) : null}
          </div>
          <div className="print-only-sheets">
            {targetStudents.map((st, idx) => renderRaportSheet(st, idx, targetStudents.length))}
          </div>
        </div>
      )}
    </div>
  );
}
