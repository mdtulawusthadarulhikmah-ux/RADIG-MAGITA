import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import {AppData, Semester, Student} from '../types/madita';
import {
  computeStudentSummaries,
  getPredikatLabel,
  getStudentAttendanceSummary,
} from './raportHelpers';

interface GenerateRaportPdfParams {
  data: AppData;
  students: Student[];
  semester: Semester;
  fileName: string;
  skipDownload?: boolean;
}

export interface GeneratedRaportPdfResult {
  blobUrl: string;
  dataUri: string;
  fileName: string;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  return 'PNG';
}

export function generateRaportPdf({
  data,
  students,
  semester,
  fileName,
  skipDownload = false,
}: GenerateRaportPdfParams): GeneratedRaportPdfResult {
  if (students.length === 0) {
    throw new Error('Tidak ada data santri untuk dicetak ke PDF.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const summaries = computeStudentSummaries(data, semester, data.settings.tahunAjaran);
  const isSemester2 = semester === 'Genap';
  const pageWidth = 210;
  const centerX = pageWidth / 2; // 105mm tepat di tengah kertas A4
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2; // 180mm

  students.forEach((student, studentIndex) => {
    if (studentIndex > 0) {
      doc.addPage('a4', 'portrait');
    }

    const identitas = data.settings.identitasPerMarhalah[student.jenjang];
    const waliKelas =
      data.waliKelasList.find((w) => w.jenjang === student.jenjang && w.kelas === student.kelas) ||
      null;
    const subjectsInClass = data.subjects.filter(
      (m) => m.jenjang === student.jenjang && m.kelas === student.kelas,
    );
    const summary = summaries[student.id];
    const attNote = data.attendanceNotes.find(
      (n) =>
        n.studentId === student.id &&
        n.semester === semester &&
        n.tahunAjaran === data.settings.tahunAjaran,
    );
    const attTotals = getStudentAttendanceSummary(
      data,
      student.id,
      semester,
      data.settings.tahunAjaran,
    );

    // 1. KOP MADRASAH SIMETRIS DI TENGAH (x = 105mm)
    if (identitas.logoDataUrl) {
      try {
        doc.addImage(
          identitas.logoDataUrl,
          detectImageFormat(identitas.logoDataUrl),
          marginX,
          11,
          20,
          20,
        );
      } catch {
        // Lewati jika format logo tidak didukung jsPDF
      }
    }

    let y = 14;
    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.text(identitas.yayasan || '', centerX, y, {align: 'center'});
    y += 4.5;
    doc.text(identitas.judulRaport || '', centerX, y, {align: 'center'});
    y += 5;
    doc.setFontSize(12.5);
    doc.text(identitas.namaMadrasah || '', centerX, y, {align: 'center'});
    y += 4.5;
    doc.setFontSize(10.5);
    doc.text(identitas.desaKecamatan || '', centerX, y, {align: 'center'});
    y += 4.5;
    doc.text(identitas.tahunAjaranLabel || '', centerX, y, {align: 'center'});
    y += 4.2;

    // Baris 6 Kop (Alamat): Non-Bold
    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.text(identitas.alamat || '', centerX, y, {align: 'center', maxWidth: 132});
    y += 4.5;

    // Garis ganda Kop
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
    y += 7;

    // 2. IDENTITAS SANTRI
    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
    const bioRowsLeft: [string, string, boolean][] = [
      ['Nama Santri', student.nama, true],
      ['NIS / NISN', `${student.nis} / ${student.nisn || '-'}`, false],
      ['Orang Tua / Wali', student.namaWali || '-', false],
    ];
    const bioRowsRight: [string, string, boolean][] = [
      ['Marhalah', `MDT. ${student.jenjang}`, true],
      ['Kelas', `Kelas ${student.kelas}`, true],
      [
        'Semester',
        `${semester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'} · ${data.settings.tahunAjaran}`,
        false,
      ],
    ];

    bioRowsLeft.forEach(([label, val, bold], idx) => {
      const rowY = y + idx * 5.2;
      doc.setFont('times', 'normal');
      doc.text(label, marginX, rowY);
      doc.text(':', marginX + 31, rowY);
      doc.setFont('times', bold ? 'bold' : 'normal');
      doc.text(val, marginX + 34, rowY, {maxWidth: 63});

      const [rLabel, rVal, rBold] = bioRowsRight[idx];
      doc.setFont('times', 'normal');
      doc.text(rLabel, 115, rowY);
      doc.text(':', 138, rowY);
      doc.setFont('times', rBold ? 'bold' : 'normal');
      doc.text(rVal, 141, rowY);
    });

    y += 19;

    // 3. TABEL A: NILAI MATA PELAJARAN
    doc.setFont('times', 'bold');
    doc.setFontSize(10.5);
    doc.text('A. CAPAIAN HASIL BELAJAR MATA PELAJARAN', marginX, y);
    y += 2;

    const mapelBody: (string | number)[][] =
      subjectsInClass.length === 0
        ? [['', 'Belum ada mata pelajaran terdaftar untuk kelas ini.', '', '', '', '']]
        : subjectsInClass.map((mp, idx) => {
            const sc = data.scores.find(
              (item) =>
                item.studentId === student.id &&
                item.mapelId === mp.id &&
                item.semester === semester &&
                item.tahunAjaran === data.settings.tahunAjaran,
            );
            const nilai = sc ? sc.nilaiAkhir : '-';
            const pred = sc ? sc.predikat : '-';
            const ket = sc?.catatan || (sc ? getPredikatLabel(sc.predikat) : 'Belum dinilai');
            return [idx + 1, mp.nama, mp.kkm, nilai, pred, ket];
          });

    mapelBody.push([
      {
        content: 'Jumlah Nilai',
        colSpan: 3,
        styles: {halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252]},
      } as unknown as string,
      {
        content: String(summary?.jumlahNilai ?? 0),
        styles: {halign: 'center', fontStyle: 'bold', fillColor: [248, 250, 252]},
      } as unknown as string,
      {
        content: `Rata-rata Nilai: ${summary?.rataRata ?? 0}`,
        colSpan: 2,
        styles: {fontStyle: 'bold', fillColor: [248, 250, 252]},
      } as unknown as string,
    ]);

    const totalClassCount =
      summary?.totalKelas ??
      data.students.filter((s) => s.jenjang === student.jenjang && s.kelas === student.kelas)
        .length;
    mapelBody.push([
      {
        content: 'Peringkat Kelas / Marhalah',
        colSpan: 3,
        styles: {halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252]},
      } as unknown as string,
      {
        content: `Peringkat ke-${summary?.peringkatKelas ?? 1} dari ${totalClassCount} santri se-kelas · Peringkat ke-${summary?.peringkatMarhalah ?? 1} dari ${summary?.totalMarhalah ?? 1} santri MDT. ${student.jenjang}`,
        colSpan: 3,
        styles: {fontStyle: 'bold', fillColor: [248, 250, 252]},
      } as unknown as string,
    ]);

    autoTable(doc, {
      startY: y,
      margin: {left: marginX, right: marginX},
      head: [['No', 'Mata Pelajaran / Kitab', 'KKM', 'Nilai', 'Predikat', 'Keterangan Capaian']],
      body: mapelBody,
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 9.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 1.8,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: {cellWidth: 9, halign: 'center'},
        1: {cellWidth: 50, fontStyle: 'bold'},
        2: {cellWidth: 13, halign: 'center'},
        3: {cellWidth: 14, halign: 'center', fontStyle: 'bold'},
        4: {cellWidth: 17, halign: 'center', fontStyle: 'bold'},
        5: {cellWidth: 'auto'},
      },
    });

    y = ((doc as unknown as {lastAutoTable?: {finalY: number}}).lastAutoTable?.finalY ?? y + 40) + 5;

    // 4. TABEL B (SIKAP) & TABEL C (KETIDAKHADIRAN) SEJAJAR
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.text('B. SIKAP & KEPRIBADIAN', marginX, y);
    doc.text('C. KETIDAKHADIRAN', 108, y);
    y += 1.5;

    const halfYStart = y;
    autoTable(doc, {
      startY: halfYStart,
      margin: {left: marginX, right: 108},
      tableWidth: 87,
      body: [
        ['Sikap Spiritual', attNote?.sikapSpiritual || 'Baik'],
        ['Sikap Sosial', attNote?.sikapSosial || 'Baik'],
      ],
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 9.2,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 1.8,
      },
      columnStyles: {
        0: {cellWidth: 28, fontStyle: 'bold', fillColor: [248, 250, 252]},
        1: {cellWidth: 59},
      },
    });
    const sikapEndY =
      (doc as unknown as {lastAutoTable?: {finalY: number}}).lastAutoTable?.finalY ?? halfYStart + 16;

    autoTable(doc, {
      startY: halfYStart,
      margin: {left: 108, right: marginX},
      tableWidth: 87,
      body: [
        ['Sakit', `${attTotals.sakit} hari`],
        ['Izin', `${attTotals.izin} hari`],
        ['Tanpa Keterangan', `${attTotals.alpa} hari`],
      ],
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 9.2,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 1.6,
      },
      columnStyles: {
        0: {cellWidth: 42, fillColor: [248, 250, 252]},
        1: {cellWidth: 45},
      },
    });
    const absenEndY =
      (doc as unknown as {lastAutoTable?: {finalY: number}}).lastAutoTable?.finalY ?? halfYStart + 20;

    y = Math.max(sikapEndY, absenEndY) + 5;

    // 5. SECTION D: CATATAN WALI KELAS & KEPUTUSAN
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.text('D. CATATAN WALI KELAS & KEPUTUSAN', marginX, y);
    y += 1.5;

    const catatanText = [
      attNote?.catatanWali ||
        'Terus tingkatkan ketekunan belajar, hafalan, serta adab terhadap guru dan orang tua.',
      attNote?.keputusanNaik ? `Keputusan: ${attNote.keputusanNaik}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    autoTable(doc, {
      startY: y,
      margin: {left: marginX, right: marginX},
      tableWidth: contentWidth,
      body: [[catatanText]],
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 9.5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        cellPadding: 2.5,
      },
    });

    y = ((doc as unknown as {lastAutoTable?: {finalY: number}}).lastAutoTable?.finalY ?? y + 14) + 9;

    // Pastikan tanda tangan muat di halaman yang sama
    if (y > (isSemester2 ? 236 : 255)) {
      doc.addPage('a4', 'portrait');
      y = 24;
    }

    // 6. TANDA TANGAN SIMETRIS (Kiri: x=47mm, Kanan: x=163mm -> Titik tengah persis di 105mm!)
    const leftSigX = 47;
    const rightSigX = 163;

    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);

    // Kiri Atas: Orang Tua/Wali (tanpa "Mengetahui,")
    doc.text(identitas.judulOrtu || 'Orang Tua/Wali,', leftSigX, y + 4.8, {align: 'center'});

    // Kanan Atas: Tempat & Tanggal + Wali Kelas
    doc.text(`${identitas.tempat || ''}, ${identitas.tanggalRaport || ''}`, rightSigX, y, {
      align: 'center',
    });
    doc.text(identitas.judulWaliKelas || 'Wali Kelas,', rightSigX, y + 4.8, {align: 'center'});

    const nameY = y + 23;
    doc.setFont('times', 'bold');
    doc.text(student.namaWali || '....................', leftSigX, nameY, {align: 'center'});
    doc.text(
      waliKelas?.nama || '................................',
      rightSigX,
      nameY,
      {align: 'center'},
    );

    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `${identitas.labelNip || 'NIP/NUPTK.'} ${waliKelas?.nip || '-'}`,
      rightSigX,
      nameY + 4.5,
      {align: 'center'},
    );

    // Khusus Semester 2 (Genap): Kepala Madrasah simetris tepat di tengah (x = 105mm) antara Kiri & Kanan
    if (isSemester2) {
      const kepY = nameY + 12;
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.text(identitas.kataPengesah || 'Mengetahui/Mengesahkan,', centerX, kepY, {
        align: 'center',
      });
      doc.text(identitas.jabatanKepala || 'Kepala Madrasah,', centerX, kepY + 4.8, {
        align: 'center',
      });

      const kepNameY = kepY + 23;
      doc.setFont('times', 'bold');
      doc.text(identitas.namaKepala || '-', centerX, kepNameY, {align: 'center'});

      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        `${identitas.labelNip || 'NIP/NUPTK.'} ${identitas.nipKepala || '-'}`,
        centerX,
        kepNameY + 4.5,
        {align: 'center'},
      );
    }
  });

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const dataUri = doc.output('datauristring');

  if (!skipDownload) {
    try {
      doc.save(fileName);
    } catch {
      // Fallback link tetap tersedia melalui blobUrl di UI
    }
  }

  return {blobUrl, dataUri, fileName};
}
