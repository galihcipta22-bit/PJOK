import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AdminStudentSummary,
  AttendanceRecord,
  AttendanceStatus,
  BehaviorGrade,
  GradeRecord,
  MaterialDefinition,
  SchoolSettings,
  StudentFaceProfileRecord,
} from '../types.ts';
import {
  DEFAULT_HOMEROOM_TEACHERS,
  resolveHomeroomName,
  resolveHomeroomWhatsapp,
} from './homeroomTeachers.ts';
import { formatIndonesianDateLabel } from './pjokSchedule.ts';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function triggerCanvasJpgDownload(
  canvas: HTMLCanvasElement,
  fileName: string,
  quality = 0.92
): void {
  const link = document.createElement('a');
  link.download = fileName;
  link.href = canvas.toDataURL('image/jpeg', quality);
  link.click();
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'semua'
  );
}

export function normalizeWaPhone(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWhatsappShareUrl(params: {
  phone?: string;
  text: string;
}): string {
  const encoded = encodeURIComponent(params.text);
  const phone = normalizeWaPhone(params.phone);
  if (phone) {
    return `https://wa.me/${phone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function downloadFaceRosterJpg(params: {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  faceProfilesByStudentId: Map<string, StudentFaceProfileRecord>;
  classFilter: string;
}): void {
  const { settings, students, faceProfilesByStudentId, classFilter } = params;
  const rows =
    classFilter && classFilter !== 'Semua Kelas'
      ? students.filter((s) => s.className === classFilter)
      : students;
  const enrolledCount = rows.filter((s) =>
    faceProfilesByStudentId.has(s.id)
  ).length;

  const width = 1040;
  const padX = 40;
  const headerH = 148;
  const theadH = 44;
  const rowH = 38;
  const footerH = 48;
  const bodyRows = Math.max(1, rows.length);
  const height = headerH + theadH + bodyRows * rowH + footerH;
  const dpr = height > 4200 ? 1 : 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `PORTAL PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    padX,
    38
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('Daftar Status Perekaman Wajah Siswa', padX, 76);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Kelas: ${classFilter || 'Semua Kelas'}  •  Terdaftar: ${enrolledCount}/${rows.length} siswa  •  Belum: ${rows.length - enrolledCount}`,
    padX,
    112
  );

  const tableX = padX;
  const tableW = width - padX * 2;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(tableX, headerH, tableW, theadH);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const hMid = headerH + theadH / 2;
  ctx.fillText('No', tableX + 14, hMid);
  ctx.fillText('Nama Siswa', tableX + 58, hMid);
  ctx.fillText('Kelas', tableX + 410, hMid);
  ctx.fillText('NISN', tableX + 505, hMid);
  ctx.fillText('Status Wajah', tableX + 665, hMid);
  ctx.fillText('Waktu Rekam', tableX + 805, hMid);

  if (rows.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText(
      'Tidak ada data siswa pada filter kelas ini.',
      tableX + 20,
      headerH + theadH + rowH / 2
    );
  } else {
    rows.forEach((stu, idx) => {
      const y = headerH + theadH + idx * rowH;
      const mid = y + rowH / 2;
      const prof = faceProfilesByStudentId.get(stu.id);
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(tableX, y, tableW, rowH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(tableX, y + rowH);
      ctx.lineTo(tableX + tableW, y + rowH);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText(String(idx + 1), tableX + 14, mid);
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, stu.name, 336), tableX + 58, mid);
      ctx.fillStyle = '#334155';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, stu.className, 86), tableX + 410, mid);
      ctx.fillStyle = '#475569';
      ctx.font = '500 12px monospace';
      ctx.fillText(truncateCanvasText(ctx, stu.nis || '-', 148), tableX + 505, mid);

      ctx.fillStyle = prof ? '#d1fae5' : '#fef3c7';
      drawRoundedRect(ctx, tableX + 665, mid - 11, prof ? 94 : 74, 22, 6);
      ctx.fill();
      ctx.fillStyle = prof ? '#065f46' : '#92400e';
      ctx.font = 'bold 11px Inter, system-ui, sans-serif';
      ctx.fillText(prof ? 'Terdaftar' : 'Belum', tableX + 676, mid + 0.5);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      const timeStr = prof
        ? new Date(prof.enrolledAt).toLocaleDateString('id-ID')
        : '-';
      ctx.fillText(timeStr, tableX + 805, mid);
    });
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Diekspor dari menu Share & Download · ${new Date().toLocaleDateString('id-ID')}`,
    padX,
    height - footerH / 2
  );

  triggerCanvasJpgDownload(
    canvas,
    `daftar-wajah-${safeSlug(classFilter || 'semua')}-${new Date().toISOString().slice(0, 10)}.jpg`
  );
}

export function downloadFaceEnrollGuideJpg(params: {
  settings: SchoolSettings;
}): void {
  const width = 1120;
  const height = 1040;
  const dpr = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, 180);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#0369a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 180);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 16px Inter, system-ui, sans-serif';
  ctx.fillText(
    `PORTAL PJOK • ${(params.settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    56,
    54
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px Inter, system-ui, sans-serif';
  ctx.fillText('Panduan Perekaman Wajah yang Benar', 56, 104);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText(
    'Agar absensi Face Scan cepat, akurat, dan berhasil di percobaan pertama',
    56,
    140
  );

  // Two comparison cards: Benar vs Hindari
  const cardW = (width - 112 - 32) / 2;
  const cardY = 220;
  const cardH = 380;

  ctx.fillStyle = '#ecfdf5';
  drawRoundedRect(ctx, 56, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 24px Inter, system-ui, sans-serif';
  ctx.fillText('✓ Lakukan Ini (BENAR)', 84, cardY + 48);

  const dos = [
    '• Hadap lurus tepat ke kamera dengan wajah rileks.',
    '• Pastikan pencahayaan terang dan merata dari depan.',
    '• Jaga jarak sekitar 40–60 cm dari kamera HP/laptop.',
    '• Lepas masker, kacamata hitam, atau topi.',
    '• Posisikan seluruh wajah di dalam bingkai oval.',
    '• Pastikan hanya 1 wajah yang terlihat di layar.',
    '• Tunggu sampai proses pengambilan 3–5 sampel selesai.',
  ];
  ctx.fillStyle = '#064e3b';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  dos.forEach((line, i) => {
    ctx.fillText(line, 84, cardY + 100 + i * 38);
  });

  const rx = 56 + cardW + 32;
  ctx.fillStyle = '#fff1f2';
  drawRoundedRect(ctx, rx, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#9f1239';
  ctx.font = 'bold 24px Inter, system-ui, sans-serif';
  ctx.fillText('✗ Hindari Ini (SALAH)', rx + 28, cardY + 48);

  const donts = [
    '• Membelakangi jendela atau lampu terang (backlight).',
    '• Berada di tempat gelap, remang, atau bayangan tajam.',
    '• Terlalu dekat hingga wajah terpotong pinggir layar.',
    '• Menggunakan masker, helm, kacamata hitam, atau poni.',
    '• Menunduk terlalu dalam atau menoleh ke samping.',
    '• Bergoyang / bergerak cepat saat kamera merekam.',
    '• Ada orang lain ikut masuk ke dalam bingkai kamera.',
  ];
  ctx.fillStyle = '#881337';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  donts.forEach((line, i) => {
    ctx.fillText(line, rx + 28, cardY + 100 + i * 38);
  });

  // 4 quick steps
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px Inter, system-ui, sans-serif';
  ctx.fillText('4 Langkah Cepat Absensi Face Scan', 56, 656);

  const steps = [
    ['1', 'Login Portal Siswa', 'Masuk dengan NISN & PIN masing-masing.'],
    ['2', 'Pilih Daftarkan Wajah', 'Izinkan akses kamera pada browser HP/laptop.'],
    ['3', 'Arahkan & Tahan Wajah', 'Ikuti bingkai hingga sampel selesai terekam.'],
    ['4', 'Siap Absen Otomatis', 'Status wajah berubah menjadi Terdaftar.'],
  ];
  const sw = (width - 112 - 24 * 3) / 4;
  steps.forEach(([num, title, desc], idx) => {
    const sx = 56 + idx * (sw + 24);
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, sx, 684, sw, 250, 16);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, sx + 22, 708, 44, 44, 12);
    ctx.fill();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(num, sx + 44, 738);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px Inter, system-ui, sans-serif';
    ctx.fillText(title, sx + 22, 790);

    ctx.fillStyle = '#475569';
    ctx.font = '500 15px Inter, system-ui, sans-serif';
    const words = desc.split(' ');
    let line = '';
    let ly = 824;
    words.forEach((w) => {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > sw - 44 && line) {
        ctx.fillText(line, sx + 22, ly);
        line = w;
        ly += 24;
      } else {
        line = next;
      }
    });
    if (line) ctx.fillText(line, sx + 22, ly);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Portal PJOK ${params.settings.schoolName || 'SMPN 2 Ciamis'} • Dicetak ${new Date().toLocaleDateString('id-ID')}`,
    56,
    height - 32
  );

  triggerCanvasJpgDownload(canvas, 'panduan-perekaman-wajah-pjok.jpg');
}

