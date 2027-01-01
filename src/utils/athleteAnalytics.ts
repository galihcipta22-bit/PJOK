import type {
  AttendanceRecord,
  FutCardStats,
  GradeRecord,
  MaterialDefinition,
  StudentPortalPayload,
  StudentRecord,
  TalentRecommendation,
  TkjAssessmentRecord,
  TkjConfig,
} from '../types.ts';
import {
  buildAutoGradeDescription,
  isReplaceableAutoOrPlaceholderNote,
  resolveUnifiedPengetahuanScore,
} from './gradeDescription.ts';
import { mergeStudentLmsProgressMaps } from './lmsDefaults.ts';
import { buildFutTkjAttributes } from './tkjAssessment.ts';

export const PJOK_MATERIALS = [
  {
    code: 'ATLETIK',
    name: 'Atletik & Lari Sprint',
    description:
      'Penguasaan teknik dasar jalan cepat, lari sprint jarak pendek, start jongkok, ayunan lengan, dan sikap finis untuk meningkatkan kecepatan serta daya tahan.',
  },
  {
    code: 'BOLA_BASKET',
    name: 'Permainan Bola Basket',
    description:
      'Keterampilan variasi gerak spesifik passing (chest pass, bounce pass), dribbling, shooting, lay-up, dan kerja sama tim dalam permainan invasi bola basket.',
  },
  {
    code: 'BOLA_VOLI',
    name: 'Permainan Bola Voli',
    description:
      'Teknik dasar servis bawah/atas, passing bawah, passing atas, dan pola permainan net sederhana dengan koordinasi gerak serta sportivitas tim.',
  },
  {
    code: 'SEPAK_BOLA_FUTSAL',
    name: 'Permainan Bola Sepak/Futsal',
    description:
      'Variasi teknik menendang, menghentikan/mengontrol bola, menggiring bola (dribbling), serta taktik menyerang dan bertahan secara kolektif.',
  },
  {
    code: 'KEBUGARAN_TKJ',
    name: 'Kebugaran Jasmani (TKJ)',
    description:
      'Pengukuran dan peningkatan komponen kebugaran jasmani terkait kesehatan dan keterampilan: daya tahan, kekuatan, kecepatan, kelincahan, kelenturan, dan daya ledak.',
  },
  {
    code: 'SENAM_IRAMA',
    name: 'Senam Irama',
    description:
      'Rangkaian gerak berirama memadukan variasi langkah kaki dan ayunan lengan secara harmonis mengikuti irama musik, ketukan, dan keluwesan gerak.',
  },
  {
    code: 'BULU_TANGKIS',
    name: 'Bulu Tangkis',
    description:
      'Penguasaan pegangan raket (grip), footwork dasar, servis forehand/backhand, pukulan lob, dan dropshot dalam permainan net bulu tangkis.',
  },
  {
    code: 'AKTIFITAS_AKUATIK',
    name: 'Aktifitas Aquatik',
    description:
      'Pengenalan air, keselamatan di kolam renang, koordinasi gerak kaki, lengan, pernapasan, serta meluncur pada aktivitas renang gaya dasar.',
  },
] as const;

export const MAX_MATERIAL_DESCRIPTION_LENGTH = 400;

export function normalizeMaterialKktp(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  const rounded = Math.round(num);
  if (rounded < 0 || rounded > 100) return undefined;
  return rounded;
}

export function normalizeMaterialDescription(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_MATERIAL_DESCRIPTION_LENGTH);
}

export function getDefaultMaterialDescription(code: string): string | undefined {
  const upper = String(code ?? '').trim().toUpperCase();
  const match = PJOK_MATERIALS.find((m) => m.code === upper);
  return match?.description;
}

export function getDefaultMaterialList(): MaterialDefinition[] {
  return PJOK_MATERIALS.map((m) => ({
    code: m.code,
    name: m.name,
    description: m.description,
  }));
}

export function normalizeMaterialDefinition(
  raw: unknown
): MaterialDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const name = String(rec.name ?? '').trim();
  const code = String(rec.code ?? name)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!code || !name) return null;
  const kktp = normalizeMaterialKktp(rec.kktp);
  const description =
    normalizeMaterialDescription(rec.description) ??
    getDefaultMaterialDescription(code);
  return {
    code,
    name,
    ...(kktp !== undefined ? { kktp } : {}),
    ...(description ? { description } : {}),
  };
}

export function normalizeMaterialList(rawList: unknown): MaterialDefinition[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return getDefaultMaterialList();
  }
  const normalized: MaterialDefinition[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    const mat = normalizeMaterialDefinition(item);
    if (!mat || seen.has(mat.code)) continue;
    seen.add(mat.code);
    normalized.push(mat);
  }
  return normalized.length > 0 ? normalized : getDefaultMaterialList();
}

export function resolveMaterialKktp(
  material: Pick<MaterialDefinition, 'kktp'> | null | undefined,
  fallbackKkm: number
): number {
  const kktp = normalizeMaterialKktp(material?.kktp);
  if (kktp !== undefined) return kktp;
  const fallback = Number(fallbackKkm);
  return Number.isFinite(fallback) && fallback >= 0 && fallback <= 100
    ? Math.round(fallback)
    : 78;
}

export type GradeLevelKey = '7' | '8' | '9';

export const DEFAULT_CLASS_KKM: Record<GradeLevelKey, number> = {
  '7': 78,
  '8': 75,
  '9': 75,
};

