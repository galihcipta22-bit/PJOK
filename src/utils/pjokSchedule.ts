import type {
  PjokScheduleDay,
  PjokScheduleEntry,
  PublicSchedulePayload,
} from '../types.ts';
import { DEFAULT_CLASSES } from './athleteAnalytics.ts';

export const PJOK_SCHEDULE_DAYS: readonly PjokScheduleDay[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const DAY_ORDER: Record<PjokScheduleDay, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

const LOCAL_PUBLIC_SCHEDULE_KEY = 'pjok_public_schedule_cache_v1';

export function normalizePjokScheduleDay(raw: unknown): PjokScheduleDay | null {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z']/g, '');
  if (!cleaned) return null;
  if (cleaned === 'senin' || cleaned === 'monday' || cleaned === 'snn') {
    return 'Senin';
  }
  if (cleaned === 'selasa' || cleaned === 'tuesday' || cleaned === 'sls') {
    return 'Selasa';
  }
  if (cleaned === 'rabu' || cleaned === 'wednesday' || cleaned === 'rbu') {
    return 'Rabu';
  }
  if (cleaned === 'kamis' || cleaned === 'thursday' || cleaned === 'kms') {
    return 'Kamis';
  }
  if (
    cleaned === 'jumat' ||
    cleaned === "jum'at" ||
    cleaned === 'friday' ||
    cleaned === 'jmt'
  ) {
    return 'Jumat';
  }
  if (cleaned === 'sabtu' || cleaned === 'saturday' || cleaned === 'sbt') {
    return 'Sabtu';
  }
  return null;
}

export function normalizeScheduleTime(raw: unknown, fallback = '07:00'): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Handle Excel serial time fraction (0..1)
    const frac = raw >= 1 ? raw % 1 : raw;
    if (frac >= 0 && frac < 1) {
      const totalMins = Math.round(frac * 24 * 60);
      const hh = Math.floor(totalMins / 60) % 24;
      const mm = totalMins % 60;
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  const str = String(raw ?? '').trim().replace(/\./g, ':');
  const match = /^(\d{1,2})\s*[:\-]\s*(\d{1,2})/.exec(str);
  if (match) {
    const hh = Math.min(23, Math.max(0, Number(match[1])));
    const mm = Math.min(59, Math.max(0, Number(match[2])));
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  if (/^\d{3,4}$/.test(str)) {
    const padded = str.padStart(4, '0');
    const hh = Math.min(23, Number(padded.slice(0, 2)));
    const mm = Math.min(59, Number(padded.slice(2, 4)));
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  return fallback;
}

export function sanitizeScheduleEntryId(raw: unknown, index = 0): string {
  const base = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  return base || `sch-${Date.now()}-${index}`;
}

export function normalizePjokScheduleEntry(
  raw: Partial<PjokScheduleEntry> | null | undefined,
  index = 0
): PjokScheduleEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const className = String(raw.className ?? '')
    .trim()
    .slice(0, 32);
  const day = normalizePjokScheduleDay(raw.day);
  if (!className || !day) return null;

  const startTime = normalizeScheduleTime(raw.startTime, '07:00');
  const endTime = normalizeScheduleTime(raw.endTime, '08:20');
  const periodLabel = String(raw.periodLabel ?? 'Jam ke-1–2')
    .trim()
    .slice(0, 48);
  const materialTopic = String(raw.materialTopic ?? '')
    .trim()
    .slice(0, 140);
  const venue = String(raw.venue ?? '')
    .trim()
    .slice(0, 80);
  const teacherName = String(raw.teacherName ?? '')
    .trim()
    .slice(0, 120);
  const notes = String(raw.notes ?? '')
    .trim()
    .slice(0, 240);

  return {
    id: sanitizeScheduleEntryId(raw.id, index),
    className,
    day,
    periodLabel: periodLabel || 'Jam ke-1–2',
    startTime,
    endTime,
    ...(materialTopic ? { materialTopic } : {}),
    ...(venue ? { venue } : {}),
    ...(teacherName ? { teacherName } : {}),
    ...(notes ? { notes } : {}),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

function classSortWeight(cls: string): [number, string] {
  const upper = cls.trim().toUpperCase();
  if (/^VII(\b|\s|-|[A-Z0-9])/.test(upper)) return [7, upper];
  if (/^VIII(\b|\s|-|[A-Z0-9])/.test(upper)) return [8, upper];
  if (/^IX(\b|\s|-|[A-Z0-9])/.test(upper)) return [9, upper];
  const m = /^(\d+)/.exec(upper);
  if (m) return [Number(m[1]), upper];
  return [99, upper];
}

export function compareClassNames(a: string, b: string): number {
  const [wa, ua] = classSortWeight(a);
  const [wb, ub] = classSortWeight(b);
  if (wa !== wb) return wa - wb;
  return ua.localeCompare(ub, 'id', { numeric: true });
}

export function sortPjokScheduleEntries(
  entries: PjokScheduleEntry[]
): PjokScheduleEntry[] {
  return [...entries].sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.day] ?? 99) - (DAY_ORDER[b.day] ?? 99);
    if (dayDiff !== 0) return dayDiff;
    const timeDiff = a.startTime.localeCompare(b.startTime);
    if (timeDiff !== 0) return timeDiff;
    return compareClassNames(a.className, b.className);
  });
}

