import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { resolveCloudMediaUrl } from '../components/CloudImage.tsx';
import type {
  ExamQuestion,
  ExamSettings,
  SchoolSettings,
  StudentRecord,
} from '../types.ts';
import { formatIndonesianDateLabel } from './pjokSchedule.ts';
import { sanitizePdfText } from './pdfExport.ts';
import {
  drawTeacherDigitalSignatureCard,
  generateTeacherDigitalSignatureQrDataUrl,
} from './pdfDigitalSignature.ts';

export type ExamPacketCode = 'A' | 'B' | 'C' | 'D';
export const EXAM_PACKET_CODES: readonly ExamPacketCode[] = ['A', 'B', 'C', 'D'];
export const ANSWER_LETTERS = ['A', 'B', 'C', 'D'] as const;
export type AnswerLetter = (typeof ANSWER_LETTERS)[number];

export interface OfflineExamPacketItem {
  number: number; // 1-based display number on printed sheet
  questionId: string;
  topic: string;
  question: string;
  /** Shuffled options [A, B, C, D] for display */
  options: [string, string, string, string];
  /** Maps display option index (0..3) -> original question option index (0..3) */
  optionIndexMap: [number, number, number, number];
  /** Display index (0..3) of the correct answer for this packet */
  correctDisplayIndex: 0 | 1 | 2 | 3;
  correctLetter: AnswerLetter;
  originalCorrectIndex: 0 | 1 | 2 | 3;
  explanation?: string;
}

export interface OfflineExamPacket {
  packetCode: ExamPacketCode;
  seedKey: string;
  seedShort: string;
  examVersion: number;
  totalQuestions: number;
  items: OfflineExamPacketItem[];
}

function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function computeBankSignature(questions: readonly ExamQuestion[]): string {
  const sortedIds = [...questions]
    .map((q) => `${q.id}:${q.correctIndex}`)
    .sort()
    .join(',');
  return hashString32(sortedIds).toString(16).toUpperCase().padStart(8, '0');
}

/**
 * Generates a deterministic shuffled exam packet (A, B, C, or D).
 * Both the question order and each question's 4 answer options (A-D)
 * are deterministically shuffled per packet code so printing Paket A-D
 * or scanning an LJK later always resolves to the exact same answer key.
 */
export function buildOfflineExamPacket(params: {
  questions: readonly ExamQuestion[];
  questionCount: number;
  packetCode: ExamPacketCode;
  examVersion?: number;
  customSeed?: string;
}): OfflineExamPacket {
  const { questions, packetCode } = params;
  const examVersion = Math.max(1, Math.round(params.examVersion ?? 1));
  const safeBank = questions.filter(
    (q) => q && q.question && Array.isArray(q.options) && q.options.length >= 4
  );
  const count = Math.max(
    1,
    Math.min(safeBank.length || 1, Math.round(params.questionCount || 20))
  );
  const bankSig = computeBankSignature(safeBank);
  const seedKey = `${examVersion}|${count}|${packetCode}|${bankSig}|${params.customSeed || 'std'}`;
  const seedNum = hashString32(seedKey);
  const seedShort = seedNum.toString(16).toUpperCase().padStart(6, '0').slice(0, 6);
  const rng = createMulberry32(seedNum);

  // Sort deterministically before shuffling so bank array ordering never causes drift
  const canonicalBank = [...safeBank].sort((a, b) =>
    a.id.localeCompare(b.id, 'en')
  );
  const pickedQuestions = seededShuffle(canonicalBank, rng).slice(0, count);

  const items: OfflineExamPacketItem[] = pickedQuestions.map((q, idx) => {
    const qRng = createMulberry32(
      hashString32(`${seedKey}|q:${q.id}|i:${idx}`)
    );
    const origIndices = seededShuffle([0, 1, 2, 3] as const, qRng) as [
      number,
      number,
      number,
      number,
    ];
    const shuffledOptions: [string, string, string, string] = [
      q.options[origIndices[0]] ?? '',
      q.options[origIndices[1]] ?? '',
      q.options[origIndices[2]] ?? '',
      q.options[origIndices[3]] ?? '',
    ];
    const origCorrect: 0 | 1 | 2 | 3 =
      q.correctIndex === 1 || q.correctIndex === 2 || q.correctIndex === 3
        ? q.correctIndex
        : 0;
    const foundPos = origIndices.indexOf(origCorrect);
    const correctDisplayIndex: 0 | 1 | 2 | 3 =
      foundPos === 1 || foundPos === 2 || foundPos === 3 ? foundPos : 0;

    return {
      number: idx + 1,
      questionId: q.id,
      topic: q.topic || 'PJOK',
      question: q.question,
      options: shuffledOptions,
      optionIndexMap: origIndices,
      correctDisplayIndex,
      correctLetter: ANSWER_LETTERS[correctDisplayIndex],
      originalCorrectIndex: origCorrect,
      explanation: q.explanation,
    };
  });

  return {
    packetCode,
    seedKey,
    seedShort,
    examVersion,
    totalQuestions: items.length,
    items,
  };
}