export function extractGradeLevel(className?: string): GradeLevelKey | null {
  const trimmed = (className ?? '').trim().toUpperCase();
  if (!trimmed || trimmed === 'SEMUA KELAS') return null;
  if (/^VIII(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '8';
  if (/^VII(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '7';
  if (/^IX(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '9';
  if (/^7(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '7';
  if (/^8(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '8';
  if (/^9(\b|\s|-|[A-Z0-9])/.test(trimmed)) return '9';
  return null;
}

export function normalizeClassKkmMap(
  raw?: Record<string, number>
): Record<GradeLevelKey, number> {
  const out: Record<GradeLevelKey, number> = { ...DEFAULT_CLASS_KKM };
  (['7', '8', '9'] as const).forEach((lvl) => {
    const val = Number(raw?.[lvl]);
    if (Number.isFinite(val) && val >= 0 && val <= 100) {
      out[lvl] = Math.round(val);
    }
  });
  return out;
}

export function resolveEffectiveKkm(params: {
  className?: string;
  semester?: string;
  semesterKkm?: Record<string, number>;
  classKkm?: Record<string, number>;
  fallbackKkm?: number;
}): number {
  const { className, semester, semesterKkm, classKkm, fallbackKkm = 78 } = params;
  const level = extractGradeLevel(className);
  if (level) {
    const classVal = Number(classKkm?.[level]);
    if (Number.isFinite(classVal) && classVal >= 0 && classVal <= 100) {
      return Math.round(classVal);
    }
    if (level === '7') {
      return DEFAULT_CLASS_KKM['7'];
    }
  }
  if (semester) {
    const semVal = Number(semesterKkm?.[semester]);
    if (Number.isFinite(semVal) && semVal >= 0 && semVal <= 100) {
      return Math.round(semVal);
    }
  }
  if (level) {
    return DEFAULT_CLASS_KKM[level];
  }
  return fallbackKkm;
}

export function formatKkmSummaryLabel(params: {
  classFilter?: string;
  semester?: string;
  semesterKkm?: Record<string, number>;
  classKkm?: Record<string, number>;
}): string {
  const { classFilter, semester, semesterKkm, classKkm } = params;
  const level = extractGradeLevel(classFilter);
  if (level) {
    const kkm = resolveEffectiveKkm({
      className: classFilter,
      semester,
      semesterKkm,
      classKkm,
    });
    return `KKM Kelas ${level}: ${kkm}`;
  }
  const normalized = normalizeClassKkmMap(classKkm);
  const semKkm =
    semester && typeof semesterKkm?.[semester] === 'number'
      ? Math.round(semesterKkm[semester])
      : 78;
  return `KKM Kelas 7: ${normalized['7']} · Semester: ${semKkm}`;
}

const LEGACY_MATERIAL_REMAP: Record<string, { code: string; name: string }> = {
  KEBUGARAN: { code: 'KEBUGARAN_TKJ', name: 'Kebugaran Jasmani (TKJ)' },
  SENAM: { code: 'SENAM_IRAMA', name: 'Senam Irama' },
  BOLA_KECIL: { code: 'BULU_TANGKIS', name: 'Bulu Tangkis' },
  BOLA_BESAR: { code: 'BOLA_BASKET', name: 'Permainan Bola Basket' },
};

const PREVIOUS_7_DEFAULT_CODES = [
  'ATLETIK',
  'BOLA_BASKET',
  'BOLA_VOLI',
  'SEPAK_BOLA_FUTSAL',
  'KEBUGARAN_TKJ',
  'SENAM_IRAMA',
  'BULU_TANGKIS',
] as const;

export function hasLegacyDefaultMaterials(
  materials?: Array<{ code: string; name: string }>
): boolean {
  if (!Array.isArray(materials) || materials.length === 0) return true;
  const codes = new Set(materials.map((m) => m.code));
  return (
    codes.has('BOLA_BESAR') &&
    codes.has('BOLA_KECIL') &&
    codes.has('KESEHATAN_P3K')
  );
}

export function isPrevious7DefaultMaterials(
  materials?: Array<{ code: string; name: string }>
): boolean {
  if (!Array.isArray(materials) || materials.length !== 7) return false;
  const codes = new Set(materials.map((m) => m.code));
  return (
    !codes.has('AKTIFITAS_AKUATIK') &&
    PREVIOUS_7_DEFAULT_CODES.every((code) => codes.has(code))
  );
}

export function isOutdatedDefaultMaterials(
  materials?: Array<{ code: string; name: string }>
): boolean {
  return (
    hasLegacyDefaultMaterials(materials) ||
    isPrevious7DefaultMaterials(materials)
  );
}

export function isLegacy18SeedStudents(
  students?: Array<{ id?: string; nis?: string }>
): boolean {
  if (!Array.isArray(students) || students.length !== 18) return false;
  return (
    students[0]?.nis === '242507001' &&
    students.every((s, idx) => s.id === `stu-${idx + 1}`)
  );
}

export const DEFAULT_SEED_SCORE = 75;

const OLD_SEED_GRADE_TIMESTAMPS = new Set([
  '2026-11-10T08:30:00.000Z',
  '2026-11-11T08:30:00.000Z',
  '2026-11-12T08:30:00.000Z',
]);

export function isOldDeterministicSeedGrades(
  grades?: Array<{
    id?: string;
    updatedAt?: string;
    praktikScore?: number | null;
    pengetahuanScore?: number | null;
  }>
): boolean {
  if (!Array.isArray(grades) || grades.length === 0) return false;
  const allUntouchedSeed = grades.every(
    (g) =>
      typeof g.id === 'string' &&
      g.id.startsWith('grd-stu-') &&
      typeof g.updatedAt === 'string' &&
      OLD_SEED_GRADE_TIMESTAMPS.has(g.updatedAt)
  );
  if (!allUntouchedSeed) return false;
  return grades.some(
    (g) => g.praktikScore !== DEFAULT_SEED_SCORE || g.pengetahuanScore !== DEFAULT_SEED_SCORE
  );
}

export function resolveMaterialCodeAlias(rawCode: string): string {
  const upper = rawCode.trim().toUpperCase();
  if (
    upper === 'AKTIFITAS_AQUATIK' ||
    upper === 'AKTIVITAS_AKUATIK' ||
    upper === 'AKTIVITAS_AQUATIK' ||
    upper === 'AKUATIK' ||
    upper === 'AQUATIK' ||
    upper === 'RENANG'
  ) {
    return 'AKTIFITAS_AKUATIK';
  }
  return LEGACY_MATERIAL_REMAP[upper]?.code ?? upper;
}

export function isSyntheticBackfillGrade(g: {
  id?: string;
  materialCode?: string;
  praktikScore?: number | null;
  pengetahuanScore?: number | null;
  updatedAt?: string;
}): boolean {
  return (
    typeof g.id === 'string' &&
    g.id.startsWith('grd-stu-') &&
    (g.materialCode === 'AKTIFITAS_AKUATIK' ||
      g.materialCode === 'AKTIFITAS_AQUATIK') &&
    g.praktikScore === DEFAULT_SEED_SCORE &&
    g.pengetahuanScore === DEFAULT_SEED_SCORE &&
    g.updatedAt === '2026-11-19T08:30:00.000Z'
  );
}

export function stripSyntheticBackfillGrades(grades: GradeRecord[]): {
  grades: GradeRecord[];
  removedCount: number;
} {
  const filtered = grades.filter((g) => !isSyntheticBackfillGrade(g));
  return {
    grades: filtered,
    removedCount: grades.length - filtered.length,
  };
}

export function backfillMissingDefaultGrades(params: {
  students: Array<{ id: string }>;
  semesters: string[];
  materials: Array<{ code: string; name: string }>;
  grades: GradeRecord[];
  defaultScore?: number;
}): { grades: GradeRecord[]; addedCount: number } {
  // Never synthesize fake 75/75 grades onto real inputted student data.
  return { grades: params.grades, addedCount: 0 };
}

export function reconcileAllGradesConsistency(params: {
  students: Array<{ id: string }>;
  materials: Array<{ code: string; name: string }>;
  grades: GradeRecord[];
}): {
  grades: GradeRecord[];
  changed: boolean;
  removedCount: number;
  updatedCount: number;
} {
  const { students, materials, grades } = params;
  const studentIdSet = new Set(students.map((s) => s.id));
  const matByCode = new Map(
    materials.map((m) => [m.code.trim().toUpperCase(), m])
  );
  const akuatikTarget = materials.find(
    (m) =>
      m.code === 'AKTIFITAS_AKUATIK' ||
      m.code === 'AKTIFITAS_AQUATIK' ||
      /aquatik|akuatik|renang/i.test(`${m.code} ${m.name}`)
  );

  let removedCount = 0;
  let updatedCount = 0;

  const dedupedMap = new Map<string, GradeRecord>();

  for (const raw of grades) {
    if (isSyntheticBackfillGrade(raw)) {
      removedCount += 1;
      continue;
    }
    if (studentIdSet.size > 0 && !studentIdSet.has(raw.studentId)) {
      removedCount += 1;
      continue;
    }

    const rawCode = String(raw.materialCode || '').trim();
    const rawUpper = rawCode.toUpperCase();
    let matchedMat = matByCode.get(rawUpper);
    if (!matchedMat) {
      const aliasUpper = resolveMaterialCodeAlias(rawUpper);
      matchedMat = matByCode.get(aliasUpper);
      if (
        !matchedMat &&
        akuatikTarget &&
        /aquatik|akuatik|renang/i.test(`${rawCode} ${raw.materialName || ''}`)
      ) {
        matchedMat = akuatikTarget;
      }
    }

    const finalCode = matchedMat ? matchedMat.code : rawCode;
    const finalName = matchedMat
      ? matchedMat.name
      : String(raw.materialName || rawCode).trim();
    const finalSemester = String(raw.semester || '').trim();

    const pScore =
      typeof raw.praktikScore === 'number' && Number.isFinite(raw.praktikScore)
        ? Math.max(0, Math.min(100, Math.round(raw.praktikScore)))
        : null;
    const kScore =
      typeof raw.pengetahuanScore === 'number' &&
      Number.isFinite(raw.pengetahuanScore)
        ? Math.max(0, Math.min(100, Math.round(raw.pengetahuanScore)))
        : null;

    if (
      finalCode !== raw.materialCode ||
      finalName !== raw.materialName ||
      finalSemester !== raw.semester ||
      pScore !== raw.praktikScore ||
      kScore !== raw.pengetahuanScore
    ) {
      updatedCount += 1;
    }

    const normalized: GradeRecord = {
      ...raw,
      semester: finalSemester,
      materialCode: finalCode,
      materialName: finalName,
      praktikScore: pScore,
      pengetahuanScore: kScore,
    };

    const key = `${normalized.studentId}::${normalized.semester}::${normalized.materialCode}`;
    const prev = dedupedMap.get(key);
    if (!prev) {
      dedupedMap.set(key, normalized);
    } else {
      removedCount += 1;
      const prevTs = prev.updatedAt ? Date.parse(prev.updatedAt) || 0 : 0;
      const nextTs = normalized.updatedAt
        ? Date.parse(normalized.updatedAt) || 0
        : 0;
      if (nextTs >= prevTs) {
        dedupedMap.set(key, normalized);
      }
    }
  }

  const dedupedList = Array.from(dedupedMap.values());
  const byStudentSem = new Map<string, GradeRecord[]>();
  for (const g of dedupedList) {
    const k = `${g.studentId}::${g.semester}`;
    const list = byStudentSem.get(k);
    if (list) list.push(g);
    else byStudentSem.set(k, [g]);
  }

  const reconciled: GradeRecord[] = [];
  for (const group of byStudentSem.values()) {
    const unifiedK = resolveUnifiedPengetahuanScore(group);
    for (const g of group) {
      let nextK = g.pengetahuanScore;
      let rowModified = false;
      if (unifiedK !== null && nextK !== unifiedK) {
        nextK = unifiedK;
        rowModified = true;
      }
      const autoDesc = buildAutoGradeDescription(
        g.praktikScore,
        nextK,
        g.materialName
      );
      let nextNote = g.teacherNote;
      if (autoDesc && isReplaceableAutoOrPlaceholderNote(g.teacherNote)) {
        if (g.teacherNote !== autoDesc) {
          nextNote = autoDesc;
          rowModified = true;
        }
      } else if (!nextNote) {
        nextNote =
          autoDesc ||
          'Silakan minta nilai dengan praktik atau tugas kepada guru PJOK.';
        if (nextNote !== g.teacherNote) {
          rowModified = true;
        }
      }

      if (rowModified) {
        updatedCount += 1;
        reconciled.push({
          ...g,
          pengetahuanScore: nextK,
          teacherNote: nextNote,
        });
      } else {
        reconciled.push(g);
      }
    }
  }

  return {
    grades: reconciled,
    changed: removedCount > 0 || updatedCount > 0,
    removedCount,
    updatedCount,
  };
}

export function stripSeedDefaultAttendance(
  attendance: AttendanceRecord[]
): { attendance: AttendanceRecord[]; removedCount: number } {
  const filtered = attendance.filter(
    (a) => typeof a.id !== 'string' || !/^att-stu-\d+-\d+$/.test(a.id)
  );
  return {
    attendance: filtered,
    removedCount: attendance.length - filtered.length,
  };
}

export function migrateLegacyGrades(grades: GradeRecord[]): GradeRecord[] {
  const out: GradeRecord[] = [];
  const seenKey = new Set<string>();
  for (const g of grades) {
    if (g.materialCode === 'KESEHATAN_P3K') {
      continue;
    }
    const mapped = LEGACY_MATERIAL_REMAP[g.materialCode];
    const nextCode = mapped ? mapped.code : g.materialCode;
    const nextName = mapped
      ? mapped.name
      : nextCode === 'ATLETIK'
        ? 'Atletik & Lari Sprint'
        : g.materialName;
    const dedupKey = `${g.studentId}::${g.semester}::${nextCode}`;
    if (seenKey.has(dedupKey)) continue;
    seenKey.add(dedupKey);
    out.push({
      ...g,
      materialCode: nextCode,
      materialName: nextName,
    });
  }
  return out;
}

export const DEFAULT_SEMESTERS = [
  'Ganjil 2025/2026',
  'Genap 2025/2026',
  'Ganjil 2026/2027',
];

export const DEFAULT_CLASSES = [
  'VII A',
  'VII B',
  'VII C',
  'VIII A',
  'VIII B',
  'VIII C',
  'IX A',
  'IX B',
  'IX C',
];

function classSortKey(cls: string): [number, string] {
  const trimmed = cls.trim().toUpperCase();
  if (/^IX(\b|\s|-|[A-Z0-9])/.test(trimmed)) return [9, trimmed];
  if (/^VIII(\b|\s|-|[A-Z0-9])/.test(trimmed)) return [8, trimmed];
  if (/^VII(\b|\s|-|[A-Z0-9])/.test(trimmed)) return [7, trimmed];
  const numMatch = /^(\d+)/.exec(trimmed);
  if (numMatch) return [Number(numMatch[1]), trimmed];
  return [99, trimmed];
}

export function extractActiveClasses(
  students: Array<{ className?: string }>
): string[] {
  const set = new Set<string>();
  students.forEach((s) => {
    const cls = s.className?.trim();
    if (cls) set.add(cls);
  });
  return Array.from(set).sort((a, b) => {
    const [numA, textA] = classSortKey(a);
    const [numB, textB] = classSortKey(b);
    if (numA !== numB) return numA - numB;
    return textA.localeCompare(textB, 'id', { numeric: true });
  });
}

function clampScore(value: number): number {
  return Math.max(40, Math.min(99, Math.round(value)));
}

export function computeAttendanceRate(attendance: AttendanceRecord[]): number {
  if (attendance.length === 0) return 0;
  const totalPoints = attendance.reduce((acc, rec) => {
    if (rec.status === 'Hadir') return acc + 100;
    if (rec.status === 'Terlambat') return acc + 85;
    if (rec.status === 'Izin' || rec.status === 'Sakit') return acc + 78;
    return acc + 0; // Alpa
  }, 0);
  return Math.round(totalPoints / attendance.length);
}

function buildMaterialAbbreviation(
  code: string,
  name: string,
  usedAbbrs: Set<string>
): string {
  const canonical = resolveMaterialCodeAlias(code);
  const presetMap: Record<string, string> = {
    ATLETIK: 'ATL',
    BOLA_BASKET: 'PBB',
    BOLA_VOLI: 'PBV',
    SEPAK_BOLA_FUTSAL: 'PBS',
    KEBUGARAN_TKJ: 'TKJ',
    SENAM_IRAMA: 'SNI',
    BULU_TANGKIS: 'BLT',
    AKTIFITAS_AKUATIK: 'RNG',
  };
  if (presetMap[canonical] && !usedAbbrs.has(presetMap[canonical])) {
    usedAbbrs.add(presetMap[canonical]);
    return presetMap[canonical];
  }

  const words = `${name} ${code}`
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  let base =
    words.length >= 3
      ? `${words[0][0]}${words[1][0]}${words[2][0]}`
      : (words.join('').replace(/[AEIOU]/g, '').slice(0, 3) ||
        words.join('').slice(0, 3) ||
        'MAT');
  base = base.padEnd(3, 'X').slice(0, 3);
  if (!usedAbbrs.has(base)) {
    usedAbbrs.add(base);
    return base;
  }
  for (let i = 2; i <= 9; i++) {
    const candidate = `${base.slice(0, 2)}${i}`;
    if (!usedAbbrs.has(candidate)) {
      usedAbbrs.add(candidate);
      return candidate;
    }
  }
  return base;
}

export function resolveActiveMaterialsForSemester<
  T extends { code: string; name: string },
>(
  allMaterials: readonly T[],
  semesterMaterials: Record<string, string[]> | undefined | null,
  targetSemester?: string | null
): T[] {
  const catalog = Array.isArray(allMaterials) ? [...allMaterials] : [];
  if (catalog.length === 0) return [];
  const semKey = (targetSemester ?? '').trim();
  if (!semKey || !semesterMaterials || typeof semesterMaterials !== 'object') {
    return catalog;
  }
  const configured = semesterMaterials[semKey];
  if (!Array.isArray(configured) || configured.length === 0) {
    return catalog;
  }
  const activeSet = new Set(
    configured.map((code) => resolveMaterialCodeAlias(String(code ?? '')))
  );
  const filtered = catalog.filter(
    (m) =>
      configured.includes(m.code) ||
      activeSet.has(resolveMaterialCodeAlias(m.code))
  );
  return filtered.length > 0 ? filtered : catalog;
}

export function normalizeSemesterMaterialsMap(
  rawMap: unknown,
  allMaterials: ReadonlyArray<{ code: string; name?: string }>,
  allowedSemesters?: string[]
): Record<string, string[]> {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return {};
  }
  const catalogCodes = allMaterials
    .map((m) => String(m.code ?? '').trim().toUpperCase())
    .filter(Boolean);
  if (catalogCodes.length === 0) return {};

  const canonicalToCatalogCode = new Map<string, string>();
  catalogCodes.forEach((code) => {
    const canonical = resolveMaterialCodeAlias(code);
    if (!canonicalToCatalogCode.has(canonical)) {
      canonicalToCatalogCode.set(canonical, code);
    }
  });

  const allowedSemSet =
    Array.isArray(allowedSemesters) && allowedSemesters.length > 0
      ? new Set(
          allowedSemesters.map((s) => String(s ?? '').trim()).filter(Boolean)
        )
      : null;

  const out: Record<string, string[]> = {};
  Object.entries(rawMap as Record<string, unknown>).forEach(
    ([rawSem, rawCodes]) => {
      const sem = String(rawSem ?? '').trim();
      if (!sem) return;
      if (allowedSemSet && !allowedSemSet.has(sem)) return;
      if (!Array.isArray(rawCodes)) return;

      const picked = new Set<string>();
      rawCodes.slice(0, 50).forEach((rawCode) => {
        const upper = String(rawCode ?? '').trim().toUpperCase();
        if (!upper) return;
        if (catalogCodes.includes(upper)) {
          picked.add(upper);
          return;
        }
        const mapped = canonicalToCatalogCode.get(
          resolveMaterialCodeAlias(upper)
        );
        if (mapped) {
          picked.add(mapped);
        }
      });

      const ordered = catalogCodes.filter((code) => picked.has(code));
      if (ordered.length > 0) {
        out[sem] = ordered;
      }
    }
  );
  return out;
}

export function computeFutStats(
  student: StudentRecord,
  grades: GradeRecord[],
  attendance: AttendanceRecord[],
  targetSemester?: string,
  materials?: Array<{ code: string; name: string }>,
  tkjRecordsOrRecord?: TkjAssessmentRecord[] | TkjAssessmentRecord | null,
  tkjConfig?: Partial<TkjConfig> | null
): FutCardStats {
  const hasExplicitMaterials = Boolean(materials && materials.length > 0);
  const baseMaterialList: Array<{ code: string; name: string }> =
    hasExplicitMaterials
      ? materials!.map((m) => ({ code: m.code, name: m.name }))
      : PJOK_MATERIALS.map((m) => ({ code: m.code, name: m.name }));

  const namePatternsByCanonical: Record<string, RegExp> = {
    ATLETIK: /atletik|sprint/i,
    BOLA_BASKET: /basket/i,
    BOLA_VOLI: /voli/i,
    SEPAK_BOLA_FUTSAL: /sepak|futsal/i,
    KEBUGARAN_TKJ: /kebugaran|tkj/i,
    SENAM_IRAMA: /senam/i,
    BULU_TANGKIS: /bulu\s*tangkis|badminton/i,
    AKTIFITAS_AKUATIK: /aquatik|akuatik|renang/i,
  };

  const allowedUpperCodes = new Set(
    baseMaterialList.map((m) => m.code.trim().toUpperCase())
  );
  const allowedCanonicalCodes = new Set(
    baseMaterialList.map((m) => resolveMaterialCodeAlias(m.code))
  );

  const isGradeInMaterialScope = (g: GradeRecord): boolean => {
    if (!hasExplicitMaterials) return true;
    const upper = g.materialCode.trim().toUpperCase();
    const canonical = resolveMaterialCodeAlias(upper);
    if (allowedUpperCodes.has(upper) || allowedCanonicalCodes.has(canonical)) {
      return true;
    }
    const text = `${g.materialCode} ${g.materialName}`;
    for (const c of allowedCanonicalCodes) {
      const pattern = namePatternsByCanonical[c];
      if (pattern && pattern.test(text)) {
        return true;
      }
    }
    return false;
  };

  const scopedGrades = targetSemester
    ? grades.filter((g) => g.semester === targetSemester)
    : grades;
  const effectiveGrades = (targetSemester ? scopedGrades : grades).filter(
    isGradeInMaterialScope
  );

  const praktikScores = effectiveGrades
    .map((g) => g.praktikScore)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  const pengetahuanScores = effectiveGrades
    .map((g) => g.pengetahuanScore)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

  const hasPraktik = praktikScores.length > 0;
  const hasPengetahuan = pengetahuanScores.length > 0;

  const avgPraktik = hasPraktik
    ? Math.round(
        praktikScores.reduce((sum, v) => sum + v, 0) / praktikScores.length
      )
    : 0;

  const avgPengetahuan = hasPengetahuan
    ? Math.round(
        pengetahuanScores.reduce((sum, v) => sum + v, 0) /
          pengetahuanScores.length
      )
    : 0;

  const avgTotal =
    hasPraktik && hasPengetahuan
      ? Math.round((avgPraktik + avgPengetahuan) / 2)
      : hasPraktik
        ? avgPraktik
        : hasPengetahuan
          ? avgPengetahuan
          : 0;
  const attendanceRate = computeAttendanceRate(attendance);

  const findMaterial = (...codes: string[]) => {
    const normalizedTargets = new Set(
      codes.map((c) => resolveMaterialCodeAlias(c))
    );
    for (const code of codes) {
      const upper = code.trim().toUpperCase();
      const found = effectiveGrades.find(
        (g) =>
          g.materialCode.trim().toUpperCase() === upper &&
          typeof g.praktikScore === 'number'
      );
      if (found) return found;
    }
    return effectiveGrades.find(
      (g) =>
        normalizedTargets.has(resolveMaterialCodeAlias(g.materialCode)) &&
        typeof g.praktikScore === 'number'
    );
  };

  const averageScores = (
    scores: Array<number | null | undefined>,
    fallback: number
  ) => {
    const valid = scores.filter((v): v is number => typeof v === 'number');
    return valid.length > 0
      ? valid.reduce((sum, v) => sum + v, 0) / valid.length
      : fallback;
  };

  const atletik = findMaterial('ATLETIK')?.praktikScore ?? avgPraktik;
  const kebugaran =
    findMaterial('KEBUGARAN_TKJ', 'KEBUGARAN')?.praktikScore ?? avgPraktik;
  const bolaBasket = findMaterial('BOLA_BASKET', 'BOLA_BESAR')?.praktikScore;
  const bolaVoli = findMaterial('BOLA_VOLI')?.praktikScore;
  const sepakBola = findMaterial('SEPAK_BOLA_FUTSAL')?.praktikScore;
  const bolaBesar = averageScores(
    [bolaBasket, bolaVoli, sepakBola],
    avgPraktik
  );
  const buluTangkis =
    findMaterial('BULU_TANGKIS', 'BOLA_KECIL')?.praktikScore ?? avgPraktik;
  const senam =
    findMaterial('SENAM_IRAMA', 'SENAM')?.praktikScore ?? avgPraktik;
  const akuatik =
    findMaterial(
      'AKTIFITAS_AQUATIK',
      'AKTIFITAS_AKUATIK',
      'AKUATIK',
      'AQUATIK',
      'RENANG'
    )?.praktikScore ?? avgPraktik;

  const alpaCount = attendance.filter((a) => a.status === 'Alpa').length;

  const kec = clampScore(atletik * 0.65 + kebugaran * 0.35);
  const ket = clampScore(
    kebugaran * 0.45 + akuatik * 0.15 + attendanceRate * 0.4
  );
  const tek = clampScore(
    (bolaBesar + buluTangkis + senam + atletik + akuatik) / 5
  );
  const tak = clampScore(avgPengetahuan);
  const dis = clampScore(attendanceRate - alpaCount * 4);
  const spo = clampScore(
    ((bolaBesar + buluTangkis) / 2) * 0.5 + attendanceRate * 0.5 - alpaCount * 3
  );

  const ovr = clampScore(
    tek * 0.25 +
      tak * 0.2 +
      kec * 0.15 +
      ket * 0.15 +
      dis * 0.15 +
      spo * 0.1
  );

  const tier: FutCardStats['tier'] =
    ovr >= 88 ? 'GOLD' : ovr >= 80 ? 'SILVER' : 'BRONZE';
  const tierLabel =
    tier === 'GOLD'
      ? 'Emas Juara'
      : tier === 'SILVER'
        ? 'Perak Unggul'
        : 'Perunggu Binaan';

  const sportMap: Record<string, { code: string; label: string }> = {
    'Sepak Bola': { code: 'ST', label: 'Sepak Bola & Futsal' },
    Atletik: { code: 'SPR', label: 'Atletik & Sprint' },
    Bulutangkis: { code: 'BDM', label: 'Bulutangkis' },
    'Bola Basket': { code: 'PG', label: 'Bola Basket' },
    'Bola Voli': { code: 'SPK', label: 'Bola Voli' },
    'Pencak Silat': { code: 'SLT', label: 'Pencak Silat' },
    Renang: { code: 'AQ', label: 'Aktifitas Aquatik' },
    'Aktifitas Aquatik': { code: 'AQ', label: 'Aktifitas Aquatik' },
  };

  const mappedPos = sportMap[student.primarySportInterest] ?? {
    code: 'PJOK',
    label: 'Multisport',
  };

  const seenCanonicalCodes = new Set<string>(
    baseMaterialList.map((m) => resolveMaterialCodeAlias(m.code))
  );
  const combinedMaterialList = [...baseMaterialList];
  if (!hasExplicitMaterials) {
    effectiveGrades.forEach((g) => {
      const canonical = resolveMaterialCodeAlias(g.materialCode);
      if (!seenCanonicalCodes.has(canonical)) {
        seenCanonicalCodes.add(canonical);
        combinedMaterialList.push({
          code: g.materialCode,
          name: g.materialName || g.materialCode,
        });
      }
    });
  }

  const findMatchedGradeForMaterial = (mat: {
    code: string;
    name: string;
  }): GradeRecord | undefined => {
    const upperCode = mat.code.trim().toUpperCase();
    const canonical = resolveMaterialCodeAlias(upperCode);
    const exactMatch = effectiveGrades.find(
      (g) => g.materialCode.trim().toUpperCase() === upperCode
    );
    if (exactMatch) return exactMatch;

    const aliasMatch = effectiveGrades.find(
      (g) => resolveMaterialCodeAlias(g.materialCode) === canonical
    );
    if (aliasMatch) return aliasMatch;

    const pattern = namePatternsByCanonical[canonical];
    if (pattern) {
      return effectiveGrades.find((g) =>
        pattern.test(`${g.materialCode} ${g.materialName}`)
      );
    }
    return undefined;
  };

  const usedAbbrs = new Set<string>();
  const materialScores = combinedMaterialList.map((mat) => {
    const matched = findMatchedGradeForMaterial(mat);
    const pScore =
      matched &&
      typeof matched.praktikScore === 'number' &&
      !Number.isNaN(matched.praktikScore)
        ? Math.round(matched.praktikScore)
        : null;
    const kScore =
      matched &&
      typeof matched.pengetahuanScore === 'number' &&
      !Number.isNaN(matched.pengetahuanScore)
        ? Math.round(matched.pengetahuanScore)
        : null;
    const avgScore =
      pScore !== null && kScore !== null
        ? Math.round((pScore + kScore) / 2)
        : (pScore ?? kScore);
    const score = pScore !== null ? pScore : kScore;
    const scoreSource: 'praktik' | 'pengetahuan' | null =
      pScore !== null ? 'praktik' : kScore !== null ? 'pengetahuan' : null;

    return {
      code: mat.code,
      abbr: buildMaterialAbbreviation(mat.code, mat.name, usedAbbrs),
      name: mat.name,
      score,
      praktikScore: pScore,
      pengetahuanScore: kScore,
      avgScore,
      scoreSource,
    };
  });

  const scoredPracticeMaterials = effectiveGrades
    .filter(
      (g): g is typeof g & { praktikScore: number } =>
        typeof g.praktikScore === 'number' && !Number.isNaN(g.praktikScore)
    )
    .sort((a, b) => b.praktikScore - a.praktikScore);

  const scoredPengetahuanMaterials = effectiveGrades
    .filter(
      (g): g is typeof g & { pengetahuanScore: number } =>
        typeof g.pengetahuanScore === 'number' &&
        !Number.isNaN(g.pengetahuanScore)
    )
    .sort((a, b) => b.pengetahuanScore - a.pengetahuanScore);

  const topPractice = scoredPracticeMaterials[0] ?? null;
  const topPengetahuan = scoredPengetahuanMaterials[0] ?? null;
  const bestMaterialName =
    topPractice?.materialName ?? topPengetahuan?.materialName;
  const bestMaterialScore =
    topPractice?.praktikScore ?? topPengetahuan?.pengetahuanScore ?? null;

  const resolvedTkjRecord: TkjAssessmentRecord | null = Array.isArray(
    tkjRecordsOrRecord
  )
    ? (targetSemester
        ? tkjRecordsOrRecord.find(
            (r) =>
              r.studentId === student.id && r.semester === targetSemester
          )
        : undefined) ??
      tkjRecordsOrRecord.find((r) => r.studentId === student.id) ??
      null
    : tkjRecordsOrRecord && tkjRecordsOrRecord.studentId === student.id
      ? tkjRecordsOrRecord
      : null;

  const tkjComputed = buildFutTkjAttributes(
    resolvedTkjRecord,
    student.gender,
    tkjConfig
  );

  return {
    ovr,
    tier,
    tierLabel,
    positionCode: mappedPos.code,
    positionLabel: mappedPos.label,
    kec,
    ket,
    tek,
    tak,
    dis,
    spo,
    edc: tkjComputed.edc,
    stg: tkjComputed.stg,
    spd: tkjComputed.spd,
    agt: tkjComputed.agt,
    flx: tkjComputed.flx,
    exp: tkjComputed.exp,
    tkjAttributes: tkjComputed.tkjAttributes,
    tkjOverallScore: tkjComputed.tkjOverallScore,
    tkjPredicate: tkjComputed.tkjPredicate,
    attendanceRate,
    avgPraktik,
    avgPengetahuan,
    avgTotal,
    bestMaterialName,
    bestMaterialScore,
    materialScores,
  };
}

export function analyzeTalent(
  student: StudentRecord,
  grades: GradeRecord[],
  attendance: AttendanceRecord[],
  futStats: FutCardStats
): TalentRecommendation {
  const sportScore = Math.round(
    futStats.tek * 0.4 + futStats.kec * 0.3 + futStats.ket * 0.3
  );
  const academicScore = Math.round(
    futStats.tak * 0.75 + futStats.dis * 0.25
  );
  const nonAcademicScore = Math.round(
    futStats.dis * 0.55 + futStats.spo * 0.45
  );

  // Deduplicate grades by canonical material code so legacy aliases never double-count
  const byMaterial = new Map<
    string,
    {
      code: string;
      name: string;
      praktikScore: number | null;
      pengetahuanScore: number | null;
      updatedAtTs: number;
    }
  >();

  for (const g of grades) {
    const canonical = resolveMaterialCodeAlias(g.materialCode || g.materialName || '');
    if (!canonical) continue;
    const p =
      typeof g.praktikScore === 'number' && !Number.isNaN(g.praktikScore)
        ? Math.round(g.praktikScore)
        : null;
    const k =
      typeof g.pengetahuanScore === 'number' && !Number.isNaN(g.pengetahuanScore)
        ? Math.round(g.pengetahuanScore)
        : null;
    const ts = g.updatedAt ? Date.parse(g.updatedAt) || 0 : 0;
    const existing = byMaterial.get(canonical);
    if (!existing) {
      byMaterial.set(canonical, {
        code: canonical,
        name: g.materialName || g.materialCode,
        praktikScore: p,
        pengetahuanScore: k,
        updatedAtTs: ts,
      });
    } else {
      byMaterial.set(canonical, {
        code: canonical,
        name: g.materialName || existing.name,
        praktikScore:
          p !== null && (existing.praktikScore === null || ts >= existing.updatedAtTs)
            ? p
            : existing.praktikScore,
        pengetahuanScore:
          k !== null && (existing.pengetahuanScore === null || ts >= existing.updatedAtTs)
            ? k
            : existing.pengetahuanScore,
        updatedAtTs: Math.max(existing.updatedAtTs, ts),
      });
    }
  }

  // Fallback to futStats.materialScores when raw grades array is empty
  if (byMaterial.size === 0 && Array.isArray(futStats.materialScores)) {
    for (const ms of futStats.materialScores) {
      const canonical = resolveMaterialCodeAlias(ms.code || ms.name || '');
      if (!canonical) continue;
      const msPraktik =
        typeof ms.praktikScore === 'number' && !Number.isNaN(ms.praktikScore)
          ? Math.round(ms.praktikScore)
          : null;
      const msPengetahuan =
        typeof ms.pengetahuanScore === 'number' &&
        !Number.isNaN(ms.pengetahuanScore)
          ? Math.round(ms.pengetahuanScore)
          : null;
      if (msPraktik !== null || msPengetahuan !== null) {
        byMaterial.set(canonical, {
          code: canonical,
          name: ms.name,
          praktikScore: msPraktik,
          pengetahuanScore: msPengetahuan,
          updatedAtTs: 0,
        });
      }
    }
  }

  const normalizedMaterials = Array.from(byMaterial.values());
  const skillItems = normalizedMaterials
    .filter((m): m is typeof m & { praktikScore: number } => m.praktikScore !== null)
    .map((m) => ({ name: m.name, score: m.praktikScore }));
  const knowledgeItems = normalizedMaterials
    .filter((m): m is typeof m & { pengetahuanScore: number } => m.pengetahuanScore !== null)
    .map((m) => ({ name: m.name, score: m.pengetahuanScore }));

  const distinctKnowledgeScores = new Set(knowledgeItems.map((k) => k.score));

  const formatScoreList = (items: Array<{ name: string; score: number }>) =>
    items.map((item) => `${item.name} (${item.score})`).join(', ');

  const formatKnowledgeSubset = (
    items: Array<{ name: string; score: number }>
  ) => {
    if (items.length === 0) return '';
    if (distinctKnowledgeScores.size <= 1) {
      return `Pengetahuan PJOK (${items[0].score})`;
    }
    return `Pengetahuan ${formatScoreList(items)}`;
  };

  const activeGrades = grades.filter((g) => typeof g.praktikScore === 'number');
  const topPractice = [...activeGrades].sort(
    (a, b) => (b.praktikScore ?? 0) - (a.praktikScore ?? 0)
  )[0];

  const knownSportLabel =
    [
      'Sepak Bola',
      'Atletik',
      'Bulutangkis',
      'Bola Basket',
      'Bola Voli',
      'Pencak Silat',
      'Aktifitas Aquatik',
      'Renang',
    ].includes(student.primarySportInterest)
      ? student.primarySportInterest
      : topPractice?.materialName || 'Olahraga Prestasi';

  let primaryTrack: TalentRecommendation['primaryTrack'] = 'Bidang Olahraga';
  let recommendedBranch = `Tim ${knownSportLabel} SMPN 2 Ciamis`;
  let summary = '';
  const actionPlan: string[] = [];

  if (sportScore >= academicScore && sportScore >= nonAcademicScore) {
    primaryTrack = 'Bidang Olahraga';
    const bestMat = topPractice?.materialName ?? knownSportLabel;
    recommendedBranch = `Pembinaan Prestasi ${knownSportLabel} & POPDA Kab. Ciamis`;
    summary = `Menunjukkan dominasi keterampilan motorik dan teknik praktik (${futStats.tek}) terutama pada ${bestMat} dengan daya tahan fisik ${futStats.ket}.`;
  } else if (academicScore >= sportScore && academicScore >= nonAcademicScore) {
    primaryTrack = 'Bidang Akademik Olahraga';
    recommendedBranch = 'Olimpiade Sains Kesehatan, UKS & Analisis Taktik';
    summary = `Memiliki penguasaan teori PJOK, anatomi kebugaran, dan regulasi permainan yang sangat kuat (${futStats.tak}) serta konsistensi belajar tinggi.`;
  } else {
    primaryTrack = 'Bidang Non-Akademik & Kepemimpinan';
    recommendedBranch = 'Kepemimpinan OSIS / Paskibra & Kapten Regu';
    summary = `Kedisiplinan (${futStats.dis}%) dan sportivitas tim (${futStats.spo}) sangat menonjol. Berbakat kuat memimpin kelompok dan organisasi siswa.`;
  }

  // Aturan 1: Nilai keterampilan > 89 -> rekomendasikan mengikuti ekstrakurikuler / seleksi bidang keterampilan tersebut
  const highSkillItems = [...skillItems]
    .filter((item) => item.score > 89)
    .sort((a, b) => b.score - a.score);
  if (highSkillItems.length > 0) {
    const fieldWithScores = formatScoreList(highSkillItems);
    const fieldNamesOnly = highSkillItems.map((item) => item.name).join(', ');
    actionPlan.push(
      `Rekomendasi Ekstrakurikuler & Seleksi: Nilai keterampilan pada bidang ${fieldWithScores} sudah di atas 89. Direkomendasikan mengikuti ekstrakurikuler atau seleksi tim pada bidang ${fieldNamesOnly}.`
    );
  }

  // Aturan 3: Nilai > 90 (Sangat Baik) -> pertahankan dan terus tingkatkan nilai keterampilan / kemampuan Sangat Baik tersebut
  const excellentSkillItems = [...skillItems]
    .filter((item) => item.score > 90)
    .sort((a, b) => b.score - a.score);
  const excellentKnowledgeItems = [...knowledgeItems]
    .filter((item) => item.score > 90)
    .sort((a, b) => b.score - a.score);

  if (excellentSkillItems.length > 0 || excellentKnowledgeItems.length > 0) {
    const parts: string[] = [];
    if (excellentSkillItems.length > 0) {
      parts.push(`keterampilan ${formatScoreList(excellentSkillItems)}`);
    }
    if (excellentKnowledgeItems.length > 0) {
      parts.push(formatKnowledgeSubset(excellentKnowledgeItems));
    }
    actionPlan.push(
      `Pertahankan & Tingkatkan Capaian Sangat Baik (> 90): Pertahankan dan terus tingkatkan nilai ${parts.join(' serta ')} yang sudah berpredikat Sangat Baik.`
    );
  }

  // Aturan 2: Nilai < 80 -> beri tahu agar meningkatkan nilai keterampilan / kemampuan yang kurang tersebut
  const lowSkillItems = [...skillItems]
    .filter((item) => item.score < 80)
    .sort((a, b) => a.score - b.score);
  const lowKnowledgeItems = [...knowledgeItems]
    .filter((item) => item.score < 80)
    .sort((a, b) => a.score - b.score);

  if (lowSkillItems.length > 0 || lowKnowledgeItems.length > 0) {
    const parts: string[] = [];
    if (lowSkillItems.length > 0) {
      parts.push(`keterampilan ${formatScoreList(lowSkillItems)}`);
    }
    if (lowKnowledgeItems.length > 0) {
      parts.push(formatKnowledgeSubset(lowKnowledgeItems));
    }
    actionPlan.push(
      `Tingkatkan Nilai yang Kurang (< 80): Nilai ${parts.join(' serta ')} masih kurang dari 80. Segera tingkatkan latihan keterampilan dan kemampuan yang kurang tersebut bersama guru PJOK.`
    );
  }

  // Fallback jika semua nilai berada di rentang 80-89 atau belum ada nilai tercatat
  if (actionPlan.length === 0) {
    if (primaryTrack === 'Bidang Olahraga') {
      actionPlan.push(
        `Kembangkan potensi pada bidang ${knownSportLabel} melalui latihan teknik dan kelincahan 2x seminggu agar menembus nilai di atas 89 untuk rekomendasi seleksi tim.`,
        'Jaga konsistensi kehadiran dan kebugaran fisik di setiap pertemuan praktik PJOK.'
      );
    } else if (primaryTrack === 'Bidang Akademik Olahraga') {
      actionPlan.push(
        'Pertahankan penguasaan teori PJOK dan tingkatkan skor praktik agar berpeluang mengikuti seleksi ekstrakurikuler maupun lomba akademik kesehatan sekolah.',
        'Manfaatkan modul LMS (LK 1 & LK 2) untuk memperdalam analisis peraturan dan teknik olahraga.'
      );
    } else {
      actionPlan.push(
        `Salurkan kedisiplinan dan sportivitas melalui kegiatan organisasi sekolah serta peran koordinator lapangan di kelas ${student.className}.`,
        'Tingkatkan latihan teknik cabang olahraga pilihan agar nilai keterampilan mencapai kategori Sangat Baik (> 90).'
      );
    }
  }

  return {
    primaryTrack,
    sportScore,
    academicScore,
    nonAcademicScore,
    recommendedBranch,
    summary,
    actionPlan,
  };
}

export function isFactorySeedGrade(
  g: Pick<GradeRecord, 'id' | 'updatedAt'>
): boolean {
  return (
    typeof g.id === 'string' &&
    g.id.startsWith('grd-stu-') &&
    g.updatedAt === '2026-11-19T08:30:00.000Z'
  );
}

function getStudentPayloadSignals(payload: StudentPortalPayload) {
  const nonSeedGrades = payload.grades.filter(
    (g) =>
      !isFactorySeedGrade(g) &&
      (typeof g.praktikScore === 'number' ||
        typeof g.pengetahuanScore === 'number')
  );
  const anyNumericGrades = payload.grades.filter(
    (g) =>
      typeof g.praktikScore === 'number' ||
      typeof g.pengetahuanScore === 'number'
  );
  const gradePool = nonSeedGrades.length > 0 ? nonSeedGrades : anyNumericGrades;
  let maxGradeTs = 0;
  for (const g of gradePool) {
    const ts = g.updatedAt ? Date.parse(g.updatedAt) || 0 : 0;
    if (ts > maxGradeTs) maxGradeTs = ts;
  }

  let maxAttTs = 0;
  for (const a of payload.attendance) {
    const normalizedTime = (a.time || '00:00:00').replace(/\./g, ':');
    const attTs = a.date ? Date.parse(`${a.date}T${normalizedTime}`) || 0 : 0;
    const notifTs = a.notifiedAt ? Date.parse(a.notifiedAt) || 0 : 0;
    const ts = Math.max(attTs, notifTs);
    if (ts > maxAttTs) maxAttTs = ts;
  }
  const attResetTs = payload.attendanceUpdatedAt
    ? Date.parse(payload.attendanceUpdatedAt) || 0
    : 0;
  const attVersionTs = Math.max(maxAttTs, attResetTs);

  let maxNotifTs = 0;
  for (const n of payload.notifications) {
    const ts = n.createdAt ? Date.parse(n.createdAt) || 0 : 0;
    if (ts > maxNotifTs) maxNotifTs = ts;
  }

  return {
    hasRealGrades: nonSeedGrades.length > 0,
    realCount: nonSeedGrades.length,
    totalNumericCount: anyNumericGrades.length,
    totalCount: payload.grades.length,
    maxGradeTs,
    attCount: payload.attendance.length,
    maxAttTs,
    attResetTs,
    attVersionTs,
    maxNotifTs,
  };
}

/**
 * Picks the fresher StudentPortalPayload across server and Cloud Firestore sources.
 * Prioritizes real non-factory-seed grades and grade update timestamps so stale
 * attendance/notification timestamps on an unsynced server never override real grades,
 * while still preserving fresher attendance records (or intentional resets) and recomputing FUT stats.
 * Ties break in favor of `primary`.
 */
export function pickFresherStudentPayload(
  primary: StudentPortalPayload | null,
  secondary: StudentPortalPayload | null
): StudentPortalPayload | null {
  if (!primary) return secondary;
  if (!secondary) return primary;

  const pickBase = (): StudentPortalPayload => {
    const a = getStudentPayloadSignals(primary);
    const b = getStudentPayloadSignals(secondary);

    if (a.hasRealGrades !== b.hasRealGrades) {
      return a.hasRealGrades ? primary : secondary;
    }

    if (a.maxGradeTs > b.maxGradeTs + 1000) return primary;
    if (b.maxGradeTs > a.maxGradeTs + 1000) return secondary;

    if (a.realCount !== b.realCount) {
      return a.realCount > b.realCount ? primary : secondary;
    }
    if (a.totalNumericCount !== b.totalNumericCount) {
      return a.totalNumericCount > b.totalNumericCount ? primary : secondary;
    }
    if (a.totalCount !== b.totalCount) {
      return a.totalCount > b.totalCount ? primary : secondary;
    }

    if (a.attVersionTs !== b.attVersionTs) {
      return a.attVersionTs > b.attVersionTs ? primary : secondary;
    }
    if (a.attCount !== b.attCount) {
      return a.attCount > b.attCount ? primary : secondary;
    }
    if (a.maxNotifTs > b.maxNotifTs + 1000) return primary;
    if (b.maxNotifTs > a.maxNotifTs + 1000) return secondary;

    return primary;
  };

  const chosen = pickBase();
  const other = chosen === primary ? secondary : primary;

  const chosenSig = getStudentPayloadSignals(chosen);
  const otherSig = getStudentPayloadSignals(other);

  const shouldUseOtherAttendance =
    otherSig.attVersionTs > chosenSig.attVersionTs ||
    (otherSig.attVersionTs === chosenSig.attVersionTs &&
      otherSig.attCount > chosenSig.attCount);

  const finalAttendance = (
    shouldUseOtherAttendance ? other.attendance : chosen.attendance
  )
    .slice()
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const finalAttendanceUpdatedAt =
    otherSig.attResetTs > chosenSig.attResetTs
      ? other.attendanceUpdatedAt
      : chosen.attendanceUpdatedAt;

  const chosenAttIsNewerReset =
    !shouldUseOtherAttendance && chosenSig.attResetTs > otherSig.attVersionTs;

  const shouldUseOtherNotifications =
    !chosenAttIsNewerReset &&
    (otherSig.maxNotifTs > chosenSig.maxNotifTs + 1000 ||
      (Math.abs(otherSig.maxNotifTs - chosenSig.maxNotifTs) <= 1000 &&
        other.notifications.length > chosen.notifications.length));

  const finalNotifications = shouldUseOtherNotifications
    ? other.notifications
    : chosen.notifications;

  const resolvedTkjRecords =
    chosen.tkjRecords && chosen.tkjRecords.length > 0
      ? chosen.tkjRecords
      : other.tkjRecords;
  const resolvedTkjConfig = chosen.tkjConfig ?? other.tkjConfig;

  const resolvedSemesterMaterials =
    chosen.semesterMaterials ?? other.semesterMaterials;
  const activeMats = resolveActiveMaterialsForSemester(
    chosen.availableMaterials ?? [],
    resolvedSemesterMaterials,
    chosen.settings?.activeSemester
  );

  const recomputedFutStats = shouldUseOtherAttendance
    ? computeFutStats(
        chosen.student,
        chosen.grades,
        finalAttendance,
        chosen.settings?.activeSemester,
        activeMats,
        resolvedTkjRecords,
        resolvedTkjConfig
      )
    : chosen.futStats;

  const recomputedTalent = shouldUseOtherAttendance
    ? analyzeTalent(
        chosen.student,
        chosen.grades,
        finalAttendance,
        recomputedFutStats
      )
    : chosen.talent;

  const mergedProgress = mergeStudentLmsProgressMaps(
    chosen.lmsProgress,
    other.lmsProgress
  );

  return {
    ...chosen,
    attendance: finalAttendance,
    attendanceUpdatedAt: finalAttendanceUpdatedAt,
    notifications: finalNotifications,
    futStats: recomputedFutStats,
    talent: recomputedTalent,
    lmsModules:
      chosen.lmsModules && chosen.lmsModules.length > 0
        ? chosen.lmsModules
        : other.lmsModules,
    lmsQuestions:
      chosen.lmsQuestions && chosen.lmsQuestions.length > 0
        ? chosen.lmsQuestions
        : other.lmsQuestions,
    lmsProgress: mergedProgress,
    ...(resolvedTkjConfig ? { tkjConfig: resolvedTkjConfig } : {}),
    ...(resolvedTkjRecords ? { tkjRecords: resolvedTkjRecords } : {}),
  };
}
