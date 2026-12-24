import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { resolveCloudMediaUrl } from '../components/CloudImage.tsx';
import {
  drawTeacherDigitalSignatureCard,
  generateTeacherDigitalSignatureQrDataUrl,
} from './pdfDigitalSignature.ts';
import type {
  AdminStudentSummary,
  AiReferenceRecord,
  AttendanceRecord,
  GradeRecord,
  LmsModule,
  MaterialDefinition,
  PjokAgendaEntry,
  SchoolSettings,
  StudentLmsSummary,
  TeachingResourceItem,
} from '../types.ts';
import {
  TEACHING_RESOURCE_GRADE_LABELS,
  TEACHING_RESOURCE_TYPE_LABELS,
} from './teachingResources.ts';
import { formatIndonesianDateLabel } from './pjokSchedule.ts';
import {
  formatKkmSummaryLabel,
  resolveEffectiveKkm,
} from './athleteAnalytics.ts';
import {
  getPengetahuanDescription,
  getPraktikDescription,
  resolveUnifiedPengetahuanScore,
} from './gradeDescription.ts';

interface PdfKpiCard {
  label: string;
  value: string;
  sublabel?: string;
  accent: 'slate' | 'emerald' | 'amber' | 'rose';
}

interface PdfMetadataLine {
  label: string;
  value: string;
}

const ACCENT_PALETTE: Record<
  PdfKpiCard['accent'],
  { bar: [number, number, number]; bg: [number, number, number]; value: [number, number, number] }
> = {
  slate: {
    bar: [51, 65, 85],
    bg: [248, 250, 252],
    value: [15, 23, 42],
  },
  emerald: {
    bar: [5, 150, 105],
    bg: [236, 253, 245],
    value: [4, 120, 87],
  },
  amber: {
    bar: [217, 119, 6],
    bg: [255, 251, 235],
    value: [180, 83, 9],
  },
  rose: {
    bar: [225, 29, 72],
    bg: [255, 241, 242],
    value: [190, 18, 60],
  },
};

export function sanitizePdfText(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00B1/g, '+/-')
    .replace(/\u00B7/g, ' | ')
    .trim();
}

function fitTextToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (!clean || doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 3 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

export async function loadLogoPngDataUrl(rawUrl?: string): Promise<string | null> {
  if (!rawUrl || typeof document === 'undefined') return null;
  try {
    const resolved = await resolveCloudMediaUrl(rawUrl);
    if (!resolved) return null;

    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      if (!resolved.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      const timer = window.setTimeout(() => resolve(null), 2500);

      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const size = 160;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.clearRect(0, 0, size, size);
          const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
          const drawW = img.naturalWidth * scale;
          const drawH = img.naturalHeight * scale;
          ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };

      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };

      img.src = resolved;
    });
  } catch {
    return null;
  }
}