export function downloadHomeroomDirectoryJpg(params: {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  classes: string[];
}): void {
  const { settings, students, classes } = params;
  const classList = Array.from(
    new Set([
      ...DEFAULT_HOMEROOM_TEACHERS.map((t) => t.className),
      ...classes,
    ])
  ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

  const rows = classList.map((cls) => {
    const classStudents = students.filter((s) => s.className === cls);
    const sample = classStudents[0];
    return {
      className: cls,
      name: resolveHomeroomName(cls, sample?.primarySportInterest) || '-',
      whatsapp: resolveHomeroomWhatsapp(cls, sample?.nonAcademicActivity) || '-',
      count: classStudents.length,
    };
  });

  const width = 1040;
  const padX = 48;
  const headerH = 152;
  const theadH = 48;
  const rowH = 50;
  const footerH = 56;
  const height = headerH + theadH + Math.max(1, rows.length) * rowH + footerH;
  const dpr = 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `PORTAL PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    padX,
    40
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Inter, system-ui, sans-serif';
  ctx.fillText('Daftar Wali Kelas & Kontak WhatsApp', padX, 82);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Semester Aktif: ${settings.activeSemester} • Total ${rows.length} Kelas • ${students.length} Siswa`,
    padX,
    118
  );

  const tableW = width - padX * 2;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(padX, headerH, tableW, theadH);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const hm = headerH + theadH / 2;
  ctx.fillText('No', padX + 16, hm);
  ctx.fillText('Kelas', padX + 68, hm);
  ctx.fillText('Nama Wali Kelas', padX + 185, hm);
  ctx.fillText('No. WhatsApp', padX + 585, hm);
  ctx.fillText('Jumlah Siswa', padX + 815, hm);

  rows.forEach((row, idx) => {
    const y = headerH + theadH + idx * rowH;
    const mid = y + rowH / 2;
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f1f5f9';
    ctx.fillRect(padX, y, tableW, rowH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(padX, y + rowH);
    ctx.lineTo(padX + tableW, y + rowH);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    ctx.fillText(String(idx + 1), padX + 16, mid);
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 15px Inter, system-ui, sans-serif';
    ctx.fillText(row.className, padX + 68, mid);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, row.name, 380), padX + 185, mid);
    ctx.fillStyle = '#0369a1';
    ctx.font = '600 14px monospace';
    ctx.fillText(row.whatsapp, padX + 585, mid);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    ctx.fillText(`${row.count} siswa`, padX + 825, mid);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Diekspor dari menu Share & Download • ${new Date().toLocaleDateString('id-ID')}`,
    padX,
    height - footerH / 2
  );

  triggerCanvasJpgDownload(canvas, 'daftar-wali-kelas-dan-wa-pjok.jpg');
}

export function downloadClassGradeRecapJpg(params: {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  className: string;
  semester: string;
  kkm: number;
}): void {
  const { settings, students, grades, attendance, className, semester, kkm } =
    params;
  const classStudents =
    className && className !== 'Semua Kelas'
      ? students.filter((s) => s.className === className)
      : students;
  const wkName =
    className !== 'Semua Kelas'
      ? resolveHomeroomName(className, classStudents[0]?.primarySportInterest)
      : 'Semua Wali Kelas';

  const rows = classStudents.map((stu) => {
    const stuGrades = grades.filter(
      (g) => g.studentId === stu.id && g.semester === semester
    );
    const prakScores = stuGrades
      .map((g) => g.praktikScore)
      .filter((v): v is number => typeof v === 'number');
    const penScores = stuGrades
      .map((g) => g.pengetahuanScore)
      .filter((v): v is number => typeof v === 'number');
    const avgPrak =
      prakScores.length > 0
        ? Math.round(
            (prakScores.reduce((a, b) => a + b, 0) / prakScores.length) * 10
          ) / 10
        : null;
    const avgPen =
      penScores.length > 0
        ? Math.round(
            (penScores.reduce((a, b) => a + b, 0) / penScores.length) * 10
          ) / 10
        : null;
    const avgFinal =
      avgPrak !== null && avgPen !== null
        ? Math.round(((avgPrak + avgPen) / 2) * 10) / 10
        : avgPrak ?? avgPen;
    const stuAtt = attendance.filter((a) => a.studentId === stu.id);
    const hadir = stuAtt.filter((a) => a.status === 'Hadir').length;
    const rate =
      stuAtt.length > 0 ? `${Math.round((hadir / stuAtt.length) * 100)}%` : '-';
    return {
      name: stu.name,
      nis: stu.nis,
      avgPrak,
      avgPen,
      avgFinal,
      rate,
      tuntas: avgFinal !== null ? avgFinal >= kkm : null,
    };
  });

  const width = 1080;
  const padX = 44;
  const headerH = 160;
  const theadH = 44;
  const rowH = 38;
  const footerH = 48;
  const height = headerH + theadH + Math.max(1, rows.length) * rowH + footerH;
  const dpr = height > 4200 ? 1 : 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `REKAP NILAI & KEHADIRAN PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    padX,
    40
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText(`Kelas ${className} • ${semester}`, padX, 82);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Wali Kelas: ${wkName || '-'}  •  KKM: ${kkm}  •  Total: ${rows.length} siswa`,
    padX,
    118
  );

  const tableW = width - padX * 2;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(padX, headerH, tableW, theadH);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const hm = headerH + theadH / 2;
  ctx.fillText('No', padX + 12, hm);
  ctx.fillText('Nama Siswa', padX + 52, hm);
  ctx.fillText('NISN', padX + 380, hm);
  ctx.fillText('Praktik', padX + 530, hm);
  ctx.fillText('Penget.', padX + 625, hm);
  ctx.fillText('Akhir', padX + 720, hm);
  ctx.fillText('Hadir', padX + 810, hm);
  ctx.fillText('Status', padX + 895, hm);

  rows.forEach((row, idx) => {
    const y = headerH + theadH + idx * rowH;
    const mid = y + rowH / 2;
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(padX, y, tableW, rowH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(padX, y + rowH);
    ctx.lineTo(padX + tableW, y + rowH);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(String(idx + 1), padX + 12, mid);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, row.name, 315), padX + 52, mid);
    ctx.fillStyle = '#475569';
    ctx.font = '500 12px monospace';
    ctx.fillText(row.nis || '-', padX + 380, mid);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px monospace';
    ctx.fillText(row.avgPrak !== null ? String(row.avgPrak) : '-', padX + 536, mid);
    ctx.fillText(row.avgPen !== null ? String(row.avgPen) : '-', padX + 632, mid);
    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(row.avgFinal !== null ? String(row.avgFinal) : '-', padX + 726, mid);
    ctx.fillStyle = '#334155';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(row.rate, padX + 814, mid);

    const statusText =
      row.tuntas === null ? 'Belum' : row.tuntas ? 'Tuntas' : 'Remedial';
    ctx.fillStyle =
      row.tuntas === null
        ? '#f1f5f9'
        : row.tuntas
          ? '#d1fae5'
          : '#ffe4e6';
    drawRoundedRect(ctx, padX + 890, mid - 11, 80, 22, 6);
    ctx.fill();
    ctx.fillStyle =
      row.tuntas === null
        ? '#475569'
        : row.tuntas
          ? '#065f46'
          : '#9f1239';
    ctx.font = 'bold 11px Inter, system-ui, sans-serif';
    ctx.fillText(statusText, padX + 902, mid + 0.5);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Diekspor dari Share & Download • Guru PJOK: ${settings.teacherName} • ${new Date().toLocaleDateString('id-ID')}`,
    padX,
    height - footerH / 2
  );

  triggerCanvasJpgDownload(
    canvas,
    `rekap-nilai-kelas-${safeSlug(className)}-${safeSlug(semester)}.jpg`
  );
}

