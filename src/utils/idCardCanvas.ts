import QRCode from 'qrcode';
import { resolveCloudMediaUrl } from '../components/CloudImage.tsx';
import type { SchoolSettings, StudentRecord } from '../types.ts';

export type IdCardOrientation = 'vertical' | 'horizontal';
export type IdCardTheme = 'light' | 'dark';
export type IdCardFormat = 'png' | 'jpeg';

export interface RenderStudentIdCardOptions {
  student: StudentRecord;
  settings: SchoolSettings;
  orientation: IdCardOrientation;
  theme?: IdCardTheme;
  format?: IdCardFormat;
}

const VERTICAL_WIDTH = 640;
const VERTICAL_HEIGHT = 1012;
const HORIZONTAL_WIDTH = 1012;
const HORIZONTAL_HEIGHT = 640;

const FONT_DISPLAY = '"Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
const FONT_BODY = '"Plus Jakarta Sans", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

async function loadSafeImage(rawUrl?: string): Promise<HTMLImageElement | null> {
  if (!rawUrl || !rawUrl.trim()) return null;
  let resolved = rawUrl.trim();
  try {
    resolved = await resolveCloudMediaUrl(resolved);
  } catch {
    return null;
  }
  if (!resolved) return null;

  const isDataOrSameOrigin =
    resolved.startsWith('data:') ||
    resolved.startsWith('blob:') ||
    resolved.startsWith('/') ||
    (typeof window !== 'undefined' &&
      resolved.startsWith(window.location.origin));

  return new Promise((resolve) => {
    const img = new Image();
    if (!isDataOrSameOrigin) {
      img.crossOrigin = 'anonymous';
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 6000);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = resolved;
  });
}

function drawRoundedRectPath(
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
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  verticalFocus = 0.22
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sWidth = img.width;
  let sHeight = img.height;

  if (imgRatio > boxRatio) {
    sWidth = img.height * boxRatio;
    sx = (img.width - sWidth) / 2;
  } else {
    sHeight = img.width / boxRatio;
    sy = (img.height - sHeight) * verticalFocus;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, x, y, w, h);
}

function drawSchoolShieldFallback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  bgColor: string,
  accentColor: string
) {
  ctx.save();
  ctx.beginPath();
  const hw = size * 0.42;
  const hh = size * 0.46;
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy - hh * 0.65);
  ctx.lineTo(cx + hw * 0.88, cy + hh * 0.2);
  ctx.quadraticCurveTo(cx + hw * 0.4, cy + hh * 0.8, cx, cy + hh);
  ctx.quadraticCurveTo(cx - hw * 0.4, cy + hh * 0.8, cx - hw * 0.88, cy + hh * 0.2);
  ctx.lineTo(cx - hw, cy - hh * 0.65);
  ctx.closePath();
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font = `800 ${Math.round(size * 0.26)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PJOK', cx, cy + 2);
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['-'];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }

  // Ellipsis on last line if needed
  const lastIdx = lines.length - 1;
  while (ctx.measureText(lines[lastIdx]).width > maxWidth && lines[lastIdx].length > 3) {
    lines[lastIdx] = `${lines[lastIdx].slice(0, -2)}…`;
  }
  return lines;
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  let out = text.trim() || '-';
  if (ctx.measureText(out).width <= maxWidth) {
    ctx.fillText(out, x, y);
    return;
  }
  while (ctx.measureText(`${out}…`).width > maxWidth && out.length > 2) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

function getPalette(theme: IdCardTheme) {
  if (theme === 'dark') {
    return {
      cardBg: '#0B1120',
      surface: '#111A2E',
      surfaceAlt: '#162238',
      headerBg: '#060A14',
      footerBg: '#060A14',
      textPrimary: '#F8FAFC',
      textSecondary: '#94A3B8',
      textMuted: '#64748B',
      border: '#1E293B',
      accent: '#10B981',
      accentDark: '#059669',
      accentSoft: 'rgba(16, 185, 129, 0.14)',
      trackLine: 'rgba(255, 255, 255, 0.035)',
      photoFrameBg: '#1E293B',
      photoBorder: '#334155',
      qrWrapBg: '#FFFFFF',
    };
  }

  return {
    cardBg: '#FFFFFF',
    surface: '#F8FAFC',
    surfaceAlt: '#F1F5F9',
    headerBg: '#0F172A',
    footerBg: '#0F172A',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    border: '#E2E8F0',
    accent: '#10B981',
    accentDark: '#059669',
    accentSoft: '#ECFDF5',
    trackLine: 'rgba(15, 23, 42, 0.03)',
    photoFrameBg: '#F1F5F9',
    photoBorder: '#FFFFFF',
    qrWrapBg: '#FFFFFF',
  };
}

function drawSportyTrackPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strokeColor: string
) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 10;
  for (let i = -h; i < w + h; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, h);
    ctx.lineTo(i + h * 0.45, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPortraitOrAvatar(
  ctx: CanvasRenderingContext2D,
  photoImg: HTMLImageElement | null,
  student: StudentRecord,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  bgColor: string,
  accentColor: string
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  if (photoImg) {
    drawImageCover(ctx, photoImg, x, y, w, h, 0.22);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, bgColor);
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    const initials = student.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join('')
      .toUpperCase();

    ctx.fillStyle = accentColor;
    ctx.font = `800 ${Math.round(w * 0.34)}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || 'ID', x + w / 2, y + h / 2);
  }
  ctx.restore();
}