function drawContinuationHeader(params: {
  doc: jsPDF;
  schoolName: string;
  reportTitle: string;
  rightMeta: string;
}) {
  const { doc, schoolName, reportTitle, rightMeta } = params;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, 16.5, 'F');
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.6);
  doc.line(marginX, 16.5, pageWidth - marginX, 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const leftText = fitTextToWidth(
    doc,
    `${schoolName.toUpperCase()} | ${reportTitle}`,
    pageWidth - marginX * 2 - 62
  );
  doc.text(leftText, marginX, 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(5, 150, 105);
  doc.text(
    fitTextToWidth(doc, rightMeta, 60),
    pageWidth - marginX,
    10.5,
    { align: 'right' }
  );
}

function drawExecutiveFirstPageHeader(params: {
  doc: jsPDF;
  settings: SchoolSettings;
  logoPng: string | null;
  kickerLabel: string;
  badgeLabel: string;
  reportTitle: string;
  reportSubtitle: string;
  leftMeta: PdfMetadataLine[];
  rightMeta: PdfMetadataLine[];
  kpiCards: PdfKpiCard[];
}): number {
  const {
    doc,
    settings,
    logoPng,
    kickerLabel,
    badgeLabel,
    reportTitle,
    reportSubtitle,
    leftMeta,
    rightMeta,
    kpiCards,
  } = params;

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const usableWidth = pageWidth - marginX * 2;
  const schoolName = sanitizePdfText(settings.schoolName || 'SMP NEGERI 2 CIAMIS');
  const schoolAddress = sanitizePdfText(
    settings.schoolAddress || 'Sistem Portal Akademik & Monitoring PJOK'
  );
  const printedDate = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // Top dark slate banner (Kop Sekolah)
  const bannerH = 26;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, bannerH, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, bannerH, pageWidth, 1.4, 'F');

  // Logo frame
  const logoBoxSize = 16;
  const logoX = marginX;
  const logoY = 5;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(logoX, logoY, logoBoxSize, logoBoxSize, 2.2, 2.2, 'F');

  if (logoPng) {
    try {
      doc.addImage(
        logoPng,
        'PNG',
        logoX + 1.2,
        logoY + 1.2,
        logoBoxSize - 2.4,
        logoBoxSize - 2.4
      );
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(5, 150, 105);
      doc.text('PJOK', logoX + logoBoxSize / 2, logoY + 9.5, { align: 'center' });
    }
  } else {
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(logoX + 1.5, logoY + 1.5, logoBoxSize - 3, logoBoxSize - 3, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text('PJOK', logoX + logoBoxSize / 2, logoY + 9.5, { align: 'center' });
  }

  // Badge on right side of Kop
  const badgeW = 42;
  const textMaxW = usableWidth - logoBoxSize - 6 - badgeW - 6;
  const textX = logoX + logoBoxSize + 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(110, 231, 183);
  doc.text(fitTextToWidth(doc, kickerLabel, textMaxW), textX, 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(fitTextToWidth(doc, schoolName.toUpperCase(), textMaxW), textX, 15.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(fitTextToWidth(doc, schoolAddress, textMaxW), textX, 20.8);

  // Right pill badge + print date
  const badgeX = pageWidth - marginX - badgeW;
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(badgeX, 6.2, badgeW, 6.2, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(badgeLabel), badgeX + badgeW / 2, 10.4, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Dicetak: ${printedDate}`, pageWidth - marginX, 19.5, {
    align: 'right',
  });

  // Report Title & Metadata Strip
  const metaY = bannerH + 5;
  const metaRows = Math.max(leftMeta.length, rightMeta.length);
  const metaBoxH = 14 + metaRows * 4.7 + 2;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, metaY, usableWidth, metaBoxH, 2, 2, 'FD');

  // Left emerald accent bar inside metadata box
  doc.setFillColor(5, 150, 105);
  doc.rect(marginX, metaY, 2, metaBoxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitTextToWidth(doc, reportTitle, usableWidth - 10),
    marginX + 5.5,
    metaY + 6.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitTextToWidth(doc, reportSubtitle, usableWidth - 10),
    marginX + 5.5,
    metaY + 11.2
  );

  // Subtle horizontal hairline inside metadata card
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX + 5.5, metaY + 13.5, pageWidth - marginX - 4, metaY + 13.5);

  const colMidX = marginX + usableWidth * 0.52;
  const colMaxW = usableWidth * 0.46;

  leftMeta.forEach((item, idx) => {
    const rowY = metaY + 18 + idx * 4.7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${sanitizePdfText(item.label)}:`, marginX + 5.5, rowY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      fitTextToWidth(doc, item.value, colMaxW - 26),
      marginX + 31,
      rowY
    );
  });

  rightMeta.forEach((item, idx) => {
    const rowY = metaY + 18 + idx * 4.7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${sanitizePdfText(item.label)}:`, colMidX, rowY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      fitTextToWidth(doc, item.value, colMaxW - 26),
      colMidX + 25,
      rowY
    );
  });

  // KPI Cards Row
  const kpiY = metaY + metaBoxH + 3.5;
  const kpiGap = 3.2;
  const kpiW = (usableWidth - kpiGap * (kpiCards.length - 1)) / kpiCards.length;
  const kpiH = 17.5;

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    const palette = ACCENT_PALETTE[card.accent];

    doc.setFillColor(...palette.bg);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, kpiH, 1.8, 1.8, 'FD');

    doc.setFillColor(...palette.bar);
    doc.rect(x, kpiY, kpiW, 1.4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(fitTextToWidth(doc, card.label, kpiW - 6), x + 3, kpiY + 5.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...palette.value);
    doc.text(fitTextToWidth(doc, card.value, kpiW - 6), x + 3, kpiY + 11.8);

    if (card.sublabel) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(fitTextToWidth(doc, card.sublabel, kpiW - 6), x + 3, kpiY + 15.6);
    }
  });

  return kpiY + kpiH + 4;
}

async function drawFooterAndSignature(params: {
  doc: jsPDF;
  settings: SchoolSettings;
  reportTitle: string;
  continuationMeta: string;
  legendLines: string[];
}) {
  const { doc, settings, reportTitle, continuationMeta, legendLines } = params;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 140;

  let sigY = finalY + 9;
  const neededSigSpace = 41;
  if (sigY + neededSigSpace > pageHeight - 16) {
    doc.addPage();
    drawContinuationHeader({
      doc,
      schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
      reportTitle,
      rightMeta: continuationMeta,
    });
    sigY = 25;
  }

  const principalNameRaw = sanitizePdfText((settings.principalName || '').trim());
  const principalNipRaw = sanitizePdfText((settings.principalNip || '').trim());
  const hasPrincipal = Boolean(principalNameRaw || principalNipRaw);

  // Left legend/notes box (placed above signatures if principal signature is active so nothing overlaps)
  const isLandscapePage = pageWidth > doc.internal.pageSize.getHeight();
  const digBoxW = isLandscapePage ? 90 : 86;
  const digBoxH = 24.5;
  if (legendLines.length > 0) {
    const boxW = hasPrincipal
      ? pageWidth - marginX * 2
      : Math.min(isLandscapePage ? 140 : 94, pageWidth - marginX * 2 - digBoxW - 6);
    const boxH = hasPrincipal
      ? Math.max(14, 7 + legendLines.length * 3.8)
      : Math.max(26, 9 + legendLines.length * 4.2);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, sigY, boxW, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Catatan & Keterangan:', marginX + 3, sigY + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    legendLines.forEach((line, idx) => {
      doc.text(
        fitTextToWidth(doc, `- ${line}`, boxW - 6),
        marginX + 3,
        sigY + (hasPrincipal ? 8.8 : 9.5) + idx * (hasPrincipal ? 3.7 : 4.1)
      );
    });

    if (hasPrincipal) {
      sigY += boxH + 5;
      if (sigY + 32 > pageHeight - 16) {
        doc.addPage();
        drawContinuationHeader({
          doc,
          schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
          reportTitle,
          rightMeta: continuationMeta,
        });
        sigY = 25;
      }
    }
  }

  // Left signature block: Kepala Sekolah (shown when configured in Pengaturan Sekolah)
  const teacherName = sanitizePdfText(settings.teacherName || 'Guru PJOK');
  const teacherNip = sanitizePdfText(settings.teacherNip || '-');
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (hasPrincipal) {
    const pSigX = marginX + 4;
    const pCardBottomY = sigY + 9.8 + digBoxH;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    doc.text('Mengetahui,', pSigX, sigY + 3.2);
    doc.text('Kepala Sekolah,', pSigX, sigY + 7.2);

    const pDisplayName = principalNameRaw || '( ........................................ )';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(pDisplayName, pSigX, pCardBottomY - 5.2);

    const pNameW = Math.min(72, Math.max(40, doc.getTextWidth(pDisplayName) + 2));
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    doc.line(pSigX, pCardBottomY - 4.1, pSigX + pNameW, pCardBottomY - 4.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIP. ${principalNipRaw || '..................................'}`, pSigX, pCardBottomY - 0.6);
  }

  // Right-aligned digital signature block: Guru PJOK
  const digBoxX = pageWidth - marginX - digBoxW;
  const digBoxY = sigY + 9.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ciamis, ${dateStr}`, digBoxX + digBoxW, sigY + 3.2, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Guru Mata Pelajaran PJOK', digBoxX + digBoxW, sigY + 7.2, { align: 'right' });

  const teacherQrDataUrl = await generateTeacherDigitalSignatureQrDataUrl({
    documentTitle: reportTitle,
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName,
    teacherNip,
    extraLines: [continuationMeta],
  });

  drawTeacherDigitalSignatureCard({
    doc,
    x: digBoxX,
    y: digBoxY,
    width: digBoxW,
    height: digBoxH,
    teacherName,
    teacherNip,
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    qrDataUrl: teacherQrDataUrl,
  });

  // Page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  const printTimeStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const schoolLabel = sanitizePdfText(settings.schoolName || 'SMP Negeri 2 Ciamis');

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, ph - 12.5, pw - marginX, ph - 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      fitTextToWidth(
        doc,
        `Portal Akademik PJOK | ${schoolLabel} | Dicetak ${printTimeStr}`,
        pw - marginX * 2 - 36
      ),
      marginX,
      ph - 8
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Halaman ${i} dari ${totalPages}`, pw - marginX, ph - 8, {
      align: 'right',
    });
  }
}

export interface StudentRecapPdfRow {
  nis: string;
  name: string;
  className: string;
  pengetahuanScore: number | null;
  avgKeterampilan: number | null;
  filledPraktikCount: number;
  avgCombined: number | null;
  focusScore: number | null;
  activeKkm: number;
  status: 'TUNTAS' | 'BELUM_TUNTAS' | 'BELUM_DINILAI';
  statusLabel: string;
  perMaterialPraktik: Record<string, number | null>;
}

function compactMaterialHeader(name: string): string {
  const clean = sanitizePdfText(name);
  if (clean.length <= 10) return clean;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 2)
      .map((w) => (w.length > 6 ? `${w.slice(0, 5)}.` : w))
      .join(' ');
  }
  return `${clean.slice(0, 9)}.`;
}