export function normalizePjokScheduleList(
  entries?: Array<Partial<PjokScheduleEntry>> | null
): PjokScheduleEntry[] {
  if (!Array.isArray(entries)) return [];
  const seenIds = new Set<string>();
  const normalized: PjokScheduleEntry[] = [];
  entries.slice(0, 200).forEach((raw, idx) => {
    const entry = normalizePjokScheduleEntry(raw, idx);
    if (!entry) return;
    let uniqueId = entry.id;
    let suffix = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${entry.id.slice(0, 80)}-${suffix++}`;
    }
    seenIds.add(uniqueId);
    normalized.push({ ...entry, id: uniqueId });
  });
  return sortPjokScheduleEntries(normalized);
}

export function createDefaultPjokSchedules(
  teacherName = 'Galih Cipta Setia, S.Pd.',
  classes: string[] = DEFAULT_CLASSES
): PjokScheduleEntry[] {
  const uniqueClasses = Array.from(new Set(classes.filter(Boolean)));
  const targetClasses = uniqueClasses.length > 0 ? uniqueClasses : DEFAULT_CLASSES;
  const nowIso = '2026-11-20T07:00:00.000Z';

  const daySlots: Array<{
    day: PjokScheduleDay;
    periodLabel: string;
    startTime: string;
    endTime: string;
    venue: string;
    materialTopic: string;
  }> = [
    {
      day: 'Senin',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:15',
      endTime: '08:35',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Atletik & Kebugaran Jasmani (TKJ)',
    },
    {
      day: 'Senin',
      periodLabel: 'Jam ke-3–4',
      startTime: '08:35',
      endTime: '09:55',
      venue: 'Lapangan Basket / Voli',
      materialTopic: 'Permainan Bola Besar (Basket & Voli)',
    },
    {
      day: 'Selasa',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:00',
      endTime: '08:20',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Permainan Sepak Bola / Futsal',
    },
    {
      day: 'Selasa',
      periodLabel: 'Jam ke-3–4',
      startTime: '08:20',
      endTime: '09:40',
      venue: 'GOR / Aula Olahraga',
      materialTopic: 'Senam Irama & Kelenturan',
    },
    {
      day: 'Rabu',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:00',
      endTime: '08:20',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Atletik & Lari Sprint 60m',
    },
    {
      day: 'Rabu',
      periodLabel: 'Jam ke-3–4',
      startTime: '08:20',
      endTime: '09:40',
      venue: 'GOR Bulu Tangkis',
      materialTopic: 'Permainan Net (Bulu Tangkis & Voli)',
    },
    {
      day: 'Kamis',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:00',
      endTime: '08:20',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Tes Kebugaran Jasmani (TKJ) & Daya Tahan',
    },
    {
      day: 'Kamis',
      periodLabel: 'Jam ke-3–4',
      startTime: '08:20',
      endTime: '09:40',
      venue: 'Lapangan Basket / Voli',
      materialTopic: 'Permainan Bola Basket & Kelincahan',
    },
    {
      day: 'Jumat',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:30',
      endTime: '08:50',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Senam Kebugaran & Aktivitas Ritmik',
    },
    {
      day: 'Sabtu',
      periodLabel: 'Jam ke-1–2',
      startTime: '07:00',
      endTime: '08:20',
      venue: 'Lapangan Utama Sekolah',
      materialTopic: 'Praktik Terpadu & Evaluasi Keterampilan',
    },
  ];

  return sortPjokScheduleEntries(
    targetClasses.map((cls, idx) => {
      const slot = daySlots[idx % daySlots.length];
      const slug = cls.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return {
        id: `sch-${slug}-${idx + 1}`,
        className: cls,
        day: slot.day,
        periodLabel: slot.periodLabel,
        startTime: slot.startTime,
        endTime: slot.endTime,
        materialTopic: slot.materialTopic,
        venue: slot.venue,
        teacherName,
        notes: 'Gunakan seragam olahraga & sepatu olahraga lengkap.',
        updatedAt: nowIso,
      };
    })
  );
}

export function getScheduleEntryMatchKey(entry: {
  className: string;
  day: PjokScheduleDay;
  periodLabel?: string;
  startTime?: string;
}): string {
  return [
    entry.className.trim().toLowerCase(),
    entry.day.toLowerCase(),
    (entry.startTime || '').trim(),
    (entry.periodLabel || '').trim().toLowerCase(),
  ].join('::');
}

export function groupPjokSchedulesByClass(
  entries: PjokScheduleEntry[]
): Array<{ className: string; items: PjokScheduleEntry[] }> {
  const map = new Map<string, PjokScheduleEntry[]>();
  sortPjokScheduleEntries(entries).forEach((entry) => {
    const existing = map.get(entry.className);
    if (existing) {
      existing.push(entry);
    } else {
      map.set(entry.className, [entry]);
    }
  });
  return Array.from(map.entries())
    .sort(([a], [b]) => compareClassNames(a, b))
    .map(([className, items]) => ({ className, items }));
}

export function getDayBadgeStyles(day: PjokScheduleDay): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (day) {
    case 'Senin':
      return {
        bg: 'bg-emerald-50',
        text: 'text-emerald-800',
        border: 'border-emerald-200',
        dot: 'bg-emerald-600',
      };
    case 'Selasa':
      return {
        bg: 'bg-sky-50',
        text: 'text-sky-800',
        border: 'border-sky-200',
        dot: 'bg-sky-600',
      };
    case 'Rabu':
      return {
        bg: 'bg-indigo-50',
        text: 'text-indigo-800',
        border: 'border-indigo-200',
        dot: 'bg-indigo-600',
      };
    case 'Kamis':
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-200',
        dot: 'bg-amber-600',
      };
    case 'Jumat':
      return {
        bg: 'bg-teal-50',
        text: 'text-teal-800',
        border: 'border-teal-200',
        dot: 'bg-teal-600',
      };
    case 'Sabtu':
      return {
        bg: 'bg-rose-50',
        text: 'text-rose-800',
        border: 'border-rose-200',
        dot: 'bg-rose-600',
      };
  }
}

export function readLocalPublicSchedule(): PublicSchedulePayload | null {
  try {
    const raw = localStorage.getItem(LOCAL_PUBLIC_SCHEDULE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicSchedulePayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      entries: normalizePjokScheduleList(parsed.entries),
      publicEnabled:
        typeof parsed.publicEnabled === 'boolean' ? parsed.publicEnabled : true,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveLocalPublicSchedule(payload: PublicSchedulePayload): void {
  try {
    localStorage.setItem(
      LOCAL_PUBLIC_SCHEDULE_KEY,
      JSON.stringify({
        entries: normalizePjokScheduleList(payload.entries),
        publicEnabled: payload.publicEnabled !== false,
        updatedAt: payload.updatedAt ?? new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}