export function downloadStudentReportCardJpg(params: {
  settings: SchoolSettings;
  student: AdminStudentSummary;
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  semester: string;
  kkm: number;
  materials: MaterialDefinition[];
}): void {
  const { settings, student, grades, attendance, semester, kkm, materials } =
    params;
  const stuGrades = grades.filter(
    (g) => g.studentId === student.id && g.semester === semester
  );
  const stuAtt = attendance.filter((a) => a.studentId === student.id);
  const hadir = stuAtt.filter((a) => a.status === 'Hadir').length;
  const sakit = stuAtt.filter((a) => a.status === 'Sakit').length;
  const izin = stuAtt.filter((a) => a.status === 'Izin').length;
  const alpa = stuAtt.filter((a) => a.status === 'Alpa').length;
  const wkName = resolveHomeroomName(
    student.className,
    student.primarySportInterest
  );

  const matRows = materials.map((mat) => {
    const rec = stuGrades.find(
      (g) => g.materialCode.toUpperCase() === mat.code.toUpperCase()
    );
    const pr = typeof rec?.praktikScore === 'number' ? rec.praktikScore : null;
    const pn =
      typeof rec?.pengetahuanScore === 'number' ? rec.pengetahuanScore : null;
    const fin =
      pr !== null && pn !== null ? Math.round(((pr + pn) / 2) * 10) / 10 : pr ?? pn;
    return { name: mat.name, pr, pn, fin };
  });

  const width = 920;
  const padX = 48;
  const height = Math.max(820, 440 + matRows.length * 46 + 150);
  const dpr = 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, 175);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 175);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `KARTU RAPOR RINGKAS PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    padX,
    44
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Inter, system-ui, sans-serif';
  ctx.fillText(truncateCanvasText(ctx, student.name, width - padX * 2), padX, 88);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '500 16px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Kelas ${student.className} • NISN ${student.nis} • ${semester}`,
    padX,
    124
  );
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Wali Kelas: ${wkName || '-'}  •  Orang Tua/Wali: ${student.parentName || '-'}`,
    padX,
    152
  );

  // Summary pills
  const summaryY = 205;
  const boxW = (width - padX * 2 - 24) / 3;
  const scored = matRows.filter((m) => m.fin !== null).map((m) => m.fin as number);
  const avg =
    scored.length > 0
      ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
      : null;

  const summaryItems = [
    {
      label: 'Rata-rata Nilai',
      val: avg !== null ? String(avg) : '-',
      sub: avg !== null ? (avg >= kkm ? `Tuntas (KKM ${kkm})` : `Remedial (KKM ${kkm})`) : 'Belum ada nilai',
      color: '#047857',
    },
    {
      label: 'Kehadiran',
      val: `${hadir} H`,
      sub: `S:${sakit} • I:${izin} • A:${alpa}`,
      color: '#0369a1',
    },
    {
      label: 'Guru Pengampu',
      val: truncateCanvasText(ctx, settings.teacherName || '-', boxW - 32),
      sub: 'Pendidikan Jasmani',
      color: '#0f172a',
    },
  ];
  summaryItems.forEach((item, i) => {
    const x = padX + i * (boxW + 12);
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, x, summaryY, boxW, 96, 14);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px Inter, system-ui, sans-serif';
    ctx.fillText(item.label, x + 16, summaryY + 26);
    ctx.fillStyle = item.color;
    ctx.font = i === 2 ? 'bold 16px Inter, system-ui, sans-serif' : 'bold 26px Inter, system-ui, sans-serif';
    ctx.fillText(item.val, x + 16, summaryY + 58);
    ctx.fillStyle = '#475569';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(item.sub, x + 16, summaryY + 80);
  });

  // Table
  let y = 330;
  const tableW = width - padX * 2;
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, padX, y, tableW, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Materi Inti PJOK', padX + 18, y + 22);
  ctx.fillText('Praktik', padX + 490, y + 22);
  ctx.fillText('Pengetahuan', padX + 590, y + 22);
  ctx.fillText('Akhir', padX + 730, y + 22);
  y += 46;

  matRows.forEach((row, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f1f5f9';
    ctx.fillRect(padX, y, tableW, 46);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(padX, y, tableW, 46);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, row.name, 450), padX + 18, y + 23);
    ctx.fillStyle = '#334155';
    ctx.font = '600 14px monospace';
    ctx.fillText(row.pr !== null ? String(row.pr) : '-', padX + 496, y + 23);
    ctx.fillText(row.pn !== null ? String(row.pn) : '-', padX + 612, y + 23);
    ctx.fillStyle = row.fin !== null && row.fin >= kkm ? '#047857' : '#be123c';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(row.fin !== null ? String(row.fin) : '-', padX + 732, y + 23);
    y += 46;
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 13px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Dokumen ringkas ini dapat dibagikan ke Orang Tua/Wali & Wali Kelas • ${new Date().toLocaleDateString('id-ID')}`,
    padX,
    height - 34
  );

  triggerCanvasJpgDownload(
    canvas,
    `rapor-ringkas-${safeSlug(student.name)}-${safeSlug(semester)}.jpg`
  );
}

