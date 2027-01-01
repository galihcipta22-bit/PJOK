import type { AchievementTierId } from '../types.ts';

export interface AchievementTierDefinition {
  id: AchievementTierId;
  rank: string;
  level: 'Kabupaten' | 'Provinsi' | 'Nasional' | 'Internasional';
  label: string;
  shortLabel: string;
  points: number;
  halfPoints: number;
}

export const ACHIEVEMENT_TIERS: readonly AchievementTierDefinition[] = [
  {
    id: 1,
    rank: 'Juara 3',
    level: 'Kabupaten',
    label: 'Juara 3 Tingkat Kabupaten',
    shortLabel: 'Juara 3 Kab.',
    points: 2,
    halfPoints: 1,
  },
  {
    id: 2,
    rank: 'Juara 2',
    level: 'Kabupaten',
    label: 'Juara 2 Tingkat Kabupaten',
    shortLabel: 'Juara 2 Kab.',
    points: 4,
    halfPoints: 2,
  },
  {
    id: 3,
    rank: 'Juara 1',
    level: 'Kabupaten',
    label: 'Juara 1 Tingkat Kabupaten',
    shortLabel: 'Juara 1 Kab.',
    points: 6,
    halfPoints: 3,
  },
  {
    id: 4,
    rank: 'Juara 3',
    level: 'Provinsi',
    label: 'Juara 3 Tingkat Provinsi',
    shortLabel: 'Juara 3 Prov.',
    points: 8,
    halfPoints: 4,
  },
  {
    id: 5,
    rank: 'Juara 2',
    level: 'Provinsi',
    label: 'Juara 2 Tingkat Provinsi',
    shortLabel: 'Juara 2 Prov.',
    points: 10,
    halfPoints: 5,
  },
  {
    id: 6,
    rank: 'Juara 1',
    level: 'Provinsi',
    label: 'Juara 1 Tingkat Provinsi',
    shortLabel: 'Juara 1 Prov.',
    points: 12,
    halfPoints: 6,
  },
  {
    id: 7,
    rank: 'Juara 3',
    level: 'Nasional',
    label: 'Juara 3 Tingkat Nasional',
    shortLabel: 'Juara 3 Nas.',
    points: 14,
    halfPoints: 7,
  },
  {
    id: 8,
    rank: 'Juara 2',
    level: 'Nasional',
    label: 'Juara 2 Tingkat Nasional',
    shortLabel: 'Juara 2 Nas.',
    points: 16,
    halfPoints: 8,
  },
  {
    id: 9,
    rank: 'Juara 1',
    level: 'Nasional',
    label: 'Juara 1 Tingkat Nasional',
    shortLabel: 'Juara 1 Nas.',
    points: 18,
    halfPoints: 9,
  },
  {
    id: 10,
    rank: 'Peserta / Bertanding',
    level: 'Internasional',
    label: 'Masuk/Bertanding di Kejuaraan Internasional',
    shortLabel: 'Internasional',
    points: 20,
    halfPoints: 10,
  },
] as const;

export const ACHIEVEMENT_IMAGE_MAX_CHARS = 210_000;

export function getAchievementTier(
  tierId: number
): AchievementTierDefinition {
  const found = ACHIEVEMENT_TIERS.find((t) => t.id === Number(tierId));
  return found ?? ACHIEVEMENT_TIERS[0];
}

export function computeSemesterSlug(semester: string): string {
  const cleaned = String(semester || 'aktif')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'aktif';
}