export async function exportStudentRecapToPdf(params: {
  settings: SchoolSettings;
  rows: StudentRecapPdfRow[];
  materials: MaterialDefinition[];
  classFilter: string;
  semesterFilter: string;
  materialFilter: string;
  materialName?: string;
  scoreFocus: 'ALL' | 'KETERAMPILAN' | 'PENGETAHUAN';
  includeMaterialBreakdown?: boolean;
  kkmLabel: string;
  activeFilterNote?: string;
}) {
  const {
    settings,
    rows,
    materials,
    classFilter,
    semesterFilter,
    materialFilter,
    materialName,
    scoreFocus,
    includeMaterialBreakdown = false,
    kkmLabel,
    activeFilterNote,
  } = params;

  const isSingleMaterial = materialFilter !== 'ALL';
  const showMaterialsCols =
    !isSingleMaterial && includeMaterialBreakdown && materials.length > 0;
  const useLandscape = showMaterialsCols && materials.length >= 4;

  const doc = new jsPDF({
    orientation: useLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoPng = await loadLogoPngDataUrl(settings.logoUrl);

  const pVals = rows
    .map((r) => r.pengetahuanScore)
    .filter((v): v is number => v !== null);
  const kVals = rows
    .map((r) => r.avgKeterampilan)
    .filter((v): v is number => v !== null);
  const fVals = rows
    .map((r) => r.focusScore)
    .filter((v): v is number => v !== null);

  const avgP = pVals.length
    ? String(Math.round(pVals.reduce((s, v) => s + v, 0) / pVals.length))
    : '-';
  const avgK = kVals.length
    ? String(Math.round(kVals.reduce((s, v) => s + v, 0) / kVals.length))
    : '-';
  const avgF = fVals.length
    ? String(Math.round(fVals.reduce((s, v) => s + v, 0) / fVals.length))
    : '-';

  const tuntasCount = rows.filter((r) => r.status === 'TUNTAS').length;
  const belumCount = rows.filter((r) => r.status === 'BELUM_TUNTAS').length;
  const kosongCount = rows.filter((r) => r.status === 'BELUM_DINILAI').length;

  const focusLabel =
    scoreFocus === 'KETERAMPILAN'
      ? 'Rata2 Nilai Keterampilan'
      : scoreFocus === 'PENGETAHUAN'
        ? 'Rata2 Nilai Pengetahuan'
        : 'Gabungan (Pengetahuan & Keterampilan)';

  const matLabel = isSingleMaterial
    ? materialName || materialFilter
    : 'Semua Materi Inti PJOK';

  const reportTitle = 'REKAPITULASI NILAI PENGETAHUAN & KETERAMPILAN SISWA';
  const reportSubtitle = activeFilterNote
    ? `Filter aktif: ${activeFilterNote}`
    : `Laporan resmi capaian kompetensi pengetahuan dan keterampilan PJOK format A4`;

  const startY = drawExecutiveFirstPageHeader({
    doc,
    settings,
    logoPng,
    kickerLabel: 'PEMERINTAH KABUPATEN CIAMIS | DINAS PENDIDIKAN',
    badgeLabel: useLandscape ? 'REKAP NILAI | A4' : 'REKAP NILAI | A4',
    reportTitle,
    reportSubtitle,
    leftMeta: [
      { label: 'Guru Pengajar', value: settings.teacherName || '-' },
      { label: 'NIP', value: settings.teacherNip || '-' },
      { label: 'Dasar Evaluasi', value: focusLabel },
    ],
    rightMeta: [
      { label: 'Kelas', value: classFilter },
      { label: 'Semester', value: `${semesterFilter} (${kkmLabel})` },
      { label: 'Materi Inti', value: matLabel },
    ],
    kpiCards: [
      {
        label: 'TOTAL SISWA',
        value: `${rows.length} Siswa`,
        sublabel: `${kosongCount} belum ada nilai`,
        accent: 'slate',
      },
      {
        label: 'RATA2 PENGETAHUAN',
        value: avgP,
        sublabel: `${pVals.length} siswa ternilai`,
        accent: 'amber',
      },
      {
        label: isSingleMaterial ? 'RATA2 MATERI' : 'RATA2 KETERAMPILAN',
        value: avgK,
        sublabel: `${kVals.length} siswa ternilai`,
        accent: 'emerald',
      },
      {
        label: 'KETUNTASAN KKM',
        value: `${tuntasCount} Tuntas`,
        sublabel: `${belumCount} perlu remedial | Rata2 akhir ${avgF}`,
        accent: belumCount > 0 ? 'rose' : 'emerald',
      },
    ],
  });

  const finalScoreHeader =
    scoreFocus === 'KETERAMPILAN'
      ? 'Akhir (K)'
      : scoreFocus === 'PENGETAHUAN'
        ? 'Akhir (P)'
        : 'Nilai Akhir';

  const headRow: string[] = [
    'No',
    'NISN',
    'Nama Siswa',
    'Kelas',
    'Pengetahuan',
    isSingleMaterial ? 'Keterampilan' : 'Rata2 Ket.',
  ];

  if (showMaterialsCols) {
    materials.forEach((m) => {
      headRow.push(compactMaterialHeader(m.name));
    });
  }

  headRow.push(finalScoreHeader, 'KKM', 'Status');

  const bodyRows: string[][] = rows.map((row, idx) => {
    const line: string[] = [
      String(idx + 1),
      sanitizePdfText(row.nis),
      sanitizePdfText(row.name),
      sanitizePdfText(row.className),
      row.pengetahuanScore !== null ? String(row.pengetahuanScore) : '-',
      row.avgKeterampilan !== null ? String(row.avgKeterampilan) : '-',
    ];

    if (showMaterialsCols) {
      materials.forEach((m) => {
        const val = row.perMaterialPraktik[m.code];
        line.push(val !== null && val !== undefined ? String(val) : '-');
      });
    }

    const displayedFinal =
      scoreFocus === 'KETERAMPILAN'
        ? row.avgKeterampilan
        : scoreFocus === 'PENGETAHUAN'
          ? row.pengetahuanScore
          : row.avgCombined;

    line.push(
      displayedFinal !== null ? String(displayedFinal) : '-',
      String(row.activeKkm),
      row.statusLabel
    );
    return line;
  });

  // Footer summary row (Class Averages)
  const footRow: string[] = ['', '', 'Rata-Rata Nilai Ditampilkan', '', avgP, avgK];
  if (showMaterialsCols) {
    materials.forEach((m) => {
      const mVals = rows
        .map((r) => r.perMaterialPraktik[m.code])
        .filter((v): v is number => typeof v === 'number');
      footRow.push(
        mVals.length
          ? String(Math.round(mVals.reduce((s, v) => s + v, 0) / mVals.length))
          : '-'
      );
    });
  }
  footRow.push(avgF, '-', `${tuntasCount}/${rows.length} Tuntas`);

  const statusColIndex = headRow.length - 1;
  const kkmColIndex = headRow.length - 2;
  const finalColIndex = headRow.length - 3;

  const columnStyles: Record<number, Record<string, unknown>> = showMaterialsCols
    ? {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 20 },
        2: { cellWidth: 38 },
        3: { halign: 'center', cellWidth: 13 },
        4: { halign: 'center', cellWidth: 15 },
        5: { halign: 'center', cellWidth: 15 },
        [finalColIndex]: { halign: 'center', cellWidth: 15, fontStyle: 'bold' },
        [kkmColIndex]: { halign: 'center', cellWidth: 11 },
        [statusColIndex]: { halign: 'center', cellWidth: 22 },
      }
    : {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 22 },
        2: { cellWidth: 'auto' },
        3: { halign: 'center', cellWidth: 15 },
        4: { halign: 'center', cellWidth: 21 },
        5: { halign: 'center', cellWidth: 21 },
        [finalColIndex]: { halign: 'center', cellWidth: 19, fontStyle: 'bold' },
        [kkmColIndex]: { halign: 'center', cellWidth: 12 },
        [statusColIndex]: { halign: 'center', cellWidth: 24 },
      };

  autoTable(doc, {
    startY,
    margin: { top: 21, right: 12, bottom: 18, left: 12 },
    showHead: 'everyPage',
    showFoot: 'lastPage',
    head: [headRow],
    body: bodyRows,
    foot: rows.length > 0 ? [footRow] : undefined,
    styles: {
      font: 'helvetica',
      fontSize: showMaterialsCols ? 7 : 8,
      cellPadding: showMaterialsCols ? 1.8 : 2.3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: showMaterialsCols ? 6.8 : 7.8,
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: showMaterialsCols ? 7 : 7.8,
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 2) {
          data.cell.styles.halign = 'left';
        }
        return;
      }

      if (data.section === 'foot' && data.column.index === 2) {
        data.cell.styles.halign = 'left';
        return;
      }

      if (data.section !== 'body') return;
      const rowData = rows[data.row.index];
      if (!rowData) return;

      // Center material breakdown columns
      if (
        showMaterialsCols &&
        data.column.index >= 6 &&
        data.column.index < finalColIndex
      ) {
        data.cell.styles.halign = 'center';
      }

      // Highlight scores below KKM
      const colIdx = data.column.index;
      if (colIdx === 4 && rowData.pengetahuanScore !== null && rowData.pengetahuanScore < rowData.activeKkm) {
        data.cell.styles.textColor = [190, 18, 60];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [255, 241, 242];
      } else if (
        colIdx === 5 &&
        rowData.avgKeterampilan !== null &&
        rowData.avgKeterampilan < rowData.activeKkm
      ) {
        data.cell.styles.textColor = [190, 18, 60];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [255, 241, 242];
      } else if (colIdx === finalColIndex) {
        const finalVal =
          scoreFocus === 'KETERAMPILAN'
            ? rowData.avgKeterampilan
            : scoreFocus === 'PENGETAHUAN'
              ? rowData.pengetahuanScore
              : rowData.avgCombined;
        if (finalVal !== null && finalVal < rowData.activeKkm) {
          data.cell.styles.textColor = [190, 18, 60];
          data.cell.styles.fillColor = [255, 241, 242];
        } else if (finalVal !== null) {
          data.cell.styles.textColor = [4, 120, 87];
        }
      } else if (
        showMaterialsCols &&
        colIdx >= 6 &&
        colIdx < finalColIndex
      ) {
        const mat = materials[colIdx - 6];
        const mScore = mat ? rowData.perMaterialPraktik[mat.code] : null;
        if (typeof mScore === 'number' && mScore < rowData.activeKkm) {
          data.cell.styles.textColor = [190, 18, 60];
          data.cell.styles.fontStyle = 'bold';
        }
      }

      // Status column badge colors
      if (colIdx === statusColIndex) {
        data.cell.styles.fontStyle = 'bold';
        if (rowData.status === 'TUNTAS') {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (rowData.status === 'BELUM_TUNTAS') {
          data.cell.styles.textColor = [190, 18, 60];
          data.cell.styles.fillColor = [255, 241, 242];
        } else {
          data.cell.styles.textColor = [100, 116, 139];
          data.cell.styles.fontStyle = 'italic';
        }
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader({
          doc,
          schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
          reportTitle,
          rightMeta: `${classFilter} | ${semesterFilter}`,
        });
      }
    },
  });

  await drawFooterAndSignature({
    doc,
    settings,
    reportTitle,
    continuationMeta: `${classFilter} | ${semesterFilter}`,
    legendLines: [
      `Ketuntasan dievaluasi berdasarkan ${focusLabel} terhadap ${kkmLabel}.`,
      'Angka berwarna merah menandakan nilai masih di bawah KKM dan perlu tindak lanjut.',
      'Tanda "-" menunjukkan nilai pada aspek/materi tersebut belum diinput.',
    ],
  });

  const safeClass = classFilter.replace(/[^A-Za-z0-9_-]+/g, '_');
  const safeMat = isSingleMaterial
    ? `_${(materialName || materialFilter).replace(/[^A-Za-z0-9_-]+/g, '_')}`
    : '';
  const safeSem = semesterFilter.replace(/[^A-Za-z0-9_-]+/g, '_');
  doc.save(`Rekap_Nilai_PJOK_A4_${safeClass}${safeMat}_${safeSem}.pdf`);
}

