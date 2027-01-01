import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type {
  AttendanceRecord,
  BehaviorGrade,
  GradeRecord,
  MaterialDefinition,
  SchoolSettings,
  StudentRecord,
  TkjAssessmentRecord,
  TkjConfig,
} from '../types.ts';
import {
  computeAttendanceRate,
  resolveActiveMaterialsForSemester,
  resolveEffectiveKkm,
  resolveMaterialCodeAlias,
  resolveMaterialKktp,
} from './athleteAnalytics.ts';
import {
  BEHAVIOR_GRADE_META,
  computeGradeBehaviorAverage,
  getAutoBehaviorDescription,
  resolveBehaviorGrade,
} from './behaviorAssessment.ts';
import { resolveHomeroomName } from './homeroomTeachers.ts';
import {
  getPengetahuanDescription,
  getPraktikDescription,
  getScorePredicateInfo,
  resolveUnifiedPengetahuanScore,
} from './gradeDescription.ts';
import { loadLogoPngDataUrl, sanitizePdfText } from './pdfExport.ts';
import { formatIndonesianDateLabel } from './pjokSchedule.ts';
import {
  buildFutTkjAttributes,
  getTkjClassification,
} from './tkjAssessment.ts';

export interface ExportStudentReportCardPdfOptions {
  student: StudentRecord;
  settings: SchoolSettings;
  semester: string;
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, string[]>;
  semesterKkm?: Record<string, number>;
  classKkm?: Record<string, number>;
  tkjRecords?: TkjAssessmentRecord[];
  tkjConfig?: Partial<TkjConfig> | null;
}

const BEHAVIOR_RGB: Record<
  BehaviorGrade,
  {
    bg: [number, number, number];
    border: [number, number, number];
    text: [number, number, number];
    bar: [number, number, number];
  }
> = {
  A: {
    bg: [236, 253, 245],
    border: [110, 231, 183],
    text: [4, 120, 87],
    bar: [16, 185, 129],
  },
  B: {
    bg: [240, 249, 255],
    border: [125, 211, 252],
    text: [3, 105, 161],
    bar: [14, 165, 233],
  },
  C: {
    bg: [255, 251, 235],
    border: [252, 211, 77],
    text: [180, 83, 9],
    bar: [245, 158, 11],
  },
  D: {
    bg: [254, 242, 242],
    border: [252, 165, 165],
    text: [185, 28, 28],
    bar: [239, 68, 68],
  },
};

