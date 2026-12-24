import type jsPDF from 'jspdf';
import QRCode from 'qrcode';

export interface TeacherDigitalSignatureQrParams {
  documentTitle: string;
  schoolName: string;
  teacherName: string;
  teacherNip?: string;
  dateIso?: string;
  extraLines?: string[];
}

function cleanText(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function fitLine(doc: jsPDF, text: string, maxWidth: number): string {
  const cleaned = cleanText(text);
  if (!cleaned || maxWidth <= 0) return '';
  if (doc.getTextWidth(cleaned) <= maxWidth) return cleaned;
  let out = cleaned;
  while (out.length > 1 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

/**
 * Generates a high-contrast dark-emerald QR Code data URL encoding the digital
 * signature verification payload for a teacher-signed PJOK PDF document.
 */
export async function generateTeacherDigitalSignatureQrDataUrl(
  params: TeacherDigitalSignatureQrParams
): Promise<string | null> {
  try {
    const todayIso = params.dateIso || new Date().toISOString().slice(0, 10);
    const school = cleanText(params.schoolName) || 'SMP Negeri 2 Ciamis';
    const teacher = cleanText(params.teacherName) || 'Guru Mata Pelajaran PJOK';
    const nip = cleanText(params.teacherNip) || '-';
    const extras = (params.extraLines || [])
      .map((line) => cleanText(line))
      .filter(Boolean);

    const payload = [
      'TTD DIGITAL DOKUMEN PJOK',
      cleanText(params.documentTitle) || 'Dokumen PJOK',
      school,
      ...extras,
      `Guru: ${teacher}`,
      `NIP: ${nip}`,
      `Tgl: ${todayIso}`,
    ].join(' | ');

    return await QRCode.toDataURL(payload, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#ffffff' },
    });
  } catch {
    return null;
  }
}

export interface DrawTeacherDigitalSignatureCardParams {
  doc: jsPDF;
  x: number;
  y: number;
  width?: number;
  height?: number;
  teacherName: string;
  teacherNip?: string;
  schoolName?: string;
  qrDataUrl: string | null;
  /** Optional small caption above teacher name (defaults to electronic signature notice). */
  caption?: string;
  /** Optional bottom hint text (defaults to QR verification note when height allows). */
  hint?: string;
}

/**
 * Renders the emerald QR-verified digital signature card matching the individual
 * PJOK student report card layout. Automatically scales QR box, badge pill,
 * typography, and vertical centering to fit cleanly at any target card size.
 */
export function drawTeacherDigitalSignatureCard({
  doc,
  x,
  y,
  width = 86,
  height = 24.5,
  teacherName,
  teacherNip,
  schoolName = 'SMP Negeri 2 Ciamis',
  qrDataUrl,
  caption,
  hint,
}: DrawTeacherDigitalSignatureCardParams): void {
  const safeTeacher = cleanText(teacherName) || 'Guru Mata Pelajaran PJOK';
  const safeNip = cleanText(teacherNip);
  const safeSchool = cleanText(schoolName) || 'SMP Negeri 2 Ciamis';

  const isNarrow = width < 64;
  const tier: 'standard' | 'compact' | 'ultra' =
    height >= 21.5 ? 'standard' : height >= 16.5 ? 'compact' : 'ultra';

  const padX = tier === 'ultra' ? 1.8 : isNarrow ? 1.9 : tier === 'compact' ? 2.2 : 2.8;
  const padY = tier === 'ultra' ? 1.5 : isNarrow ? 1.9 : tier === 'compact' ? 2.0 : 2.6;
  const radius = tier === 'ultra' ? 1.4 : isNarrow ? 1.5 : 2.2;

  // Outer emerald card
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(tier === 'ultra' ? 0.28 : 0.36);
  doc.roundedRect(x, y, width, height, radius, radius, 'FD');

  // Square QR box vertically centered on left
  const maxQrByHeight = Math.max(8, height - padY * 2);
  const maxQrByWidth = width * (isNarrow ? 0.265 : 0.27);
  const qrSize = Math.min(maxQrByHeight, maxQrByWidth);
  const qrX = x + padX;
  const qrY = y + (height - qrSize) / 2;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.25);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 1.0, 1.0, 'FD');

  if (qrDataUrl) {
    try {
      const imgPad = qrSize >= 14 ? 0.6 : 0.4;
      doc.addImage(
        qrDataUrl,
        'PNG',
        qrX + imgPad,
        qrY + imgPad,
        qrSize - imgPad * 2,
        qrSize - imgPad * 2
      );
    } catch {
      // Ignore image placement failure
    }
  }

  // Right-side verification content area
  const textGap = tier === 'ultra' ? 1.9 : isNarrow ? 2.0 : tier === 'compact' ? 2.5 : 3.2;
  const rightPad = tier === 'ultra' ? 1.6 : isNarrow ? 1.8 : 2.4;
  const tx = qrX + qrSize + textGap;
  const tMaxW = Math.max(16, x + width - tx - rightPad);

  // Typography metrics per tier (sized accurately to fit both width and height)
  const showHint = tier === 'standard' || (tier === 'compact' && height >= 18.0);
  const useShortPill = isNarrow || tier === 'ultra';
  const pillLabel = useShortPill ? 'TTD DIGITAL' : 'TANDA TANGAN DIGITAL';

  const pillFontSize =
    tier === 'ultra' ? 3.8 : isNarrow ? 4.0 : tier === 'compact' ? 4.4 : 4.9;
  const pillH =
    tier === 'ultra' ? 2.9 : isNarrow ? 3.2 : tier === 'compact' ? 3.5 : 4.0;
  const captionFontSize =
    tier === 'ultra' ? 4.1 : isNarrow ? 4.4 : tier === 'compact' ? 4.8 : 5.4;
  const nameFontSize =
    tier === 'ultra' ? 5.4 : isNarrow ? 5.8 : tier === 'compact' ? 6.5 : 7.3;
  const nipFontSize =
    tier === 'ultra' ? 4.4 : isNarrow ? 4.7 : tier === 'compact' ? 5.3 : 5.9;
  const hintFontSize = isNarrow ? 4.0 : tier === 'compact' ? 4.4 : 5.0;

  // Vertical spacing between text baselines (measured from pill top)
  const gapAfterPill = tier === 'ultra' ? 2.2 : isNarrow ? 2.4 : tier === 'compact' ? 2.7 : 3.1;
  const gapCaptionToName = tier === 'ultra' ? 2.5 : isNarrow ? 2.7 : tier === 'compact' ? 3.0 : 3.7;
  const gapNameToNip = tier === 'ultra' ? 2.2 : isNarrow ? 2.5 : tier === 'compact' ? 2.8 : 3.3;
  const gapNipToHint = isNarrow ? 2.4 : tier === 'compact' ? 2.6 : 3.3;

  // Total visual height of text stack to center it vertically inside the card
  const stackH =
    pillH +
    gapAfterPill +
    gapCaptionToName +
    gapNameToNip +
    (showHint ? gapNipToHint + 0.5 : 0.4);
  const pillY = y + Math.max(padY * 0.85, (height - stackH) / 2);

  // Badge pill sized accurately from rendered label width
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(pillFontSize);
  const pillW = Math.min(tMaxW, Math.max(useShortPill ? 20 : 30, doc.getTextWidth(pillLabel) + 4.0));
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(tx, pillY, pillW, pillH, 0.9, 0.9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(pillLabel, tx + pillW / 2, pillY + pillH * 0.68, { align: 'center' });

  // Caption line
  const capY = pillY + pillH + gapAfterPill;
  const defaultCap =
    tier === 'ultra' || isNarrow
      ? 'Ditandatangani elektronik:'
      : 'Ditandatangani secara elektronik oleh:';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(captionFontSize);
  doc.setTextColor(6, 95, 70);
  doc.text(fitLine(doc, caption || defaultCap, tMaxW), tx, capY);

  // Teacher Name line
  const nameY = capY + gapCaptionToName;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(nameFontSize);
  doc.setTextColor(15, 23, 42);
  doc.text(fitLine(doc, safeTeacher, tMaxW), tx, nameY);

  // NIP line (measure prefix & value at NIP font metrics so truncation is exact)
  const nipY = nameY + gapNameToNip;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(nipFontSize);
  doc.setTextColor(51, 65, 85);
  const hasRealNip =
    Boolean(safeNip) &&
    safeNip !== '-' &&
    !/^[_\s.]+$/.test(safeNip);
  if (hasRealNip) {
    const prefix = 'NIP. ';
    const prefixW = doc.getTextWidth(prefix);
    doc.text(`${prefix}${fitLine(doc, safeNip, tMaxW - prefixW)}`, tx, nipY);
  } else {
    doc.text(fitLine(doc, safeSchool, tMaxW), tx, nipY);
  }

  // Optional QR verification hint
  if (showHint) {
    const hintY = nipY + gapNipToHint;
    const defaultHint = isNarrow
      ? 'Pindai QR untuk verifikasi.'
      : 'Pindai kode QR untuk verifikasi dokumen.';
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(hintFontSize);
    doc.setTextColor(5, 150, 105);
    doc.text(fitLine(doc, hint || defaultHint, tMaxW), tx, hintY);
  }
}