export interface LmsRecapPdfRow {
  student: AdminStudentSummary;
  summary: StudentLmsSummary;
}

export async function exportLmsResultsToPdf(params: {
  settings: SchoolSettings;
  rows: LmsRecapPdfRow[];
  lmsModules: LmsModule[];
  classFilter: string;
  pointsStatusFilter: 'ALL' | 'COMPLETED' | 'ZERO';
  activeFilterNote?: string;
}) {
  const {
    settings,
    rows,
    lmsModules,
    classFilter,
    pointsStatusFilter,
    activeFilterNote,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoPng = await loadLogoPngDataUrl(settings.logoUrl);

  const publishedCount = lmsModules.filter((m) => m.isPublished).length;
  const maxPossiblePoints = rows[0]?.summary.maxPoints ??
    lmsModules
      .filter((m) => m.isPublished)
      .reduce((acc, m) => acc + (m.lk1Points || 0) + (m.lk2Points || 0), 0);

  const startedCount = rows.filter(
    (r) =>
      r.summary.totalPoints > 0 ||
      r.summary.completedLk1Count > 0 ||
      r.summary.completedLk2Count > 0
  ).length;
  const completedAllCount = rows.filter(
    (r) =>
      r.summary.totalModules > 0 &&
      r.summary.completedLk2Count >= r.summary.totalModules
  ).length;
  const avgPoints = rows.length
    ? Math.round(
        rows.reduce((acc, r) => acc + r.summary.totalPoints, 0) / rows.length
      )
    : 0;
  const avgPct =
    maxPossiblePoints > 0 ? Math.round((avgPoints / maxPossiblePoints) * 100) : 0;

  const statusFilterLabel =
    pointsStatusFilter === 'COMPLETED'
      ? 'Sudah Mengerjakan'
      : pointsStatusFilter === 'ZERO'
        ? 'Poin Masih 0'
        : 'Semua Status Pengerjaan';

  const reportTitle = 'REKAPITULASI PEROLEHAN POIN LMS SISWA';
  const reportSubtitle = activeFilterNote
    ? `Filter aktif: ${activeFilterNote}`
    : 'Laporan capaian LK 1 (Materi Ajar) & LK 2 (Latihan Soal) Learning Management System PJOK';

  const startY = drawExecutiveFirstPageHeader({
    doc,
    settings,
    logoPng,
    kickerLabel: 'PEMERINTAH KABUPATEN CIAMIS | DINAS PENDIDIKAN',
    badgeLabel: 'REKAP LMS | A4',
    reportTitle,
    reportSubtitle,
    leftMeta: [
      { label: 'Guru Pengajar', value: settings.teacherName || '-' },
      { label: 'NIP', value: settings.teacherNip || '-' },
      {
        label: 'Modul LMS Aktif',
        value: `${publishedCount} Modul (Maks. ${maxPossiblePoints} Poin)`,
      },
    ],
    rightMeta: [
      { label: 'Kelas', value: classFilter },
      { label: 'Semester', value: settings.activeSemester || '-' },
      { label: 'Status Filter', value: statusFilterLabel },
    ],
    kpiCards: [
      {
        label: 'SISWA DITAMPILKAN',
        value: `${rows.length} Siswa`,
        sublabel: `${startedCount} siswa sudah mulai`,
        accent: 'slate',
      },
      {
        label: 'RATA-RATA POIN',
        value: `${avgPoints} Poin`,
        sublabel: `Dari maks. ${maxPossiblePoints} poin (${avgPct}%)`,
        accent: 'amber',
      },
      {
        label: 'TUNTAS SEMUA LK 2',
        value: `${completedAllCount} / ${rows.length}`,
        sublabel: 'Menyelesaikan seluruh modul aktif',
        accent: 'emerald',
      },
      {
        label: 'BELUM MENGERJAKAN',
        value: `${Math.max(0, rows.length - startedCount)} Siswa`,
        sublabel: 'Perolehan poin masih 0',
        accent: rows.length - startedCount > 0 ? 'rose' : 'emerald',
      },
    ],
  });

  const bodyRows: string[][] = rows.map(({ student: s, summary }, idx) => {
    const pct =
      summary.maxPoints > 0
        ? Math.round((summary.totalPoints / summary.maxPoints) * 100)
        : 0;
    const isTuntasAll =
      summary.totalModules > 0 && summary.completedLk2Count >= summary.totalModules;
    const isStarted =
      summary.totalPoints > 0 ||
      summary.completedLk1Count > 0 ||
      summary.completedLk2Count > 0;
    const statusText = isTuntasAll
      ? 'Tuntas'
      : isStarted
        ? 'Berjalan'
        : 'Belum Mulai';

    return [
      String(idx + 1),
      sanitizePdfText(s.nis),
      sanitizePdfText(s.name),
      sanitizePdfText(s.className),
      `${summary.completedLk1Count}/${summary.totalModules}`,
      `${summary.completedLk2Count}/${summary.totalModules}`,
      `${summary.totalPoints} / ${summary.maxPoints}`,
      `${pct}%`,
      statusText,
    ];
  });

  const footRow: string[] = [
    '',
    '',
    'Rata-Rata & Ringkasan Capaian',
    '',
    '-',
    '-',
    `${avgPoints} Poin`,
    `${avgPct}%`,
    `${completedAllCount} Tuntas`,
  ];

  autoTable(doc, {
    startY,
    margin: { top: 21, right: 12, bottom: 18, left: 12 },
    showHead: 'everyPage',
    showFoot: 'lastPage',
    head: [
      [
        'No',
        'NISN',
        'Nama Siswa',
        'Kelas',
        'LK 1',
        'LK 2',
        'Poin LMS',
        'Capaian',
        'Status',
      ],
    ],
    body: bodyRows,
    foot: rows.length > 0 ? [footRow] : undefined,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 22 },
      2: { cellWidth: 'auto' },
      3: { halign: 'center', cellWidth: 15 },
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'center', cellWidth: 16 },
      6: { halign: 'right', cellWidth: 24, fontStyle: 'bold' },
      7: { halign: 'center', cellWidth: 16 },
      8: { halign: 'center', cellWidth: 22 },
    },
    didParseCell: (data) => {
      if (data.section === 'head' || data.section === 'foot') {
        if (data.column.index === 2) {
          data.cell.styles.halign = 'left';
        }
        return;
      }
      if (data.section !== 'body') return;

      const rowItem = rows[data.row.index];
      if (!rowItem) return;
      const { summary } = rowItem;
      const isTuntasAll =
        summary.totalModules > 0 &&
        summary.completedLk2Count >= summary.totalModules;
      const isStarted =
        summary.totalPoints > 0 ||
        summary.completedLk1Count > 0 ||
        summary.completedLk2Count > 0;

      if (data.column.index === 6) {
        data.cell.styles.textColor =
          summary.totalPoints > 0 ? [180, 83, 9] : [148, 163, 184];
      }

      if (data.column.index === 8) {
        data.cell.styles.fontStyle = 'bold';
        if (isTuntasAll) {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (isStarted) {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fillColor = [255, 251, 235];
        } else {
          data.cell.styles.textColor = [100, 116, 139];
          data.cell.styles.fillColor = [241, 245, 249];
        }
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader({
          doc,
          schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
          reportTitle,
          rightMeta: `${classFilter} | ${publishedCount} Modul LMS`,
        });
      }
    },
  });

  await drawFooterAndSignature({
    doc,
    settings,
    reportTitle,
    continuationMeta: `${classFilter} | ${publishedCount} Modul LMS`,
    legendLines: [
      'LK 1: Pemahaman Materi Ajar Mandiri | LK 2: Latihan Soal & Evaluasi Modul.',
      `Tuntas: siswa telah menyelesaikan LK 2 pada seluruh ${publishedCount} modul LMS aktif.`,
      'Berjalan: siswa sudah mengerjakan sebagian LK 1/LK 2 dan memperoleh poin LMS.',
    ],
  });

  const safeClass = classFilter.replace(/[^A-Za-z0-9_-]+/g, '_');
  const today = new Date().toISOString().slice(0, 10);
  doc.save(`Rekap_Poin_LMS_A4_${safeClass}_${today}.pdf`);
}