function drawVerticalCard(
  ctx: CanvasRenderingContext2D,
  options: RenderStudentIdCardOptions,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null
) {
  const { student, settings, theme = 'light' } = options;
  const pal = getPalette(theme);
  const W = VERTICAL_WIDTH;
  const H = VERTICAL_HEIGHT;

  // Base Canvas
  ctx.fillStyle = pal.cardBg;
  ctx.fillRect(0, 0, W, H);

  // Subtle Sporty Diagonal Track Texture on body
  drawSportyTrackPattern(ctx, W, H, pal.trackLine);

  // Top Header Band with Dynamic Angled Athletic Cut
  const headerTop = 0;
  const headerLeftH = 152;
  const headerRightH = 124;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, headerTop);
  ctx.lineTo(W, headerTop);
  ctx.lineTo(W, headerRightH);
  ctx.lineTo(0, headerLeftH);
  ctx.closePath();
  ctx.fillStyle = pal.headerBg;
  ctx.fill();
  ctx.restore();

  // Emerald Speed Stripe under angled cut
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, headerLeftH);
  ctx.lineTo(W, headerRightH);
  ctx.lineTo(W, headerRightH + 10);
  ctx.lineTo(0, headerLeftH + 10);
  ctx.closePath();
  const stripeGrad = ctx.createLinearGradient(0, 0, W, 0);
  stripeGrad.addColorStop(0, pal.accentDark);
  stripeGrad.addColorStop(1, pal.accent);
  ctx.fillStyle = stripeGrad;
  ctx.fill();
  ctx.restore();

  // Secondary parallel thin accent slash (top-right sporty motif)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W - 140, 0);
  ctx.lineTo(W - 106, 0);
  ctx.lineTo(W - 166, 92);
  ctx.lineTo(W - 200, 92);
  ctx.closePath();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.fill();
  ctx.restore();

  // Header Logo Badge
  const logoBoxX = 34;
  const logoBoxY = 22;
  const logoBoxSize = 56;
  ctx.save();
  drawRoundedRectPath(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(
      logoImg,
      logoBoxX + 5,
      logoBoxY + 5,
      logoBoxSize - 10,
      logoBoxSize - 10
    );
  } else {
    drawSchoolShieldFallback(
      ctx,
      logoBoxX + logoBoxSize / 2,
      logoBoxY + logoBoxSize / 2,
      logoBoxSize * 0.85,
      '#0F172A',
      '#10B981'
    );
  }
  ctx.restore();

  // Header School Title & Card Subtitle
  const schoolNameUpper = (settings.schoolName || 'SMPN 2 CIAMIS').toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 24px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  drawTruncatedText(ctx, schoolNameUpper, 106, 24, W - 142);

  ctx.fillStyle = '#34D399';
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillText('KARTU IDENTITAS SISWA · PORTAL PJOK', 106, 54);

  // Large Centered Portrait Photo Frame (lowered slightly for clean header clearance)
  const centerX = W / 2;
  const photoW = 232;
  const photoH = 252;
  const photoX = (W - photoW) / 2;
  const photoY = 124;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  drawRoundedRectPath(ctx, photoX - 6, photoY - 6, photoW + 12, photoH + 12, 24);
  ctx.fillStyle = theme === 'dark' ? '#1E293B' : '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, photoX - 6, photoY - 6, photoW + 12, photoH + 12, 24);
  ctx.lineWidth = 2;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  drawPortraitOrAvatar(
    ctx,
    photoImg,
    student,
    photoX,
    photoY,
    photoW,
    photoH,
    18,
    '#0F172A',
    '#10B981'
  );

  // Bold Class Tag overlapping bottom edge of portrait (centered with photo)
  const classTagText = `KELAS ${student.className}`;
  ctx.font = `800 16px ${FONT_DISPLAY}`;
  const classTagW = Math.max(138, ctx.measureText(classTagText).width + 40);
  const classTagH = 34;
  const classTagX = centerX - classTagW / 2;
  const classTagY = photoY + photoH - 17;

  drawRoundedRectPath(ctx, classTagX, classTagY, classTagW, classTagH, 11);
  ctx.fillStyle = pal.accentDark;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme === 'dark' ? '#0B1120' : '#FFFFFF';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(classTagText, centerX, classTagY + classTagH / 2 + 1);

  // Centered Personal Data Block (strictly aligned with photo center axis)
  let cursorY = classTagY + classTagH + 14;
  ctx.fillStyle = pal.textPrimary;
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const nameLines = wrapTextLines(ctx, student.name, W - 72, 2);
  for (const line of nameLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += 39;
  }

  // Large NISN (centered with photo)
  cursorY += 4;
  ctx.fillStyle = pal.accentDark;
  ctx.font = `800 22px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  drawTruncatedText(ctx, `NISN ${student.nis}`, centerX, cursorY, W - 72);
  cursorY += 29;

  // Large Jenis Kelamin (centered with photo)
  const genderFull = student.gender === 'P' ? 'PEREMPUAN' : 'LAKI-LAKI';
  ctx.fillStyle = pal.textPrimary;
  ctx.font = `700 17.5px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  drawTruncatedText(
    ctx,
    `JENIS KELAMIN : ${genderFull}`,
    centerX,
    cursorY,
    W - 72
  );
  cursorY += 27;

  // Kelas & Semester Row (centered with photo)
  const rawSem = (settings.activeSemester || 'Aktif').trim();
  const semText = /^semester\b/i.test(rawSem)
    ? rawSem.toUpperCase()
    : `SEMESTER ${rawSem.toUpperCase()}`;
  const classSemText = `KELAS ${(student.className || '-').toUpperCase()}  ·  ${semText}`;

  ctx.font = `700 15px ${FONT_BODY}`;
  const pillW = Math.min(W - 72, Math.max(320, ctx.measureText(classSemText).width + 36));
  const pillH = 30;
  const pillX = centerX - pillW / 2;

  drawRoundedRectPath(ctx, pillX, cursorY, pillW, pillH, 9);
  ctx.fillStyle = pal.surfaceAlt;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  ctx.fillStyle = pal.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTruncatedText(
    ctx,
    classSemText,
    centerX,
    cursorY + pillH / 2 + 0.5,
    pillW - 20
  );
  cursorY += pillH + 10;

  // Large Centered QR Code Zone for effortless print scanning
  const footerH = 60;
  const panelX = 36;
  const panelY = Math.max(cursorY + 2, 566);
  const panelW = W - 72;
  const panelH = H - footerH - panelY - 14;

  drawRoundedRectPath(ctx, panelX, panelY, panelW, panelH, 22);
  ctx.fillStyle = pal.surface;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  const qrSize = Math.min(282, Math.max(210, panelH - 62));
  const qrWrapW = qrSize + 20;
  const qrWrapH = qrSize + 44;
  const qrWrapX = panelX + (panelW - qrWrapW) / 2;
  const qrWrapY = panelY + (panelH - qrWrapH) / 2;

  drawRoundedRectPath(ctx, qrWrapX, qrWrapY, qrWrapW, qrWrapH, 16);
  ctx.fillStyle = pal.qrWrapBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  if (qrImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, qrWrapX + 10, qrWrapY + 10, qrSize, qrSize);
    ctx.restore();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const qrCaption = student.rfidUid
    ? `SCAN QR ABSENSI · RFID ${student.rfidUid}`
    : 'SCAN QR ABSENSI PJOK';
  drawTruncatedText(
    ctx,
    qrCaption,
    qrWrapX + qrWrapW / 2,
    qrWrapY + qrSize + 18,
    qrWrapW - 16
  );

  // Bottom Footer Strip
  const footerY = H - footerH;
  ctx.fillStyle = pal.footerBg;
  ctx.fillRect(0, footerY, W, footerH);

  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, footerY, W, 4);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 10.5px ${FONT_BODY}`;
  ctx.fillText('PEMBINA / GURU PJOK', 36, footerY + 12);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 13.5px ${FONT_BODY}`;
  const teacherLine = settings.teacherNip
    ? `${settings.teacherName} · NIP ${settings.teacherNip}`
    : settings.teacherName || 'Guru PJOK';
  drawTruncatedText(ctx, teacherLine, 36, footerY + 28, W - 200);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#34D399';
  ctx.font = `800 12px ${FONT_MONO}`;
  ctx.fillText('PORTAL PJOK', W - 36, footerY + 24);
}

