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

function drawScanCornerMarkers(doc: jsPDF, pageWidth: number, pageHeight: number) {
  const size = 3.8;
  const offset = 4.6;
  doc.setFillColor(15, 23, 42);
  doc.rect(offset, offset, size, size, 'F');
  doc.rect(pageWidth - offset - size, offset, size, size, 'F');
  doc.rect(offset, pageHeight - offset - size, size, size, 'F');
  doc.rect(
    pageWidth - offset - size,
    pageHeight - offset - size,
    size,
    size,
    'F'
  );
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  const frameInset = offset + size + 1.1;
  doc.rect(
    frameInset,
    frameInset,
    pageWidth - frameInset * 2,
    pageHeight - frameInset * 2
  );
}

function drawAttendanceHeader(params: {
  doc: jsPDF;
  pageWidth: number;
  marginX: number;
  settings: SchoolSettings;
  logoDataUrl: string | null;
  qrDataUrl: string | null;
  classNameLabel: string;
  date: string;
  materialTopic: string;
  scheduleLabel: string;
  studentCount: number;
  sheetCode: string;
  pageNumber: number;
  totalPages: number;
  dense: boolean;
}): number {
  const {
    doc,
    pageWidth,
    marginX,
    settings,
    logoDataUrl,
    qrDataUrl,
    classNameLabel,
    date,
    materialTopic,
    scheduleLabel,
    studentCount,
    sheetCode,
    pageNumber,
    totalPages,
    dense,
  } = params;

  const contentW = pageWidth - marginX * 2;
  const topY = dense ? 9.5 : 11;

  // Accent top strip
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(marginX, topY, contentW, 1.9, 0.7, 0.7, 'F');

  const headerY = topY + (dense ? 3 : 3.6);
  const qrSize = dense ? 17.5 : 20.5;
  const qrX = pageWidth - marginX - qrSize;
  const logoSize = dense ? 13.5 : 15.5;

  // School logo
  if (logoDataUrl) {
    try {
      const fmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, fmt, marginX, headerY + 0.8, logoSize, logoSize);
    } catch {
      doc.setFillColor(236, 253, 245);
      doc.roundedRect(marginX, headerY + 0.8, logoSize, logoSize, 2, 2, 'F');
    }
  } else {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, headerY + 0.8, logoSize, logoSize, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(dense ? 6.8 : 7.4);
    doc.setTextColor(4, 120, 87);
    doc.text('PJOK', marginX + logoSize / 2, headerY + logoSize / 2 + 2.1, {
      align: 'center',
    });
  }

  // Center letterhead text
  const textX = marginX + logoSize + 3.8;
  const maxTextW = qrX - textX - 4;
  const schoolName = sanitizePdfText(settings.schoolName || 'SMP Negeri 2 Ciamis');
  const schoolAddress = sanitizePdfText(
    settings.schoolAddress || 'Ciamis, Jawa Barat'
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 9.8 : 11);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, schoolName.toUpperCase(), maxTextW), textX, headerY + 4.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 8.8 : 10);
  doc.setTextColor(4, 120, 87);
  doc.text(
    'DAFTAR HADIR MANUAL SISWA (PJOK)',
    textX,
    headerY + (dense ? 9 : 9.8)
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(dense ? 6.8 : 7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitSingleLine(doc, schoolAddress, maxTextW),
    textX,
    headerY + (dense ? 13 : 14.3)
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 6.2 : 6.7);
  doc.setTextColor(100, 116, 139);
  const subCodeLine = scheduleLabel
    ? `${sheetCode}  |  ${sanitizePdfText(scheduleLabel)}  |  Hal ${pageNumber}/${totalPages}`
    : `Kode: ${sheetCode}  |  1 Lembar / Kelas  |  Hal ${pageNumber}/${totalPages}`;
  doc.text(fitSingleLine(doc, subCodeLine, maxTextW), textX, headerY + (dense ? 16.8 : 18.4));

  // QR Box top-right
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.32);
  doc.roundedRect(qrX - 1.2, headerY - 0.3, qrSize + 2.4, qrSize + 2.4, 1.4, 1.4, 'FD');
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', qrX, headerY + 0.9, qrSize, qrSize);
    } catch {
      // ignore QR draw error
    }
  }

  // Divider line
  const dividerY = headerY + Math.max(qrSize + 3.4, dense ? 20.5 : 23.5);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.55);
  doc.line(marginX, dividerY, pageWidth - marginX, dividerY);

  // Metadata Box
  const metaY = dividerY + 2;
  const metaH = dense ? 14 : 16;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.roundedRect(marginX, metaY, contentW, metaH, 1.4, 1.4, 'FD');

  const cleanDate = date.trim();
  const formattedDate = cleanDate
    ? sanitizePdfText(formatIndonesianDateLabel(cleanDate))
    : '';
  const semester = sanitizePdfText(settings.activeSemester || 'Semester Aktif');
  const teacher = sanitizePdfText(settings.teacherName || '-');

  const col1X = marginX + 3.2;
  const col2X = marginX + contentW * 0.32;
  const col3X = marginX + contentW * 0.69;

  // Row 1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 6.2 : 6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('KELAS', col1X, metaY + (dense ? 3.5 : 4));
  doc.text('TANGGAL', col2X, metaY + (dense ? 3.5 : 4));
  doc.text('SEMESTER', col3X, metaY + (dense ? 3.5 : 4));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 8 : 8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, classNameLabel, contentW * 0.28), col1X, metaY + (dense ? 6.9 : 7.8));

  if (cleanDate) {
    doc.setFontSize(dense ? 7.4 : 7.9);
    doc.text(
      fitSingleLine(doc, `${formattedDate} (${cleanDate})`, contentW * 0.35),
      col2X,
      metaY + (dense ? 6.9 : 7.8)
    );
  } else {
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.25);
    const lineY = metaY + (dense ? 7.3 : 8.2);
    doc.line(col2X, lineY, col3X - 6, lineY);
  }

  doc.setFontSize(dense ? 7.2 : 7.6);
  doc.text(
    fitSingleLine(doc, semester, contentW * 0.28),
    col3X,
    metaY + (dense ? 6.9 : 7.8)
  );

  // Subtle horizontal divider inside metadata box
  const metaMidY = metaY + (dense ? 8.5 : 9.8);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.22);
  doc.line(marginX + 2.2, metaMidY, pageWidth - marginX - 2.2, metaMidY);

  // Row 2
  const metaRow2Y = metaY + (dense ? 12.1 : 13.7);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 6.4 : 6.9);
  doc.setTextColor(71, 85, 105);
  doc.text('GURU PJOK:', col1X, metaRow2Y);
  const teacherLabelW = doc.getTextWidth('GURU PJOK: ');
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitSingleLine(doc, teacher, contentW * 0.28 - teacherLabelW),
    col1X + teacherLabelW,
    metaRow2Y
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('MATERI:', col2X, metaRow2Y);
  const materiLabelW = doc.getTextWidth('MATERI: ');
  if (materialTopic.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      fitSingleLine(doc, materialTopic, col3X - (col2X + materiLabelW) - 4),
      col2X + materiLabelW,
      metaRow2Y
    );
  } else {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.22);
    doc.line(col2X + materiLabelW, metaRow2Y + 0.4, col3X - 4, metaRow2Y + 0.4);
  }

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('TOTAL SISWA:', col3X, metaRow2Y);
  const totalLabelW = doc.getTextWidth('TOTAL SISWA: ');
  doc.setTextColor(4, 120, 87);
  doc.text(`${studentCount} Siswa`, col3X + totalLabelW, metaRow2Y);

  // Instructions banner — text properly wrapped strictly inside the rounded box!
  let nextY = metaY + metaH + 1.8;
  const padX = 3.2;
  const tipFontSize = dense ? 6.2 : 6.5;
  const tipLineH = dense ? 2.65 : 2.9;
  const instructionText =
    'Beri tanda centang (v), silang (X), atau arsiran penuh pada SATU kotak [H] Hadir, [I/D] Izin/Dispen, [S] Sakit, atau [A] Alpa dengan pulpen hitam/biru. Pastikan 4 kotak hitam di sudut kertas ikut terlihat saat difoto/scan.';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(tipFontSize);
  const wrappedTipLines = doc.splitTextToSize(
    instructionText,
    contentW - padX * 2
  ) as string[];

  const tipH = (dense ? 5 : 5.4) + wrappedTipLines.length * tipLineH + 1.6;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.28);
  doc.roundedRect(marginX, nextY, contentW, tipH, 1.3, 1.3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(dense ? 6.4 : 6.7);
  doc.setTextColor(6, 95, 70);
  doc.text('PETUNJUK ISI & SCAN:', marginX + padX, nextY + (dense ? 3.2 : 3.5));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(tipFontSize);
  doc.setTextColor(6, 78, 59);
  wrappedTipLines.forEach((line, idx) => {
    doc.text(
      line,
      marginX + padX,
      nextY + (dense ? 6.1 : 6.5) + idx * tipLineH
    );
  });

  nextY += tipH + 1.8;
  return nextY;
}