export interface DailyAttendanceRecapRow {
  student: AdminStudentSummary;
  status: AttendanceStatus | 'Belum';
  time: string;
  method: string;
  behaviorGrade: string;
  note: string;
}

export interface DailyAttendanceRecapSummary {
  className: string;
  date: string;
  dateLabel: string;
  homeroomName: string;
  homeroomWhatsapp: string;
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  belum: number;
  rows: DailyAttendanceRecapRow[];
  hasDraftChanges: boolean;
}

function getAttendanceMethodLabel(method?: string): string {
  switch (method) {
    case 'QR_SCAN':
      return 'QR';
    case 'RFID_TAP':
      return 'RFID';
    case 'NFC_TAP':
      return 'NFC';
    case 'FACE_SCAN':
      return 'Wajah';
    case 'MANUAL':
      return 'Manual';
    default:
      return '-';
  }
}

function normalizeAttDateKey(raw?: string): string {
  const s = String(raw ?? '').trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return match ? match[1] : s;
}

export function buildDailyAttendanceRecapSummary(params: {
  students: AdminStudentSummary[];
  attendance: AttendanceRecord[];
  className: string;
  date: string;
  draftStatusByStudentId?: Record<string, AttendanceStatus>;
  draftBehaviorByStudentId?: Record<string, BehaviorGrade>;
  draftNoteByStudentId?: Record<string, string>;
}): DailyAttendanceRecapSummary {
  const {
    students,
    attendance,
    className,
    date,
    draftStatusByStudentId,
    draftBehaviorByStudentId,
    draftNoteByStudentId,
  } = params;
  const targetDate = normalizeAttDateKey(date);
  const isAll = !className || className === 'Semua Kelas';
  const targetStudents = isAll
    ? students
    : students.filter((s) => s.className === className);
  const sortedStudents = [...targetStudents].sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id', { numeric: true });
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  const savedByStudentId = new Map<string, AttendanceRecord>();
  attendance.forEach((rec) => {
    if (normalizeAttDateKey(rec.date) !== targetDate) return;
    const prev = savedByStudentId.get(rec.studentId);
    if (!prev || String(rec.time || '') >= String(prev.time || '')) {
      savedByStudentId.set(rec.studentId, rec);
    }
  });

  let hadir = 0;
  let terlambat = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;
  let belum = 0;
  let hasDraftChanges = false;

  const rows: DailyAttendanceRecapRow[] = sortedStudents.map((student) => {
    const saved = savedByStudentId.get(student.id);
    const draftStatus = draftStatusByStudentId?.[student.id];
    const draftBehavior = draftBehaviorByStudentId?.[student.id];
    const draftNote = draftNoteByStudentId?.[student.id];
    if (draftStatus || draftBehavior || draftNote) {
      hasDraftChanges = true;
    }

    const status: AttendanceStatus | 'Belum' =
      draftStatus ?? saved?.status ?? 'Belum';

    if (status === 'Hadir') hadir += 1;
    else if (status === 'Terlambat') terlambat += 1;
    else if (status === 'Izin') izin += 1;
    else if (status === 'Sakit') sakit += 1;
    else if (status === 'Alpa') alpa += 1;
    else belum += 1;

    return {
      student,
      status,
      time: saved?.time || (draftStatus ? 'Draft' : '-'),
      method: draftStatus && !saved ? 'Manual*' : getAttendanceMethodLabel(saved?.method),
      behaviorGrade: draftBehavior ?? saved?.behaviorGrade ?? (status === 'Belum' ? '-' : 'B'),
      note: (draftNote ?? saved?.behaviorNote ?? saved?.materialTopic ?? '').trim(),
    };
  });

  const homeroomName = isAll
    ? 'Semua Wali Kelas'
    : resolveHomeroomName(className, sortedStudents[0]?.primarySportInterest);
  const homeroomWhatsapp = isAll
    ? ''
    : normalizeWaPhone(
        resolveHomeroomWhatsapp(className, sortedStudents[0]?.nonAcademicActivity)
      );

  return {
    className: isAll ? 'Semua Kelas' : className,
    date: targetDate,
    dateLabel: formatIndonesianDateLabel(targetDate),
    homeroomName,
    homeroomWhatsapp,
    total: sortedStudents.length,
    hadir,
    terlambat,
    izin,
    sakit,
    alpa,
    belum,
    rows,
    hasDraftChanges,
  };
}