export async function generateMonthlyPdfReport(params: {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  monthLabel: string; // e.g., "2026-11"
  classFilter: string;
  semesterFilter: string;
  kkm?: number;
  semesterKkm?: Record<string, number>;
  classKkm?: Record<string, number>;
}) {
  const {
    settings,
    students,
    grades,
    attendance,
    monthLabel,
    classFilter,
    semesterFilter,
    kkm,
    semesterKkm,
    classKkm,
  } = params;

  const kkmLabel =
    classKkm || semesterKkm
      ? formatKkmSummaryLabel({
          classFilter,
          semester: semesterFilter,
          semesterKkm,
          classKkm,
        })
      : `KKM ${kkm ?? resolveEffectiveKkm({ className: classFilter, semester: semesterFilter })}`;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const scopedStudents =
    classFilter === 'Semua Kelas'
      ? students
      : students.filter((s) => s.className === classFilter);

  // Header Kop Sekolah
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PEMERINTAH KABUPATEN CIAMIS - DINAS PENDIDIKAN', 14, 12);
  doc.setFontSize(16);
  doc.text(settings.schoolName.toUpperCase(), 14, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.schoolAddress, 14, 25);
  doc.text(
    `Laporan Bulanan Administrasi Mata Pelajaran PJOK · Periode: ${monthLabel}`,
    14,
    30
  );

  // Metadata Box
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('REKAPITULASI CAPAIAN NILAI, DESKRIPSI OTOMATIS & KEHADIRAN SISWA', 14, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Guru Pengajar : ${settings.teacherName}`, 14, 51);
  doc.text(`NIP           : ${settings.teacherNip}`, 14, 56);
  doc.text(`Kelas         : ${classFilter}`, 160, 51);
  doc.text(`Semester      : ${semesterFilter} (${kkmLabel})`, 160, 56);

  // Aggregate summary
  const scores = scopedStudents.map((s) => s.futStats.avgTotal);
  const highest = scores.length ? Math.max(...scores) : 0;
  const lowest = scores.length ? Math.min(...scores) : 0;
  const avgAll = scores.length
    ? String(Math.round(scores.reduce((a, b) => a + b, 0) / scores.length))
    : '0';

  doc.setFillColor(241, 245, 249);
  doc.rect(14, 61, 269, 14, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`Total Siswa: ${scopedStudents.length}`, 18, 69);
  doc.text(`Nilai Tertinggi: ${highest}`, 82, 69);
  doc.text(`Nilai Terendah: ${lowest}`, 152, 69);
  doc.text(`Rata-rata Kelas: ${avgAll}`, 222, 69);

  // Student table
  const tableBody = scopedStudents.map((stu, idx) => {
    const semGrades = grades.filter(
      (g) => g.studentId === stu.id && g.semester === semesterFilter
    );
    const pVals = semGrades
      .map((g) => g.praktikScore)
      .filter((v): v is number => typeof v === 'number');
    const kVals = semGrades
      .map((g) => g.pengetahuanScore)
      .filter((v): v is number => typeof v === 'number');
    const avgP = pVals.length
      ? Math.round(pVals.reduce((a, b) => a + b, 0) / pVals.length)
      : stu.futStats.avgPraktik;
    const avgK =
      resolveUnifiedPengetahuanScore(semGrades) ??
      (kVals.length
        ? Math.round(kVals.reduce((a, b) => a + b, 0) / kVals.length)
        : stu.futStats.avgPengetahuan);
    const avgTot = Math.round((avgP + avgK) / 2);

    const bestPraktikGrade = [...semGrades]
      .filter((g) => typeof g.praktikScore === 'number')
      .sort((a, b) => (b.praktikScore ?? 0) - (a.praktikScore ?? 0))[0];
    const praktikMatLabel = bestPraktikGrade?.materialName || 'materi inti PJOK';
    const praktikDesc = getPraktikDescription(avgP, praktikMatLabel);
    const pengetahuanDesc = getPengetahuanDescription(avgK);
    const autoDesc = `Praktik: ${praktikDesc}\nPengetahuan: ${pengetahuanDesc}`;

    const monthAtt = attendance.filter(
      (a) => a.studentId === stu.id && a.date.startsWith(monthLabel)
    );
    const hadir = monthAtt.filter(
      (a) => a.status === 'Hadir' || a.status === 'Terlambat'
    ).length;
    const izinSakit = monthAtt.filter(
      (a) => a.status === 'Izin' || a.status === 'Sakit'
    ).length;
    const alpa = monthAtt.filter((a) => a.status === 'Alpa').length;

    return [
      String(idx + 1),
      stu.nis,
      stu.name,
      stu.className,
      String(avgP),
      String(avgK),
      String(avgTot),
      `${hadir}H / ${izinSakit}I / ${alpa}A`,
      autoDesc,
    ];
  });

  autoTable(doc, {
    startY: 80,
    head: [
      [
        'No',
        'NISN',
        'Nama Siswa',
        'Kelas',
        'Praktik',
        'Pengetahuan',
        'Rata2',
        'Kehadiran',
        'Deskripsi Otomatis (Praktik & Pengetahuan)',
      ],
    ],
    body: tableBody,
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 22 },
      2: { cellWidth: 42 },
      3: { halign: 'center', cellWidth: 14 },
      4: { halign: 'center', cellWidth: 15 },
      5: { halign: 'center', cellWidth: 21 },
      6: { halign: 'center', cellWidth: 14 },
      7: { halign: 'center', cellWidth: 24 },
      8: { cellWidth: 'auto' },
    },
  });

  // Signature block
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 150;
  let drawSigY = finalY + 12;
  if (drawSigY > 158) {
    doc.addPage();
    drawSigY = 24;
  }

  const mPrincipalName = sanitizePdfText((settings.principalName || '').trim());
  const mPrincipalNip = sanitizePdfText((settings.principalNip || '').trim());
  const mDigW = 90;
  const mDigH = 24.5;
  const mDigX = doc.internal.pageSize.getWidth() - 14 - mDigW;
  const mDigY = drawSigY + 8.5;
  const mBottomY = mDigY + mDigH;

  if (mPrincipalName || mPrincipalNip) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    doc.text('Mengetahui,', 18, drawSigY + 1.5);
    doc.text('Kepala Sekolah,', 18, drawSigY + 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    const pText = mPrincipalName || '( ........................................ )';
    doc.text(pText, 18, mBottomY - 5.2);
    const pW = Math.min(72, Math.max(40, doc.getTextWidth(pText) + 2));
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    doc.line(18, mBottomY - 4.1, 18 + pW, mBottomY - 4.1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIP. ${mPrincipalNip || '..................................'}`, 18, mBottomY - 0.6);
  }

  const mTeacherName = sanitizePdfText(settings.teacherName || 'Guru PJOK');
  const mTeacherNip = sanitizePdfText(settings.teacherNip || '-');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Ciamis, ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}`,
    mDigX + mDigW,
    drawSigY + 1.5,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(30, 41, 59);
  doc.text('Guru Mata Pelajaran PJOK', mDigX + mDigW, drawSigY + 5.8, { align: 'right' });

  const mQrDataUrl = await generateTeacherDigitalSignatureQrDataUrl({
    documentTitle: 'Laporan Bulanan PJOK',
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName: mTeacherName,
    teacherNip: mTeacherNip,
    extraLines: [`Bulan: ${monthLabel}`, `Kelas: ${classFilter}`],
  });

  drawTeacherDigitalSignatureCard({
    doc,
    x: mDigX,
    y: mDigY,
    width: mDigW,
    height: mDigH,
    teacherName: mTeacherName,
    teacherNip: mTeacherNip,
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    qrDataUrl: mQrDataUrl,
  });

  const safeClass = classFilter.replace(/\s+/g, '_');
  doc.save(`Laporan_Bulanan_PJOK_SMPN2Ciamis_${monthLabel}_${safeClass}.pdf`);
}

export async function exportPjokAgendaToPdf(params: {
  settings: SchoolSettings;
  entries: PjokAgendaEntry[];
  periodMode: 'daily' | 'monthly' | 'semester';
  periodLabel: string;
  classFilter: string;
}) {
  const { settings, entries, periodMode, periodLabel, classFilter } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoPng = await loadLogoPngDataUrl(settings.logoUrl);

  const sortedEntries = [...entries].sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.className.localeCompare(b.className, 'id', { numeric: true });
  });

  const periodModeTitle =
    periodMode === 'daily'
      ? 'HARIAN (PER HARI)'
      : periodMode === 'monthly'
        ? 'BULANAN (PER BULAN)'
        : 'SEMESTERAN (PER SEMESTER)';

  const uniqueClasses = new Set(sortedEntries.map((e) => e.className));
  const totalPresent = sortedEntries.reduce((sum, e) => sum + e.presentCount, 0);
  const avgPresent = sortedEntries.length
    ? String(Math.round(totalPresent / sortedEntries.length))
    : '0';

  const entriesWithTotals = sortedEntries.filter(
    (e) => typeof e.totalStudentsCount === 'number' && e.totalStudentsCount > 0
  );
  const avgAttendancePct = entriesWithTotals.length
    ? `${Math.round(
        (entriesWithTotals.reduce(
          (sum, e) =>
            sum +
            Math.min(1, e.presentCount / Math.max(1, e.totalStudentsCount || 1)),
          0
        ) /
          entriesWithTotals.length) *
          100
      )}%`
    : '-';

  const withNotesCount = sortedEntries.filter(
    (e) => (e.teachingNotes || '').trim().length > 0
  ).length;

  const firstTableStartY = drawExecutiveFirstPageHeader({
    doc,
    settings,
    logoPng,
    kickerLabel: 'AGENDA PEMBELAJARAN & JURNAL MENGAJAR PJOK',
    badgeLabel: `LAPORAN ${periodMode === 'daily' ? 'HARIAN' : periodMode === 'monthly' ? 'BULANAN' : 'SEMESTER'}`,
    reportTitle: `AGENDA PEMBELAJARAN MATA PELAJARAN PJOK (${periodModeTitle})`,
    reportSubtitle:
      'Rekapitulasi tanggal mengajar, materi sesuai jadwal kelas, kehadiran siswa berdasarkan absensi, dan catatan pembelajaran.',
    leftMeta: [
      { label: 'Periode Laporan', value: periodLabel },
      { label: 'Filter Kelas', value: classFilter || 'Semua Kelas' },
      { label: 'Guru Pengajar', value: settings.teacherName || 'Guru PJOK' },
    ],
    rightMeta: [
      { label: 'Semester Aktif', value: settings.activeSemester || '-' },
      { label: 'NIP Guru', value: settings.teacherNip || '-' },
      { label: 'Jumlah Entri', value: `${sortedEntries.length} Pertemuan` },
    ],
    kpiCards: [
      {
        label: 'TOTAL PERTEMUAN',
        value: `${sortedEntries.length} Sesi`,
        sublabel: `${uniqueClasses.size} kelas tercatat`,
        accent: 'emerald',
      },
      {
        label: 'RATA-RATA HADIR',
        value: `${avgPresent} Siswa`,
        sublabel:
          avgAttendancePct !== '-'
            ? `Persentase absen ${avgAttendancePct}`
            : 'Per sesi pembelajaran',
        accent: 'slate',
      },
      {
        label: 'TOTAL KEHADIRAN',
        value: `${totalPresent} Siswa`,
        sublabel: 'Akumulasi siswa hadir sesuai absen',
        accent: 'emerald',
      },
      {
        label: 'CATATAN TEREKAM',
        value: `${withNotesCount}/${sortedEntries.length}`,
        sublabel: 'Pertemuan memiliki catatan guru',
        accent: 'amber',
      },
    ],
  });

  const tableBody =
    sortedEntries.length > 0
      ? sortedEntries.map((item, idx) => {
          const dateLabel = formatIndonesianDateLabel(item.date);
          const classSlotInfo = item.scheduleSlotLabel
            ? `${item.className}\n${sanitizePdfText(item.scheduleSlotLabel)}`
            : item.className;
          const totalCap =
            typeof item.totalStudentsCount === 'number' &&
            item.totalStudentsCount > 0
              ? `${item.presentCount} / ${item.totalStudentsCount} Siswa`
              : `${item.presentCount} Siswa`;
          const attendanceCell = item.attendanceSummaryText
            ? `${totalCap}\n${sanitizePdfText(item.attendanceSummaryText)}`
            : totalCap;

          return [
            String(idx + 1),
            dateLabel,
            classSlotInfo,
            sanitizePdfText(item.materialTaught),
            attendanceCell,
            sanitizePdfText(item.teachingNotes || '-'),
            sanitizePdfText(item.teacherName || settings.teacherName || '-'),
          ];
        })
      : [
          [
            '-',
            '-',
            '-',
            'Belum ada agenda pembelajaran PJOK pada periode dan filter kelas yang dipilih.',
            '-',
            '-',
            '-',
          ],
        ];

  autoTable(doc, {
    startY: firstTableStartY,
    margin: { top: 20, left: 12, right: 12, bottom: 18 },
    head: [
      [
        'No',
        'Hari / Tanggal',
        'Kelas & Jam Jadwal',
        'Materi yang Diajarkan',
        'Hadir (Sesuai Absen)',
        'Catatan Pembelajaran',
        'Guru / Paraf',
      ],
    ],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'left',
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 33 },
      2: { cellWidth: 36, fontStyle: 'bold' },
      3: { cellWidth: 56 },
      4: { cellWidth: 40 },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 30 },
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader({
          doc,
          schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
          reportTitle: 'AGENDA PEMBELAJARAN PJOK',
          rightMeta: `${periodLabel} | ${classFilter || 'Semua Kelas'}`,
        });
      }
    },
  });

  await drawFooterAndSignature({
    doc,
    settings,
    reportTitle: 'AGENDA PEMBELAJARAN PJOK',
    continuationMeta: `${periodLabel} | ${classFilter || 'Semua Kelas'}`,
    legendLines: [
      `Periode Laporan: ${periodLabel} (${periodModeTitle})`,
      'Materi pembelajaran disinkronkan dengan Jadwal Pelajaran PJOK per kelas.',
      'Jumlah siswa hadir disinkronkan dari data absensi kelas pada tanggal terkait.',
    ],
  });

  const safePeriod = periodLabel
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const safeClass = (classFilter || 'Semua_Kelas')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  doc.save(`Agenda_Pembelajaran_PJOK_${periodMode}_${safePeriod}_${safeClass}.pdf`);
}

export async function exportTeachingResourcesToPdf(params: {
  settings: SchoolSettings;
  resources: TeachingResourceItem[];
  availableMaterials: { code: string; name: string }[];
  filterLabel?: string;
}): Promise<void> {
  const { settings, resources, availableMaterials, filterLabel = 'Semua Jenjang & Tipe' } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoPng = await loadLogoPngDataUrl(settings.logoUrl);

  const matMap = new Map(availableMaterials.map((m) => [m.code, m.name]));
  const bukuGuruCount = resources.filter((r) => r.bookType === 'BUKU_GURU').length;
  const bukuSiswaCount = resources.filter((r) => r.bookType === 'BUKU_SISWA').length;

  const startY = drawExecutiveFirstPageHeader({
    doc,
    settings,
    logoPng,
    kickerLabel: 'Katalog Sumber Ajar PJOK',
    badgeLabel: 'KURIKULUM MERDEKA',
    reportTitle: 'DAFTAR BUKU & SUMBER BELAJAR PJOK',
    reportSubtitle:
      'Kompilasi Buku Panduan Guru, Buku Siswa, Modul Ajar, dan Tautan Resmi Kurikulum Merdeka (Fase D)',
    leftMeta: [
      { label: 'Satuan Pend.', value: settings.schoolName || 'SMP Negeri 2 Ciamis' },
      { label: 'Guru PJOK', value: settings.teacherName || '-' },
      { label: 'Semester Aktif', value: settings.activeSemester || '-' },
    ],
    rightMeta: [
      { label: 'Filter Katalog', value: filterLabel },
      { label: 'Kurikulum', value: 'Kurikulum Merdeka (Fase D)' },
      { label: 'Jumlah Sumber', value: `${resources.length} Dokumen / Link` },
    ],
    kpiCards: [
      { label: 'TOTAL SUMBER', value: String(resources.length), sublabel: 'Buku & tautan aktif', accent: 'slate' },
      { label: 'BUKU GURU', value: String(bukuGuruCount), sublabel: 'Panduan pendidik', accent: 'emerald' },
      { label: 'BUKU SISWA', value: String(bukuSiswaCount), sublabel: 'Teks peserta didik', accent: 'amber' },
      {
        label: 'LAINNYA',
        value: String(Math.max(0, resources.length - bukuGuruCount - bukuSiswaCount)),
        sublabel: 'Modul, panduan & media',
        accent: 'slate',
      },
    ],
  });

  const body =
    resources.length > 0
      ? resources.map((r, idx) => {
          const matLabels =
            r.materialCodes.length > 0
              ? r.materialCodes
                  .slice(0, 4)
                  .map((c) => matMap.get(c) || c)
                  .join(', ') + (r.materialCodes.length > 4 ? ` (+${r.materialCodes.length - 4})` : '')
              : 'Lintas Materi';
          return [
            String(idx + 1),
            sanitizePdfText(r.title),
            sanitizePdfText(TEACHING_RESOURCE_TYPE_LABELS[r.bookType] || r.bookType),
            sanitizePdfText(TEACHING_RESOURCE_GRADE_LABELS[r.gradeLevel] || r.gradeLevel),
            sanitizePdfText(`${r.publisher}${r.year ? ` (${r.year})` : ''}`),
            sanitizePdfText(matLabels),
            sanitizePdfText(r.url),
          ];
        })
      : [['-', 'Belum ada sumber ajar pada filter yang dipilih.', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY,
    margin: { top: 20, left: 12, right: 12, bottom: 18 },
    head: [['No', 'Judul Buku / Sumber', 'Jenis', 'Jenjang', 'Penerbit / Tahun', 'Materi Terkait', 'Tautan Resmi']],
    body,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 64, fontStyle: 'bold' },
      2: { cellWidth: 25 },
      3: { cellWidth: 26 },
      4: { cellWidth: 46 },
      5: { cellWidth: 48 },
      6: { cellWidth: 'auto', textColor: [4, 120, 87] },
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader({
          doc,
          schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
          reportTitle: 'DAFTAR BUKU & SUMBER BELAJAR PJOK',
          rightMeta: filterLabel,
        });
      }
    },
  });

  await drawFooterAndSignature({
    doc,
    settings,
    reportTitle: 'DAFTAR BUKU & SUMBER BELAJAR PJOK',
    continuationMeta: filterLabel,
    legendLines: [
      'Sumber resmi utama dapat diakses gratis melalui portal SIBI Kemendikdasmen / Kemendikbudristek.',
      'Guru dapat menambahkan modul ajar, artikel, atau tautan video mandiri melalui menu Sumber Ajar.',
    ],
  });

  doc.save(`Katalog_Sumber_Ajar_PJOK_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportAiTeachingReferenceToPdf(params: {
  settings: SchoolSettings;
  records: AiReferenceRecord[];
  title?: string;
}): Promise<void> {
  const { settings, records, title } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoPng = await loadLogoPngDataUrl(settings.logoUrl);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const usableW = pageWidth - marginX * 2;
  const reportTitle = title || 'REFERENSI BAHAN AJAR PJOK (AI)';

  let cursorY = drawExecutiveFirstPageHeader({
    doc,
    settings,
    logoPng,
    kickerLabel: 'Asisten Kurikulum PJOK',
    badgeLabel: 'REFERENSI AI',
    reportTitle,
    reportSubtitle:
      'Ringkasan rekomendasi bahan ajar, kegiatan pembelajaran, asesmen, dan sumber rujukan PJOK Kurikulum Merdeka',
    leftMeta: [
      { label: 'Satuan Pend.', value: settings.schoolName || 'SMP Negeri 2 Ciamis' },
      { label: 'Guru PJOK', value: settings.teacherName || '-' },
      { label: 'Semester Aktif', value: settings.activeSemester || '-' },
    ],
    rightMeta: [
      { label: 'Jumlah Catatan', value: `${records.length} Referensi` },
      { label: 'Kurikulum', value: 'Kurikulum Merdeka (Fase D)' },
      {
        label: 'Tanggal Cetak',
        value: new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      },
    ],
    kpiCards: [
      { label: 'REFERENSI', value: String(records.length), sublabel: 'Tersimpan di dokumen', accent: 'emerald' },
      {
        label: 'JENJANG',
        value:
          records.length === 1
            ? TEACHING_RESOURCE_GRADE_LABELS[records[0].gradeLevel]
            : 'Fase D SMP',
        sublabel: 'Kelas VII - IX',
        accent: 'slate',
      },
      {
        label: 'MATERI',
        value:
          records.length === 1 && records[0].materialName
            ? records[0].materialName.slice(0, 18)
            : 'Multi Topik',
        sublabel: 'Sesuai permintaan guru',
        accent: 'amber',
      },
    ],
  });

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - 20) {
      doc.addPage();
      drawContinuationHeader({
        doc,
        schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
        reportTitle,
        rightMeta: settings.activeSemester || 'Kurikulum Merdeka',
      });
      cursorY = 23;
    }
  };

  records.forEach((rec, recIdx) => {
    ensureSpace(26);

    // Header band per Q&A record
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, cursorY, usableW, 13, 1.6, 1.6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text(
      fitTextToWidth(
        doc,
        `${recIdx + 1}. ${rec.topic || 'Referensi Pembelajaran PJOK'}`,
        usableW - 6
      ),
      marginX + 3,
      cursorY + 5.6
    );

    const dateLabel = new Date(rec.createdAt).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      fitTextToWidth(
        doc,
        `${TEACHING_RESOURCE_GRADE_LABELS[rec.gradeLevel]}${rec.materialName ? ` | Materi: ${rec.materialName}` : ''} | ${dateLabel}`,
        usableW - 6
      ),
      marginX + 3,
      cursorY + 10.3
    );
    cursorY += 16;

    // Prompt block
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    ensureSpace(8);
    doc.text('Pertanyaan Guru:', marginX, cursorY);
    cursorY += 4.2;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.3);
    doc.setTextColor(30, 41, 59);
    const promptLines = doc.splitTextToSize(sanitizePdfText(rec.prompt), usableW - 4) as string[];
    promptLines.forEach((line) => {
      ensureSpace(5);
      doc.text(line, marginX + 2, cursorY);
      cursorY += 4.2;
    });
    cursorY += 2.5;

    // Answer body (simple markdown lines)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(5, 150, 105);
    ensureSpace(7);
    doc.text('Rekomendasi Referensi Ajar:', marginX, cursorY);
    cursorY += 4.5;

    const rawLines = String(rec.answer ?? '').split(/\r?\n/);
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        cursorY += 2.2;
        continue;
      }

      const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
      if (headingMatch) {
        ensureSpace(8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.9);
        doc.setTextColor(15, 23, 42);
        const headingText = sanitizePdfText(headingMatch[1].replace(/\*\*/g, ''));
        const wrapped = doc.splitTextToSize(headingText, usableW) as string[];
        wrapped.forEach((l) => {
          ensureSpace(5.2);
          doc.text(l, marginX, cursorY);
          cursorY += 4.6;
        });
        continue;
      }

      const isBullet = /^[-*•]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed);
      const cleanLine = sanitizePdfText(
        trimmed.replace(/^[-*•]\s+/, '- ').replace(/\*\*/g, '')
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      const indent = isBullet ? 3.5 : 0;
      const wrapped = doc.splitTextToSize(cleanLine, usableW - indent) as string[];
      wrapped.forEach((l) => {
        ensureSpace(4.8);
        doc.text(l, marginX + indent, cursorY);
        cursorY += 4.2;
      });
    }

    cursorY += 6;
    if (recIdx < records.length - 1) {
      ensureSpace(4);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(marginX, cursorY - 2, pageWidth - marginX, cursorY - 2);
      cursorY += 3;
    }
  });

  // Update lastAutoTable position workaround for signature placement
  (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable = {
    finalY: Math.min(cursorY, pageHeight - 52),
  };

  await drawFooterAndSignature({
    doc,
    settings,
    reportTitle,
    continuationMeta: settings.activeSemester || 'Kurikulum Merdeka',
    legendLines: [
      'Dokumen disusun menggunakan fitur Asisten Referensi Ajar AI pada Portal PJOK.',
      'Guru diharapkan meninjau dan menyesuaikan aktivitas dengan kondisi sarana, prasarana, dan keamanan peserta didik.',
    ],
  });

  const slug =
    records.length === 1
      ? records[0].topic
          .replace(/[^A-Za-z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 36)
      : `Kumpulan_${records.length}_Referensi`;
  doc.save(`Referensi_Ajar_PJOK_AI_${slug || 'Dokumen'}.pdf`);
}