export function buildAchievementAssetId(
  reportId: string,
  semesterSlug: string,
  kind: 'cert' | 'photo'
): string {
  const shortHash = reportId.slice(0, 20);
  const safeSem = semesterSlug.slice(0, 32);
  return `ach_${shortHash}_${safeSem}_${kind}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/**
 * Calculates the exact bonus points to add to each core material's `praktikScore`:
 * - If matchedMaterialCode is in materialCodes:
 *   - Matched core material gets full points (P)
 *   - All other core materials get half points (P / 2)
 * - If matchedMaterialCode is empty / not in materialCodes:
 *   - All core materials get half points (P / 2)
 */
export function computeAchievementBonusMap(params: {
  points: number;
  matchedMaterialCode: string;
  materialCodes: string[];
}): Record<string, number> {
  const pts = Math.max(0, Math.min(20, Number(params.points) || 0));
  const halfPts = pts / 2;
  const targetCode = String(params.matchedMaterialCode || '').trim().toUpperCase();
  const hasMatch =
    targetCode.length > 0 &&
    params.materialCodes.some((c) => c.trim().toUpperCase() === targetCode);

  const bonusMap: Record<string, number> = {};
  params.materialCodes.forEach((rawCode) => {
    const code = rawCode.trim();
    if (!code) return;
    if (hasMatch && code.toUpperCase() === targetCode) {
      bonusMap[code] = pts;
    } else {
      bonusMap[code] = halfPts;
    }
  });
  return bonusMap;
}

export function sanitizeBonusMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => {
    const key = String(k || '').trim().slice(0, 64);
    const num = Number(v);
    if (key && Number.isFinite(num) && num >= 0 && num <= 20) {
      out[key] = num;
    }
  });
  return out;
}

/**
 * Resizes and compresses an uploaded image file to a compact JPEG data URL
 * strictly bounded below Firestore's per-document limit.
 */
export async function compressAchievementImageFile(
  file: File,
  options?: { maxDim?: number; maxChars?: number }
): Promise<string> {
  const maxDim = options?.maxDim ?? 1080;
  const maxChars = options?.maxChars ?? ACHIEVEMENT_IMAGE_MAX_CHARS;

  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ukuran file terlalu besar (maksimal 15 MB sebelum kompresi).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
    el.src = dataUrl;
  });

  const dims = [maxDim, 900, 760, 640];
  const qualities = [0.76, 0.66, 0.56, 0.46, 0.36];

  for (const dim of dims) {
    const scale = Math.min(1, dim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= maxChars) {
        return candidate;
      }
    }
  }

  throw new Error(
    'Gambar terlalu kompleks untuk dikompresi. Gunakan foto yang lebih sederhana atau lebih terang.'
  );
}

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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Generates and downloads a crisp high-DPI JPG infographic guide for students
 * explaining how to upload championship achievements, rules, and the full 10-tier point table.
 */
export function downloadAchievementGuideJpg(params?: {
  schoolName?: string;
  activeSemester?: string;
}): void {
  const width = 1240;
  const height = 1680;
  const dpr = 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Header Banner
  const headerGrad = ctx.createLinearGradient(0, 0, width, 250);
  headerGrad.addColorStop(0, '#0f172a');
  headerGrad.addColorStop(1, '#065f46');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, 240);

  // Decorative subtle circles
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.beginPath();
  ctx.arc(width - 90, 60, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width - 210, 210, 90, 0, Math.PI * 2);
  ctx.fill();

  const schoolName = (params?.schoolName || 'SMPN 2 Ciamis').toUpperCase();
  const semesterLabel = params?.activeSemester || 'Semester Aktif';

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillText(`PORTAL PJOK • ${schoolName}`, 64, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Inter, system-ui, sans-serif';
  ctx.fillText('Panduan Penguploadan Prestasi Siswa', 64, 134);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Syarat Bukti, Aturan Penggantian, dan Rincian Poin Nilai Keterampilan (${semesterLabel})`,
    64,
    182
  );

  // Section 1: 4 Langkah Upload
  let y = 285;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('1. Alur 4 Langkah Upload Prestasi', 64, y);
  y += 28;

  const steps = [
    {
      num: '1',
      title: 'Pilih Tingkatan & Isi Data',
      desc: 'Isi nama kejuaraan, penyelenggara, tanggal lomba, cabang olahraga, dan pilih tingkat juara yang diraih.',
      color: '#0f172a',
    },
    {
      num: '2',
      title: 'Unggah 2 Foto Wajib',
      desc: 'Foto 1: Sertifikat / Medali / Piala yang jelas terbaca. Foto 2: Foto dokumentasi saat mengikuti kejuaraan.',
      color: '#047857',
    },
    {
      num: '3',
      title: 'Verifikasi Guru / Admin',
      desc: 'Guru PJOK akan memeriksa keaslian bukti & kesesuaian materi inti pada menu Prestasi Admin.',
      color: '#0369a1',
    },
    {
      num: '4',
      title: 'Poin Masuk Nilai Otomatis',
      desc: 'Setelah dikonfirmasi, poin langsung ditambahkan ke nilai keterampilan (maks. 100) di semester aktif.',
      color: '#b45309',
    },
  ];

  const cardW = (width - 128 - 28) / 2;
  const cardH = 128;
  steps.forEach((step, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = 64 + col * (cardW + 28);
    const cy = y + row * (cardH + 22);

    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, cx, cy, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = step.color;
    drawRoundedRect(ctx, cx + 20, cy + 20, 42, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(step.num, cx + 41, cy + 49);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 21px Inter, system-ui, sans-serif';
    ctx.fillText(step.title, cx + 78, cy + 46);

    ctx.fillStyle = '#475569';
    ctx.font = '400 17px Inter, system-ui, sans-serif';
    wrapCanvasText(ctx, step.desc, cx + 78, cy + 76, cardW - 98, 22);
  });

  y += cardH * 2 + 66;

  // Section 2: Aturan Penting & Syarat Foto
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('2. Aturan Penting & Syarat Foto', 64, y);
  y += 24;

  // Left card: Aturan Upload
  ctx.fillStyle = '#ecfdf5';
  drawRoundedRect(ctx, 64, y, cardW, 224, 16);
  ctx.fill();
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 21px Inter, system-ui, sans-serif';
  ctx.fillText('Aturan Pengajuan Semester', 90, y + 38);

  const rules = [
    '• Hanya 1 prestasi TERTINGGI per semester aktif.',
    '• Jika meraih juara lebih tinggi lagi di semester',
    '  yang sama, siswa BOLEH mengganti/upgrade.',
    '• Prestasi dengan poin sama atau lebih rendah',
    '  tidak dapat menimpa pengajuan aktif.',
    '• Bila ditolak admin, siswa dapat memperbaiki',
    '  dan mengunggah ulang bukti yang benar.',
  ];
  ctx.fillStyle = '#064e3b';
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  rules.forEach((line, i) => {
    ctx.fillText(line, 90, y + 72 + i * 22);
  });

  // Right card: Syarat 2 Foto
  const rx = 64 + cardW + 28;
  ctx.fillStyle = '#fffbeb';
  drawRoundedRect(ctx, rx, y, cardW, 224, 16);
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#92400e';
  ctx.font = 'bold 21px Inter, system-ui, sans-serif';
  ctx.fillText('Syarat 2 Foto Bukti (Wajib)', rx + 26, y + 38);

  const photoTips = [
    '1. Sertifikat / Medali / Piala:',
    '   - Foto lurus, terang, tidak blur & tidak terpotong.',
    '   - Nama siswa, juara, dan penyelenggara terbaca.',
    '2. Foto Saat Mengikuti Kejuaraan:',
    '   - Menampilkan siswa saat bertanding/podium.',
    '   - Bukan foto editan atau gambar dari internet.',
    '• Format JPG/PNG/WebP (otomatis dikompres sistem).',
  ];
  ctx.fillStyle = '#78350f';
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  photoTips.forEach((line, i) => {
    ctx.fillText(line, rx + 26, y + 72 + i * 22);
  });

  y += 268;

  // Section 3: Aturan Perhitungan Nilai Otomatis
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('3. Rumus Tambahan Nilai Keterampilan (Otomatis)', 64, y);
  y += 22;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 64, y, width - 128, 128, 16);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillText('• Sesuai Materi Inti (contoh: Prestasi Atletik → Materi Atletik):', 92, y + 40);
  ctx.fillStyle = '#334155';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText(
    '  Materi inti yang sesuai mendapat POIN PENUH (100%), dan materi inti lainnya mendapat SETENGAH POIN (50%).',
    92,
    y + 68
  );

  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillText('• Di Luar Kategori Materi Inti:', 92, y + 98);
  ctx.fillStyle = '#334155';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText('  Semua materi inti mendapat SETENGAH POIN (50%) dari poin kejuaraan (nilai akhir maks. 100).', 370, y + 98);

  y += 172;

  // Section 4: Tabel Poin Kejuaraan 1–10
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText('4. Tabel Rincian Poin Kejuaraan (1 – 10)', 64, y);
  y += 22;

  const tableX = 64;
  const tableW = width - 128;
  const rowH = 50;

  // Table header
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, tableX, y, tableW, 52, 12);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, system-ui, sans-serif';
  ctx.fillText('No', tableX + 26, y + 32);
  ctx.fillText('Tingkatan & Hasil Kejuaraan', tableX + 86, y + 32);
  ctx.textAlign = 'center';
  ctx.fillText('Poin Materi Sesuai', tableX + tableW - 310, y + 32);
  ctx.fillText('Materi Lain / Non-Inti', tableX + tableW - 115, y + 32);
  ctx.textAlign = 'left';
  y += 56;

  ACHIEVEMENT_TIERS.forEach((tier, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f1f5f9';
    ctx.fillRect(tableX, y, tableW, rowH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(tableX, y, tableW, rowH);

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 18px Inter, system-ui, sans-serif';
    ctx.fillText(String(tier.id), tableX + 28, y + 31);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 19px Inter, system-ui, sans-serif';
    ctx.fillText(tier.label, tableX + 86, y + 31);

    ctx.fillStyle = '#047857';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`+${tier.points} poin`, tableX + tableW - 310, y + 31);

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 19px Inter, system-ui, sans-serif';
    ctx.fillText(`+${tier.halfPoints} poin`, tableX + tableW - 115, y + 31);
    ctx.textAlign = 'left';

    y += rowH;
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px Inter, system-ui, sans-serif';
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillText(
    `Dicetak dari Portal PJOK ${params?.schoolName || 'SMPN 2 Ciamis'} • ${dateStr} • Nilai akhir maksimal tetap 100.`,
    64,
    height - 36
  );

  const link = document.createElement('a');
  const safeSem = computeSemesterSlug(params?.activeSemester || 'aktif');
  link.download = `panduan-upload-prestasi-pjok-${safeSem}.jpg`;
  link.href = canvas.toDataURL('image/jpeg', 0.92);
  link.click();
}
