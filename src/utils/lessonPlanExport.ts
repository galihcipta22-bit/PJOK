import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LessonPlanRecord, SchoolSettings } from '../types.ts';
import {
  drawTeacherDigitalSignatureCard,
  generateTeacherDigitalSignatureQrDataUrl,
} from './pdfDigitalSignature.ts';
import { TEACHING_RESOURCE_GRADE_LABELS } from './teachingResources.ts';

function slugifyFileName(title: string): string {
  const cleaned = String(title || 'RPP_PJOK')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'RPP_PJOK';
}

function sanitizePdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/\*\*/g, '')
    .replace(/\r/g, '');
}

function formatCurrentIndonesianDate(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function splitCleanLines(text: string): string[] {
  const raw = String(text ?? '').split(/\r?\n/);
  const lines = raw.map((l) => l.trimEnd());
  // trim leading/trailing blank lines
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  return lines;
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export a LessonPlanRecord (RPP / Modul Ajar) to an official A4 PDF.
 */
export async function exportLessonPlanToPdf(
  plan: LessonPlanRecord,
  settings: SchoolSettings
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;
  let cursorY = 14;

  const schoolName = sanitizePdfText(plan.schoolName || settings.schoolName || 'SMP Negeri 2 Ciamis');
  const schoolAddress = sanitizePdfText(settings.schoolAddress || 'Ciamis, Jawa Barat');
  const teacherName = sanitizePdfText(plan.teacherName || settings.teacherName || '-');
  const teacherNip = sanitizePdfText(plan.teacherNip || settings.teacherNip || '-');
  const gradeLabel = TEACHING_RESOURCE_GRADE_LABELS[plan.gradeLevel] || `Kelas ${plan.gradeLevel}`;

  const addHeaderOnPage = (firstPage: boolean) => {
    if (firstPage) {
      // School letterhead bar
      doc.setFillColor(15, 23, 42);
      doc.rect(marginX, cursorY, usableW, 1.4, 'F');
      doc.setFillColor(5, 150, 105);
      doc.rect(marginX, cursorY + 1.4, usableW, 0.8, 'F');
      cursorY += 6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(5, 150, 105);
      doc.text('DOKUMEN PERANGKAT AJAR | ' + sanitizePdfText(plan.curriculum).toUpperCase(), pageWidth / 2, cursorY, {
        align: 'center',
      });
      cursorY += 5.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text('RENCANA PELAKSANAAN PEMBELAJARAN (RPP) / MODUL AJAR', pageWidth / 2, cursorY, {
        align: 'center',
      });
      cursorY += 5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 59);
      doc.text(schoolName.toUpperCase(), pageWidth / 2, cursorY, { align: 'center' });
      cursorY += 4.2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(schoolAddress, pageWidth / 2, cursorY, { align: 'center' });
      cursorY += 4;

      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.6);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      doc.setLineWidth(0.2);
      doc.line(marginX, cursorY + 0.9, pageWidth - marginX, cursorY + 0.9);
      cursorY += 5;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(schoolName, marginX, 11);
      doc.text(sanitizePdfText(plan.title).slice(0, 56), pageWidth - marginX, 11, {
        align: 'right',
      });
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.line(marginX, 13, pageWidth - marginX, 13);
      cursorY = 18;
    }
  };

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - 18) {
      doc.addPage();
      addHeaderOnPage(false);
    }
  };

  addHeaderOnPage(true);

  // Title highlight box — set exact font & size BEFORE splitTextToSize so wrapping matches rendered width
  const titleFontSize = 9.6;
  const titlePadX = 5;
  const titlePadY = 3.8;
  const titleLineH = 4.9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleFontSize);
  const titleLines = doc.splitTextToSize(
    sanitizePdfText(plan.title),
    usableW - titlePadX * 2
  ) as string[];
  const textBlockH = titleLines.length * titleLineH;
  const boxH = Math.max(11, textBlockH + titlePadY * 2 - 0.8);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, usableW, boxH, 1.5, 1.5, 'FD');
  doc.setTextColor(6, 95, 70);
  // Vertically center wrapped lines inside the rounded box (baseline offset ~3.1mm for 9.6pt)
  const firstLineY = cursorY + (boxH - textBlockH) / 2 + 3.4;
  titleLines.forEach((line, idx) => {
    doc.text(line, pageWidth / 2, firstLineY + idx * titleLineH, {
      align: 'center',
    });
  });
  cursorY += boxH + 4.5;

  // Identity Table
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    columnStyles: {
      0: { fillColor: [248, 250, 252], fontStyle: 'bold', cellWidth: 36 },
      1: { cellWidth: 55 },
      2: { fillColor: [248, 250, 252], fontStyle: 'bold', cellWidth: 36 },
      3: { cellWidth: usableW - 127 },
    },
    body: [
      ['Satuan Pendidikan', schoolName, 'Mata Pelajaran', 'PJOK'],
      ['Guru Penyusun', teacherName, 'Kelas / Fase', `${gradeLabel} (Fase D)`],
      ['NIP', teacherNip, 'Semester / Tahun', sanitizePdfText(plan.academicYear || '-')],
      ['Materi Inti', sanitizePdfText(plan.materialName), 'Alokasi Waktu', sanitizePdfText(plan.duration)],
      [
        'Model Belajar',
        sanitizePdfText(plan.learningModel),
        'KKTP Materi',
        typeof plan.kktp === 'number' ? `${plan.kktp} (Minimal Ketuntasan)` : 'Mengikuti KKM',
      ],
      [
        'Jumlah Pertemuan',
        sanitizePdfText(plan.meetingCount),
        'Metode Penyusunan',
        plan.source === 'ai' ? 'Bantuan AI (Ditinjau Guru)' : 'Disusun Manual',
      ],
    ],
  });

  cursorY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 30) + 5;

  const drawSection = (label: string, content: string) => {
    const cleanLines = splitCleanLines(content);
    if (cleanLines.length === 0) return;

    const headerBarH = 6.6;
    ensureSpace(headerBarH + 14);
    doc.setFillColor(15, 23, 42);
    doc.rect(marginX, cursorY, usableW, headerBarH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(label).toUpperCase(), marginX + 3, cursorY + 4.4);
    // Leave generous visual space below the dark header bar before the first line baseline
    cursorY += headerBarH + 5.6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);

    for (let idx = 0; idx < cleanLines.length; idx++) {
      const trimmed = cleanLines[idx].trim();
      if (!trimmed) {
        cursorY += 2.6;
        continue;
      }
      const isBullet = /^[-*]\s+/.test(trimmed);
      const isNumbered = /^\d+[.)]\s+/.test(trimmed);
      const formatted = sanitizePdfText(
        isBullet ? `- ${trimmed.replace(/^[-*]\s+/, '')}` : trimmed
      );
      const indent = isBullet || isNumbered ? 3 : 0;
      const wrapped = doc.splitTextToSize(formatted, usableW - indent - 2) as string[];
      wrapped.forEach((line) => {
        ensureSpace(5.2);
        doc.text(line, marginX + 1 + indent, cursorY);
        cursorY += 4.6;
      });
      if (idx < cleanLines.length - 1 && cleanLines[idx + 1].trim()) {
        cursorY += 1.2;
      }
    }
    cursorY += 5.2;
  };

  drawSection('A. Profil Pelajar Pancasila', plan.profilPelajarPancasila);
  drawSection('B. Sarana, Prasarana & Media Pembelajaran', plan.facilities);
  drawSection('C. Tujuan Pembelajaran & Capaian', plan.learningObjectives);
  drawSection('D. Pemahaman Bermakna & Pertanyaan Pemantik', plan.meaningfulUnderstanding);
  drawSection('E. Kegiatan Pembelajaran — Pendahuluan', plan.openingActivity);
  drawSection('F. Kegiatan Pembelajaran — Kegiatan Inti', plan.coreActivity);
  drawSection('G. Kegiatan Pembelajaran — Penutup & Refleksi', plan.closingActivity);
  drawSection('H. Asesmen & Rubrik Penilaian', plan.assessment);
  drawSection('I. Pengayaan & Remedial', plan.enrichmentRemedial);
  drawSection('J. Sumber Belajar & Referensi', plan.references);

  // Signature block (Left: Kepala Sekolah, Right: Tanda Tangan Digital Guru PJOK)
  ensureSpace(42);
  cursorY += 4;
  const sigTopY = cursorY;
  const sigLeftX = marginX + 4;
  const digBoxW = 86;
  const digBoxH = 24.5;
  const digBoxX = pageWidth - marginX - digBoxW;
  const todayStr = formatCurrentIndonesianDate();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', sigLeftX, sigTopY);
  doc.text('Kepala Sekolah', sigLeftX, sigTopY + 4.5);

  const principalNameText = sanitizePdfText(
    (plan.principalName || '').trim() || (settings.principalName || '').trim()
  );
  const principalNipText = sanitizePdfText(
    (plan.principalNip || '').trim() || (settings.principalNip || '').trim()
  );

  const principalCardBottomY = sigTopY + 6.4 + digBoxH;
  doc.setFont('helvetica', 'bold');
  const pDisp = principalNameText || '( ........................................ )';
  doc.text(pDisp, sigLeftX, principalCardBottomY - 5.2);
  const pLineW = Math.min(72, Math.max(40, doc.getTextWidth(pDisp) + 2));
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.25);
  doc.line(sigLeftX, principalCardBottomY - 4.1, sigLeftX + pLineW, principalCardBottomY - 4.1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `NIP. ${principalNipText || '..................................'}`,
    sigLeftX,
    principalCardBottomY - 0.6
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ciamis, ${todayStr}`, digBoxX + digBoxW, sigTopY, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text('Guru Mata Pelajaran PJOK', digBoxX + digBoxW, sigTopY + 4.1, { align: 'right' });

  const teacherQrDataUrl = await generateTeacherDigitalSignatureQrDataUrl({
    documentTitle: `RPP / Modul Ajar: ${plan.title}`,
    schoolName,
    teacherName,
    teacherNip,
    extraLines: [`Kelas/Fase: ${gradeLabel} (Fase D)`],
  });

  drawTeacherDigitalSignatureCard({
    doc,
    x: digBoxX,
    y: sigTopY + 6.4,
    width: digBoxW,
    height: digBoxH,
    teacherName,
    teacherNip,
    schoolName,
    qrDataUrl: teacherQrDataUrl,
  });

  cursorY = sigTopY + 32;

  // Page footers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Portal PJOK ${schoolName} | RPP / Modul Ajar`,
      marginX,
      pageHeight - 7.8
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7.8, {
      align: 'right',
    });
  }

  doc.save(`RPP_PJOK_${slugifyFileName(plan.title)}.pdf`);
}

function docxSectionHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 80 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
    children: [
      new TextRun({
        text: `  ${title.toUpperCase()}`,
        bold: true,
        color: 'FFFFFF',
        size: 20, // 10pt
        font: 'Calibri',
      }),
    ],
  });
}

function docxContentParagraphs(text: string): Paragraph[] {
  const lines = splitCleanLines(text);
  if (lines.length === 0) return [];
  return lines.map((rawLine) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      return new Paragraph({ spacing: { after: 60 } });
    }
    const clean = trimmed.replace(/\*\*/g, '');
    const isBullet = /^[-*•]\s+/.test(clean);
    const display = isBullet ? `•  ${clean.replace(/^[-*•]\s+/, '')}` : clean;
    return new Paragraph({
      spacing: { after: 65, line: 276 },
      indent: isBullet ? { left: 320 } : undefined,
      children: [
        new TextRun({
          text: display,
          size: 21, // 10.5pt
          color: '1E293B',
          font: 'Calibri',
        }),
      ],
    });
  });
}

function docxMetaCell(label: string, value: string, isLabel: boolean): TableCell {
  return new TableCell({
    shading: isLabel
      ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' }
      : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    width: { size: isLabel ? 22 : 28, type: WidthType.PERCENTAGE },
    children: [
      new Paragraph({
        spacing: { after: 0 },
        children: [
          new TextRun({
            text: isLabel ? label : value || '-',
            bold: isLabel,
            size: 20,
            color: isLabel ? '0F172A' : '1E293B',
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

/**
 * Export a LessonPlanRecord (RPP / Modul Ajar) to a real Microsoft Word (.docx) file.
 */
export async function exportLessonPlanToDocx(
  plan: LessonPlanRecord,
  settings: SchoolSettings
): Promise<void> {
  const schoolName = plan.schoolName || settings.schoolName || 'SMP Negeri 2 Ciamis';
  const schoolAddress = settings.schoolAddress || 'Ciamis, Jawa Barat';
  const teacherName = plan.teacherName || settings.teacherName || '-';
  const teacherNip = plan.teacherNip || settings.teacherNip || '-';
  const gradeLabel = TEACHING_RESOURCE_GRADE_LABELS[plan.gradeLevel] || `Kelas ${plan.gradeLevel}`;
  const todayStr = formatCurrentIndonesianDate();

  const metaBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };

  const identityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: metaBorder,
      bottom: metaBorder,
      left: metaBorder,
      right: metaBorder,
      insideHorizontal: metaBorder,
      insideVertical: metaBorder,
    },
    rows: [
      new TableRow({
        children: [
          docxMetaCell('Satuan Pendidikan', '', true),
          docxMetaCell('', schoolName, false),
          docxMetaCell('Mata Pelajaran', '', true),
          docxMetaCell('', 'PJOK', false),
        ],
      }),
      new TableRow({
        children: [
          docxMetaCell('Guru Penyusun', '', true),
          docxMetaCell('', teacherName, false),
          docxMetaCell('Kelas / Fase', '', true),
          docxMetaCell('', `${gradeLabel} (Fase D)`, false),
        ],
      }),
      new TableRow({
        children: [
          docxMetaCell('NIP', '', true),
          docxMetaCell('', teacherNip, false),
          docxMetaCell('Semester / Tahun', '', true),
          docxMetaCell('', plan.academicYear || '-', false),
        ],
      }),
      new TableRow({
        children: [
          docxMetaCell('Materi Inti', '', true),
          docxMetaCell('', plan.materialName, false),
          docxMetaCell('Alokasi Waktu', '', true),
          docxMetaCell('', plan.duration, false),
        ],
      }),
      new TableRow({
        children: [
          docxMetaCell('Model Pembelajaran', '', true),
          docxMetaCell('', plan.learningModel, false),
          docxMetaCell('KKTP Materi', '', true),
          docxMetaCell(
            '',
            typeof plan.kktp === 'number'
              ? `${plan.kktp} (Minimal Ketuntasan)`
              : 'Mengikuti KKM',
            false
          ),
        ],
      }),
      new TableRow({
        children: [
          docxMetaCell('Jumlah Pertemuan', '', true),
          docxMetaCell('', plan.meetingCount, false),
          docxMetaCell('Sumber Penyusunan', '', true),
          docxMetaCell(
            '',
            plan.source === 'ai' ? 'Bantuan AI (Ditinjau Guru)' : 'Disusun Manual',
            false
          ),
        ],
      }),
    ],
  });

  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: 'Mengetahui,', size: 20, font: 'Calibri' })],
              }),
              new Paragraph({
                spacing: { after: 760 },
                children: [new TextRun({ text: 'Kepala Sekolah', size: 20, font: 'Calibri' })],
              }),
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text:
                      (plan.principalName || '').trim() ||
                      (settings.principalName || '').trim() ||
                      '( ........................................ )',
                    bold: true,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `NIP. ${
                      (plan.principalNip || '').trim() ||
                      (settings.principalNip || '').trim() ||
                      '..................................'
                    }`,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({ text: `Ciamis, ${todayStr}`, size: 20, font: 'Calibri' }),
                ],
              }),
              new Paragraph({
                spacing: { after: 760 },
                children: [
                  new TextRun({
                    text: 'Guru Mata Pelajaran PJOK',
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: teacherName,
                    bold: true,
                    size: 20,
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `NIP. ${teacherNip}`,
                    size: 19,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const sections: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: `DOKUMEN PERANGKAT AJAR | ${plan.curriculum.toUpperCase()}`,
          bold: true,
          size: 18,
          color: '059669',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 50 },
      children: [
        new TextRun({
          text: 'RENCANA PELAKSANAAN PEMBELAJARAN (RPP) / MODUL AJAR',
          bold: true,
          size: 28,
          color: '0F172A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 30 },
      children: [
        new TextRun({
          text: schoolName.toUpperCase(),
          bold: true,
          size: 22,
          color: '1E293B',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      border: {
        bottom: { style: BorderStyle.DOUBLE, size: 8, color: '0F172A', space: 6 },
      },
      children: [
        new TextRun({
          text: schoolAddress,
          size: 18,
          color: '64748B',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 140, after: 140 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
      children: [
        new TextRun({
          text: `  ${plan.title}`,
          bold: true,
          size: 24,
          color: '065F46',
          font: 'Calibri',
        }),
      ],
    }),
    identityTable,
  ];

  const blocks: Array<[string, string]> = [
    ['A. Profil Pelajar Pancasila', plan.profilPelajarPancasila],
    ['B. Sarana, Prasarana & Media Pembelajaran', plan.facilities],
    ['C. Tujuan Pembelajaran & Capaian', plan.learningObjectives],
    ['D. Pemahaman Bermakna & Pertanyaan Pemantik', plan.meaningfulUnderstanding],
    ['E. Kegiatan Pembelajaran — Pendahuluan', plan.openingActivity],
    ['F. Kegiatan Pembelajaran — Kegiatan Inti', plan.coreActivity],
    ['G. Kegiatan Pembelajaran — Penutup & Refleksi', plan.closingActivity],
    ['H. Asesmen & Rubrik Penilaian', plan.assessment],
    ['I. Pengayaan & Remedial', plan.enrichmentRemedial],
    ['J. Sumber Belajar & Referensi', plan.references],
  ];

  for (const [heading, body] of blocks) {
    if (body.trim()) {
      sections.push(docxSectionHeading(heading));
      sections.push(...docxContentParagraphs(body));
    }
  }

  sections.push(new Paragraph({ spacing: { before: 340 } }));
  sections.push(signatureTable);

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 820,
              bottom: 720,
              left: 820,
            },
          },
        },
        children: sections,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  downloadBlob(blob, `RPP_PJOK_${slugifyFileName(plan.title)}.docx`);
}