export function buildDailyAttendanceWaMessage(params: {
  settings: SchoolSettings;
  summary: DailyAttendanceRecapSummary;
  materialTopic?: string;
  portalUrl?: string;
}): string {
  const { settings, summary, materialTopic, portalUrl } = params;
  const isAll = summary.className === 'Semua Kelas';
  const classHeader = isAll ? 'Semua Kelas' : `Kelas ${summary.className}`;
  const greetingName =
    !isAll && summary.homeroomName
      ? `Yth. ${summary.homeroomName}\nWali ${classHeader}`
      : `Yth. Bapak/Ibu Wali Kelas`;

  const formatNames = (status: AttendanceStatus | 'Belum', max = 12) => {
    const matched = summary.rows.filter((r) => r.status === status);
    if (matched.length === 0) return '';
    const slice = matched.slice(0, max).map((r, i) =>
      isAll ? `${i + 1}. ${r.student.name} (${r.student.className})` : `${i + 1}. ${r.student.name}`
    );
    if (matched.length > max) {
      slice.push(`...dan ${matched.length - max} siswa lainnya`);
    }
    return slice.join('\n');
  };

  const sections: string[] = [
    `Assalamu'alaikum Wr. Wb.`,
    `${greetingName}`,
    ``,
    `*REKAP ABSENSI HARIAN PJOK*`,
    `Sekolah: ${settings.schoolName || 'SMPN 2 Ciamis'}`,
    `Kelas: ${classHeader}`,
    `Tanggal: ${summary.dateLabel}`,
  ];

  if (materialTopic?.trim()) {
    sections.push(`Materi: ${materialTopic.trim()}`);
  }

  const presentTotal = summary.hadir + summary.terlambat;
  const pct =
    summary.total > 0 ? Math.round((presentTotal / summary.total) * 100) : 0;

  sections.push(
    ``,
    `*Ringkasan Kehadiran (${summary.total} siswa):*`,
    `• Hadir: ${summary.hadir} siswa (${pct}% hadir termasuk terlambat)`,
    `• Terlambat: ${summary.terlambat} siswa`,
    `• Izin/Dispen: ${summary.izin} siswa`,
    `• Sakit: ${summary.sakit} siswa`,
    `• Alpa: ${summary.alpa} siswa`,
    `• Belum Tercatat: ${summary.belum} siswa`
  );

  const detailBlocks: Array<[string, AttendanceStatus | 'Belum']> = [
    ['Sakit', 'Sakit'],
    ['Izin/Dispen', 'Izin'],
    ['Alpa', 'Alpa'],
    ['Terlambat', 'Terlambat'],
    ['Belum Tercatat', 'Belum'],
  ];

  detailBlocks.forEach(([label, st]) => {
    const names = formatNames(st);
    if (names) {
      sections.push(``, `*Daftar ${label}:*\n${names}`);
    }
  });

  if (summary.hasDraftChanges) {
    sections.push(``, `_(Catatan: memuat pilihan absensi manual yang sedang diinput)_`);
  }

  sections.push(
    ``,
    `File Rekap Absensi Harian (PDF/JPEG) dapat dilampirkan bersama pesan ini.`,
    portalUrl ? `Portal PJOK: ${portalUrl}` : '',
    `Terima kasih atas kerja samanya.`,
    `— ${settings.teacherName || 'Guru PJOK'} (Guru PJOK)`
  );

  return sections.filter((line, idx, arr) => {
    if (line === '' && arr[idx - 1] === '') return false;
    return true;
  }).join('\n');
}

