import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { resolveCloudMediaUrl } from '../components/CloudImage.tsx';
import type { SchoolSettings, StudentRecord } from '../types.ts';
import { formatIndonesianDateLabel } from './pjokSchedule.ts';
import { sanitizePdfText } from './pdfExport.ts';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return null;
  if (cleanUrl.startsWith('data:image/')) return cleanUrl;

  try {
    const resolved = await resolveCloudMediaUrl(cleanUrl);
    if (!resolved) return null;
    const response = await fetch(resolved, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function fitSingleLine(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (!clean) return '';
  const wrapped = doc.splitTextToSize(clean, Math.max(8, maxWidth));
  return String(wrapped[0] ?? clean);
}

export interface ExportManualGradePdfParams {
  settings: SchoolSettings;
  className: string;
  /** Leave empty ('') or undefined to print a blank write-in date line. */
  date?: string;
  students: StudentRecord[];
  /** Optional schedule label (e.g. "Senin · Jam ke-1–2 (07:00–08:20)"). */
  scheduleLabel?: string;
  /** Optional material topic pre-filled from schedule. */
  materialTopic?: string;
  /** Optional KKTP threshold for this material. */
  kktp?: number;
  /** Optional KKM threshold for class/semester. */
  kkm?: number;
}

export async function exportManualGradeSheetPdf(
  params: ExportManualGradePdfParams
): Promise<string> {
  const {
    settings,
    className,
    date = '',
    students,
    scheduleLabel = '',
    materialTopic = '',
    kktp,
    kkm,
  } = params;
  const cleanDate = date.trim();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 11;
  const contentW = pageWidth - marginX * 2;
  const safeClassFile = className.replace(/[^a-zA-Z0-9_-]/g, '_');

  const logoDataUrl = settings.logoUrl
    ? await loadImageAsDataUrl(settings.logoUrl)
    : null;

  // Always split strictly into ONE A4 page per class
  const classGroups: Array<{ label: string; rawClass: string; list: StudentRecord[] }> = [];
  if (className === 'Semua Kelas') {
    const map = new Map<string, StudentRecord[]>();
    students.forEach((s) => {
      const key = (s.className || 'Tanpa Kelas').trim();
      const bucket = map.get(key) ?? [];
      bucket.push(s);
      map.set(key, bucket);
    });
    const sortedKeys = Array.from(map.keys()).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    if (sortedKeys.length === 0) {
      classGroups.push({ label: 'Semua Kelas', rawClass: 'Semua Kelas', list: [] });
    } else {
      sortedKeys.forEach((k) => {
        const list = (map.get(k) ?? []).sort((a, b) =>
          a.name.localeCompare(b.name, 'id')
        );
        classGroups.push({ label: `Kelas ${k}`, rawClass: k, list });
      });
    }
  } else {
    const sorted = [...students].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    classGroups.push({
      label: `Kelas ${className}`,
      rawClass: className,
      list: sorted,
    });
  }

  const totalPages = classGroups.length;
  const schoolName = sanitizePdfText(settings.schoolName || 'SMP Negeri 2 Ciamis');
  const schoolAddress = sanitizePdfText(
    settings.schoolAddress || 'Ciamis, Jawa Barat'
  );
  const semester = sanitizePdfText(settings.activeSemester || 'Semester Aktif');
  const teacher = sanitizePdfText(settings.teacherName || '-');
  const principalName = sanitizePdfText(
    settings.principalName?.trim() || '_________________________'
  );
  const principalNip = sanitizePdfText(
    settings.principalNip?.trim() || '_____________________'
  );
  const teacherName = sanitizePdfText(
    settings.teacherName?.trim() || '_________________________'
  );
  const teacherNip = sanitizePdfText(
    settings.teacherNip?.trim() || '_____________________'
  );

  for (let p = 0; p < classGroups.length; p++) {
    if (p > 0) doc.addPage();
    const group = classGroups[p];
    const sortedStudents = group.list;
    const rowCount = Math.max(sortedStudents.length, 1);
    const dense = rowCount > 28;
    const ultraDense = rowCount > 36;

    const classSlug = group.rawClass
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 8)
      .toUpperCase();
    const sheetCode = cleanDate
      ? `NLI-${cleanDate.replace(/-/g, '')}-${classSlug}`
      : `NLI-${classSlug}`;

    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(
        JSON.stringify({
          t: 'PJOK_GRADE',
          c: group.rawClass,
          d: cleanDate,
          m: materialTopic.slice(0, 32),
        }),
        {
          margin: 1,
          width: 220,
          color: { dark: '#0f172a', light: '#ffffff' },
        }
      );
    } catch {
      qrDataUrl = null;
    }

    // Outer subtle border frame
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(6.5, 6.5, pageWidth - 13, pageHeight - 13);

    // Top accent bar (indigo/slate)
    const topY = dense ? 8.5 : 10;
    doc.setFillColor(67, 56, 202);
    doc.roundedRect(marginX, topY, contentW, 1.8, 0.7, 0.7, 'F');

    const headerY = topY + (dense ? 2.6 : 3.2);
    const qrSize = ultraDense ? 14.5 : dense ? 16 : 18.5;
    const qrX = pageWidth - marginX - qrSize;
    const logoSize = ultraDense ? 12 : dense ? 13 : 15;

    if (logoDataUrl) {
      try {
        const fmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(logoDataUrl, fmt, marginX, headerY + 0.6, logoSize, logoSize);
      } catch {
        doc.setFillColor(238, 242, 255);
        doc.roundedRect(marginX, headerY + 0.6, logoSize, logoSize, 2, 2, 'F');
      }
    } else {
      doc.setFillColor(238, 242, 255);
      doc.setDrawColor(99, 102, 241);
      doc.setLineWidth(0.35);
      doc.roundedRect(marginX, headerY + 0.6, logoSize, logoSize, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(dense ? 6.4 : 7.2);
      doc.setTextColor(67, 56, 202);
      doc.text('PJOK', marginX + logoSize / 2, headerY + logoSize / 2 + 1.9, {
        align: 'center',
      });
    }

    const textX = marginX + logoSize + 3.6;
    const maxTextW = qrX - textX - 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 9.2 : dense ? 9.8 : 10.8);
    doc.setTextColor(15, 23, 42);
    doc.text(fitSingleLine(doc, schoolName.toUpperCase(), maxTextW), textX, headerY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 8 : dense ? 8.6 : 9.6);
    doc.setTextColor(67, 56, 202);
    doc.text(
      'LEMBAR INPUT NILAI MANUAL SISWA (PJOK)',
      textX,
      headerY + (ultraDense ? 7.8 : dense ? 8.4 : 9.2)
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(ultraDense ? 6.2 : dense ? 6.6 : 7);
    doc.setTextColor(71, 85, 105);
    doc.text(
      fitSingleLine(doc, schoolAddress, maxTextW),
      textX,
      headerY + (ultraDense ? 11.2 : dense ? 12.1 : 13.4)
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 5.9 : dense ? 6.2 : 6.6);
    doc.setTextColor(100, 116, 139);
    const subCodeLine = scheduleLabel
      ? `${sheetCode}  |  ${sanitizePdfText(scheduleLabel)}  |  Hal ${p + 1}/${totalPages}`
      : `Kode: ${sheetCode}  |  1 Halaman / Kelas  |  Hal ${p + 1}/${totalPages}`;
    doc.text(
      fitSingleLine(doc, subCodeLine, maxTextW),
      textX,
      headerY + (ultraDense ? 14.3 : dense ? 15.5 : 17.2)
    );

    // QR Box
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.roundedRect(qrX - 1, headerY - 0.3, qrSize + 2, qrSize + 2, 1.3, 1.3, 'FD');
    if (qrDataUrl) {
      try {
        doc.addImage(qrDataUrl, 'PNG', qrX, headerY + 0.7, qrSize, qrSize);
      } catch {
        // ignore QR draw error
      }
    }

    // Divider
    const dividerY = headerY + Math.max(qrSize + 2.6, ultraDense ? 16.5 : dense ? 18.2 : 21);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    doc.line(marginX, dividerY, pageWidth - marginX, dividerY);

    // Metadata Box
    const metaY = dividerY + 1.6;
    const metaH = ultraDense ? 12.6 : dense ? 13.6 : 15.4;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.26);
    doc.roundedRect(marginX, metaY, contentW, metaH, 1.3, 1.3, 'FD');

    const col1X = marginX + 3;
    const col2X = marginX + contentW * 0.31;
    const col3X = marginX + contentW * 0.68;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 5.8 : dense ? 6.1 : 6.6);
    doc.setTextColor(71, 85, 105);
    doc.text('KELAS', col1X, metaY + (dense ? 3.2 : 3.8));
    doc.text('TANGGAL PENILAIAN', col2X, metaY + (dense ? 3.2 : 3.8));
    doc.text('SEMESTER', col3X, metaY + (dense ? 3.2 : 3.8));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 7.4 : dense ? 7.8 : 8.4);
    doc.setTextColor(15, 23, 42);
    doc.text(fitSingleLine(doc, group.label, contentW * 0.27), col1X, metaY + (dense ? 6.3 : 7.4));

    if (cleanDate) {
      doc.setFontSize(ultraDense ? 6.8 : dense ? 7.2 : 7.7);
      doc.text(
        fitSingleLine(
          doc,
          `${formatIndonesianDateLabel(cleanDate)} (${cleanDate})`,
          contentW * 0.35
        ),
        col2X,
        metaY + (dense ? 6.3 : 7.4)
      );
    } else {
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.24);
      const ly = metaY + (dense ? 6.7 : 7.8);
      doc.line(col2X, ly, col3X - 6, ly);
    }

    doc.setFontSize(ultraDense ? 6.8 : dense ? 7.1 : 7.5);
    doc.text(
      fitSingleLine(doc, semester, contentW * 0.29),
      col3X,
      metaY + (dense ? 6.3 : 7.4)
    );

    const metaMidY = metaY + (ultraDense ? 7.6 : dense ? 8.2 : 9.4);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX + 2, metaMidY, pageWidth - marginX - 2, metaMidY);

    const metaRow2Y = metaY + (ultraDense ? 10.9 : dense ? 11.7 : 13.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 5.9 : dense ? 6.2 : 6.7);
    doc.setTextColor(71, 85, 105);
    doc.text('GURU:', col1X, metaRow2Y);
    const gW = doc.getTextWidth('GURU: ');
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      fitSingleLine(doc, teacher, contentW * 0.27 - gW),
      col1X + gW,
      metaRow2Y
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text('MATERI INTI:', col2X, metaRow2Y);
    const mW = doc.getTextWidth('MATERI INTI: ');
    if (materialTopic.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(
        fitSingleLine(doc, materialTopic, col3X - (col2X + mW) - 4),
        col2X + mW,
        metaRow2Y
      );
    } else {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.line(col2X + mW, metaRow2Y + 0.4, col3X - 4, metaRow2Y + 0.4);
    }

    const thresholdParts: string[] = [];
    if (Number.isFinite(kktp)) thresholdParts.push(`KKTP ${Math.round(kktp!)}`);
    if (Number.isFinite(kkm)) thresholdParts.push(`KKM ${Math.round(kkm!)}`);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(67, 56, 202);
    doc.text(
      thresholdParts.length > 0
        ? `${thresholdParts.join(' | ')} | ${sortedStudents.length} Siswa`
        : `TOTAL: ${sortedStudents.length} Siswa`,
      col3X,
      metaRow2Y
    );

    // Wrapped instructions banner strictly inside the rounded box
    let tableStartY = metaY + metaH + 1.5;
    const padX = 3;
    const tipFontSize = ultraDense ? 5.6 : dense ? 6 : 6.3;
    const tipLineH = ultraDense ? 2.3 : dense ? 2.5 : 2.8;
    const tipText =
      'Tuliskan nilai angka 0-100 secara rapi menggunakan pulpen hitam/biru pada kolom Praktik & Pengetahuan. Kolom Remedial diisi jika nilai di bawah KKTP/KKM, lalu hitung Nilai Akhir sebagai rata-rata.';

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(tipFontSize);
    const tipLines = doc.splitTextToSize(tipText, contentW - padX * 2) as string[];
    const tipH = (ultraDense ? 4.2 : dense ? 4.6 : 5.1) + tipLines.length * tipLineH + 1.2;

    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(199, 210, 254);
    doc.setLineWidth(0.26);
    doc.roundedRect(marginX, tableStartY, contentW, tipH, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 5.9 : dense ? 6.2 : 6.5);
    doc.setTextColor(55, 48, 163);
    doc.text('PETUNJUK INPUT NILAI MANUAL:', marginX + padX, tableStartY + (dense ? 2.9 : 3.3));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(tipFontSize);
    doc.setTextColor(49, 46, 129);
    tipLines.forEach((line, idx) => {
      doc.text(
        line,
        marginX + padX,
        tableStartY + (dense ? 5.4 : 6) + idx * tipLineH
      );
    });

    tableStartY += tipH + 1.5;

    // Strict single-page bottom budget with extra safety gap so autoTable NEVER breaks page
    const sumH = ultraDense ? 7.4 : dense ? 8.2 : 9.2;
    const sigGap = ultraDense ? 2.2 : dense ? 3 : 4;
    const sigBlockH = ultraDense ? 16.5 : dense ? 19.5 : 23;
    const footerReserve = 10;
    const safetyGap = 4.5;
    const bottomReserved = sumH + sigGap + sigBlockH + footerReserve + safetyGap;

    const headH = ultraDense ? 5 : dense ? 5.6 : 6.6;
    const availableBodyH = Math.max(
      40,
      pageHeight - tableStartY - bottomReserved - headH
    );
    const exactRowH = Math.min(6.4, availableBodyH / rowCount);

    // Derive fontSize and vertical padding strictly from exactRowH (1pt = 0.3528mm)
    const maxFontForRow = Math.max(4.6, Math.min(7.5, ((exactRowH - 0.5) / 1.18) / 0.3528));
    const bodyFontSize = Number(
      (exactRowH >= 5.2 ? 7.5 : exactRowH >= 4.4 ? 6.8 : Math.min(6.4, maxFontForRow)).toFixed(2)
    );
    const nisFontSize = Number(Math.max(4.5, bodyFontSize - 0.5).toFixed(2));
    const estTextH = bodyFontSize * 0.3528 * 1.15;
    const padY = Number(
      Math.max(0.15, Math.min(1.1, (exactRowH - estTextH - 0.32) / 2)).toFixed(2)
    );

    const bodyRows =
      sortedStudents.length > 0
        ? sortedStudents.map((stu, idx) => [
            String(idx + 1),
            sanitizePdfText(stu.nis || '-'),
            fitSingleLine(doc, stu.name, 58),
            stu.gender === 'P' ? 'P' : 'L',
            '',
            '',
            '',
            '',
            '',
          ])
        : [['-', '-', 'Belum ada data siswa pada kelas ini', '-', '', '', '', '', '']];

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 8 },
      pageBreak: 'avoid',
      rowPageBreak: 'avoid',
      showHead: 'firstPage',
      head: [
        [
          'No',
          'NISN',
          'Nama Lengkap Siswa',
          'L/P',
          'Praktik',
          'Pengetahuan',
          'Remedial',
          'Nilai Akhir',
          'Ket / Catatan',
        ],
      ],
      body: bodyRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: bodyFontSize,
        cellPadding: { top: padY, right: 1.2, bottom: padY, left: 1.2 },
        minCellHeight: Number(Math.max(2.6, exactRowH - 0.1).toFixed(2)),
        valign: 'middle',
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.22,
        overflow: 'ellipsize',
      },
      headStyles: {
        fillColor: [30, 27, 75],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: ultraDense ? 6.1 : dense ? 6.5 : 7,
        halign: 'center',
        minCellHeight: headH,
        cellPadding: { top: 0.55, right: 0.9, bottom: 0.55, left: 0.9 },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 8.5, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 22, halign: 'center', font: 'courier', fontSize: nisFontSize },
        2: { cellWidth: 61, halign: 'left' },
        3: { cellWidth: 8, halign: 'center', fontSize: nisFontSize },
        4: { cellWidth: 14.5, halign: 'center' },
        5: { cellWidth: 18, halign: 'center' },
        6: { cellWidth: 14.5, halign: 'center' },
        7: { cellWidth: 15.5, halign: 'center' },
        8: {
          cellWidth: contentW - (8.5 + 22 + 61 + 8 + 14.5 + 18 + 14.5 + 15.5),
          halign: 'left',
        },
      },
    });

    // Summary strip anchored cleanly on the exact SAME page below the table
    const autoTableState = doc as unknown as {
      lastAutoTable?: { finalY?: number };
    };
    const maxBlockTop = pageHeight - (sumH + sigGap + sigBlockH + footerReserve);
    const tableEndY = autoTableState.lastAutoTable?.finalY ?? maxBlockTop - 2;
    const blockY = Math.min(maxBlockTop, tableEndY + 2.2);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.26);
    doc.roundedRect(marginX, blockY, contentW, sumH, 1.2, 1.2, 'FD');

    const segW = contentW / 5;
    const summaryItems: Array<{ label: string; color: [number, number, number] }> = [
      { label: 'RATA-RATA', color: [55, 48, 163] },
      { label: 'TERTINGGI', color: [4, 120, 87] },
      { label: 'TERENDAH', color: [190, 18, 60] },
      { label: 'TUNTAS KKTP', color: [29, 78, 216] },
      { label: 'TOTAL SISWA', color: [15, 23, 42] },
    ];
    summaryItems.forEach((item, idx) => {
      const sx = marginX + segW * idx;
      if (idx > 0) {
        doc.setDrawColor(203, 213, 225);
        doc.line(sx, blockY + 1.2, sx, blockY + sumH - 1.2);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(ultraDense ? 5.5 : dense ? 5.9 : 6.4);
      doc.setTextColor(item.color[0], item.color[1], item.color[2]);
      doc.text(item.label, sx + segW / 2, blockY + (ultraDense ? 2.6 : dense ? 3 : 3.4), {
        align: 'center',
      });
      doc.setFont('helvetica', idx === 4 ? 'bold' : 'normal');
      doc.setFontSize(ultraDense ? 6.8 : dense ? 7.2 : 7.8);
      doc.setTextColor(idx === 4 ? 15 : 71, idx === 4 ? 23 : 85, idx === 4 ? 42 : 105);
      doc.text(
        idx === 4 ? String(sortedStudents.length) : '________',
        sx + segW / 2,
        blockY + (ultraDense ? 6.1 : dense ? 6.8 : 7.6),
        { align: 'center' }
      );
    });

    // Signature block synced with global Principal & Teacher settings
    const sigY = blockY + sumH + sigGap;
    const leftCenterX = marginX + contentW * 0.25;
    const rightCenterX = marginX + contentW * 0.75;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(ultraDense ? 6.5 : dense ? 7 : 7.4);
    doc.setTextColor(51, 65, 85);
    doc.text('Mengetahui,', leftCenterX, sigY, { align: 'center' });
    doc.text(
      cleanDate
        ? `Tanggal: ${sanitizePdfText(formatIndonesianDateLabel(cleanDate))}`
        : 'Tanggal: _____________________',
      rightCenterX,
      sigY,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'bold');
    doc.text('Kepala Sekolah,', leftCenterX, sigY + 3.1, { align: 'center' });
    doc.text('Guru Mata Pelajaran PJOK,', rightCenterX, sigY + 3.1, {
      align: 'center',
    });

    const nameY = sigY + (ultraDense ? 11.4 : dense ? 13.8 : 16.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(ultraDense ? 6.8 : dense ? 7.2 : 7.7);
    doc.setTextColor(15, 23, 42);
    doc.text(principalName, leftCenterX, nameY, { align: 'center' });
    doc.text(teacherName, rightCenterX, nameY, { align: 'center' });

    const pLineHalf = Math.min(34, Math.max(20, doc.getTextWidth(principalName) / 2 + 2));
    const tLineHalf = Math.min(34, Math.max(20, doc.getTextWidth(teacherName) / 2 + 2));
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.26);
    doc.line(leftCenterX - pLineHalf, nameY + 0.8, leftCenterX + pLineHalf, nameY + 0.8);
    doc.line(rightCenterX - tLineHalf, nameY + 0.8, rightCenterX + tLineHalf, nameY + 0.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(ultraDense ? 6.1 : dense ? 6.5 : 6.9);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIP. ${principalNip}`, leftCenterX, nameY + 3.5, { align: 'center' });
    doc.text(`NIP. ${teacherNip}`, rightCenterX, nameY + 3.5, { align: 'center' });

    // Footer bar
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Portal PJOK ${schoolName} | Lembar Input Nilai Manual 1 Halaman/Kelas`,
      marginX,
      pageHeight - 8
    );
    doc.text(
      `${group.label}  |  Halaman ${p + 1}/${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const datePart = cleanDate || 'Tgl_Kosong';
  const fileName = `Input_Nilai_Manual_${safeClassFile}_${datePart}.pdf`;
  doc.save(fileName);
  return fileName;
}