function drawHorizontalCard(
  ctx: CanvasRenderingContext2D,
  options: RenderStudentIdCardOptions,
  photoImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null
) {
  const { student, settings, theme = 'light' } = options;
  const pal = getPalette(theme);
  const W = HORIZONTAL_WIDTH;
  const H = HORIZONTAL_HEIGHT;

  // Base Canvas
  ctx.fillStyle = pal.cardBg;
  ctx.fillRect(0, 0, W, H);

  // Subtle diagonal sporty track lines
  drawSportyTrackPattern(ctx, W, H, pal.trackLine);

  // Top Header Strip (compact to maximize print body size)
  const headerH = 100;
  ctx.fillStyle = pal.headerBg;
  ctx.fillRect(0, 0, W, headerH);

  // Dynamic Emerald Right Athletic Wedge on Header
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W - 260, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, headerH);
  ctx.lineTo(W - 306, headerH);
  ctx.closePath();
  const wedgeGrad = ctx.createLinearGradient(W - 306, 0, W, headerH);
  wedgeGrad.addColorStop(0, pal.accentDark);
  wedgeGrad.addColorStop(1, pal.accent);
  ctx.fillStyle = wedgeGrad;
  ctx.fill();
  ctx.restore();

  // Thin emerald bottom border on header
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, headerH, W, 5);

  // School Logo in Header
  const logoSize = 60;
  const logoX = 32;
  const logoY = (headerH - logoSize) / 2;
  ctx.save();
  drawRoundedRectPath(ctx, logoX, logoY, logoSize, logoSize, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX + 5, logoY + 5, logoSize - 10, logoSize - 10);
  } else {
    drawSchoolShieldFallback(
      ctx,
      logoX + logoSize / 2,
      logoY + logoSize / 2,
      logoSize * 0.85,
      '#0F172A',
      '#10B981'
    );
  }
  ctx.restore();

  // Header Title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 27px ${FONT_DISPLAY}`;
  drawTruncatedText(
    ctx,
    (settings.schoolName || 'SMPN 2 CIAMIS').toUpperCase(),
    108,
    20,
    W - 430
  );

  ctx.fillStyle = '#34D399';
  ctx.font = `700 13.5px ${FONT_BODY}`;
  ctx.fillText('KARTU IDENTITAS SISWA · PORTAL PJOK', 108, 55);

  // Class Badge in Top Right Emerald Wedge
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 11.5px ${FONT_BODY}`;
  ctx.fillText('KELAS / ROMBEL', W - 32, 18);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.fillText(student.className || '-', W - 32, 37);

  // Main Body Geometry
  const bodyTop = headerH + 24;
  const footerH = 54;
  const bodyBottom = H - footerH - 20;
  const bodyH = bodyBottom - bodyTop;

  // Left Zone: Large Portrait Photo Frame (vertically centered in body)
  const photoW = 252;
  const photoH = Math.min(340, bodyH - 28);
  const photoX = 32;
  const photoY = bodyTop + (bodyH - photoH) / 2;
  const photoCenterY = photoY + photoH / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  drawRoundedRectPath(ctx, photoX - 5, photoY - 5, photoW + 10, photoH + 10, 22);
  ctx.fillStyle = theme === 'dark' ? '#1E293B' : '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, photoX - 5, photoY - 5, photoW + 10, photoH + 10, 22);
  ctx.lineWidth = 2;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  drawPortraitOrAvatar(
    ctx,
    photoImg,
    student,
    photoX,
    photoY,
    photoW,
    photoH,
    18,
    '#0F172A',
    '#10B981'
  );

  // Right Zone: Large Scannable QR Code Card
  const qrCardW = 324;
  const qrCardX = W - 32 - qrCardW;
  const qrCardY = bodyTop;
  const qrCardH = bodyH;

  drawRoundedRectPath(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 20);
  ctx.fillStyle = pal.surface;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  const qrSize = 286;
  const qrPadX = qrCardX + (qrCardW - qrSize - 16) / 2;
  const qrPadY = qrCardY + 14;
  drawRoundedRectPath(ctx, qrPadX, qrPadY, qrSize + 16, qrSize + 16, 16);
  ctx.fillStyle = pal.qrWrapBg;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  if (qrImg) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, qrPadX + 8, qrPadY + 8, qrSize, qrSize);
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.textPrimary;
  ctx.font = `800 15px ${FONT_BODY}`;
  ctx.fillText('SCAN QR ABSENSI', qrCardX + qrCardW / 2, qrPadY + qrSize + 28);

  ctx.fillStyle = pal.textMuted;
  ctx.font = `700 12px ${FONT_MONO}`;
  drawTruncatedText(
    ctx,
    student.qrCodeValue || `SMPN2PJOK:${student.nis}`,
    qrCardX + qrCardW / 2,
    qrPadY + qrSize + 52,
    qrCardW - 24
  );

  // Center Zone: Large Name, Large NISN & Large Jenis Kelamin (left-aligned text, vertically centered with photo)
  const centerX = photoX + photoW + 28;
  const centerW = qrCardX - centerX - 24;

  ctx.font = `800 35px ${FONT_DISPLAY}`;
  const hNameLines = wrapTextLines(ctx, student.name, centerW, 3);

  const nameBlockH = 18 + hNameLines.length * 41;
  const nisnBlockH = 12 + 18 + 36;
  const genderBlockH = 10 + 18 + 30;
  const metaBlockH = 60;
  const totalContentH = nameBlockH + nisnBlockH + genderBlockH + metaBlockH;

  let cy = Math.max(bodyTop + 8, Math.round(photoCenterY - totalContentH / 2));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.textMuted;
  ctx.font = `700 12px ${FONT_BODY}`;
  ctx.fillText('NAMA LENGKAP SISWA', centerX, cy);
  cy += 18;

  ctx.fillStyle = pal.textPrimary;
  ctx.font = `800 35px ${FONT_DISPLAY}`;
  for (const line of hNameLines) {
    ctx.fillText(line, centerX, cy);
    cy += 41;
  }

  // Large NISN Block
  cy += 12;
  ctx.fillStyle = pal.textMuted;
  ctx.font = `700 12px ${FONT_BODY}`;
  ctx.fillText('NISN', centerX, cy);
  cy += 18;

  ctx.fillStyle = pal.accentDark;
  ctx.font = `800 28px ${FONT_MONO}`;
  drawTruncatedText(ctx, student.nis || '-', centerX, cy, centerW);
  cy += 36;

  // Large Jenis Kelamin Block
  cy += 10;
  ctx.fillStyle = pal.textMuted;
  ctx.font = `700 12px ${FONT_BODY}`;
  ctx.fillText('JENIS KELAMIN', centerX, cy);
  cy += 18;

  const genderFull = student.gender === 'P' ? 'PEREMPUAN' : 'LAKI-LAKI';
  ctx.fillStyle = pal.textPrimary;
  ctx.font = `800 22px ${FONT_DISPLAY}`;
  ctx.fillText(genderFull, centerX, cy);
  cy += 30;

  // Compact bottom metadata (RFID & Semester left-aligned)
  if (cy + 50 <= bodyBottom) {
    cy += 10;
    ctx.beginPath();
    ctx.moveTo(centerX, cy);
    ctx.lineTo(centerX + centerW, cy);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    cy += 14;

    const halfW = (centerW - 14) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.textMuted;
    ctx.font = `700 10.5px ${FONT_BODY}`;
    ctx.fillText('UID RFID', centerX, cy);
    ctx.fillText('SEMESTER', centerX + halfW + 14, cy);

    ctx.fillStyle = pal.textSecondary;
    ctx.font = `700 14px ${FONT_MONO}`;
    drawTruncatedText(
      ctx,
      student.rfidUid ? student.rfidUid : '-',
      centerX,
      cy + 16,
      halfW
    );
    ctx.font = `700 14px ${FONT_BODY}`;
    drawTruncatedText(
      ctx,
      settings.activeSemester || 'Aktif',
      centerX + halfW + 14,
      cy + 16,
      halfW
    );
  }

  // Bottom Footer Strip
  const footerY = H - footerH;
  ctx.fillStyle = pal.footerBg;
  ctx.fillRect(0, footerY, W, footerH);

  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, footerY, W, 3);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 13px ${FONT_BODY}`;
  drawTruncatedText(
    ctx,
    settings.schoolAddress || 'SMP Negeri 2 Ciamis · Portal PJOK',
    32,
    footerY + footerH / 2 + 1,
    W * 0.48
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 13px ${FONT_BODY}`;
  const teacherFooter = settings.teacherNip
    ? `Pembina PJOK: ${settings.teacherName} (NIP ${settings.teacherNip})`
    : `Pembina PJOK: ${settings.teacherName || 'Guru PJOK'}`;
  drawTruncatedText(
    ctx,
    teacherFooter,
    W - 32,
    footerY + footerH / 2 + 1,
    W * 0.45
  );
}

export async function renderStudentIdCardDataUrl(
  options: RenderStudentIdCardOptions
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font wait errors
    }
  }

  const { student, settings, orientation, format = 'png' } = options;
  const width = orientation === 'vertical' ? VERTICAL_WIDTH : HORIZONTAL_WIDTH;
  const height =
    orientation === 'vertical' ? VERTICAL_HEIGHT : HORIZONTAL_HEIGHT;

  const qrPayload =
    student.qrCodeValue?.trim() || `SMPN2PJOK:${student.nis.trim()}`;

  const [photoImg, logoImg, qrDataUrl] = await Promise.all([
    loadSafeImage(student.photoUrl),
    loadSafeImage(settings.logoUrl),
    QRCode.toDataURL(qrPayload, {
      width: 520,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    }),
  ]);

  const qrImg = await loadSafeImage(qrDataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  // Fill solid white behind everything first when exporting JPEG
  if (format === 'jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }

  if (orientation === 'vertical') {
    drawVerticalCard(ctx, options, photoImg, logoImg, qrImg);
  } else {
    drawHorizontalCard(ctx, options, photoImg, logoImg, qrImg);
  }

  return format === 'jpeg'
    ? canvas.toDataURL('image/jpeg', 0.96)
    : canvas.toDataURL('image/png');
}

export function buildStudentIdCardFilename(
  student: StudentRecord,
  orientation: IdCardOrientation,
  format: IdCardFormat
): string {
  const safeName = student.name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const orientLabel = orientation === 'vertical' ? 'Vertikal' : 'Horizontal';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  return `ID_Card_${orientLabel}_${student.nis}_${safeName || 'Siswa'}.${ext}`;
}