export function downloadDailyAttendanceRecapJpg(params: {
  settings: SchoolSettings;
  summary: DailyAttendanceRecapSummary;
  materialTopic?: string;
}): void {
  const { settings, summary, materialTopic } = params;
  const rows = summary.rows;
  const width = 1080;
  const padX = 44;
  const headerH = 166;
  const statsH = 92;
  const theadH = 44;
  const rowH = 38;
  const footerH = 54;
  const height = headerH + statsH + 22 + theadH + Math.max(1, rows.length) * rowH + footerH;
  const dpr = height > 4400 ? 1 : 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `REKAP ABSENSI HARIAN PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    padX,
    40
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  const clsHeading =
    summary.className === 'Semua Kelas'
      ? 'Semua Kelas'
      : `Kelas ${summary.className}`;
  ctx.fillText(`${clsHeading} • ${summary.dateLabel}`, padX, 82);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Wali Kelas: ${summary.homeroomName || '-'}${
      summary.homeroomWhatsapp ? ` (${summary.homeroomWhatsapp})` : ''
    }`,
    padX,
    116
  );
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Guru PJOK: ${settings.teacherName || '-'}${
      materialTopic?.trim() ? `  •  Materi: ${truncateCanvasText(ctx, materialTopic.trim(), 480)}` : ''
    }`,
    padX,
    144
  );

  // Summary metric cards
  const statsY = headerH + 14;
  const stats = [
    { label: 'Total', value: summary.total, bg: '#f1f5f9', border: '#cbd5e1', text: '#0f172a' },
    { label: 'Hadir', value: summary.hadir, bg: '#ecfdf5', border: '#6ee7b7', text: '#047857' },
    { label: 'Terlambat', value: summary.terlambat, bg: '#fffbeb', border: '#fcd34d', text: '#b45309' },
    { label: 'Izin', value: summary.izin, bg: '#eff6ff', border: '#93c5fd', text: '#1d4ed8' },
    { label: 'Sakit', value: summary.sakit, bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9' },
    { label: 'Alpa', value: summary.alpa, bg: '#fff1f2', border: '#fda4af', text: '#be123c' },
    { label: 'Belum', value: summary.belum, bg: '#f8fafc', border: '#cbd5e1', text: '#475569' },
  ];
  const gap = 10;
  const cardW = (width - padX * 2 - gap * (stats.length - 1)) / stats.length;
  stats.forEach((st, idx) => {
    const x = padX + idx * (cardW + gap);
    ctx.fillStyle = st.bg;
    drawRoundedRect(ctx, x, statsY, cardW, statsH - 14, 12);
    ctx.fill();
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.label, x + cardW / 2, statsY + 26);

    ctx.fillStyle = st.text;
    ctx.font = 'bold 28px Inter, system-ui, sans-serif';
    ctx.fillText(String(st.value), x + cardW / 2, statsY + 60);
  });
  ctx.textAlign = 'left';

  // Table header
  const tableTop = headerH + statsH + 22;
  const tableW = width - padX * 2;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(padX, tableTop, tableW, theadH);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const hm = tableTop + theadH / 2;
  ctx.fillText('No', padX + 12, hm);
  ctx.fillText('Nama Siswa', padX + 52, hm);
  ctx.fillText('Kelas', padX + 370, hm);
  ctx.fillText('NISN', padX + 455, hm);
  ctx.fillText('Status', padX + 600, hm);
  ctx.fillText('Jam / Metode', padX + 735, hm);
  ctx.fillText('Sikap / Ket.', padX + 870, hm);

  const statusPalette: Record<
    AttendanceStatus | 'Belum',
    { bg: string; fg: string; label: string }
  > = {
    Hadir: { bg: '#d1fae5', fg: '#065f46', label: 'Hadir' },
    Terlambat: { bg: '#fef3c7', fg: '#92400e', label: 'Terlambat' },
    Izin: { bg: '#dbeafe', fg: '#1e40af', label: 'Izin/Dispen' },
    Sakit: { bg: '#ede9fe', fg: '#5b21b6', label: 'Sakit' },
    Alpa: { bg: '#ffe4e6', fg: '#9f1239', label: 'Alpa' },
    Belum: { bg: '#f1f5f9', fg: '#475569', label: 'Belum' },
  };

  if (rows.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText(
      'Tidak ada data siswa pada filter kelas ini.',
      padX + 20,
      tableTop + theadH + rowH / 2
    );
  } else {
    rows.forEach((row, idx) => {
      const y = tableTop + theadH + idx * rowH;
      const mid = y + rowH / 2;
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(padX, y, tableW, rowH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, y + rowH);
      ctx.lineTo(padX + tableW, y + rowH);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText(String(idx + 1), padX + 12, mid);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, row.student.name, 305), padX + 52, mid);

      ctx.fillStyle = '#334155';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText(row.student.className, padX + 370, mid);

      ctx.fillStyle = '#475569';
      ctx.font = '500 12px monospace';
      ctx.fillText(truncateCanvasText(ctx, row.student.nis || '-', 130), padX + 455, mid);

      const pal = statusPalette[row.status];
      ctx.fillStyle = pal.bg;
      drawRoundedRect(ctx, padX + 598, mid - 11, 108, 22, 6);
      ctx.fill();
      ctx.fillStyle = pal.fg;
      ctx.font = 'bold 11px Inter, system-ui, sans-serif';
      ctx.fillText(pal.label, padX + 610, mid + 0.5);

      ctx.fillStyle = '#475569';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      const tmLabel =
        row.time && row.time !== '-' ? `${row.time} · ${row.method}` : '-';
      ctx.fillText(truncateCanvasText(ctx, tmLabel, 125), padX + 735, mid);

      ctx.fillStyle = '#334155';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      const ket =
        row.note && row.behaviorGrade !== '-'
          ? `${row.behaviorGrade} • ${row.note}`
          : row.behaviorGrade !== '-'
            ? row.behaviorGrade
            : row.note || '-';
      ctx.fillText(truncateCanvasText(ctx, ket, 112), padX + 870, mid);
    });
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Portal PJOK ${settings.schoolName || 'SMPN 2 Ciamis'} • Siap dibagikan ke WA Wali Kelas${
      summary.hasDraftChanges ? ' (memuat draft pilihan manual)' : ''
    } • ${new Date().toLocaleDateString('id-ID')}`,
    padX,
    height - footerH / 2
  );

  triggerCanvasJpgDownload(
    canvas,
    `rekap-absensi-harian-${safeSlug(summary.className)}-${summary.date}.jpg`
  );
}