export function buildAllOfflineExamPackets(params: {
  questions: readonly ExamQuestion[];
  questionCount: number;
  examVersion?: number;
  customSeed?: string;
}): Record<ExamPacketCode, OfflineExamPacket> {
  return {
    A: buildOfflineExamPacket({ ...params, packetCode: 'A' }),
    B: buildOfflineExamPacket({ ...params, packetCode: 'B' }),
    C: buildOfflineExamPacket({ ...params, packetCode: 'C' }),
    D: buildOfflineExamPacket({ ...params, packetCode: 'D' }),
  };
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return null;
  if (cleanUrl.startsWith('data:image/')) return cleanUrl;
  try {
    const resolved = await resolveCloudMediaUrl(cleanUrl);
    if (!resolved) return null;
    const res = await fetch(resolved, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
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
  const lines = doc.splitTextToSize(clean, Math.max(8, maxWidth));
  return String(lines[0] ?? clean);
}

function drawScanCornerMarkers(
  doc: jsPDF,
  pageWidth: number,
  pageHeight: number
) {
  const size = 4.2;
  const offset = 4.5;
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
  // Subtle alignment frame
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  const inset = offset + size + 1.2;
  doc.rect(inset, inset, pageWidth - inset * 2, pageHeight - inset * 2);
}

const PACKET_ACCENT: Record<
  ExamPacketCode,
  { rgb: [number, number, number]; light: [number, number, number] }
> = {
  A: { rgb: [5, 150, 105], light: [236, 253, 245] }, // Emerald
  B: { rgb: [2, 132, 199], light: [240, 249, 255] }, // Sky
  C: { rgb: [217, 119, 6], light: [255, 251, 235] }, // Amber
  D: { rgb: [124, 58, 237], light: [245, 243, 255] }, // Violet
};

function sanitizeFilename(input: string): string {
  return sanitizePdfText(input)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

/**
 * Draws a single packet's Lembar Soal (Question Sheet) into `doc`,
 * starting on a new page if `addNewPage` is true.
 */
function renderQuestionPacketPages(params: {
  doc: jsPDF;
  packet: OfflineExamPacket;
  settings: SchoolSettings;
  examSettings: ExamSettings;
  logoDataUrl: string | null;
  qrDataUrl: string | null;
  classLabel: string;
  dateStr: string;
  addNewPageBefore: boolean;
}) {
  const {
    doc,
    packet,
    settings,
    examSettings,
    logoDataUrl,
    qrDataUrl,
    classLabel,
    dateStr,
    addNewPageBefore,
  } = params;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;
  const accent = PACKET_ACCENT[packet.packetCode];

  if (addNewPageBefore) doc.addPage();

  const drawTopHeader = (isFirstPage: boolean): number => {
    if (isFirstPage) {
      // Top colored accent bar
      doc.setFillColor(...accent.rgb);
      doc.roundedRect(marginX, 10, contentW, 2.2, 0.8, 0.8, 'F');

      const headY = 14;
      const logoSize = 15;
      if (logoDataUrl) {
        try {
          const fmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(logoDataUrl, fmt, marginX, headY + 0.5, logoSize, logoSize);
        } catch {
          doc.setFillColor(...accent.light);
          doc.roundedRect(marginX, headY + 0.5, logoSize, logoSize, 2, 2, 'F');
        }
      } else {
        doc.setFillColor(...accent.light);
        doc.roundedRect(marginX, headY + 0.5, logoSize, logoSize, 2, 2, 'F');
      }

      // Big Paket Badge on right
      const badgeW = 28;
      const badgeH = 16;
      const badgeX = pageWidth - marginX - badgeW;
      doc.setFillColor(...accent.rgb);
      doc.roundedRect(badgeX, headY, badgeW, badgeH, 2.2, 2.2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('NASKAH SOAL', badgeX + badgeW / 2, headY + 4.8, {
        align: 'center',
      });
      doc.setFontSize(14);
      doc.text(`PAKET ${packet.packetCode}`, badgeX + badgeW / 2, headY + 12.2, {
        align: 'center',
      });

      const qrSize = 16;
      const qrX = badgeX - qrSize - 2.5;
      if (qrDataUrl) {
        try {
          doc.addImage(qrDataUrl, 'PNG', qrX, headY, qrSize, qrSize);
        } catch {
          // ignore
        }
      }

      const textX = marginX + logoSize + 3.5;
      const textMaxW = qrX - textX - 3;
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(
        fitSingleLine(doc, settings.schoolName.toUpperCase(), textMaxW),
        textX,
        headY + 4.5
      );
      doc.setFontSize(9.5);
      doc.setTextColor(...accent.rgb);
      doc.text(
        fitSingleLine(doc, examSettings.title || 'UJIAN PJOK', textMaxW),
        textX,
        headY + 9.2
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        fitSingleLine(
          doc,
          `Guru Mapel: ${settings.teacherName} · Semester: ${settings.activeSemester}`,
          textMaxW
        ),
        textX,
        headY + 13.5
      );

      // Meta info strip
      const metaY = headY + 19;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, metaY, contentW, 13.5, 1.5, 1.5, 'FD');

      const formattedDate = dateStr
        ? formatIndonesianDateLabel(dateStr)
        : '........................................';
      const col1X = marginX + 3;
      const col2X = marginX + contentW * 0.36;
      const col3X = marginX + contentW * 0.70;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text('Mata Pelajaran', col1X, metaY + 4.6);
      doc.text('Kelas / Tanggal', col2X, metaY + 4.6);
      doc.text('Waktu / Jumlah Soal', col3X, metaY + 4.6);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(8);
      doc.text('Pendidikan Jasmani (PJOK)', col1X, metaY + 9.8);
      doc.text(
        fitSingleLine(
          doc,
          `${classLabel || '________'}  /  ${formattedDate}`,
          contentW * 0.32
        ),
        col2X,
        metaY + 9.8
      );
      doc.text(
        `${examSettings.durationMinutes} Menit  ·  ${packet.totalQuestions} Soal Pilihan Ganda`,
        col3X,
        metaY + 9.8
      );

      // Short instructions bar
      const instY = metaY + 15.5;
      doc.setFillColor(...accent.light);
      doc.setDrawColor(...accent.rgb);
      doc.setLineWidth(0.2);
      doc.roundedRect(marginX, instY, contentW, 7.5, 1.2, 1.2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...accent.rgb);
      doc.text('PETUNJUK:', marginX + 2.5, instY + 4.8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(
        fitSingleLine(
          doc,
          `Kerjakan seluruh jawaban dengan menghitamkan/membulatkan opsi A/B/C/D pada Lembar Jawaban (LJK) PAKET ${packet.packetCode}. Kode Verifikasi: ${packet.seedShort}`,
          contentW - 22
        ),
        marginX + 18,
        instY + 4.8
      );

      // Column divider line
      return instY + 11.5;
    }

    // Continuation page compact header
    doc.setFillColor(...accent.rgb);
    doc.rect(marginX, 9.5, contentW, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      fitSingleLine(
        doc,
        `${settings.schoolName} — ${examSettings.title}`,
        contentW - 36
      ),
      marginX,
      14.5
    );
    doc.setTextColor(...accent.rgb);
    doc.text(`PAKET ${packet.packetCode}`, pageWidth - marginX, 14.5, {
      align: 'right',
    });
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, 16.5, pageWidth - marginX, 16.5);
    return 20.5;
  };

  // Two-column crisp question layout
  const colGap = 7;
  const colW = (contentW - colGap) / 2;
  const footerReserve = 12;
  const maxY = pageHeight - footerReserve;

  let curTopY = drawTopHeader(true);
  let curCol: 0 | 1 = 0;
  let curY = curTopY;
  let pageNoInPacket = 1;

  const drawPacketFooter = () => {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 9.5, pageWidth - marginX, pageHeight - 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Naskah Soal PJOK · ${settings.schoolName} · Kode: ${packet.seedShort}`,
      marginX,
      pageHeight - 5.6
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...accent.rgb);
    doc.text(
      `PAKET ${packet.packetCode} · Hal. ${pageNoInPacket}`,
      pageWidth - marginX,
      pageHeight - 5.6,
      { align: 'right' }
    );
  };

  const drawCenterDivider = (topY: number) => {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    const midX = marginX + colW + colGap / 2;
    doc.line(midX, topY, midX, pageHeight - footerReserve);
  };

  drawCenterDivider(curTopY);

  for (const item of packet.items) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const numPrefix = `${item.number}. `;
    const qLines: string[] = doc.splitTextToSize(
      sanitizePdfText(`${numPrefix}${item.question}`),
      colW - 1.5
    );
    const optLineHeight = 3.6;
    const optionBlocks: string[][] = item.options.map((opt, idx) =>
      doc.splitTextToSize(
        sanitizePdfText(`${ANSWER_LETTERS[idx]}. ${opt}`),
        colW - 6
      )
    );
    const totalOptLines = optionBlocks.reduce(
      (sum, lines) => sum + lines.length,
      0
    );
    const blockH = qLines.length * 3.8 + totalOptLines * optLineHeight + 4.8;

    if (curY + blockH > maxY && curY > curTopY + 1) {
      if (curCol === 0) {
        curCol = 1;
        curY = curTopY;
      } else {
        drawPacketFooter();
        doc.addPage();
        pageNoInPacket += 1;
        curTopY = drawTopHeader(false);
        drawCenterDivider(curTopY);
        curCol = 0;
        curY = curTopY;
      }
    }

    const colX = marginX + curCol * (colW + colGap);

    // Question stem
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(15, 23, 42);
    qLines.forEach((line, li) => {
      if (li === 0) {
        doc.text(line, colX, curY + 3.2);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.text(line, colX + 4, curY + 3.2);
      }
      curY += 3.8;
    });

    curY += 0.6;
    // Options A..D
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(30, 41, 59);
    optionBlocks.forEach((lines) => {
      lines.forEach((line, li) => {
        doc.text(line, colX + (li === 0 ? 3.5 : 7), curY + 3.0);
        curY += optLineHeight;
      });
    });

    // subtle hairline separator
    curY += 1.6;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.15);
    doc.line(colX, curY, colX + colW - 1, curY);
    curY += 2.6;
  }

  drawPacketFooter();
}

export async function exportOfflineExamQuestionSheetPdf(params: {
  settings: SchoolSettings;
  examSettings: ExamSettings;
  packets: OfflineExamPacket[];
  classLabel?: string;
  dateStr?: string;
}) {
  const {
    settings,
    examSettings,
    packets,
    classLabel = '',
    dateStr = '',
  } = params;
  if (packets.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const logoDataUrl = await loadImageAsDataUrl(settings.logoUrl || '');

  for (let i = 0; i < packets.length; i += 1) {
    const packet = packets[i];
    const qrPayload = JSON.stringify({
      t: 'SOAL',
      p: packet.packetCode,
      s: packet.seedShort,
      n: packet.totalQuestions,
      ev: packet.examVersion,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 0,
      width: 160,
      color: { dark: '#0f172a', light: '#ffffff' },
    }).catch(() => null);

    renderQuestionPacketPages({
      doc,
      packet,
      settings,
      examSettings,
      logoDataUrl,
      qrDataUrl,
      classLabel,
      dateStr,
      addNewPageBefore: i > 0,
    });
  }

  const label =
    packets.length === 1
      ? `Paket_${packets[0].packetCode}`
      : `Paket_${packets.map((p) => p.packetCode).join('')}`;
  const baseName = sanitizeFilename(examSettings.title || 'Ujian_PJOK');
  doc.save(`Lembar_Soal_${baseName}_${label}.pdf`);
}

function extractClassBubbleOptions(activeClasses: string[]): {
  levels: string[];
  letters: string[];
} {
  const levelSet = new Set<string>();
  const letterSet = new Set<string>();
  for (const raw of activeClasses) {
    const clean = raw.trim().toUpperCase();
    const m = clean.match(/^(VII|VIII|IX|7|8|9)\s*[-./ ]?\s*([A-Z])/);
    if (m) {
      const lvl =
        m[1] === '7' ? 'VII' : m[1] === '8' ? 'VIII' : m[1] === '9' ? 'IX' : m[1];
      levelSet.add(lvl);
      letterSet.add(m[2]);
    }
  }
  const orderLvl = ['VII', 'VIII', 'IX'];
  const levels =
    levelSet.size > 0
      ? orderLvl.filter((l) => levelSet.has(l))
      : ['VII', 'VIII', 'IX'];
  const letters =
    letterSet.size > 0
      ? Array.from(letterSet).sort().slice(0, 11)
      : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  return { levels, letters };
}

/**
 * Renders a single 1-page optical bubble Answer Sheet (LJK) into `doc`.
 * Supports two modes:
 * - Universal Blank (`blankPacket: true`): no pre-selected Paket; student bubbles Paket A-D
 *   AND (when class is blank) bubbles Tingkat Kelas (VII/VIII/IX) + Rombel (A/B/C/...).
 * - Personalized Per-Student (`student` provided): student Name, NISN & Class are pre-filled;
 *   Paket can be pre-filled or left blank via `blankPacket`.
 */
function renderSingleAnswerSheetPage(params: {
  doc: jsPDF;
  totalQuestions: number;
  examVersion: number;
  packet?: OfflineExamPacket | null;
  blankPacket?: boolean;
  settings: SchoolSettings;
  examSettings: ExamSettings;
  logoDataUrl: string | null;
  qrDataUrl: string | null;
  teacherSigQrDataUrl?: string | null;
  student?: StudentRecord | null;
  classLabel?: string;
  activeClasses?: string[];
  dateStr?: string;
  addNewPageBefore: boolean;
}) {
  const {
    doc,
    totalQuestions,
    packet,
    blankPacket = false,
    settings,
    examSettings,
    logoDataUrl,
    qrDataUrl,
    teacherSigQrDataUrl = null,
    student,
    classLabel = '',
    activeClasses = [],
    dateStr = '',
    addNewPageBefore,
  } = params;

  if (addNewPageBefore) doc.addPage();

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 12;
  const contentW = pageWidth - marginX * 2; // 186
  const showFixedPacket = !blankPacket && Boolean(packet);
  const accent =
    showFixedPacket && packet
      ? PACKET_ACCENT[packet.packetCode]
      : { rgb: [15, 23, 42] as [number, number, number], light: [241, 245, 249] as [number, number, number] };

  // 4 corner registration markers for accurate camera/scanner alignment
  drawScanCornerMarkers(doc, pageWidth, pageHeight);

  // Top header accent band
  doc.setFillColor(...accent.rgb);
  doc.roundedRect(marginX, 11.5, contentW, 2.2, 0.8, 0.8, 'F');

  const headY = 15.2;
  const qrSize = 20;
  const qrX = pageWidth - marginX - qrSize;
  const logoSize = 14.5;

  if (logoDataUrl) {
    try {
      const fmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, fmt, marginX, headY + 1.5, logoSize, logoSize);
    } catch {
      doc.setFillColor(...accent.light);
      doc.roundedRect(marginX, headY + 1.5, logoSize, logoSize, 2, 2, 'F');
    }
  } else {
    doc.setFillColor(...accent.light);
    doc.roundedRect(marginX, headY + 1.5, logoSize, logoSize, 2, 2, 'F');
  }

  // Right Paket Box next to QR (filled if fixed packet, empty outline if universal!)
  const pkgBoxW = 22;
  const pkgBoxH = 20;
  const pkgBoxX = qrX - pkgBoxW - 3;
  if (showFixedPacket && packet) {
    doc.setFillColor(...accent.rgb);
    doc.roundedRect(pkgBoxX, headY, pkgBoxW, pkgBoxH, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('PAKET', pkgBoxX + pkgBoxW / 2, headY + 5.8, { align: 'center' });
    doc.setFontSize(19);
    doc.text(packet.packetCode, pkgBoxX + pkgBoxW / 2, headY + 15.8, {
      align: 'center',
    });
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.45);
    doc.roundedRect(pkgBoxX, headY, pkgBoxW, pkgBoxH, 2, 2, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('PAKET', pkgBoxX + pkgBoxW / 2, headY + 5.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    doc.text('(Isi / Bulatkan)', pkgBoxX + pkgBoxW / 2, headY + 17.5, {
      align: 'center',
    });
  }

  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', qrX, headY, qrSize, qrSize);
    } catch {
      // ignore
    }
  }

  const titleX = marginX + logoSize + 3.5;
  const titleMaxW = pkgBoxX - titleX - 3;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    fitSingleLine(doc, 'LEMBAR JAWABAN KOMPUTER (LJK)', titleMaxW),
    titleX,
    headY + 4.8
  );
  doc.setFontSize(9);
  doc.setTextColor(...accent.rgb);
  doc.text(
    fitSingleLine(
      doc,
      `${settings.schoolName} — ${examSettings.title || 'Ujian PJOK'}`,
      titleMaxW
    ),
    titleX,
    headY + 10.0
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitSingleLine(
      doc,
      `Semester: ${settings.activeSemester} · Jumlah Soal: ${totalQuestions}${showFixedPacket && packet ? ` · Kode: ${packet.seedShort}` : ' · LJK Universal (Paket A–D)'}`,
      titleMaxW
    ),
    titleX,
    headY + 14.8
  );
  doc.setFontSize(6.6);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(
      doc,
      `Guru PJOK: ${settings.teacherName} (Scan Otomatis via Kamera/PDF)`,
      titleMaxW
    ),
    titleX,
    headY + 18.8
  );

  // Identity + Class Bubbles (if blank) + Paket Bubbles + Instruction box row
  const rowY = headY + 23;
  const clsVal = student?.className || classLabel || '';
  const showClassBubbles = !clsVal;
  const idBoxW = contentW * 0.62;
  const idBoxH = showClassBubbles ? 40 : 33;

  // Left: Identity Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, rowY, idBoxW, idBoxH, 1.8, 1.8, 'FD');

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, rowY, idBoxW, 5.8, 1.5, 1.5, 'F');
  doc.rect(marginX, rowY + 3, idBoxW, 2.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('IDENTITAS PESERTA UJIAN', marginX + 3, rowY + 4.0);

  const labelX = marginX + 3;
  const valueX = marginX + 24;
  const valueW = idBoxW - 27;

  const drawField = (
    y: number,
    label: string,
    val: string,
    highlight = false
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(label, labelX, y);
    doc.text(':', labelX + 18.5, y);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.rect(valueX, y - 3.9, valueW, 5.2);
    if (val) {
      doc.setFont('helvetica', highlight ? 'bold' : 'normal');
      doc.setFontSize(highlight ? 8.2 : 7.7);
      doc.setTextColor(15, 23, 42);
      doc.text(fitSingleLine(doc, val, valueW - 2.5), valueX + 1.5, y - 0.3);
    }
  };

  drawField(rowY + 10.8, 'Nama Siswa', student?.name ?? '', true);
  drawField(rowY + 17.2, 'NISN', student?.nis ?? '');

  const dateLabel = dateStr ? formatIndonesianDateLabel(dateStr) : '';
  let nextRowY = rowY + 23.6;

  if (showClassBubbles) {
    // Student fills Kelas via bubbles (Tingkat + Rombel)!
    const { levels, letters } = extractClassBubbleOptions(activeClasses);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(51, 65, 85);
    doc.text('Kelas', labelX, nextRowY + 0.3);
    doc.text(':', labelX + 18.5, nextRowY + 0.3);

    // Tingkat bubbles (VII / VIII / IX)
    let bx = valueX + 3.2;
    levels.forEach((lvl) => {
      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.32);
      doc.setFillColor(255, 255, 255);
      doc.circle(bx, nextRowY - 0.6, 2.35, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.7);
      doc.setTextColor(30, 41, 59);
      doc.text(lvl, bx, nextRowY + 0.2, { align: 'center' });
      bx += 6.2;
    });

    // Small divider before Rombel
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(bx - 1.5, nextRowY - 2.8, bx - 1.5, nextRowY + 1.6);
    bx += 2.2;

    // Rombel letter bubbles (A, B, C, ...)
    const maxStep = Math.min(
      6.1,
      (valueX + valueW - bx - 1.5) / Math.max(1, letters.length)
    );
    letters.forEach((ltr) => {
      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.32);
      doc.setFillColor(255, 255, 255);
      doc.circle(bx, nextRowY - 0.6, Math.min(2.25, maxStep * 0.41), 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.4);
      doc.setTextColor(30, 41, 59);
      doc.text(ltr, bx, nextRowY + 0.3, { align: 'center' });
      bx += maxStep;
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    doc.setTextColor(100, 116, 139);
    doc.text('(Bulatkan Tingkat & Huruf Kelas)', valueX, nextRowY + 3.8);

    nextRowY += 8.6;
    drawField(nextRowY, 'Tanggal', dateLabel);
    nextRowY += 5.9;
  } else {
    drawField(
      nextRowY,
      'Kelas / Tgl',
      clsVal && dateLabel ? `${clsVal}  ·  ${dateLabel}` : clsVal || dateLabel
    );
    nextRowY += 6.6;
  }

  // Paket A-D bubble verification row inside identity box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(51, 65, 85);
  doc.text('Paket Soal', labelX, nextRowY + 0.2);
  doc.text(':', labelX + 18.5, nextRowY + 0.2);

  EXAM_PACKET_CODES.forEach((code, idx) => {
    const cx = valueX + 5.5 + idx * 19;
    const cy = nextRowY - 0.8;
    const isThis = showFixedPacket && packet && code === packet.packetCode;
    doc.setDrawColor(
      ...(isThis ? accent.rgb : ([30, 41, 59] as [number, number, number]))
    );
    doc.setLineWidth(0.35);
    if (isThis) {
      doc.setFillColor(...accent.rgb);
      doc.circle(cx, cy, 2.35, 'FD');
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.circle(cx, cy, 2.35, 'FD');
      doc.setTextColor(30, 41, 59);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(code, cx, cy + 0.9, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`Pkt ${code}`, cx + 4, cy + 0.9);
  });

  // Right: Petunjuk Isi & Scan Box (strictly wrapped inside column)
  const instX = marginX + idBoxW + 3;
  const instW = contentW - idBoxW - 3;
  doc.setFillColor(...accent.light);
  doc.setDrawColor(...accent.rgb);
  doc.setLineWidth(0.3);
  doc.roundedRect(instX, rowY, instW, idBoxH, 1.8, 1.8, 'FD');

  doc.setFillColor(...accent.rgb);
  doc.roundedRect(instX, rowY, instW, 5.8, 1.5, 1.5, 'F');
  doc.rect(instX, rowY + 3, instW, 2.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('PETUNJUK ISI & SCAN LJK', instX + 2.8, rowY + 4.0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(30, 41, 59);
  const tips = [
    '1. Gunakan pensil 2B atau pulpen hitam.',
    showFixedPacket
      ? '2. Hitamkan SATU lingkaran jawaban.'
      : '2. Bulatkan PAKET SOAL & SATU jawaban.',
    showClassBubbles
      ? '3. Bulatkan Tingkat & Huruf Kelas Anda.'
      : '3. Jangan lipat/coret kotak hitam sudut.',
    '4. Contoh pengisian:',
  ];
  let tipY = rowY + 10.2;
  tips.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, instW - 5);
    wrapped.forEach((w: string) => {
      doc.text(w, instX + 2.5, tipY);
      tipY += 3.5;
    });
  });

  // Visual filled-bubble example strictly inside box
  const exY = rowY + (showClassBubbles ? 30.8 : 26.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(5, 150, 105);
  doc.text('BENAR:', instX + 3, exY + 0.9);
  doc.setFillColor(15, 23, 42);
  doc.circle(instX + 15.8, exY, 2.05, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text('B', instX + 15.8, exY + 0.85, { align: 'center' });

  doc.setTextColor(220, 38, 38);
  doc.text('SALAH:', instX + 23.5, exY + 0.9);
  doc.setDrawColor(220, 38, 38);
  doc.setLineWidth(0.35);
  doc.circle(instX + 36.2, exY, 2.05, 'S');
  doc.line(instX + 34.7, exY - 1.4, instX + 37.7, exY + 1.4);
  doc.line(instX + 37.7, exY - 1.4, instX + 34.7, exY + 1.4);

  doc.setDrawColor(220, 38, 38);
  doc.circle(instX + 43, exY, 2.05, 'S');
  doc.setTextColor(220, 38, 38);
  doc.setFontSize(5.4);
  doc.text('V', instX + 43, exY + 0.8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.setTextColor(71, 85, 105);
  doc.text('(Hitamkan penuh tanpa keluar garis)', instX + 3, exY + 4.8);

  // BUBBLE ANSWER GRID (guaranteed 1 A4 page for up to 100 questions)
  const gridTopY = rowY + idBoxH + 5;
  const bottomReserveY = pageHeight - 36;
  const availH = bottomReserveY - gridTopY;
  const totalQ = totalQuestions;

  const numCols = totalQ <= 30 ? 2 : totalQ <= 60 ? 3 : 4;
  const rowsPerCol = Math.ceil(totalQ / numCols);
  const colGap = numCols >= 4 ? 3 : 4.5;
  const colW = (contentW - colGap * (numCols - 1)) / numCols;

  // Section header bar for answers
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, gridTopY, contentW, 6.2, 1.3, 1.3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  doc.text(
    showFixedPacket && packet
      ? `LEMBAR JAWABAN PILIHAN GANDA — HITAMKAN BULATAN SESUAI PAKET ${packet.packetCode} (NO. 1 s.d. ${totalQ})`
      : `LEMBAR JAWABAN PILIHAN GANDA — HITAMKAN BULATAN JAWABAN (NO. 1 s.d. ${totalQ})`,
    pageWidth / 2,
    gridTopY + 4.2,
    { align: 'center' }
  );

  const innerTopY = gridTopY + 8.5;
  const maxGridH = availH - 9.5;
  const headerStripH = 5.5;
  const rowH = Math.min(8.4, Math.max(4.6, (maxGridH - headerStripH) / Math.max(1, rowsPerCol)));
  const bubbleR = Math.min(2.6, Math.max(1.65, rowH * 0.34));
  const labelFontSize = bubbleR >= 2.2 ? 6.8 : bubbleR >= 1.9 ? 6.0 : 5.2;

  for (let c = 0; c < numCols; c += 1) {
    const startIdx = c * rowsPerCol;
    if (startIdx >= totalQ) break;
    const endIdx = Math.min(totalQ, startIdx + rowsPerCol);
    const colRows = endIdx - startIdx;
    const colX = marginX + c * (colW + colGap);
    const boxH = headerStripH + colRows * rowH + 1.5;

    // Column border container
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.roundedRect(colX, innerTopY, colW, boxH, 1.5, 1.5, 'S');

    // Column header strip
    doc.setFillColor(241, 245, 249);
    doc.rect(colX + 0.15, innerTopY + 0.15, colW - 0.3, headerStripH - 0.15, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(colX, innerTopY + headerStripH, colX + colW, innerTopY + headerStripH);

    const noColW = Math.min(11, colW * 0.19);
    const optAreaW = colW - noColW - 2;
    const optStep = optAreaW / 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(51, 65, 85);
    doc.text('NO', colX + noColW / 2, innerTopY + 3.8, { align: 'center' });
    ANSWER_LETTERS.forEach((ltr, li) => {
      const cx = colX + noColW + 1 + optStep * (li + 0.5);
      doc.text(ltr, cx, innerTopY + 3.8, { align: 'center' });
    });

    for (let r = 0; r < colRows; r += 1) {
      const qNo = startIdx + r + 1;
      const ry = innerTopY + headerStripH + r * rowH;
      const midY = ry + rowH / 2;

      // Alternating soft tint for readability & row tracking during scan
      if (r % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(colX + 0.2, ry, colW - 0.4, rowH, 'F');
      }

      // Every 5 rows, subtle darker horizontal separator
      if (qNo % 5 === 0 && r < colRows - 1) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.line(colX, ry + rowH, colX + colW, ry + rowH);
      }

      // Left tiny timing tick mark (helps optical readers anchor row!)
      doc.setFillColor(15, 23, 42);
      doc.rect(colX + 0.6, midY - 0.7, 1.1, 1.4, 'F');

      // Question number
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(rowH >= 6.8 ? 8.2 : rowH >= 5.6 ? 7.2 : 6.4);
      doc.setTextColor(15, 23, 42);
      doc.text(String(qNo), colX + noColW / 2 + 0.6, midY + 1.0, {
        align: 'center',
      });

      // Vertical divider after NO column
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      doc.line(colX + noColW, ry, colX + noColW, ry + rowH);

      // A, B, C, D bubbles
      ANSWER_LETTERS.forEach((ltr, li) => {
        const cx = colX + noColW + 1 + optStep * (li + 0.5);
        doc.setDrawColor(30, 41, 59);
        doc.setLineWidth(0.35);
        doc.setFillColor(255, 255, 255);
        doc.circle(cx, midY, bubbleR, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(labelFontSize);
        doc.setTextColor(100, 116, 139);
        doc.text(ltr, cx, midY + labelFontSize * 0.125, { align: 'center' });
      });
    }
  }

  // Bottom score & signature boxes
  const footY = pageHeight - 31;
  const sigBoxW = contentW * 0.31;
  const scoreBoxW = contentW - sigBoxW * 2 - 6;

  // Box 1: Student Signature
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, footY, sigBoxW, 18.5, 1.5, 1.5, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Tanda Tangan Peserta', marginX + sigBoxW / 2, footY + 4.2, {
    align: 'center',
  });
  doc.line(marginX + 6, footY + 14.5, marginX + sigBoxW - 6, footY + 14.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.text(
    fitSingleLine(doc, student?.name || '( Nama Terang )', sigBoxW - 8),
    marginX + sigBoxW / 2,
    footY + 17.3,
    { align: 'center' }
  );

  // Box 2: Score summary box (filled after scan / grading)
  const scX = marginX + sigBoxW + 3;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...accent.rgb);
  doc.setLineWidth(0.35);
  doc.roundedRect(scX, footY, scoreBoxW, 18.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...accent.rgb);
  doc.text('HASIL KOREKSI (DIISI GURU / SCANNER)', scX + scoreBoxW / 2, footY + 4.2, {
    align: 'center',
  });

  const cellW = (scoreBoxW - 6) / 4;
  const cells = ['BENAR', 'SALAH', 'KOSONG', 'NILAI'];
  cells.forEach((lbl, idx) => {
    const bx = scX + 3 + idx * cellW;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.setFillColor(255, 255, 255);
    doc.rect(bx + 0.6, footY + 6.0, cellW - 1.2, 10.6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(idx === 3 ? accent.rgb[0] : 71, idx === 3 ? accent.rgb[1] : 85, idx === 3 ? accent.rgb[2] : 105);
    doc.text(lbl, bx + cellW / 2, footY + 8.6, { align: 'center' });
  });

  // Box 3: Teacher digital signature card
  const tX = scX + scoreBoxW + 3;
  drawTeacherDigitalSignatureCard({
    doc,
    x: tX,
    y: footY,
    width: sigBoxW,
    height: 18.5,
    teacherName: settings.teacherName || 'Guru PJOK',
    teacherNip: settings.teacherNip || '-',
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    qrDataUrl: teacherSigQrDataUrl,
    caption: 'Guru Mapel PJOK',
    hint: 'Pindai QR untuk verifikasi.',
  });

  // Subtle bottom barcode strip label
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  doc.text(
    showFixedPacket && packet
      ? `LJK-PJOK-V1 | PAKET:${packet.packetCode} | KODE:${packet.seedShort} | SOAL:${totalQuestions}${student ? ` | NISN:${student.nis}` : ''} | 1 HALAMAN`
      : `LJK-PJOK-V1 | UNIVERSAL (PAKET A-D) | SOAL:${totalQuestions}${student ? ` | NISN:${student.nis}` : ''} | 1 HALAMAN`,
    pageWidth / 2,
    pageHeight - 8.2,
    { align: 'center' }
  );
}

/**
 * Exports a SINGLE universal 1-page blank LJK PDF where students fill in their own
 * Name, NISN, Kelas (via Tingkat + Rombel bubbles when blank), and Paket (A/B/C/D bubbles).
 */
export async function exportOfflineAnswerSheetBlankPdf(params: {
  settings: SchoolSettings;
  examSettings: ExamSettings;
  totalQuestions: number;
  examVersion?: number;
  classLabel?: string;
  activeClasses?: string[];
  dateStr?: string;
}) {
  const {
    settings,
    examSettings,
    totalQuestions,
    examVersion = examSettings.examVersion ?? 1,
    classLabel = '',
    activeClasses = [],
    dateStr = '',
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const logoDataUrl = await loadImageAsDataUrl(settings.logoUrl || '');
  const qrPayload = JSON.stringify({
    t: 'LJK_U',
    n: totalQuestions,
    ev: examVersion,
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    margin: 0,
    width: 200,
    color: { dark: '#0f172a', light: '#ffffff' },
  }).catch(() => null);

  const teacherSigQrDataUrl = await generateTeacherDigitalSignatureQrDataUrl({
    documentTitle: `LJK ${examSettings.title || 'Ujian PJOK'}`,
    schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName: settings.teacherName || 'Guru PJOK',
    teacherNip: settings.teacherNip || '-',
    extraLines: [classLabel ? `Kelas: ${classLabel}` : 'Universal'],
  });

  renderSingleAnswerSheetPage({
    doc,
    totalQuestions,
    examVersion,
    packet: null,
    blankPacket: true,
    settings,
    examSettings,
    logoDataUrl,
    qrDataUrl,
    teacherSigQrDataUrl,
    student: null,
    classLabel,
    activeClasses,
    dateStr,
    addNewPageBefore: false,
  });

  const baseName = sanitizeFilename(examSettings.title || 'Ujian_PJOK');
  const clsPart = classLabel ? `_${sanitizeFilename(classLabel)}` : '_Universal';
  doc.save(`LJK_${baseName}${clsPart}.pdf`);
}

/**
 * Exports personalized 1-page LJK PDFs for every student in a class (Name, NISN, Class pre-filled).
 * When `leavePacketBlank` is true, Paket A-D bubbles are left empty for students to fill in themselves.
 * Otherwise, when `distributePackets` is true, cycles Paket A, B, C, D across students.
 */
export async function exportOfflineAnswerSheetPerStudentPdf(params: {
  settings: SchoolSettings;
  examSettings: ExamSettings;
  allPackets: Record<ExamPacketCode, OfflineExamPacket>;
  students: StudentRecord[];
  classLabel: string;
  activeClasses?: string[];
  dateStr?: string;
  distributePackets: boolean;
  leavePacketBlank?: boolean;
  singlePacketCode: ExamPacketCode;
}) {
  const {
    settings,
    examSettings,
    allPackets,
    students,
    classLabel,
    activeClasses = [],
    dateStr = '',
    distributePackets,
    leavePacketBlank = false,
    singlePacketCode,
  } = params;
  if (students.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const logoDataUrl = await loadImageAsDataUrl(settings.logoUrl || '');

  const sortedStudents = [...students].sort((a, b) =>
    a.name.localeCompare(b.name, 'id')
  );

  for (let i = 0; i < sortedStudents.length; i += 1) {
    const stu = sortedStudents[i];
    const pktCode: ExamPacketCode = distributePackets
      ? EXAM_PACKET_CODES[i % 4]
      : singlePacketCode;
    const packet = allPackets[pktCode];
    const qrPayload = JSON.stringify(
      leavePacketBlank
        ? {
            t: 'LJK_U',
            n: packet.totalQuestions,
            ev: packet.examVersion,
            nis: stu.nis,
          }
        : {
            t: 'LJK',
            p: packet.packetCode,
            s: packet.seedShort,
            n: packet.totalQuestions,
            ev: packet.examVersion,
            nis: stu.nis,
          }
    );
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 0,
      width: 200,
      color: { dark: '#0f172a', light: '#ffffff' },
    }).catch(() => null);

    const teacherSigQrDataUrl = await generateTeacherDigitalSignatureQrDataUrl({
      documentTitle: `LJK ${examSettings.title || 'Ujian PJOK'}`,
      schoolName: settings.schoolName || 'SMP Negeri 2 Ciamis',
      teacherName: settings.teacherName || 'Guru PJOK',
      teacherNip: settings.teacherNip || '-',
      extraLines: [
        `Siswa: ${stu.name} (${stu.nis})`,
        `Kelas: ${stu.className || classLabel}`,
      ],
    });

    renderSingleAnswerSheetPage({
      doc,
      totalQuestions: packet.totalQuestions,
      examVersion: packet.examVersion,
      packet: leavePacketBlank ? null : packet,
      blankPacket: leavePacketBlank,
      settings,
      examSettings,
      logoDataUrl,
      qrDataUrl,
      teacherSigQrDataUrl,
      student: stu,
      classLabel,
      activeClasses,
      dateStr,
      addNewPageBefore: i > 0,
    });
  }

  const clsSlug = sanitizeFilename(classLabel || 'Semua_Kelas');
  const modeLabel = leavePacketBlank
    ? 'Paket_Kosong'
    : distributePackets
      ? 'Acak_ABCD'
      : `Paket_${singlePacketCode}`;
  doc.save(`LJK_Siswa_${clsSlug}_${modeLabel}.pdf`);
}

/**
 * Exports a compact 1-page side-by-side Teacher Answer Key PDF for Paket A, B, C, and D.
 */
export async function exportOfflineAnswerKeyMatrixPdf(params: {
  settings: SchoolSettings;
  examSettings: ExamSettings;
  allPackets: Record<ExamPacketCode, OfflineExamPacket>;
}) {
  const { settings, examSettings, allPackets } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;
  const totalQ = allPackets.A.totalQuestions;

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, 11, contentW, 2.2, 0.8, 0.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('KUNCI JAWABAN UJIAN OFFLINE (PAKET A – D)', marginX, 20.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${settings.schoolName} · ${examSettings.title} · ${totalQ} Soal · Guru: ${settings.teacherName}`,
    marginX,
    25.5
  );
  doc.setFontSize(7);
  doc.text(
    `Kode Verifikasi — A: ${allPackets.A.seedShort}  |  B: ${allPackets.B.seedShort}  |  C: ${allPackets.C.seedShort}  |  D: ${allPackets.D.seedShort}`,
    marginX,
    30
  );

  // Use 2 paired table columns if > 32 questions so everything fits 1 crisp page
  if (totalQ <= 32) {
    autoTable(doc, {
      startY: 34,
      margin: { left: marginX, right: marginX },
      head: [['No', 'Paket A', 'Paket B', 'Paket C', 'Paket D']],
      body: Array.from({ length: totalQ }, (_, i) => [
        i + 1,
        allPackets.A.items[i]?.correctLetter ?? '-',
        allPackets.B.items[i]?.correctLetter ?? '-',
        allPackets.C.items[i]?.correctLetter ?? '-',
        allPackets.D.items[i]?.correctLetter ?? '-',
      ]),
      styles: { fontSize: 8.5, halign: 'center', cellPadding: 1.8 },
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { fillColor: [241, 245, 249], fontStyle: 'bold', cellWidth: 16 },
        1: { fontStyle: 'bold' },
        2: { fontStyle: 'bold' },
        3: { fontStyle: 'bold' },
        4: { fontStyle: 'bold' },
      },
    });
  } else {
    const half = Math.ceil(totalQ / 2);
    autoTable(doc, {
      startY: 34,
      margin: { left: marginX, right: marginX },
      head: [['No', 'A', 'B', 'C', 'D', '', 'No', 'A', 'B', 'C', 'D']],
      body: Array.from({ length: half }, (_, i) => {
        const rightIdx = i + half;
        return [
          i + 1,
          allPackets.A.items[i]?.correctLetter ?? '-',
          allPackets.B.items[i]?.correctLetter ?? '-',
          allPackets.C.items[i]?.correctLetter ?? '-',
          allPackets.D.items[i]?.correctLetter ?? '-',
          '',
          rightIdx < totalQ ? rightIdx + 1 : '',
          rightIdx < totalQ ? allPackets.A.items[rightIdx]?.correctLetter ?? '-' : '',
          rightIdx < totalQ ? allPackets.B.items[rightIdx]?.correctLetter ?? '-' : '',
          rightIdx < totalQ ? allPackets.C.items[rightIdx]?.correctLetter ?? '-' : '',
          rightIdx < totalQ ? allPackets.D.items[rightIdx]?.correctLetter ?? '-' : '',
        ];
      }),
      styles: { fontSize: 7.4, halign: 'center', cellPadding: 1.3 },
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { fillColor: [241, 245, 249], fontStyle: 'bold', cellWidth: 10 },
        5: { fillColor: [255, 255, 255], cellWidth: 4 },
        6: { fillColor: [241, 245, 249], fontStyle: 'bold', cellWidth: 10 },
      },
    });
  }

  const baseName = sanitizeFilename(examSettings.title || 'Ujian_PJOK');
  doc.save(`Kunci_Jawaban_ABCD_${baseName}.pdf`);
}
