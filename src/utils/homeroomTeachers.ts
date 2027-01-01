export interface HomeroomTeacherInfo {
  className: string;
  name: string;
  whatsapp: string;
}

export const DEFAULT_HOMEROOM_TEACHERS: readonly HomeroomTeacherInfo[] = [
  {
    className: 'VII A',
    name: 'Yesi Rosmiati, S.Pd.',
    whatsapp: '6288223549249',
  },
  {
    className: 'VII B',
    name: 'Santi Sri Rahayu P., M.Pd.',
    whatsapp: '6285793124241',
  },
  {
    className: 'VII C',
    name: 'Elis Nurhidayah, S.Pd.',
    whatsapp: '6282216304021',
  },
  {
    className: 'VII D',
    name: 'M. Zaenal M. A. R, S.Ag.',
    whatsapp: '6281214454057',
  },
  {
    className: 'VII E',
    name: 'Lilis Tugiawati, S.Pd.',
    whatsapp: '6281223200541',
  },
  {
    className: 'VII F',
    name: 'Dewi Nur Fajar S., S.Pd.',
    whatsapp: '6281220559857',
  },
  {
    className: 'VII G',
    name: 'Hj. Euis Setiani M., S.Pd.',
    whatsapp: '6285320530078',
  },
] as const;

const LEGACY_SPORT_PLACEHOLDERS = new Set([
  'sepak bola',
  'atletik',
  'bulutangkis',
  'bola basket',
  'bola voli',
  'pencak silat',
  'renang',
  'tenis meja',
  'aktifitas aquatik',
  'aktivitas aquatik',
  'senam lantai',
  'kebugaran jasmani',
]);

const LEGACY_ACTIVITY_PLACEHOLDERS = new Set([
  'tim futsal sekolah',
  'pmr & uks',
  'pramuka inti',
  'osis sekbid olahraga',
  'paskibra',
  'tim voli sekolah',
  'tim basket putra',
  'klub aquatik smpn 2',
]);

export function normalizeClassKey(className?: string): string {
  return String(className || '')
    .trim()
    .toUpperCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

const HOMEROOM_MAP = new Map<string, HomeroomTeacherInfo>(
  DEFAULT_HOMEROOM_TEACHERS.map((entry) => [
    normalizeClassKey(entry.className),
    entry,
  ])
);

const DEFAULT_NAMES_SET = new Set(
  DEFAULT_HOMEROOM_TEACHERS.map((entry) => entry.name.trim().toLowerCase())
);
const DEFAULT_WA_SET = new Set(
  DEFAULT_HOMEROOM_TEACHERS.map((entry) => entry.whatsapp.trim())
);

export function getDefaultHomeroomTeacher(
  className?: string
): HomeroomTeacherInfo | null {
  return HOMEROOM_MAP.get(normalizeClassKey(className)) ?? null;
}

export function isLegacySportPlaceholder(value?: string): boolean {
  const clean = String(value || '').trim().toLowerCase();
  return !clean || LEGACY_SPORT_PLACEHOLDERS.has(clean);
}

export function isLegacyActivityPlaceholder(value?: string): boolean {
  const clean = String(value || '').trim().toLowerCase();
  return !clean || LEGACY_ACTIVITY_PLACEHOLDERS.has(clean);
}

export function isDefaultHomeroomName(value?: string): boolean {
  const clean = String(value || '').trim().toLowerCase();
  return DEFAULT_NAMES_SET.has(clean);
}

export function isDefaultHomeroomWhatsapp(value?: string): boolean {
  const clean = String(value || '').trim();
  return DEFAULT_WA_SET.has(clean);
}

export function resolveHomeroomName(
  className?: string,
  primarySportInterest?: string
): string {
  const raw = String(primarySportInterest || '').trim();
  if (raw && !isLegacySportPlaceholder(raw)) {
    return raw;
  }
  return getDefaultHomeroomTeacher(className)?.name ?? '';
}

export function resolveHomeroomWhatsapp(
  className?: string,
  nonAcademicActivity?: string
): string {
  const raw = String(nonAcademicActivity || '').trim();
  if (raw && !isLegacyActivityPlaceholder(raw)) {
    return raw;
  }
  return getDefaultHomeroomTeacher(className)?.whatsapp ?? '';
}

export function buildHomeroomWhatsappUrl(
  className?: string,
  nonAcademicActivity?: string
): string {
  const raw = resolveHomeroomWhatsapp(className, nonAcademicActivity);
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}`;
}