export function downloadDailyAttendanceRecapPdf(params: {
  settings: SchoolSettings;
  summary: DailyAttendanceRecapSummary;
  materialTopic?: string;
}): void {
  const { settings, summary, materialTopic } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 34, pageWidth, 1.8, 'F');

  doc.setTextColor(110, 231, 183);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `REKAP ABSENSI HARIAN PJOK • ${(settings.schoolName || 'SMPN 2 Ciamis').toUpperCase()}`,
    marginX,
    10
  );

  const clsHeading =
    summary.className === 'Semua Kelas'
      ? 'Semua Kelas'
      : `Kelas ${summary.className}`;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${clsHeading} — ${summary.dateLabel}`, marginX, 18.5);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Wali Kelas: ${summary.homeroomName || '-'}${
      summary.homeroomWhatsapp ? ` (WA: ${summary.homeroomWhatsapp})` : ''
    }`,
    marginX,
    25
  );
  doc.text(
    `Guru PJOK: ${settings.teacherName || '-'}${
      materialTopic?.trim() ? `  |  Materi: ${materialTopic.trim()}` : ''
    }`,
    marginX,
    30.2
  );

  // Summary boxes
  const stats = [
    { label: 'TOTAL', value: summary.total, fill: [241, 245, 249] as [number, number, number], text: [15, 23, 42] as [number, number, number] },
    { label: 'HADIR', value: summary.hadir, fill: [236, 253, 245] as [number, number, number], text: [4, 120, 87] as [number, number, number] },
    { label: 'TERLAMBAT', value: summary.terlambat, fill: [255, 251, 235] as [number, number, number], text: [180, 83, 9] as [number, number, number] },
    { label: 'IZIN', value: summary.izin, fill: [239, 246, 255] as [number, number, number], text: [29, 78, 216] as [number, number, number] },
    { label: 'SAKIT', value: summary.sakit, fill: [245, 243, 255] as [number, number, number], text: [109, 40, 217] as [number, number, number] },
    { label: 'ALPA', value: summary.alpa, fill: [255, 241, 242] as [number, number, number], text: [190, 18, 60] as [number, number, number] },
    { label: 'BELUM', value: summary.belum, fill: [248, 250, 252] as [number, number, number], text: [71, 85, 105] as [number, number, number] },
  ];
  const gap = 2.2;
  const boxW = (pageWidth - marginX * 2 - gap * (stats.length - 1)) / stats.length;
  const boxY = 40;
  stats.forEach((st, idx) => {
    const x = marginX + idx * (boxW + gap);
    doc.setFillColor(...st.fill);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, boxY, boxW, 14.5, 2, 2, 'FD');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(st.label, x + boxW / 2, boxY + 4.8, { align: 'center' });
    doc.setTextColor(...st.text);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(String(st.value), x + boxW / 2, boxY + 11.4, { align: 'center' });
  });

  const tableRows = summary.rows.map((row, idx) => [
    String(idx + 1),
    row.student.name,
    row.student.className,
    row.student.nis || '-',
    row.status === 'Izin' ? 'Izin/Dispen' : row.status,
    row.time && row.time !== '-' ? `${row.time} (${row.method})` : '-',
    row.behaviorGrade !== '-'
      ? row.note
        ? `${row.behaviorGrade} - ${row.note}`
        : row.behaviorGrade
      : row.note || '-',
  ]);

  autoTable(doc, {
    startY: 58.5,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [['No', 'Nama Siswa', 'Kelas', 'NISN', 'Status', 'Jam / Metode', 'Sikap / Keterangan']],
    body:
      tableRows.length > 0
        ? tableRows
        : [['-', 'Tidak ada data siswa pada filter kelas ini.', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
    },
    bodyStyles: {
      fontSize: 7.2,
      textColor: [30, 41, 59],
      cellPadding: 2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 52, fontStyle: 'bold' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 24 },
      4: { cellWidth: 23, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 26 },
      6: { cellWidth: 'auto' },
    },
    didParseCell: (hook) => {
      if (hook.section !== 'body' || hook.column.index !== 4) return;
      const val = String(hook.cell.raw || '');
      if (val === 'Hadir') {
        hook.cell.styles.textColor = [4, 120, 87];
        hook.cell.styles.fillColor = [236, 253, 245];
      } else if (val === 'Terlambat') {
        hook.cell.styles.textColor = [180, 83, 9];
        hook.cell.styles.fillColor = [255, 251, 235];
      } else if (val.startsWith('Izin')) {
        hook.cell.styles.textColor = [29, 78, 216];
        hook.cell.styles.fillColor = [239, 246, 255];
      } else if (val === 'Sakit') {
        hook.cell.styles.textColor = [109, 40, 217];
        hook.cell.styles.fillColor = [245, 243, 255];
      } else if (val === 'Alpa') {
        hook.cell.styles.textColor = [190, 18, 60];
        hook.cell.styles.fillColor = [255, 241, 242];
      }
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 80) + 10;
  if (finalY < pageHeight - 30) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Mengetahui, Wali ${clsHeading}`,
      marginX + 6,
      finalY
    );
    doc.text(
      `${settings.schoolName || 'SMPN 2 Ciamis'}, ${summary.dateLabel}`,
      pageWidth - marginX - 6,
      finalY,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(summary.homeroomName || '................................', marginX + 6, finalY + 18);
    doc.text(settings.teacherName || 'Guru PJOK', pageWidth - marginX - 6, finalY + 18, {
      align: 'right',
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Rekap Absensi Harian PJOK • ${clsHeading} • ${summary.date}${
        summary.hasDraftChanges ? ' (memuat draft manual)' : ''
      }`,
      marginX,
      pageHeight - 7
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - marginX, pageHeight - 7, {
      align: 'right',
    });
  }

  doc.save(`rekap-absensi-harian-${safeSlug(summary.className)}-${summary.date}.pdf`);
}
