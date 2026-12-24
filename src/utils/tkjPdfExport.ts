import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Gender,
  SchoolSettings,
  TkjCategoryId,
  TkjConfig,
  TkjNormBand,
} from '../types.ts';
import { loadLogoPngDataUrl, sanitizePdfText } from './pdfExport.ts';
import {
  drawTeacherDigitalSignatureCard,
  generateTeacherDigitalSignatureQrDataUrl,
} from './pdfDigitalSignature.ts';
import {
  TKJ_CATEGORY_ORDER,
  formatSecondsToMmSs,
  normalizeTkjConfig,
} from './tkjAssessment.ts';

export interface TkjSelfAssessmentPdfOptions {
  settings?: Partial<SchoolSettings>;
  tkjConfig?: Partial<TkjConfig> | null;
  semester: string;
  studentName?: string;
  className?: string;
  nis?: string;
  gender?: Gender | '';
  testDateLabel?: string;
}

function fitLine(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (!clean || doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 3 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function shortenText(text: string, maxLen: number): string {
  const clean = sanitizePdfText(text).replace(/\s+/g, ' ');
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trim()}...`;
}

function formatBandVal(
  val: number,
  unit: string,
  kind: 'time_mmss' | 'decimal_sec' | 'decimal_level' | 'integer' | 'signed_cm'
): string {
  if (kind === 'time_mmss') {
    return formatSecondsToMmSs(val) || '-';
  }
  if (kind === 'decimal_sec') {
    return `${Number(val.toFixed(1))} dtk`;
  }
  if (kind === 'decimal_level') {
    return `Lv ${Number(val.toFixed(1))}`;
  }
  if (kind === 'signed_cm') {
    const n = Math.round(val * 10) / 10;
    return `${n > 0 ? `+${n}` : n} cm`;
  }
  return `${Math.round(val)} ${unit}`;
}

function buildNormRowCells(
  abbr: string,
  metricLabel: string,
  genderLabel: 'Putra (L)' | 'Putri (P)',
  band: TkjNormBand,
  direction: 'lower_is_better' | 'higher_is_better',
  unit: string,
  kind: 'time_mmss' | 'decimal_sec' | 'decimal_level' | 'integer' | 'signed_cm'
): string[] {
  const fmt = (v: number) => formatBandVal(v, unit, kind);
  const topPrefix = direction === 'lower_is_better' ? '<= ' : '>= ';
  const minPrefix = direction === 'lower_is_better' ? '>= ' : '<= ';
  return [
    abbr,
    metricLabel,
    genderLabel,
    `${topPrefix}${fmt(band.score100)}`,
    fmt(band.score90),
    fmt(band.score80),
    fmt(band.score70),
    fmt(band.score60),
    `${minPrefix}${fmt(band.scoreMin)}`,
  ];
}

function drawCheckbox(doc: jsPDF, x: number, y: number, size = 3.1, checked = false) {
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.35);
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, size, size, 'FD');
  if (checked) {
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(0.55);
    doc.line(x + 0.6, y + size * 0.55, x + size * 0.42, y + size - 0.6);
    doc.line(x + size * 0.42, y + size - 0.6, x + size - 0.5, y + 0.6);
  }
}

function drawWriteInLine(doc: jsPDF, x: number, y: number, width: number) {
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(x, y, x + width, y);
}

function drawPageFooter(
  doc: jsPDF,
  pageNum: number,
  totalPages: number,
  schoolName: string,
  semester: string
) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const marginX = 11;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, ph - 11.5, pw - marginX, ph - 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitLine(
      doc,
      `Portal Akademik PJOK | ${schoolName} | Format Penilaian Mandiri TKJ (${semester})`,
      pw - marginX * 2 - 34
    ),
    marginX,
    ph - 7.2
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text(`Halaman ${pageNum} dari ${totalPages}`, pw - marginX, ph - 7.2, {
    align: 'right',
  });
}

export async function exportTkjSelfAssessmentPdf(
  options: TkjSelfAssessmentPdfOptions
): Promise<void> {
  const cfg = normalizeTkjConfig(options.tkjConfig);
  const schoolName = sanitizePdfText(
    options.settings?.schoolName || 'SMP NEGERI 2 CIAMIS'
  );
  const schoolAddress = sanitizePdfText(
    options.settings?.schoolAddress || 'Sistem Portal Akademik & Monitoring PJOK'
  );
  const teacherName = sanitizePdfText(
    options.settings?.teacherName || 'Guru Mata Pelajaran PJOK'
  );
  const teacherNip = sanitizePdfText(options.settings?.teacherNip || '-');
  const semester = sanitizePdfText(options.semester || 'Semester Aktif');

  const cleanName = sanitizePdfText(options.studentName);
  const cleanClass = sanitizePdfText(options.className);
  const cleanNis = sanitizePdfText(options.nis);
  const cleanGender: Gender | '' =
    options.gender === 'L' || options.gender === 'P' ? options.gender : '';
  const cleanDate = sanitizePdfText(options.testDateLabel);

  const logoPng = await loadLogoPngDataUrl(options.settings?.logoUrl);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const marginX = 11;
  const usableWidth = pageWidth - marginX * 2; // 188

  // =========================================================================
  // HALAMAN 1: HEADER & FORMAT PENGISIAN PENILAIAN MANDIRI TKJ
  // =========================================================================
  const bannerH = 25;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, bannerH, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, bannerH, pageWidth, 1.5, 'F');

  // Logo frame
  const logoSize = 15.5;
  const logoX = marginX;
  const logoY = 4.8;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(logoX, logoY, logoSize, logoSize, 2, 2, 'F');
  if (logoPng) {
    try {
      doc.addImage(
        logoPng,
        'PNG',
        logoX + 1.1,
        logoY + 1.1,
        logoSize - 2.2,
        logoSize - 2.2
      );
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(5, 150, 105);
      doc.text('PJOK', logoX + logoSize / 2, logoY + 9.2, { align: 'center' });
    }
  } else {
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(logoX + 1.4, logoY + 1.4, logoSize - 2.8, logoSize - 2.8, 1.4, 1.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text('PJOK', logoX + logoSize / 2, logoY + 9.2, { align: 'center' });
  }

  const badgeW = 46;
  const badgeX = pageWidth - marginX - badgeW;
  const headerTextX = logoX + logoSize + 4.5;
  const headerTextMaxW = badgeX - headerTextX - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(110, 231, 183);
  doc.text(
    fitLine(doc, 'TES KEBUGARAN JASMANI INDONESIA (TKJI) | MATA PELAJARAN PJOK', headerTextMaxW),
    headerTextX,
    8.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(fitLine(doc, schoolName.toUpperCase(), headerTextMaxW), headerTextX, 14.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(203, 213, 225);
  doc.text(fitLine(doc, schoolAddress, headerTextMaxW), headerTextX, 19.8);

  // Right header tag
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(badgeX, 5.5, badgeW, 6.2, 1.4, 1.4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(255, 255, 255);
  doc.text('PENILAIAN MANDIRI | A4', badgeX + badgeW / 2, 9.6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    fitLine(doc, cfg.ageGroupLabel || 'Siswa SMP Usia 13-15 Tahun', badgeW),
    pageWidth - marginX,
    18.8,
    { align: 'right' }
  );

  // Title strip
  const titleY = bannerH + 4.2;
  const titleH = 12.2;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, titleY, usableWidth, titleH, 1.8, 1.8, 'FD');
  doc.setFillColor(5, 150, 105);
  doc.rect(marginX, titleY, 2.2, titleH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'LEMBAR FORMAT PENILAIAN MANDIRI KOMPONEN TKJ (6 ATRIBUT)',
    marginX + 5.5,
    titleY + 5.4
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Catat hasil pengukuran fisik pada kolom isian di bawah ini, lalu konversikan menjadi Skor 0-100 mengacu pada tabel norma di Halaman 2.',
    marginX + 5.5,
    titleY + 9.8
  );

  // Biodata Card
  const bioY = titleY + titleH + 3.2;
  const bioH = 26.5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, bioY, usableWidth, bioH, 1.8, 1.8, 'FD');

  // Biodata top header bar
  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, bioY, usableWidth, 6.2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(marginX, bioY + 6.2, marginX + usableWidth, bioY + 6.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text('IDENTITAS PESERTA DIDIK & PELAKSANAAN TES', marginX + 3.5, bioY + 4.3);

  const leftBioX = marginX + 3.5;
  const rightBioX = marginX + usableWidth * 0.53;
  const labelW = 26;
  const lineMaxLeft = usableWidth * 0.48 - labelW - 4;
  const lineMaxRight = usableWidth * 0.45 - labelW - 4;

  const drawBioField = (
    x: number,
    y: number,
    label: string,
    val: string,
    maxW: number
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(label, x, y);
    doc.text(':', x + labelW - 2.5, y);

    if (val) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text(fitLine(doc, val, maxW), x + labelW, y);
    } else {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.28);
      doc.line(x + labelW, y + 0.6, x + labelW + maxW, y + 0.6);
    }
  };

  drawBioField(leftBioX, bioY + 11.4, 'Nama Peserta', cleanName, lineMaxLeft);
  drawBioField(leftBioX, bioY + 17.2, 'NIS / NISN', cleanNis, lineMaxLeft);

  // Gender row
  const genderY = bioY + 23.0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Jenis Kelamin', leftBioX, genderY);
  doc.text(':', leftBioX + labelW - 2.5, genderY);
  if (cleanGender) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
      cleanGender === 'P' ? 'Perempuan (Putri)' : 'Laki-laki (Putra)',
      leftBioX + labelW,
      genderY
    );
  } else {
    drawCheckbox(doc, leftBioX + labelW, genderY - 2.6, 2.9, false);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(30, 41, 59);
    doc.text('Putra (L)', leftBioX + labelW + 4.2, genderY);

    drawCheckbox(doc, leftBioX + labelW + 24, genderY - 2.6, 2.9, false);
    doc.text('Putri (P)', leftBioX + labelW + 28.2, genderY);
  }

  drawBioField(rightBioX, bioY + 11.4, 'Kelas', cleanClass, lineMaxRight);
  drawBioField(rightBioX, bioY + 17.2, 'Semester', semester, lineMaxRight);
  drawBioField(rightBioX, bioY + 23.0, 'Tanggal Tes', cleanDate, lineMaxRight);

  // Assessment Form Table (6 Attributes)
  const formStartY = bioY + bioH + 3.8;

  type FormRowDef = {
    abbr: string;
    name: string;
    rowType: TkjCategoryId;
  };

  const formRowsMeta: FormRowDef[] = TKJ_CATEGORY_ORDER.map((cid) => ({
    abbr: cfg.guides[cid].abbr,
    name: cfg.guides[cid].attributeName,
    rowType: cid,
  }));

  // We render structured multiline placeholder text AND enhance with checkboxes/write-in lines in didDrawCell
  const formBody: string[][] = formRowsMeta.map((item, idx) => {
    const num = idx + 1;
    switch (item.rowType) {
      case 'cardio':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Kardiorespirasi (Pilih Salah Satu):\n    Lari Jarak Jauh 1,2 km\n    Beep Test / Bleep Test 20m`,
          `Lari 1,2 km : _____ : _____ (mnt:dtk)\n\nBeep Test  : Level _____ . _____`,
          `Skor EDC :\n\n________ / 100`,
          ``,
        ];
      case 'strength':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Kekuatan & Daya Tahan Otot:\na. Push-Up selama 60 detik\nb. Sit-Up selama 60 detik`,
          `a. Push-Up : _______ kali\n\nb. Sit-Up   : _______ kali`,
          `Push-Up : _____\nSit-Up   : _____\nRata STG: _____`,
          ``,
        ];
      case 'speed':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Kecepatan Gerak Maksimal:\nLari Cepat (Sprint) 60 Meter`,
          `Percobaan 1 : _______ detik\nPercobaan 2 : _______ detik\nTerbaik        : _______ detik`,
          `Skor SPD :\n\n________ / 100`,
          ``,
        ];
      case 'agility':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Kelincahan & Keseimbangan:\nShuttle Run / Lari Bolak-balik`,
          `Jumlah Balikan : _______ balikan\n\n(Sesuai batas waktu/lintasan tes)`,
          `Skor AGT :\n\n________ / 100`,
          ``,
        ];
      case 'flexibility':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Kelenturan Punggung & Paha:\nTes V-Sit & Reach (cm)`,
          `Percobaan 1 : _______ cm\nPercobaan 2 : _______ cm\nTerjauh        : _______ cm (+/-)`,
          `Skor FLX :\n\n________ / 100`,
          ``,
        ];
      case 'explosive':
        return [
          `${num}`,
          `${item.abbr}\n${item.name}`,
          `Daya Ledak Otot Tungkai:\nVertical Jump / Loncat Tegak (cm)`,
          `Raih Berdiri (A) : _____ cm\nRaih Loncat (B) : _____ cm\nSelisih (B - A)   : _____ cm`,
          `Skor EXP :\n\n________ / 100`,
          ``,
        ];
    }
  });

  autoTable(doc, {
    startY: formStartY,
    margin: { top: 18, right: marginX, bottom: 14, left: marginX },
    head: [
      [
        'No',
        'Atribut',
        'Komponen & Metode Tes TKJ',
        'Isian Hasil Pengukuran Mentah',
        'Konversi (0-100)',
        'Catatan / Paraf',
      ],
    ],
    body: formBody,
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: { top: 2.8, right: 2.5, bottom: 2.8, left: 2.5 },
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.28,
      valign: 'middle',
      minCellHeight: 20.5,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      minCellHeight: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8, fontStyle: 'bold' },
      1: { halign: 'center', cellWidth: 23, fontStyle: 'bold' },
      2: { halign: 'left', cellWidth: 50 },
      3: { halign: 'left', cellWidth: 50 },
      4: { halign: 'center', cellWidth: 29, fontStyle: 'bold' },
      5: { halign: 'center', cellWidth: 28 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.fillColor = [236, 253, 245];
        data.cell.styles.textColor = [4, 120, 87];
      }
      if (data.section === 'body' && data.column.index === 4) {
        data.cell.styles.textColor = [30, 41, 59];
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      // Draw selection checkboxes for row 0 (cardio: Lari 1,2 km vs Beep Test)
      if (data.row.index === 0 && data.column.index === 2) {
        const cbX = data.cell.x + 2.6;
        const baseTextY = data.cell.y + data.cell.height / 2;
        drawCheckbox(doc, cbX, baseTextY - 1.3, 2.5, false);
        drawCheckbox(doc, cbX, baseTextY + 1.9, 2.5, false);
      }
      // Subtle signature dotted baseline in Paraf column
      if (data.column.index === 5) {
        const lineY = data.cell.y + data.cell.height - 4.2;
        drawWriteInLine(doc, data.cell.x + 4, lineY, data.cell.width - 8);
      }
    },
  });

  const afterFormY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 214;

  // Summary & Reflection Boxes
  const summaryY = afterFormY + 3.5;
  const boxGap = 4;
  const leftBoxW = (usableWidth - boxGap) * 0.52;
  const rightBoxW = usableWidth - boxGap - leftBoxW;
  const summaryH = 26;

  // Left: Total & Average Score Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, summaryY, leftBoxW, summaryH, 1.8, 1.8, 'FD');
  doc.setFillColor(5, 150, 105);
  doc.rect(marginX, summaryY, leftBoxW, 1.3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('REKAPITULASI SKOR AKHIR MANDIRI', marginX + 3.5, summaryY + 5.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text('Jumlah Skor 6 Atribut :', marginX + 3.5, summaryY + 11.4);
  drawWriteInLine(doc, marginX + 36, summaryY + 11.8, 18);

  doc.text('Rata-rata TKJ ( / 6 ) :', marginX + 56, summaryY + 11.4);
  drawWriteInLine(doc, marginX + 83, summaryY + 11.8, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(71, 85, 105);
  doc.text('Predikat TKJI (lingkari/centang):', marginX + 3.5, summaryY + 17.0);

  const preds = ['BS (90-100)', 'B (80-89)', 'S (65-79)', 'K (50-64)', 'KS (<50)'];
  let px = marginX + 3.5;
  preds.forEach((pLabel) => {
    drawCheckbox(doc, px, summaryY + 19.6, 2.5, false);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(30, 41, 59);
    doc.text(pLabel, px + 3.3, summaryY + 21.8);
    px += doc.getTextWidth(pLabel) + 6.0;
  });

  // Right: Self-Reflection & Target Box
  const rightBoxX = marginX + leftBoxW + boxGap;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightBoxX, summaryY, rightBoxW, summaryH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('REFLEKSI & TARGET LATIHAN MANDIRI', rightBoxX + 3.5, summaryY + 5.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Atribut terkuat & komponen yang perlu ditingkatkan:', rightBoxX + 3.5, summaryY + 10.3);

  drawWriteInLine(doc, rightBoxX + 3.5, summaryY + 15.2, rightBoxW - 7);
  drawWriteInLine(doc, rightBoxX + 3.5, summaryY + 19.8, rightBoxW - 7);
  drawWriteInLine(doc, rightBoxX + 3.5, summaryY + 24.0, rightBoxW - 7);

  // Signatures row (Digital signature Guru PJOK & Peserta Didik)
  const pageHeight = doc.internal.pageSize.getHeight();
  const sigY = summaryY + summaryH + 4.8;
  const sigLeftX = marginX;
  const sigRightX = pageWidth - marginX - 66;
  const cardTopY = sigY + 4.8;
  const tkjDigH = Math.max(17.5, Math.min(23.5, pageHeight - 14.5 - cardTopY));
  const tkjDigW = tkjDigH >= 21.5 ? 86 : 80;
  const cardBottomY = cardTopY + tkjDigH;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', sigLeftX, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text('Guru Mata Pelajaran PJOK', sigLeftX, sigY + 3.6);

  const tkjTeacherQr = await generateTeacherDigitalSignatureQrDataUrl({
    documentTitle: 'Lembar Penilaian Mandiri TKJ',
    schoolName: options.settings?.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName,
    teacherNip,
    extraLines: [
      cleanName ? `Siswa: ${cleanName}` : 'Lembar Kosong',
      cleanClass ? `Kelas: ${cleanClass}` : '',
    ],
  });

  drawTeacherDigitalSignatureCard({
    doc,
    x: sigLeftX,
    y: cardTopY,
    width: tkjDigW,
    height: tkjDigH,
    teacherName,
    teacherNip,
    schoolName: options.settings?.schoolName || 'SMP Negeri 2 Ciamis',
    qrDataUrl: tkjTeacherQr,
  });

  // Student signature aligned to match the digital signature card bottom
  const stuNameY = cardBottomY - 4.8;
  const stuLineY = cardBottomY - 3.9;
  const stuSubY = cardBottomY - 0.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  doc.text(
    cleanDate ? `Ciamis, ${cleanDate}` : 'Ciamis, ......................... 20....',
    sigRightX,
    sigY
  );
  doc.text('Peserta Didik,', sigRightX, sigY + 3.6);

  if (cleanName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(fitLine(doc, cleanName, 60), sigRightX, stuNameY);
    doc.setDrawColor(15, 23, 42);
    doc.line(
      sigRightX,
      stuLineY,
      sigRightX + Math.min(58, Math.max(38, doc.getTextWidth(cleanName) + 2)),
      stuLineY
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text(
      cleanClass ? `Kelas ${cleanClass}${cleanNis ? ` | NISN ${cleanNis}` : ''}` : 'Peserta Didik',
      sigRightX,
      stuSubY
    );
  } else {
    drawWriteInLine(doc, sigRightX, stuLineY, 56);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('(Nama Terang & Tanda Tangan)', sigRightX + 4, stuSubY);
  }

  // =========================================================================
  // HALAMAN 2: PANDUAN PELAKSANAAN & TABEL KONVERSI NILAI ALL KOMPONEN TKJ
  // =========================================================================
  doc.addPage();

  // Compact Page 2 Header Banner
  const p2BannerH = 19;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, p2BannerH, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, p2BannerH, pageWidth, 1.3, 'F');

  const p2BadgeW = 44;
  const p2BadgeX = pageWidth - marginX - p2BadgeW;
  const p2TextMaxW = p2BadgeX - marginX - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(
    fitLine(doc, 'PANDUAN PELAKSANAAN & TABEL KONVERSI NILAI TKJ (0 - 100)', p2TextMaxW),
    marginX,
    8.6
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(110, 231, 183);
  doc.text(
    fitLine(
      doc,
      `${cfg.ageGroupLabel || 'Standar TKJI SMP Usia 13-15 Tahun'} | ${schoolName} | ${semester}`,
      p2TextMaxW
    ),
    marginX,
    14.5
  );

  doc.setFillColor(5, 150, 105);
  doc.roundedRect(p2BadgeX, 5.0, p2BadgeW, 6.0, 1.3, 1.3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(255, 255, 255);
  doc.text('HALAMAN 2 | PANDUAN', p2BadgeX + p2BadgeW / 2, 9.0, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('Norma Putra & Putri', pageWidth - marginX, 15.5, { align: 'right' });

  // Section A Header (clear vertical breathing room below top banner)
  const curY = p2BannerH + 8.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('A. PANDUAN PELAKSANAAN TES 6 KOMPONEN TKJI (SMP USIA 13-15 TAHUN)', marginX, curY);

  const guideBody: string[][] = TKJ_CATEGORY_ORDER.map((cid, idx) => {
    const g = cfg.guides[cid];
    const methodLine = shortenText(g.testMethodsLabel, 34);
    const equipText = shortenText(g.equipment[0] || '', 58);
    const purposeText = shortenText(g.purpose, 76);
    const stepsText = g.steps
      .slice(0, 3)
      .map((st, sIdx) => `${sIdx + 1}) ${shortenText(st, 56)}`)
      .join(' ');
    return [
      `${idx + 1}. ${g.abbr}\n${g.attributeName}`,
      `${methodLine}\nAlat: ${equipText}`,
      `${purposeText}\nLangkah: ${stepsText}`,
    ];
  });

  autoTable(doc, {
    startY: curY + 3.0,
    margin: { top: 14, right: marginX, bottom: 13, left: marginX },
    head: [['Atribut', 'Metode & Alat Utama', 'Tujuan & Prosedur Pelaksanaan Singkat']],
    body: guideBody,
    styles: {
      font: 'helvetica',
      fontSize: 7.3,
      cellPadding: { top: 1.8, right: 2.2, bottom: 1.8, left: 2.2 },
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.7,
      halign: 'center',
      minCellHeight: 7.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 24, fontStyle: 'bold', textColor: [4, 120, 87] },
      1: { cellWidth: 48 },
      2: { cellWidth: 'auto' },
    },
  });

  const afterGuidesY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 138;

  // Section B: Tabel Konversi Nilai 0-100 (Putra & Putri) — adaptively sized to fill Page 2 cleanly
  const ph = doc.internal.pageSize.getHeight();
  const normHeaderY = afterGuidesY + 6.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'B. TABEL KONVERSI NILAI MENTAH KE SKALA 0 - 100 (NORMA PUTRA & PUTRI)',
    marginX,
    normHeaderY
  );

  const tableBStartY = normHeaderY + 3.0;
  // Reserve ~22.5mm below Table B for note + Section C classification box + footer margin (13.5mm)
  const availableForTableB = Math.max(76, ph - 13.5 - 22.5 - tableBStartY);
  const targetRowH = Math.max(4.4, Math.min(6.6, (availableForTableB - 7.4) / 16));
  const tableBFontSize =
    targetRowH >= 5.9 ? 7.7 : targetRowH >= 5.3 ? 7.3 : targetRowH >= 4.8 ? 6.9 : 6.6;
  const tableBPadY = Math.max(0.85, Math.min(1.8, (targetRowH - tableBFontSize * 0.41) / 2));

  const n = cfg.norms;
  const normRows: string[][] = [
    buildNormRowCells('EDC', 'Lari 1,2 km (mnt:dtk)', 'Putra (L)', n.run1200Putra, 'lower_is_better', '', 'time_mmss'),
    buildNormRowCells('EDC', 'Lari 1,2 km (mnt:dtk)', 'Putri (P)', n.run1200Putri, 'lower_is_better', '', 'time_mmss'),
    buildNormRowCells('EDC', 'Beep Test 20m (level)', 'Putra (L)', n.beepPutra, 'higher_is_better', '', 'decimal_level'),
    buildNormRowCells('EDC', 'Beep Test 20m (level)', 'Putri (P)', n.beepPutri, 'higher_is_better', '', 'decimal_level'),
    buildNormRowCells('STG', 'Push-Up 60 detik (kali)', 'Putra (L)', n.pushUpPutra, 'higher_is_better', 'x', 'integer'),
    buildNormRowCells('STG', 'Push-Up 60 detik (kali)', 'Putri (P)', n.pushUpPutri, 'higher_is_better', 'x', 'integer'),
    buildNormRowCells('STG', 'Sit-Up 60 detik (kali)', 'Putra (L)', n.sitUpPutra, 'higher_is_better', 'x', 'integer'),
    buildNormRowCells('STG', 'Sit-Up 60 detik (kali)', 'Putri (P)', n.sitUpPutri, 'higher_is_better', 'x', 'integer'),
    buildNormRowCells('SPD', 'Sprint 60 meter (detik)', 'Putra (L)', n.sprint60Putra, 'lower_is_better', 'dtk', 'decimal_sec'),
    buildNormRowCells('SPD', 'Sprint 60 meter (detik)', 'Putri (P)', n.sprint60Putri, 'lower_is_better', 'dtk', 'decimal_sec'),
    buildNormRowCells('AGT', 'Shuttle Run (balikan)', 'Putra (L)', n.shuttlePutra, 'higher_is_better', 'blk', 'integer'),
    buildNormRowCells('AGT', 'Shuttle Run (balikan)', 'Putri (P)', n.shuttlePutri, 'higher_is_better', 'blk', 'integer'),
    buildNormRowCells('FLX', 'V-Sit & Reach (cm)', 'Putra (L)', n.vsitPutra, 'higher_is_better', 'cm', 'signed_cm'),
    buildNormRowCells('FLX', 'V-Sit & Reach (cm)', 'Putri (P)', n.vsitPutri, 'higher_is_better', 'cm', 'signed_cm'),
    buildNormRowCells('EXP', 'Vertical Jump (cm)', 'Putra (L)', n.jumpPutra, 'higher_is_better', 'cm', 'integer'),
    buildNormRowCells('EXP', 'Vertical Jump (cm)', 'Putri (P)', n.jumpPutri, 'higher_is_better', 'cm', 'integer'),
  ];

  autoTable(doc, {
    startY: tableBStartY,
    margin: { top: 14, right: marginX, bottom: 13, left: marginX },
    head: [
      [
        'Attr',
        'Jenis Tes & Satuan',
        'Gender',
        'Skor 100',
        'Skor 90',
        'Skor 80',
        'Skor 70',
        'Skor 60',
        'Skor 0 (Min)',
      ],
    ],
    body: normRows,
    styles: {
      font: 'helvetica',
      fontSize: tableBFontSize,
      cellPadding: { top: tableBPadY, right: 1.5, bottom: tableBPadY, left: 1.5 },
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.22,
      valign: 'middle',
      halign: 'center',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.7,
      halign: 'center',
      minCellHeight: 7.2,
    },
    columnStyles: {
      0: { cellWidth: 13, fontStyle: 'bold', textColor: [4, 120, 87] },
      1: { cellWidth: 45, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 19, fontStyle: 'bold' },
      3: { cellWidth: 19.5, fontStyle: 'bold', textColor: [4, 120, 87] },
      4: { cellWidth: 17.5 },
      5: { cellWidth: 17.5 },
      6: { cellWidth: 17.5 },
      7: { cellWidth: 17.5 },
      8: { cellWidth: 21.5, textColor: [185, 28, 28] },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const isPutriRow = data.row.index % 2 === 1;
      if (isPutriRow) {
        data.cell.styles.fillColor = [248, 250, 252];
      }
      if (data.column.index === 2) {
        data.cell.styles.textColor = isPutriRow ? [190, 24, 93] : [29, 78, 216];
      }
    },
  });

  const afterNormY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 254;

  // Section C: Rumus & Predikat Klasifikasi TKJI — fills remaining lower band cleanly above footer
  const classY = afterNormY + 3.8;
  if (classY + 17 < ph - 12.2) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(71, 85, 105);
    doc.text(
      '* Catatan: Hasil di antara dua kolom ambang dihitung dengan interpolasi linear otomatis. Nilai STG = rata-rata skor Push-Up & Sit-Up.',
      marginX,
      classY + 1.2
    );

    const stripY = classY + 3.6;
    const stripH = Math.max(14.5, Math.min(18.0, ph - 13.5 - stripY));
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, stripY, usableWidth, stripH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text(
      'C. KLASIFIKASI PREDIKAT KEBUGARAN JASMANI (SKOR RATA-RATA 6 ATRIBUT = (EDC+STG+SPD+AGT+FLX+EXP) / 6)',
      marginX + 3,
      stripY + 5.0
    );

    const tiers: Array<{
      code: string;
      bg: [number, number, number];
      fg: [number, number, number];
    }> = [
      { code: '90-100 : Baik Sekali (BS)', bg: [236, 253, 245], fg: [4, 120, 87] },
      { code: '80-89 : Baik (B)', bg: [240, 249, 255], fg: [3, 105, 161] },
      { code: '65-79 : Sedang (S)', bg: [255, 251, 235], fg: [180, 83, 9] },
      { code: '50-64 : Kurang (K)', bg: [255, 247, 237], fg: [194, 65, 12] },
      { code: '< 50 : Kurang Sekali (KS)', bg: [255, 241, 242], fg: [190, 18, 60] },
    ];

    const tierGap = 2.2;
    const tierW = (usableWidth - 6 - tierGap * (tiers.length - 1)) / tiers.length;
    const tierH = Math.max(5.5, stripH - 9.2);
    tiers.forEach((t, idx) => {
      const tx = marginX + 3 + idx * (tierW + tierGap);
      const ty = stripY + 7.2;
      doc.setFillColor(...t.bg);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(tx, ty, tierW, tierH, 1, 1, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.0);
      doc.setTextColor(...t.fg);
      doc.text(t.code, tx + tierW / 2, ty + tierH / 2 + 1.1, { align: 'center' });
    });
  }

  // Stamp footer on all pages (ensures accurate total pages)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageFooter(doc, p, totalPages, schoolName, semester);
  }

  const safeSem = semester.replace(/[^A-Za-z0-9_-]+/g, '_');
  const safeStudent = cleanName
    ? `_${cleanName.replace(/[^A-Za-z0-9_-]+/g, '_')}`
    : '_Format_Kosong';
  const safeClass = cleanClass
    ? `_${cleanClass.replace(/[^A-Za-z0-9_-]+/g, '_')}`
    : '';
  doc.save(`Penilaian_Mandiri_TKJ_A4${safeStudent}${safeClass}_${safeSem}.pdf`);
}