export interface ExportManualAttendancePdfParams {
  settings: SchoolSettings;
  className: string;
  /** Leave empty ('') or undefined to print a blank write-in date line. */
  date?: string;
  students: StudentRecord[];
  /** Optional schedule label (e.g. "Senin · Jam ke-1–2 (07:00–08:20)"). */
  scheduleLabel?: string;
  /** Optional topic pre-filled into MATERI row. */
  materialTopic?: string;
}

export async function exportManualAttendanceSheetPdf(
  params: ExportManualAttendancePdfParams
): Promise<string> {
  const {
    settings,
    className,
    date = '',
    students,
    scheduleLabel = '',
    materialTopic = '',
  } = params;
  const cleanDate = date.trim();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 11.5;
  const contentW = pageWidth - marginX * 2;
  const safeClassFile = className.replace(/[^a-zA-Z0-9_-]/g, '_');

  const logoDataUrl = settings.logoUrl
    ? await loadImageAsDataUrl(settings.logoUrl)
    : null;

  // Group into strictly ONE page per class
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

  for (let p = 0; p < classGroups.length; p++) {
    if (p > 0) doc.addPage();
    const group = classGroups[p];
    const rowCount = Math.max(group.list.length, 1);
    const dense = rowCount > 30;
    const ultraDense = rowCount > 38;

    const classSlug = group.rawClass.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
    const shortHash = cleanDate
      ? `${cleanDate.replace(/-/g, '')}-${classSlug}`
      : classSlug;
    const sheetCode = `ATT-${shortHash}`;

    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(
        JSON.stringify({ t: 'PJOK_ATT', c: group.rawClass, d: cleanDate }),
        {
          margin: 1,
          width: 240,
          color: { dark: '#0f172a', light: '#ffffff' },
        }
      );
    } catch {
      qrDataUrl = null;
    }

    drawScanCornerMarkers(doc, pageWidth, pageHeight);

    const tableStartY = drawAttendanceHeader({
      doc,
      pageWidth,
      marginX,
      settings,
      logoDataUrl,
      qrDataUrl,
      classNameLabel: group.label,
      date: cleanDate,
      materialTopic,
      scheduleLabel,
      studentCount: group.list.length,
      sheetCode,
      pageNumber: p + 1,
      totalPages,
      dense,
    });

    const sumH = dense ? 8.2 : 9.4;
    const sigGap = dense ? 3.2 : 4.4;
    const sigBlockH = ultraDense ? 19 : dense ? 21.5 : 25;
    const footerReserve = dense ? 10.5 : 12;
    const bottomReserved = sumH + sigGap + sigBlockH + footerReserve + 3;

    const headH = ultraDense ? 5.2 : dense ? 5.8 : 6.6;
    const availableBodyH = Math.max(
      40,
      pageHeight - tableStartY - bottomReserved - headH
    );
    const rawRowH = availableBodyH / rowCount;
    const targetRowH = Math.min(6.4, Math.max(3.15, rawRowH));

    const bodyFontSize =
      targetRowH >= 5.2 ? 7.6 : targetRowH >= 4.4 ? 6.9 : targetRowH >= 3.8 ? 6.2 : 5.6;
    const nisFontSize =
      targetRowH >= 5.2 ? 6.9 : targetRowH >= 4.4 ? 6.3 : 5.6;
    const padY = Math.max(0.25, Math.min(1.2, (targetRowH - bodyFontSize * 0.36) * 0.25));
    const boxSize = Math.min(4.2, Math.max(2.35, targetRowH - 1.15));

    const bodyRows =
      group.list.length > 0
        ? group.list.map((stu, idx) => [
            String(idx + 1),
            sanitizePdfText(stu.nis || '-'),
            fitSingleLine(doc, stu.name, 63),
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
      margin: {
        left: marginX,
        right: marginX,
        bottom: bottomReserved,
      },
      pageBreak: 'avoid',
      rowPageBreak: 'avoid',
      head: [
        [
          'No',
          'NISN',
          'Nama Lengkap Siswa',
          'L/P',
          'H',
          'I/D',
          'S',
          'A',
          'Catatan',
        ],
      ],
      body: bodyRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: bodyFontSize,
        cellPadding: { top: padY, right: 1.4, bottom: padY, left: 1.4 },
        minCellHeight: targetRowH,
        valign: 'middle',
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.22,
        overflow: 'ellipsize',
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: dense ? 6.9 : 7.4,
        halign: 'center',
        minCellHeight: headH,
        cellPadding: { top: 0.8, right: 1.2, bottom: 0.8, left: 1.2 },
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 8.5, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 22.5, halign: 'center', font: 'courier', fontSize: nisFontSize },
        2: { cellWidth: 67, halign: 'left' },
        3: { cellWidth: 8.5, halign: 'center', fontSize: nisFontSize },
        4: { cellWidth: 11.2, halign: 'center' },
        5: { cellWidth: 11.2, halign: 'center' },
        6: { cellWidth: 11.2, halign: 'center' },
        7: { cellWidth: 11.2, halign: 'center' },
        8: {
          cellWidth: contentW - (8.5 + 22.5 + 67 + 8.5 + 11.2 * 4),
          halign: 'left',
        },
      },
      didDrawCell: (data) => {
        if (
          data.section === 'body' &&
          data.column.index >= 4 &&
          data.column.index <= 7 &&
          group.list.length > 0
        ) {
          const bx = data.cell.x + (data.cell.width - boxSize) / 2;
          const by = data.cell.y + (data.cell.height - boxSize) / 2;
          const colColors: Record<number, [number, number, number]> = {
            4: [5, 150, 105],
            5: [37, 99, 235],
            6: [217, 119, 6],
            7: [225, 29, 72],
          };
          const colLabels: Record<number, string> = {
            4: 'H',
            5: 'I',
            6: 'S',
            7: 'A',
          };
          const stroke = colColors[data.column.index] ?? [71, 85, 105];
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(stroke[0], stroke[1], stroke[2]);
          doc.setLineWidth(0.32);
          doc.roundedRect(bx, by, boxSize, boxSize, 0.55, 0.55, 'FD');

          const wmSize = Math.max(3.8, Math.min(5.2, boxSize * 1.15));
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(wmSize);
          doc.setTextColor(218, 224, 234);
          doc.text(
            colLabels[data.column.index],
            bx + boxSize / 2,
            by + boxSize / 2 + wmSize * 0.19,
            { align: 'center' }
          );
        }
      },
    });

    const autoTableState = doc as unknown as {
      lastAutoTable?: { finalY?: number };
    };
    const maxBlockTop = pageHeight - bottomReserved + 1.8;
    const tableEndY = autoTableState.lastAutoTable?.finalY ?? maxBlockTop - 2.2;
    const blockY = Math.min(maxBlockTop, tableEndY + 2.4);

    // Summary write-in strip
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.28);
    doc.roundedRect(marginX, blockY, contentW, sumH, 1.3, 1.3, 'FD');

    const segW = contentW / 5;
    const summaryItems: Array<{ label: string; color: [number, number, number] }> = [
      { label: 'HADIR (H)', color: [4, 120, 87] },
      { label: 'IZIN/DISP (I/D)', color: [29, 78, 216] },
      { label: 'SAKIT (S)', color: [180, 83, 9] },
      { label: 'ALPA (A)', color: [190, 18, 60] },
      { label: 'TOTAL SISWA', color: [15, 23, 42] },
    ];
    summaryItems.forEach((item, idx) => {
      const sx = marginX + segW * idx;
      if (idx > 0) {
        doc.setDrawColor(203, 213, 225);
        doc.line(sx, blockY + 1.4, sx, blockY + sumH - 1.4);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(dense ? 5.9 : 6.4);
      doc.setTextColor(item.color[0], item.color[1], item.color[2]);
      doc.text(item.label, sx + segW / 2, blockY + (dense ? 3 : 3.5), {
        align: 'center',
      });
      doc.setFont('helvetica', idx === 4 ? 'bold' : 'normal');
      doc.setFontSize(dense ? 7.2 : 7.8);
      doc.setTextColor(idx === 4 ? 15 : 71, idx === 4 ? 23 : 85, idx === 4 ? 42 : 105);
      doc.text(
        idx === 4 ? String(group.list.length) : '________',
        sx + segW / 2,
        blockY + (dense ? 6.8 : 7.7),
        { align: 'center' }
      );
    });

    // Signature block synced with global Principal & Teacher settings
    const sigY = blockY + sumH + sigGap;
    const leftCenterX = marginX + contentW * 0.25;
    const rightCenterX = marginX + contentW * 0.75;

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

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(dense ? 7 : 7.5);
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
    doc.text('Kepala Sekolah,', leftCenterX, sigY + 3.4, { align: 'center' });
    doc.text('Guru Mata Pelajaran PJOK,', rightCenterX, sigY + 3.4, {
      align: 'center',
    });

    const nameY = sigY + (ultraDense ? 13.5 : dense ? 15.2 : 17.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(dense ? 7.3 : 7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(principalName, leftCenterX, nameY, { align: 'center' });
    doc.text(teacherName, rightCenterX, nameY, { align: 'center' });

    const pLineHalf = Math.min(34, Math.max(20, doc.getTextWidth(principalName) / 2 + 2));
    const tLineHalf = Math.min(34, Math.max(20, doc.getTextWidth(teacherName) / 2 + 2));
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.28);
    doc.line(leftCenterX - pLineHalf, nameY + 0.9, leftCenterX + pLineHalf, nameY + 0.9);
    doc.line(rightCenterX - tLineHalf, nameY + 0.9, rightCenterX + tLineHalf, nameY + 0.9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(dense ? 6.6 : 7);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIP. ${principalNip}`, leftCenterX, nameY + 3.8, { align: 'center' });
    doc.text(`NIP. ${teacherNip}`, rightCenterX, nameY + 3.8, { align: 'center' });

    // Footer bar on page
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Portal PJOK ${sanitizePdfText(settings.schoolName || 'SMP Negeri 2 Ciamis')} | Lembar Absen Manual 1 Halaman/Kelas`,
      marginX,
      pageHeight - 8.5
    );
    doc.text(
      `${group.label}  |  Halaman ${p + 1}/${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  const datePart = cleanDate || 'Tgl_Kosong';
  const fileName = `Absen_Manual_${safeClassFile}_${datePart}.pdf`;
  doc.save(fileName);
  return fileName;
}