function fitLine(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (!clean || doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 3 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeFileSlug(value: string): string {
  return String(value ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function drawRoundedLogoBox(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  dataUrl: string | null,
  fallbackText: string
) {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, size, size, 2.5, 2.5, 'FD');
  if (dataUrl) {
    try {
      doc.addImage(dataUrl, 'PNG', x + 1, y + 1, size - 2, size - 2);
      return;
    } catch {
      // Fallback below
    }
  }
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(x + 1.4, y + 1.4, size - 2.8, size - 2.8, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size > 17 ? 10 : 7.5);
  doc.setTextColor(255, 255, 255);
  doc.text(fallbackText, x + size / 2, y + size / 2 + 1.6, { align: 'center' });
}

export async function exportStudentReportCardPdf(
  options: ExportStudentReportCardPdfOptions
): Promise<string> {
  const {
    student,
    settings,
    semester,
    grades,
    attendance,
    availableMaterials,
    semesterMaterials,
    semesterKkm,
    classKkm,
    tkjRecords,
    tkjConfig,
  } = options;

  const schoolName = sanitizePdfText(
    settings.schoolName || 'SMP NEGERI 2 CIAMIS'
  );
  const schoolAddress = sanitizePdfText(
    settings.schoolAddress || 'Portal Akademik & Monitoring PJOK'
  );
  const teacherName = sanitizePdfText(
    settings.teacherName || 'Guru Mata Pelajaran PJOK'
  );
  const teacherNip = sanitizePdfText(settings.teacherNip || '-');
  const semesterLabel = sanitizePdfText(
    semester || settings.activeSemester || 'Semester Aktif'
  );

  // Filter grades for this student & semester
  const activeMaterials = resolveActiveMaterialsForSemester(
    availableMaterials,
    semesterMaterials,
    semesterLabel
  );
  const activeCanonicalSet = new Set(
    activeMaterials.map((m) => resolveMaterialCodeAlias(m.code))
  );
  const studentSemGrades = grades.filter(
    (g) =>
      g.studentId === student.id &&
      g.semester === semesterLabel &&
      (activeCanonicalSet.size === 0 ||
        activeCanonicalSet.has(resolveMaterialCodeAlias(g.materialCode)))
  );

  const gradeByCode = new Map<string, GradeRecord>();
  studentSemGrades.forEach((g) => {
    gradeByCode.set(g.materialCode, g);
    const canon = resolveMaterialCodeAlias(g.materialCode);
    if (!gradeByCode.has(canon)) gradeByCode.set(canon, g);
  });

  const effectiveKkm = resolveEffectiveKkm({
    className: student.className,
    semester: semesterLabel,
    semesterKkm,
    classKkm,
  });

  const unifiedPengetahuan = resolveUnifiedPengetahuanScore(studentSemGrades);
  const pengetahuanDesc = getPengetahuanDescription(unifiedPengetahuan);

  const materialRows = activeMaterials.map((mat) => {
    const match =
      gradeByCode.get(mat.code) ??
      gradeByCode.get(resolveMaterialCodeAlias(mat.code));
    const kktp = resolveMaterialKktp(mat, effectiveKkm);
    const praktik = match?.praktikScore ?? null;
    const pengetahuan = match?.pengetahuanScore ?? unifiedPengetahuan;
    const isTuntas = praktik !== null ? praktik >= kktp : null;
    const behaviorGrade = resolveBehaviorGrade(match?.behaviorGrade);
    const behaviorNote = sanitizePdfText(match?.behaviorNote || '');
    const customNote = sanitizePdfText(match?.teacherNote || '');
    const praktikDesc =
      praktik !== null
        ? getPraktikDescription(praktik, mat.name)
        : '';
    const autoBhvDesc = getAutoBehaviorDescription(behaviorGrade, mat.name);

    const descParts: string[] = [];
    if (praktikDesc) {
      descParts.push(praktikDesc);
    } else if (customNote) {
      descParts.push(customNote);
    } else {
      descParts.push('Menunggu penilaian praktik/tugas.');
    }
    if (behaviorNote) {
      descParts.push(`Catatan Prilaku: ${behaviorNote}`);
    } else if (match?.behaviorGrade) {
      descParts.push(autoBhvDesc);
    }
    if (match?.remedialDetail && isTuntas === false) {
      descParts.push(`Perbaikan: ${sanitizePdfText(match.remedialDetail)}`);
    }

    return {
      code: mat.code,
      name: sanitizePdfText(mat.name),
      praktik,
      pengetahuan,
      kktp,
      isTuntas,
      behaviorGrade,
      hasExplicitBehavior: Boolean(match?.behaviorGrade),
      description: sanitizePdfText(descParts.join(' | ')),
    };
  });

  const praktikScores = materialRows
    .map((r) => r.praktik)
    .filter((v): v is number => v !== null);
  const avgPraktik =
    praktikScores.length > 0
      ? Math.round(
          praktikScores.reduce((acc, v) => acc + v, 0) / praktikScores.length
        )
      : null;

  const finalComponents: number[] = [];
  if (avgPraktik !== null) finalComponents.push(avgPraktik);
  if (unifiedPengetahuan !== null) finalComponents.push(unifiedPengetahuan);
  const finalScore =
    finalComponents.length > 0
      ? Math.round(
          finalComponents.reduce((a, b) => a + b, 0) / finalComponents.length
        )
      : null;

  const tuntasCount = materialRows.filter((r) => r.isTuntas === true).length;
  const remedialCount = materialRows.filter((r) => r.isTuntas === false).length;
  const overallStatus =
    finalScore === null
      ? 'PROSES'
      : finalScore >= effectiveKkm && remedialCount === 0
        ? 'TUNTAS'
        : 'REMEDIAL';

  // Behavior average strictly from grade entries (independent of attendance log)
  const behaviorSummary = computeGradeBehaviorAverage(studentSemGrades);
  const bhvRgb = BEHAVIOR_RGB[behaviorSummary.averageGrade];

  // Attendance breakdown for this student
  const studentAttendance = attendance.filter((a) => a.studentId === student.id);
  const attCounts = {
    Hadir: 0,
    Terlambat: 0,
    Izin: 0,
    Sakit: 0,
    Alpa: 0,
  };
  studentAttendance.forEach((a) => {
    if (a.status in attCounts) {
      attCounts[a.status as keyof typeof attCounts] += 1;
    }
  });
  const totalMeetings = studentAttendance.length;
  const attendanceRate = computeAttendanceRate(studentAttendance);

  // TKJ assessment record for this student (exact semester preferred, else latest)
  const studentTkjList = (tkjRecords ?? []).filter(
    (r) => r.studentId === student.id
  );
  const exactTkj = studentTkjList.find((r) => r.semester === semesterLabel);
  const fallbackTkj =
    !exactTkj && studentTkjList.length > 0
      ? [...studentTkjList].sort((a, b) =>
          String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
        )[0]
      : undefined;
  const activeTkjRecord = exactTkj ?? fallbackTkj ?? null;
  const tkjSummary = buildFutTkjAttributes(
    activeTkjRecord,
    student.gender,
    tkjConfig
  );
  const tkjOverallCls = getTkjClassification(tkjSummary.tkjOverallScore);
  const tkjIsDifferentSem = Boolean(
    activeTkjRecord && activeTkjRecord.semester !== semesterLabel
  );

  // Load logo & student photo in parallel (graceful fallback if unavailable)
  const [logoDataUrl, photoDataUrl] = await Promise.all([
    loadLogoPngDataUrl(settings.logoUrl),
    loadLogoPngDataUrl(student.photoUrl),
  ]);

  // Create single-page A4 portrait PDF
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pw = doc.internal.pageSize.getWidth(); // 210
  const ph = doc.internal.pageSize.getHeight(); // 297
  const mx = 12;
  const cw = pw - mx * 2; // 186

  // ── 1. Top Dual-Tone Accent Ribbon ──────────────────────────────────────────
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pw * 0.65, 3.6, 'F');
  doc.setFillColor(5, 150, 105); // emerald-600
  doc.rect(pw * 0.65, 0, pw * 0.35, 3.6, 'F');

  // Soft tinted header background
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 3.6, pw, 25.4, 'F');

  // Logo
  drawRoundedLogoBox(doc, mx, 7, 18.5, logoDataUrl, 'PJ');

  // School Name & Report Title
  const titleX = mx + 22.5;
  const titleMaxW = cw - 22.5 - 40;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(5, 150, 105);
  doc.text('LAPORAN HASIL BELAJAR INDIVIDU  |  RAPOR PJOK', titleX, 11.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitLine(doc, schoolName.toUpperCase(), titleMaxW), titleX, 17.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(fitLine(doc, schoolAddress, titleMaxW), titleX, 22.4);

  // Semester Badge Card (top right)
  const badgeW = 38;
  const badgeX = pw - mx - badgeW;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(badgeX, 8, badgeW, 16.2, 2.2, 2.2, 'F');
  doc.setFillColor(16, 185, 129);
  doc.roundedRect(badgeX, 8, badgeW, 2.2, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(167, 243, 208);
  doc.text('SEMESTER', badgeX + badgeW / 2, 13.5, { align: 'center' });
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(fitLine(doc, semesterLabel, badgeW - 4), badgeX + badgeW / 2, 18.8, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(203, 213, 225);
  doc.text(`KKM / KKTP: ${effectiveKkm}`, badgeX + badgeW / 2, 22.2, {
    align: 'center',
  });

  // Crisp bottom header rule
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.7);
  doc.line(mx, 29, pw - mx, 29);

  // ── 2. Student Identity Card ───────────────────────────────────────────────
  const idY = 32.5;
  const idH = 29;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(mx, idY, cw, idH, 2.6, 2.6, 'FD');

  // Left emerald accent bar
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(mx, idY, 2.2, idH, 1, 1, 'F');

  // Student Photo
  const initials = sanitizePdfText(student.name)
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase() || 'SW';
  drawRoundedLogoBox(doc, mx + 5, idY + 4.8, 19.4, photoDataUrl, initials);

  // Student Name headline
  const infoX = mx + 28;
  const rightCardW = 36;
  const infoMaxW = cw - 28 - rightCardW - 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitLine(doc, student.name, infoMaxW), infoX, idY + 7.8);

  const drawMetaPair = (
    x: number,
    y: number,
    label: string,
    val: string,
    maxW: number
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(30, 41, 59);
    doc.text(fitLine(doc, val || '-', maxW), x, y + 3.4);
  };

  const colW = infoMaxW / 2 - 2;
  drawMetaPair(infoX, idY + 13.5, 'NISN / ID Peserta', student.nis, colW);
  drawMetaPair(
    infoX + colW + 4,
    idY + 13.5,
    'Kelas / Jenis Kelamin',
    `${student.className}  |  ${student.gender === 'P' ? 'Perempuan' : 'Laki-laki'}`,
    colW
  );
  drawMetaPair(
    infoX,
    idY + 21.8,
    'Orang Tua / Wali',
    student.parentName || '-',
    colW
  );
  drawMetaPair(
    infoX + colW + 4,
    idY + 21.8,
    'Wali Kelas',
    resolveHomeroomName(student.className, student.primarySportInterest) || '-',
    colW
  );

  // Far-right Final Summary Badge
  const rcx = pw - mx - rightCardW - 2.5;
  const rcy = idY + 3.2;
  const rch = idH - 6.4;
  const statusRgb: [number, number, number] =
    overallStatus === 'TUNTAS'
      ? [5, 150, 105]
      : overallStatus === 'REMEDIAL'
        ? [225, 29, 72]
        : [71, 85, 105];
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(statusRgb[0], statusRgb[1], statusRgb[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(rcx, rcy, rightCardW, rch, 2.2, 2.2, 'FD');

  doc.setFillColor(statusRgb[0], statusRgb[1], statusRgb[2]);
  doc.roundedRect(rcx, rcy, rightCardW, 5.4, 1.8, 1.8, 'F');
  doc.rect(rcx, rcy + 2.8, rightCardW, 2.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(255, 255, 255);
  doc.text(`STATUS: ${overallStatus}`, rcx + rightCardW / 2, rcy + 3.8, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text('Nilai Akhir PJOK', rcx + rightCardW / 2, rcy + 9.2, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    finalScore !== null ? String(finalScore) : '-',
    rcx + rightCardW / 2,
    rcy + 15.6,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(statusRgb[0], statusRgb[1], statusRgb[2]);
  const predLabel =
    finalScore !== null ? getScorePredicateInfo(finalScore).label : 'Belum Lengkap';
  doc.text(fitLine(doc, predLabel, rightCardW - 3), rcx + rightCardW / 2, rcy + 20, {
    align: 'center',
  });

  // ── 3. Four KPI Cards Row ──────────────────────────────────────────────────
  const kpiY = 65;
  const kpiH = 17.5;
  const kpiGap = 3;
  const kpiW = (cw - kpiGap * 3) / 4;

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    bar: [number, number, number];
    bg: [number, number, number];
    valColor: [number, number, number];
  }> = [
    {
      label: 'NILAI PENGETAHUAN',
      value: unifiedPengetahuan !== null ? String(unifiedPengetahuan) : '-',
      sub:
        unifiedPengetahuan !== null
          ? unifiedPengetahuan >= effectiveKkm
            ? `Tuntas (>= ${effectiveKkm})`
            : `Perlu Perbaikan (< ${effectiveKkm})`
          : 'Belum dinilai',
      bar: [51, 65, 85],
      bg: [248, 250, 252],
      valColor: [15, 23, 42],
    },
    {
      label: 'RATA-RATA PRAKTIK',
      value: avgPraktik !== null ? String(avgPraktik) : '-',
      sub: `${praktikScores.length}/${materialRows.length} materi dinilai (${tuntasCount} tuntas)`,
      bar: [5, 150, 105],
      bg: [236, 253, 245],
      valColor: [4, 120, 87],
    },
    {
      label: 'RATA-RATA PRILAKU',
      value: `${behaviorSummary.averageGrade} (${Math.round(behaviorSummary.averagePoints)})`,
      sub: `${behaviorSummary.predicate}${behaviorSummary.totalMeetings > 0 ? ` | ${behaviorSummary.totalMeetings} materi` : ' | Default B'}`,
      bar: bhvRgb.bar,
      bg: bhvRgb.bg,
      valColor: bhvRgb.text,
    },
    {
      label: 'KEHADIRAN SISWA',
      value: totalMeetings > 0 ? `${attendanceRate}%` : '-',
      sub:
        totalMeetings > 0
          ? `H:${attCounts.Hadir} I:${attCounts.Izin} S:${attCounts.Sakit} A:${attCounts.Alpa}`
          : 'Belum ada log absensi',
      bar: [217, 119, 6],
      bg: [255, 251, 235],
      valColor: [180, 83, 9],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const kx = mx + idx * (kpiW + kpiGap);
    doc.setFillColor(kpi.bg[0], kpi.bg[1], kpi.bg[2]);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.28);
    doc.roundedRect(kx, kpiY, kpiW, kpiH, 2, 2, 'FD');

    doc.setFillColor(kpi.bar[0], kpi.bar[1], kpi.bar[2]);
    doc.roundedRect(kx, kpiY, kpiW, 1.8, 0.9, 0.9, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, kx + 3, kpiY + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.2);
    doc.setTextColor(kpi.valColor[0], kpi.valColor[1], kpi.valColor[2]);
    doc.text(fitLine(doc, kpi.value, kpiW - 5), kx + 3, kpiY + 11.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(71, 85, 105);
    doc.text(fitLine(doc, kpi.sub, kpiW - 5), kx + 3, kpiY + 15.2);
  });

  // ── 4. Section Title & Grades Table ────────────────────────────────────────
  const secY = 88;
  doc.setFillColor(5, 150, 105);
  doc.rect(mx, secY - 3, 1.6, 4.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);
  doc.text('A. CAPAIAN HASIL BELAJAR PER MATERI INTI PJOK', mx + 3.4, secY);

  // Adaptive compact cell padding so any number of materials fits cleanly on 1 page
  const rowCount = materialRows.length;
  const cellPadY = rowCount <= 6 ? 2.1 : rowCount <= 8 ? 1.5 : 1.1;
  const bodyFontSize = rowCount <= 6 ? 6.8 : rowCount <= 8 ? 6.3 : 5.9;

  const tableBody = materialRows.map((r, i) => [
    String(i + 1),
    r.name,
    r.praktik !== null ? String(r.praktik) : '-',
    r.pengetahuan !== null ? String(r.pengetahuan) : '-',
    String(r.kktp),
    r.isTuntas === true ? 'Tuntas' : r.isTuntas === false ? 'Remedial' : '-',
    r.behaviorGrade,
    r.description,
  ]);

  autoTable(doc, {
    startY: secY + 2.5,
    margin: { left: mx, right: mx, bottom: 52 },
    theme: 'grid',
    head: [
      [
        'No',
        'Materi Inti PJOK',
        'Praktik',
        'Penget.',
        'KKTP',
        'Status',
        'Prilaku',
        'Deskripsi Capaian & Catatan Guru',
      ],
    ],
    body:
      tableBody.length > 0
        ? tableBody
        : [
            [
              '-',
              'Belum ada materi inti aktif pada semester ini.',
              '-',
              '-',
              String(effectiveKkm),
              '-',
              'B',
              '-',
            ],
          ],
    foot: [
      [
        '',
        'RINGKASAN RATA-RATA SEMESTER',
        avgPraktik !== null ? String(avgPraktik) : '-',
        unifiedPengetahuan !== null ? String(unifiedPengetahuan) : '-',
        String(effectiveKkm),
        overallStatus === 'PROSES' ? '-' : overallStatus,
        behaviorSummary.averageGrade,
        `Nilai Akhir: ${finalScore !== null ? finalScore : '-'}  |  Prilaku: ${behaviorSummary.predicate} (${Math.round(behaviorSummary.averagePoints)}/4)`,
      ],
    ],
    styles: {
      font: 'helvetica',
      fontSize: bodyFontSize,
      cellPadding: { top: cellPadY, right: 1.7, bottom: cellPadY, left: 1.7 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.5,
      halign: 'center',
      cellPadding: { top: 2.1, right: 1.4, bottom: 2.1, left: 1.4 },
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 95, 70],
      fontStyle: 'bold',
      fontSize: 6.5,
      cellPadding: { top: 2, right: 1.6, bottom: 2, left: 1.6 },
      lineColor: [167, 243, 208],
      lineWidth: 0.3,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      1: { fontStyle: 'bold', cellWidth: 32 },
      2: { halign: 'center', fontStyle: 'bold', cellWidth: 12.5 },
      3: { halign: 'center', fontStyle: 'bold', cellWidth: 13 },
      4: { halign: 'center', cellWidth: 11 },
      5: { halign: 'center', fontStyle: 'bold', cellWidth: 15 },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 12 },
      7: { cellWidth: 'auto' },
    },
    didParseCell(hookData) {
      if (hookData.section === 'body') {
        const row = materialRows[hookData.row.index];
        if (!row) return;
        if (hookData.column.index === 2 && row.praktik !== null) {
          hookData.cell.styles.textColor =
            row.isTuntas === false ? [190, 18, 60] : [4, 120, 87];
        }
        if (hookData.column.index === 3 && row.pengetahuan !== null) {
          hookData.cell.styles.textColor =
            row.pengetahuan < effectiveKkm ? [190, 18, 60] : [15, 23, 42];
        }
        if (hookData.column.index === 5) {
          if (row.isTuntas === true) {
            hookData.cell.styles.textColor = [4, 120, 87];
            hookData.cell.styles.fillColor = [236, 253, 245];
          } else if (row.isTuntas === false) {
            hookData.cell.styles.textColor = [190, 18, 60];
            hookData.cell.styles.fillColor = [255, 241, 242];
          }
        }
        if (hookData.column.index === 6) {
          const palette = BEHAVIOR_RGB[row.behaviorGrade];
          hookData.cell.styles.textColor = palette.text;
          hookData.cell.styles.fillColor = palette.bg;
        }
      }
      if (hookData.section === 'foot' && hookData.column.index === 6) {
        hookData.cell.styles.textColor = bhvRgb.text;
        hookData.cell.styles.fillColor = bhvRgb.bg;
      }
    },
  });

  // Track Y after table
  const afterTableY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 168;

  // Signature block anchored near bottom (always 1 page!)
  const sigTopY = ph - 50;
  const maxInsightBottom = sigTopY - 3.5;

  // ── 5. Two-Column Insight Band (Pengetahuan/Prilaku + Kehadiran/Catatan) ───
  let curY = afterTableY + 4;
  const availableBelow = maxInsightBottom - curY;

  if (availableBelow >= 34) {
    const halfGap = 4;
    const halfW = (cw - halfGap) / 2;
    const cardH = Math.min(37, Math.max(33, availableBelow - 36));

    // Left Card: Penilaian Pengetahuan & Nilai Rata-Rata Prilaku
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.32);
    doc.roundedRect(mx, curY, halfW, cardH, 2.2, 2.2, 'FD');

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(mx, curY, halfW, 6, 2, 2, 'F');
    doc.rect(mx, curY + 3, halfW, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text('B. PENGETAHUAN & NILAI RATA-RATA PRILAKU', mx + 3, curY + 4.1);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(30, 41, 59);
    doc.text(
      `Pengetahuan Terpadu: ${unifiedPengetahuan !== null ? unifiedPengetahuan : '-'}`,
      mx + 3,
      curY + 10.6
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(71, 85, 105);
    const pLines = doc.splitTextToSize(
      sanitizePdfText(
        pengetahuanDesc || 'Nilai pengetahuan semester belum diinput.'
      ),
      halfW - 6
    );
    doc.text(pLines.slice(0, 2), mx + 3, curY + 13.8);

    // Behavior summary mini box
    const bhvBoxY = curY + 20.5;
    doc.setFillColor(bhvRgb.bg[0], bhvRgb.bg[1], bhvRgb.bg[2]);
    doc.setDrawColor(bhvRgb.border[0], bhvRgb.border[1], bhvRgb.border[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(mx + 3, bhvBoxY, halfW - 6, cardH - 23.2, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(bhvRgb.text[0], bhvRgb.text[1], bhvRgb.text[2]);
    doc.text(behaviorSummary.averageGrade, mx + 8.5, bhvBoxY + 7.2, {
      align: 'center',
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Predikat: ${behaviorSummary.predicate} (${Math.round(behaviorSummary.averagePoints)} / 4)`,
      mx + 14.5,
      bhvBoxY + 4.8
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(71, 85, 105);
    const distStr = `A:${behaviorSummary.distribution.A}  B:${behaviorSummary.distribution.B}  C:${behaviorSummary.distribution.C}  D:${behaviorSummary.distribution.D}`;
    doc.text(
      fitLine(
        doc,
        behaviorSummary.totalMeetings > 0
          ? `Distribusi: ${distStr} (${behaviorSummary.totalMeetings} materi)`
          : 'Default nilai prilaku: B (Baik)',
        halfW - 21
      ),
      mx + 14.5,
      bhvBoxY + 8.2
    );
    doc.text(
      fitLine(
        doc,
        `Keterangan: ${BEHAVIOR_GRADE_META[behaviorSummary.averageGrade].predicate} dalam mengikuti pembelajaran PJOK.`,
        halfW - 10
      ),
      mx + 5.2,
      bhvBoxY + 12.6
    );

    // Right Card: Rekap Kehadiran & Catatan Guru
    const rx = mx + halfW + halfGap;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.32);
    doc.roundedRect(rx, curY, halfW, cardH, 2.2, 2.2, 'FD');

    doc.setFillColor(5, 150, 105);
    doc.roundedRect(rx, curY, halfW, 6, 2, 2, 'F');
    doc.rect(rx, curY + 3, halfW, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text('C. REKAP KEHADIRAN & CATATAN GURU', rx + 3, curY + 4.1);

    // Stacked attendance bar
    const barX = rx + 3;
    const barY = curY + 9.2;
    const barW = halfW - 6;
    const barH = 3.2;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, barY, barW, barH, 1.2, 1.2, 'F');

    if (totalMeetings > 0) {
      const segs: Array<{ count: number; color: [number, number, number] }> = [
        { count: attCounts.Hadir, color: [16, 185, 129] },
        { count: attCounts.Terlambat, color: [20, 184, 166] },
        { count: attCounts.Izin, color: [14, 165, 233] },
        { count: attCounts.Sakit, color: [245, 158, 11] },
        { count: attCounts.Alpa, color: [239, 68, 68] },
      ];
      let sx = barX;
      segs.forEach((seg) => {
        if (seg.count <= 0) return;
        const sw = (seg.count / totalMeetings) * barW;
        doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
        doc.rect(sx, barY, sw, barH, 'F');
        sx += sw;
      });
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Hadir: ${attCounts.Hadir}  |  Terlambat: ${attCounts.Terlambat}  |  Izin: ${attCounts.Izin}  |  Sakit: ${attCounts.Sakit}  |  Alpa: ${attCounts.Alpa}`,
      rx + 3,
      curY + 15.8
    );

    // Dynamic Teacher Note / Motivation
    let motivation = '';
    if (finalScore === null) {
      motivation =
        'Lengkapi penilaian praktik dan pengetahuan pada semester ini agar capaian belajar PJOK dapat terlihat optimal.';
    } else if (remedialCount === 0 && finalScore >= 85) {
      motivation =
        'Prestasi luar biasa! Pertahankan kebugaran, sportivitas, dan konsistensi latihan di semester berikutnya.';
    } else if (remedialCount === 0) {
      motivation =
        'Capaian sudah memenuhi ketuntasan minimal. Terus tingkatkan teknik dasar, disiplin, dan semangat berolahraga.';
    } else {
      motivation = `Terdapat ${remedialCount} materi perlu perbaikan di bawah KKTP. Segera koordinasikan jadwal susulan praktik bersama guru PJOK.`;
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(rx + 3, curY + 18.4, rx + halfW - 3, curY + 18.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(4, 120, 87);
    doc.text('Catatan & Motivasi Guru PJOK:', rx + 3, curY + 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(51, 65, 85);
    const mLines = doc.splitTextToSize(sanitizePdfText(motivation), halfW - 6);
    doc.text(mLines.slice(0, 4), rx + 3, curY + 25.5);

    curY += cardH + 3.5;
  }

  // ── 6. Section D: Hasil TKJ per Komponen (3x2 grid) ────────────────────────
  const spaceForTkj = maxInsightBottom - curY;
  if (spaceForTkj >= 26) {
    const tkjCardH = Math.min(41, Math.max(28, spaceForTkj - 0.5));
    const tkjHeaderH = 6.2;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.32);
    doc.roundedRect(mx, curY, cw, tkjCardH, 2.2, 2.2, 'FD');

    // Dark header bar
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(mx, curY, cw, tkjHeaderH, 2, 2, 'F');
    doc.rect(mx, curY + 3, cw, tkjHeaderH - 3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    const tkjTitleText = tkjIsDifferentSem && activeTkjRecord
      ? `D. HASIL TES KEBUGARAN JASMANI (TKJ) PER KOMPONEN (${activeTkjRecord.semester})`
      : 'D. HASIL TES KEBUGARAN JASMANI (TKJ) PER KOMPONEN';
    doc.text(fitLine(doc, tkjTitleText, cw - 62), mx + 3, curY + 4.2);

    // Overall TKJ score pill in header right
    const overallLabel =
      tkjSummary.tkjOverallScore !== null
        ? `Skor TKJ: ${tkjSummary.tkjOverallScore} (${tkjOverallCls.shortLabel})`
        : 'Belum Diuji TKJ';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(
      tkjSummary.tkjOverallScore !== null ? 110 : 203,
      tkjSummary.tkjOverallScore !== null ? 231 : 213,
      tkjSummary.tkjOverallScore !== null ? 183 : 225
    );
    doc.text(overallLabel, mx + cw - 3, curY + 4.2, { align: 'right' });

    const TONE_RGB: Record<
      'emerald' | 'sky' | 'amber' | 'orange' | 'red' | 'slate',
      {
        bg: [number, number, number];
        border: [number, number, number];
        text: [number, number, number];
        bar: [number, number, number];
      }
    > = {
      emerald: {
        bg: [236, 253, 245],
        border: [167, 243, 208],
        text: [4, 120, 87],
        bar: [16, 185, 129],
      },
      sky: {
        bg: [240, 249, 255],
        border: [186, 230, 253],
        text: [3, 105, 161],
        bar: [14, 165, 233],
      },
      amber: {
        bg: [255, 251, 235],
        border: [253, 230, 138],
        text: [180, 83, 9],
        bar: [245, 158, 11],
      },
      orange: {
        bg: [255, 247, 237],
        border: [254, 215, 170],
        text: [194, 65, 12],
        bar: [249, 115, 22],
      },
      red: {
        bg: [254, 242, 242],
        border: [254, 202, 202],
        text: [185, 28, 28],
        bar: [239, 68, 68],
      },
      slate: {
        bg: [248, 250, 252],
        border: [226, 232, 240],
        text: [100, 116, 139],
        bar: [148, 163, 184],
      },
    };

    const gridPadX = 3;
    const gridPadY = 2.6;
    const gapX = 2.8;
    const gapY = 2.4;
    const cols = 3;
    const rows = 2;
    const cellW = (cw - gridPadX * 2 - gapX * (cols - 1)) / cols;
    const cellH = (tkjCardH - tkjHeaderH - gridPadY * 2 - gapY * (rows - 1)) / rows;

    tkjSummary.tkjAttributes.slice(0, 6).forEach((attr, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = mx + gridPadX + col * (cellW + gapX);
      const cy = curY + tkjHeaderH + gridPadY + row * (cellH + gapY);
      const cls = getTkjClassification(attr.score);
      const tone = TONE_RGB[cls.tone];

      doc.setFillColor(tone.bg[0], tone.bg[1], tone.bg[2]);
      doc.setDrawColor(tone.border[0], tone.border[1], tone.border[2]);
      doc.setLineWidth(0.26);
      doc.roundedRect(cx, cy, cellW, cellH, 1.5, 1.5, 'FD');

      // Component abbr chip
      doc.setFillColor(tone.bar[0], tone.bar[1], tone.bar[2]);
      doc.roundedRect(cx + 2, cy + 1.8, 9.2, 3.8, 0.8, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.4);
      doc.setTextColor(255, 255, 255);
      doc.text(attr.abbr, cx + 6.6, cy + 4.4, { align: 'center' });

      // Component name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(15, 23, 42);
      doc.text(fitLine(doc, attr.name, cellW - 26), cx + 12.6, cy + 4.4);

      // Score value right
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(tone.text[0], tone.text[1], tone.text[2]);
      doc.text(attr.score !== null ? String(attr.score) : '-', cx + cellW - 2.2, cy + 4.7, {
        align: 'right',
      });

      // Mini progress bar
      const pbX = cx + 2;
      const pbY = cy + (cellH >= 13 ? 7.2 : 6.4);
      const pbW = cellW - 4;
      const pbH = 1.8;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(pbX, pbY, pbW, pbH, 0.7, 0.7, 'F');
      if (attr.score !== null && attr.score > 0) {
        const fw = Math.max(1.2, (Math.min(100, attr.score) / 100) * pbW);
        doc.setFillColor(tone.bar[0], tone.bar[1], tone.bar[2]);
        doc.roundedRect(pbX, pbY, fw, pbH, 0.7, 0.7, 'F');
      }

      // Raw summary & classification
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.3);
      doc.setTextColor(71, 85, 105);
      const bottomY = cy + cellH - 1.9;
      doc.text(
        fitLine(doc, attr.rawSummary || 'Belum diisi', cellW - 19),
        cx + 2,
        bottomY
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.2);
      doc.setTextColor(tone.text[0], tone.text[1], tone.text[2]);
      doc.text(cls.shortLabel, cx + cellW - 2, bottomY, { align: 'right' });
    });
  }

  // ── 7. Signature Footer Block (2 Columns: Orang Tua & Tanda Tangan Digital Guru) ──
  const todayIso = getTodayIso();
  const todayLabel = formatIndonesianDateLabel(todayIso);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(mx, sigTopY, pw - mx, sigTopY);

  // Left Column: Orang Tua / Wali Murid
  const leftCx = mx + 36;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Mengetahui,', leftCx, sigTopY + 6.5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(30, 41, 59);
  doc.text('Orang Tua / Wali Murid', leftCx, sigTopY + 10.4, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.32);
  doc.line(leftCx - 24, sigTopY + 28, leftCx + 24, sigTopY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitLine(doc, student.parentName || '( ........................ )', 58),
    leftCx,
    sigTopY + 32.2,
    { align: 'center' }
  );

  // Right Column: Tanda Tangan Digital Guru Mata Pelajaran PJOK
  const digBoxW = 86;
  const digBoxH = 24.5;
  const digBoxX = pw - mx - digBoxW;
  const digBoxY = sigTopY + 10.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dicetak, ${todayLabel}`, digBoxX + digBoxW, sigTopY + 5.2, {
    align: 'right',
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(30, 41, 59);
  doc.text('Guru Mata Pelajaran PJOK', digBoxX + digBoxW, sigTopY + 8.8, {
    align: 'right',
  });

  // Digital signature bordered verification card
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(0.38);
  doc.roundedRect(digBoxX, digBoxY, digBoxW, digBoxH, 2.2, 2.2, 'FD');

  // Generate QR digital signature payload
  let digitalQrUrl: string | null = null;
  try {
    const qrPayload = [
      'TTD DIGITAL RAPOR PJOK',
      schoolName,
      `Siswa: ${student.name} (${student.nis})`,
      `Kelas: ${student.className}`,
      `Semester: ${semesterLabel}`,
      `Nilai Akhir: ${finalScore !== null ? finalScore : '-'}`,
      `Prilaku: ${behaviorSummary.averageGrade}`,
      `Guru: ${teacherName}`,
      `NIP: ${teacherNip}`,
      `Tgl: ${todayIso}`,
    ].join(' | ');
    digitalQrUrl = await QRCode.toDataURL(qrPayload, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#ffffff' },
    });
  } catch {
    digitalQrUrl = null;
  }

  // QR Box on left inside digital card
  const qrSize = 19;
  const qrX = digBoxX + 2.8;
  const qrY = digBoxY + (digBoxH - qrSize) / 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.28);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 1.3, 1.3, 'FD');
  if (digitalQrUrl) {
    try {
      doc.addImage(digitalQrUrl, 'PNG', qrX + 0.6, qrY + 0.6, qrSize - 1.2, qrSize - 1.2);
    } catch {
      // Ignore image placement failure
    }
  }

  // Digital signature verification details on right inside card
  const tx = qrX + qrSize + 3.2;
  const tMaxW = digBoxW - qrSize - 8.5;

  // Small verified badge pill
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(tx, digBoxY + 2.8, 34, 4, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  doc.setTextColor(255, 255, 255);
  doc.text('TANDA TANGAN DIGITAL', tx + 17, digBoxY + 5.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Ditandatangani secara elektronik oleh:', tx, digBoxY + 10.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(15, 23, 42);
  doc.text(fitLine(doc, teacherName, tMaxW), tx, digBoxY + 14.1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(51, 65, 85);
  doc.text(
    teacherNip && teacherNip !== '-'
      ? `NIP. ${fitLine(doc, teacherNip, tMaxW - 8)}`
      : schoolName,
    tx,
    digBoxY + 17.6
  );

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(5.1);
  doc.setTextColor(5, 150, 105);
  doc.text('Pindai kode QR untuk verifikasi dokumen.', tx, digBoxY + 21.3);

  // Bottom hairline footer strip
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.line(mx, ph - 11.5, pw - mx, ph - 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitLine(
      doc,
      `Rapor Individu PJOK  |  ${schoolName}  |  ${semesterLabel}  |  ${student.name} (${student.nis})`,
      cw - 32
    ),
    mx,
    ph - 7.3
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(5, 150, 105);
  doc.text('Halaman 1 dari 1', pw - mx, ph - 7.3, { align: 'right' });

  const fileName = `Rapor_PJOK_${safeFileSlug(student.className)}_${safeFileSlug(student.name)}_${safeFileSlug(semesterLabel)}.pdf`;
  doc.save(fileName);
  return fileName;
}
