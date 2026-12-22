import type {
  LessonPlanRecord,
  MaterialDefinition,
  SchoolSettings,
  TeachingResourceGrade,
} from '../types.ts';

export const LESSON_PLAN_MAX_SHORT = 180;
export const LESSON_PLAN_MAX_MEDIUM = 1200;
export const LESSON_PLAN_MAX_LONG = 6000;
export const MAX_LESSON_PLANS = 40;

export const LESSON_PLAN_MODELS = [
  'Problem Based Learning (PBL)',
  'Project Based Learning (PjBL)',
  'Discovery / Inquiry Learning',
  'Cooperative Learning',
  'Direct Instruction (Demonstrasi & Praktik)',
  'Teaching Games for Understanding (TGfU)',
] as const;

export const LESSON_PLAN_DURATIONS = [
  '2 x 40 Menit (1 Pertemuan)',
  '3 x 40 Menit (1 Pertemuan)',
  '2 x 40 Menit (2 Pertemuan)',
  '3 x 40 Menit (2 Pertemuan)',
] as const;

const VALID_GRADES = new Set<TeachingResourceGrade>(['VII', 'VIII', 'IX', 'SEMUA']);

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function createEmptyLessonPlanDraft(params: {
  settings: SchoolSettings;
  material?: MaterialDefinition;
  gradeLevel?: TeachingResourceGrade;
  fallbackKkm?: number;
}): LessonPlanRecord {
  const now = new Date().toISOString();
  const gradeLevel = params.gradeLevel ?? 'VII';
  const matName = params.material?.name ?? '';
  const kktpVal =
    typeof params.material?.kktp === 'number'
      ? Math.round(params.material.kktp)
      : typeof params.fallbackKkm === 'number'
        ? Math.round(params.fallbackKkm)
        : 78;

  return {
    id: `rpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: matName ? `RPP / Modul Ajar ${matName} (Kelas ${gradeLevel})` : '',
    curriculum: 'Kurikulum Merdeka (Fase D)',
    schoolName: params.settings.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName: params.settings.teacherName || '',
    teacherNip: params.settings.teacherNip || '',
    principalName: params.settings.principalName || '',
    principalNip: params.settings.principalNip || '',
    academicYear: params.settings.activeSemester || 'Semester Ganjil',
    gradeLevel,
    ...(params.material?.code ? { materialCode: params.material.code } : {}),
    materialName: matName,
    duration: '2 x 40 Menit (1 Pertemuan)',
    meetingCount: '1 Pertemuan',
    kktp: kktpVal,
    learningModel: 'Problem Based Learning (PBL)',
    profilPelajarPancasila: 'Mandiri, Gotong Royong, Bernalar Kritis, dan Sportif',
    facilities: 'Lapangan olahraga/aula, peluit, stopwatch, cone/penanda, serta alat praktik sesuai materi.',
    learningObjectives: params.material?.description
      ? `1. Peserta didik memahami konsep dan prinsip gerak dasar pada materi ${matName}: ${params.material.description}\n2. Peserta didik mampu mempraktikkan variasi keterampilan gerak secara aman, benar, dan sportif.`
      : '',
    meaningfulUnderstanding: '',
    openingActivity:
      '1. Guru membuka pembelajaran dengan salam, doa, dan pemeriksaan kehadiran serta kesiapan fisik peserta didik.\n2. Guru menyampaikan tujuan pembelajaran, alur aktivitas, dan KKTP yang harus dicapai.\n3. Apersepsi dan pemanasan dinamis serta permainan ringan yang relevan dengan materi.',
    coreActivity: '',
    closingActivity:
      '1. Pendinginan (cooling down) untuk memulihkan kondisi otot dan pernapasan.\n2. Refleksi bersama peserta didik mengenai kesulitan, keberhasilan, dan nilai sportivitas.\n3. Umpan balik guru, penyampaian rencana pertemuan berikutnya, dan ditutup dengan doa.',
    assessment:
      '1. Asesmen Formatif (Sikap): Observasi keaktifan, kerja sama, disiplin, dan sportivitas selama pembelajaran.\n2. Asesmen Keterampilan (Praktik): Unjuk kerja teknik dasar dengan rubrik skor (Sangat Baik 90–100, Baik 80–89, Cukup 70–79, Perlu Bimbingan < 70).\n3. Asesmen Pengetahuan: Pertanyaan lisan/tertulis singkat mengenai konsep gerak dan peraturan permainan.',
    enrichmentRemedial: `Remedial: Peserta didik yang belum mencapai KKTP (${kktpVal}) mendapatkan latihan terbimbing dan pengulangan tugas praktik/pengetahuan.\nPengayaan: Peserta didik yang telah melampaui KKTP diberikan tantangan variasi kombinasi gerak atau menjadi tutor sebaya.`,
    references:
      'Buku Panduan Guru & Buku Siswa PJOK SMP Kurikulum Merdeka (Kemendikdasmen / SIBI: https://buku.kemendikdasmen.go.id/).',
    source: 'manual',
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeLessonPlanRecord(raw: unknown): LessonPlanRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<LessonPlanRecord>;
  const title = clampStr(obj.title, LESSON_PLAN_MAX_SHORT);
  const materialName = clampStr(obj.materialName, 120);
  if (!title || !materialName) return null;

  const rawId = String(obj.id ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  const id = rawId || `rpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const rawGrade = String(obj.gradeLevel ?? 'VII').toUpperCase() as TeachingResourceGrade;
  const gradeLevel: TeachingResourceGrade = VALID_GRADES.has(rawGrade) ? rawGrade : 'VII';

  const rawKktp = obj.kktp !== undefined && obj.kktp !== null ? Number(obj.kktp) : NaN;
  const kktp =
    Number.isFinite(rawKktp) && rawKktp >= 0 && rawKktp <= 100
      ? Math.round(rawKktp)
      : undefined;

  const rawMaterialCode = clampStr(obj.materialCode, 64);
  const rawPrincipalName = clampStr(obj.principalName, 120);
  const rawPrincipalNip = clampStr(obj.principalNip, 64);

  return {
    id,
    title,
    curriculum: clampStr(obj.curriculum, 100) || 'Kurikulum Merdeka (Fase D)',
    schoolName: clampStr(obj.schoolName, 140) || 'SMP Negeri 2 Ciamis',
    teacherName: clampStr(obj.teacherName, 120),
    teacherNip: clampStr(obj.teacherNip, 64),
    ...(rawPrincipalName ? { principalName: rawPrincipalName } : {}),
    ...(rawPrincipalNip ? { principalNip: rawPrincipalNip } : {}),
    academicYear: clampStr(obj.academicYear, 80),
    gradeLevel,
    ...(rawMaterialCode ? { materialCode: rawMaterialCode } : {}),
    materialName,
    duration: clampStr(obj.duration, 80) || '2 x 40 Menit (1 Pertemuan)',
    meetingCount: clampStr(obj.meetingCount, 60) || '1 Pertemuan',
    ...(kktp !== undefined ? { kktp } : {}),
    learningModel: clampStr(obj.learningModel, 120) || 'Problem Based Learning (PBL)',
    profilPelajarPancasila: clampStr(obj.profilPelajarPancasila, LESSON_PLAN_MAX_MEDIUM),
    facilities: clampStr(obj.facilities, LESSON_PLAN_MAX_MEDIUM),
    learningObjectives: clampStr(obj.learningObjectives, LESSON_PLAN_MAX_LONG),
    meaningfulUnderstanding: clampStr(obj.meaningfulUnderstanding, LESSON_PLAN_MAX_LONG),
    openingActivity: clampStr(obj.openingActivity, LESSON_PLAN_MAX_LONG),
    coreActivity: clampStr(obj.coreActivity, LESSON_PLAN_MAX_LONG),
    closingActivity: clampStr(obj.closingActivity, LESSON_PLAN_MAX_LONG),
    assessment: clampStr(obj.assessment, LESSON_PLAN_MAX_LONG),
    enrichmentRemedial: clampStr(obj.enrichmentRemedial, LESSON_PLAN_MAX_MEDIUM),
    references: clampStr(obj.references, LESSON_PLAN_MAX_MEDIUM),
    source: obj.source === 'ai' ? 'ai' : 'manual',
    createdAt: clampStr(obj.createdAt, 64) || new Date().toISOString(),
    updatedAt: clampStr(obj.updatedAt, 64) || new Date().toISOString(),
  };
}

export function normalizeLessonPlanList(rawList: unknown): LessonPlanRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: LessonPlanRecord[] = [];
  for (const item of rawList) {
    const norm = normalizeLessonPlanRecord(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, MAX_LESSON_PLANS);
}

const LOCAL_LESSON_PLANS_KEY = 'pjok_lesson_plans_v1';

export function readLocalLessonPlans(): LessonPlanRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_LESSON_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeLessonPlanList(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalLessonPlans(list: LessonPlanRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_LESSON_PLANS_KEY,
      JSON.stringify(normalizeLessonPlanList(list))
    );
  } catch {
    // ignore storage quota errors
  }
}
