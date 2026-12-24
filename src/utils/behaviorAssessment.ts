import type { AttendanceRecord, BehaviorGrade, GradeRecord } from '../types.ts';

export const BEHAVIOR_GRADES: readonly BehaviorGrade[] = [
  'A',
  'B',
  'C',
  'D',
] as const;

export const DEFAULT_BEHAVIOR_GRADE: BehaviorGrade = 'B';

export const BEHAVIOR_GRADE_POINTS: Record<BehaviorGrade, number> = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

export const BEHAVIOR_GRADE_META: Record<
  BehaviorGrade,
  {
    grade: BehaviorGrade;
    predicate: string;
    points: number;
    badgeCls: string;
    activeBtnCls: string;
    textCls: string;
    barCls: string;
  }
> = {
  A: {
    grade: 'A',
    predicate: 'Sangat Baik',
    points: 4,
    badgeCls: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    activeBtnCls: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
    textCls: 'text-emerald-700',
    barCls: 'bg-emerald-500',
  },
  B: {
    grade: 'B',
    predicate: 'Baik',
    points: 3,
    badgeCls: 'border-sky-300 bg-sky-50 text-sky-800',
    activeBtnCls: 'border-sky-600 bg-sky-600 text-white shadow-xs',
    textCls: 'text-sky-700',
    barCls: 'bg-sky-500',
  },
  C: {
    grade: 'C',
    predicate: 'Cukup',
    points: 2,
    badgeCls: 'border-amber-300 bg-amber-50 text-amber-800',
    activeBtnCls: 'border-amber-500 bg-amber-500 text-white shadow-xs',
    textCls: 'text-amber-700',
    barCls: 'bg-amber-500',
  },
  D: {
    grade: 'D',
    predicate: 'Kurang Baik',
    points: 1,
    badgeCls: 'border-red-300 bg-red-50 text-red-800',
    activeBtnCls: 'border-red-600 bg-red-600 text-white shadow-xs',
    textCls: 'text-red-700',
    barCls: 'bg-red-500',
  },
};

export function normalizeBehaviorGrade(raw: unknown): BehaviorGrade | undefined {
  const clean = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (clean === 'A' || clean === 'B' || clean === 'C' || clean === 'D') {
    return clean;
  }
  return undefined;
}

/**
 * Returns the explicit behavior grade or defaults to 'B' when missing/blank.
 */
export function resolveBehaviorGrade(raw?: unknown): BehaviorGrade {
  return normalizeBehaviorGrade(raw) ?? DEFAULT_BEHAVIOR_GRADE;
}

/**
 * Generates automatic description text matching the exact teacher specification:
 * A = Sangat Baik dalam mengikuti pembelajaran materi <materi>
 * B = Baik dalam mengikuti pembelajaran materi <materi>
 * C = Cukup dalam mengikuti pembelajaran materi <materi>
 * D = Kurang Baik dalam mengikuti pembelajaran materi <materi>
 */
export function getAutoBehaviorDescription(
  grade: unknown,
  materialTopic?: string
): string {
  const resolved = resolveBehaviorGrade(grade);
  const predicate = BEHAVIOR_GRADE_META[resolved].predicate;
  const cleanMaterial = String(materialTopic ?? '').trim() || 'PJOK';
  return `${predicate} dalam mengikuti pembelajaran materi ${cleanMaterial}`;
}

export function formatBehaviorCombinedNote(
  grade: unknown,
  materialTopic?: string,
  manualNote?: string
): string {
  const autoDesc = getAutoBehaviorDescription(grade, materialTopic);
  const cleanManual = String(manualNote ?? '').trim();
  return cleanManual ? `${autoDesc}. Catatan: ${cleanManual}` : autoDesc;
}

export function pointsToBehaviorGrade(points: number): BehaviorGrade {
  if (points >= 3.5) return 'A';
  if (points >= 2.5) return 'B';
  if (points >= 1.5) return 'C';
  return 'D';
}

export interface BehaviorAverageSummary {
  totalMeetings: number;
  averagePoints: number;
  averageGrade: BehaviorGrade;
  predicate: string;
  distribution: Record<BehaviorGrade, number>;
  defaultedCount: number;
}

/**
 * Computes accumulated average behavior grade across all attendance meetings.
 * Meetings without an explicit behaviorGrade automatically default to 'B' (3 points).
 */
export function computeBehaviorAverage(
  records: AttendanceRecord[]
): BehaviorAverageSummary {
  const distribution: Record<BehaviorGrade, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
  };

  if (!Array.isArray(records) || records.length === 0) {
    return {
      totalMeetings: 0,
      averagePoints: 3,
      averageGrade: DEFAULT_BEHAVIOR_GRADE,
      predicate: BEHAVIOR_GRADE_META[DEFAULT_BEHAVIOR_GRADE].predicate,
      distribution,
      defaultedCount: 0,
    };
  }

  let totalPoints = 0;
  let defaultedCount = 0;

  records.forEach((rec) => {
    const explicit = normalizeBehaviorGrade(rec.behaviorGrade);
    if (!explicit) defaultedCount += 1;
    const resolved = explicit ?? DEFAULT_BEHAVIOR_GRADE;
    distribution[resolved] += 1;
    totalPoints += BEHAVIOR_GRADE_POINTS[resolved];
  });

  const averagePoints = totalPoints / records.length;
  const averageGrade = pointsToBehaviorGrade(averagePoints);

  return {
    totalMeetings: records.length,
    averagePoints,
    averageGrade,
    predicate: BEHAVIOR_GRADE_META[averageGrade].predicate,
    distribution,
    defaultedCount,
  };
}

/**
 * Computes accumulated average behavior grade across grade entries (independent of attendance logs).
 * Entries without an explicit behaviorGrade default to 'B' (3 points).
 */
export function computeGradeBehaviorAverage(
  records: Pick<GradeRecord, 'behaviorGrade'>[]
): BehaviorAverageSummary {
  const distribution: Record<BehaviorGrade, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
  };

  if (!Array.isArray(records) || records.length === 0) {
    return {
      totalMeetings: 0,
      averagePoints: 3,
      averageGrade: DEFAULT_BEHAVIOR_GRADE,
      predicate: BEHAVIOR_GRADE_META[DEFAULT_BEHAVIOR_GRADE].predicate,
      distribution,
      defaultedCount: 0,
    };
  }

  let totalPoints = 0;
  let defaultedCount = 0;

  records.forEach((rec) => {
    const explicit = normalizeBehaviorGrade(rec.behaviorGrade);
    if (!explicit) defaultedCount += 1;
    const resolved = explicit ?? DEFAULT_BEHAVIOR_GRADE;
    distribution[resolved] += 1;
    totalPoints += BEHAVIOR_GRADE_POINTS[resolved];
  });

  const averagePoints = totalPoints / records.length;
  const averageGrade = pointsToBehaviorGrade(averagePoints);

  return {
    totalMeetings: records.length,
    averagePoints,
    averageGrade,
    predicate: BEHAVIOR_GRADE_META[averageGrade].predicate,
    distribution,
    defaultedCount,
  };
}

