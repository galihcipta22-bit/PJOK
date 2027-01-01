import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  AttendanceRecord,
  ChangeHistoryEntry,
  ChangeHistoryScope,
  ExamQuestion,
  ExamSettings,
  FutsalRegistrationRecord,
  GradeRecord,
  LmsModule,
  MaterialCode,
  MaterialDefinition,
  PjokAgendaEntry,
  PjokScheduleEntry,
  SchoolSettings,
  TeachingResourceItem,
  TkjAssessmentRecord,
  TkjConfig,
} from '../types.ts';

export const MAX_CHANGE_HISTORY_ENTRIES = 35;
export const MAX_HISTORY_SNAPSHOT_CHARS = 280_000;

export const CHANGE_HISTORY_SCOPE_LABELS: Record<ChangeHistoryScope, string> = {
  settings: 'Pengaturan',
  curriculum: 'Materi & Semester',
  grades: 'Nilai PJOK',
  students: 'Data Siswa',
  attendance: 'Absensi',
  tkj: 'TKJ Kebugaran',
  schedule: 'Jadwal PJOK',
  agendas: 'Agenda Ajar',
  resources: 'Sumber Ajar',
  lms: 'LMS & LK',
  exam: 'Bank Soal',
  futsal: 'Ekskul Futsal',
  achievements: 'Prestasi',
  full: 'Impor / Sinkron',
  restore: 'Pemulihan Data',
};

export interface ArrayDiffPatch<T extends { id: string }> {
  before: T[];
  addedIds: string[];
}

export interface ChangeHistorySnapshot {
  version: 1;
  scope: ChangeHistoryScope;
  /** Full prior settings object (large base64 media stripped) */
  settings?: Partial<SchoolSettings>;
  /** Full prior curriculum config */
  curriculum?: {
    availableMaterials?: MaterialDefinition[];
    availableSemesters?: string[];
    semesterKkm?: Record<string, number>;
    classKkm?: Record<string, number>;
    semesterMaterials?: Record<string, MaterialCode[]>;
  };
  /** Small collection full slices */
  pjokSchedules?: PjokScheduleEntry[];
  pjokAgendas?: PjokAgendaEntry[];
  teachingResources?: TeachingResourceItem[];
  examSettings?: ExamSettings;
  examQuestions?: ExamQuestion[];
  lmsModules?: LmsModule[];
  futsalRegistrations?: FutsalRegistrationRecord[];
  tkjConfig?: TkjConfig;
  /** Delta patches for potentially large collections */
  gradesPatch?: ArrayDiffPatch<GradeRecord>;
  studentsPatch?: ArrayDiffPatch<Partial<AdminStudentSummary> & { id: string }>;
  attendancePatch?: ArrayDiffPatch<AttendanceRecord>;
  tkjRecordsPatch?: ArrayDiffPatch<TkjAssessmentRecord>;
}

function stripLargeDataUrlsFromSettings(settings?: SchoolSettings): Partial<SchoolSettings> | undefined {
  if (!settings) return undefined;
  const copy: Partial<SchoolSettings> = { ...settings };
  if (typeof copy.logoUrl === 'string' && copy.logoUrl.startsWith('data:') && copy.logoUrl.length > 2000) {
    delete copy.logoUrl;
  }
  if (typeof copy.heroImageUrl === 'string' && copy.heroImageUrl.startsWith('data:') && copy.heroImageUrl.length > 2000) {
    delete copy.heroImageUrl;
  }
  if (copy.whatsappGatewayToken && copy.whatsappGatewayToken !== 'CONFIGURED') {
    delete copy.whatsappGatewayToken;
  }
  return copy;
}

function stripLargeDataUrlsFromStudent(student: AdminStudentSummary): Partial<AdminStudentSummary> & { id: string } {
  const copy: Partial<AdminStudentSummary> & { id: string } = { ...student };
  if (typeof copy.photoUrl === 'string' && copy.photoUrl.startsWith('data:') && copy.photoUrl.length > 1000) {
    delete copy.photoUrl;
  }
  if (typeof copy.qrImageUrl === 'string' && copy.qrImageUrl.startsWith('data:') && copy.qrImageUrl.length > 1000) {
    delete copy.qrImageUrl;
  }
  return copy;
}

export function computeArrayPatch<T extends { id: string }>(
  beforeList: T[],
  afterList: T[],
  mapBefore?: (item: T) => T
): ArrayDiffPatch<T> {
  const beforeMap = new Map<string, T>();
  for (const item of beforeList) {
    if (item && item.id) beforeMap.set(item.id, item);
  }
  const afterMap = new Map<string, T>();
  for (const item of afterList) {
    if (item && item.id) afterMap.set(item.id, item);
  }

  const changedOrDeleted: T[] = [];
  const addedIds: string[] = [];

  for (const [id, prev] of beforeMap.entries()) {
    const next = afterMap.get(id);
    if (!next || JSON.stringify(prev) !== JSON.stringify(next)) {
      changedOrDeleted.push(mapBefore ? mapBefore(prev) : prev);
    }
  }
  for (const id of afterMap.keys()) {
    if (!beforeMap.has(id)) {
      addedIds.push(id);
    }
  }

  return { before: changedOrDeleted, addedIds };
}

export function buildChangeHistoryEntry(params: {
  actor?: string;
  scope: ChangeHistoryScope;
  action: string;
  summary: string;
  entityCount?: number;
  snapshot: ChangeHistorySnapshot;
  timestamp?: string;
}): ChangeHistoryEntry {
  const nowIso = params.timestamp || new Date().toISOString();
  const id = `chg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  let snapshotJson: string | undefined;
  let restorable = false;
  let note: string | undefined;

  try {
    const serialized = JSON.stringify(params.snapshot);
    if (serialized.length <= MAX_HISTORY_SNAPSHOT_CHARS) {
      snapshotJson = serialized;
      restorable = true;
    } else {
      restorable = false;
      note =
        'Perubahan ini berukuran besar (>280 KB) sehingga dicatat sebagai log riwayat tanpa salinan pemulihan otomatis.';
    }
  } catch {
    restorable = false;
    note = 'Gagal membuat salinan pemulihan untuk perubahan ini.';
  }

  return {
    id,
    timestamp: nowIso,
    actor: String(params.actor || 'Guru Admin').trim().slice(0, 100),
    scope: params.scope,
    action: String(params.action || 'Ubah Data').trim().slice(0, 80),
    summary: String(params.summary || 'Perubahan data portal').trim().slice(0, 260),
    ...(typeof params.entityCount === 'number' ? { entityCount: params.entityCount } : {}),
    restorable,
    ...(note ? { note } : {}),
    ...(snapshotJson ? { snapshotJson } : {}),
  };
}

export function capturePayloadDiffEntry(params: {
  before: AdminDashboardPayload;
  after: AdminDashboardPayload;
  scope: ChangeHistoryScope;
  actor?: string;
  action?: string;
  summary?: string;
}): ChangeHistoryEntry | null {
  const { before, after, scope } = params;
  const snapshot: ChangeHistorySnapshot = { version: 1, scope };
  let affectedCount = 0;

  if (scope === 'settings' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) {
      snapshot.settings = stripLargeDataUrlsFromSettings(before.settings);
      affectedCount += 1;
    }
  }

  if (scope === 'curriculum' || scope === 'settings' || scope === 'full' || scope === 'restore') {
    const curChanged =
      JSON.stringify(before.availableMaterials) !== JSON.stringify(after.availableMaterials) ||
      JSON.stringify(before.availableSemesters) !== JSON.stringify(after.availableSemesters) ||
      JSON.stringify(before.semesterKkm) !== JSON.stringify(after.semesterKkm) ||
      JSON.stringify(before.classKkm) !== JSON.stringify(after.classKkm) ||
      JSON.stringify(before.semesterMaterials) !== JSON.stringify(after.semesterMaterials);
    if (curChanged) {
      snapshot.curriculum = {
        availableMaterials: before.availableMaterials,
        availableSemesters: before.availableSemesters,
        semesterKkm: before.semesterKkm,
        classKkm: before.classKkm,
        semesterMaterials: before.semesterMaterials,
      };
      affectedCount += 1;
    }
  }

  if (scope === 'grades' || scope === 'curriculum' || scope === 'full' || scope === 'restore') {
    const patch = computeArrayPatch(before.grades ?? [], after.grades ?? []);
    if (patch.before.length > 0 || patch.addedIds.length > 0) {
      snapshot.gradesPatch = patch;
      affectedCount += patch.before.length + patch.addedIds.length;
    }
  }

  if (scope === 'students' || scope === 'full' || scope === 'restore') {
    const patch = computeArrayPatch(
      before.students ?? [],
      after.students ?? [],
      (s) => stripLargeDataUrlsFromStudent(s) as AdminStudentSummary
    );
    if (patch.before.length > 0 || patch.addedIds.length > 0) {
      snapshot.studentsPatch = patch;
      affectedCount += patch.before.length + patch.addedIds.length;
    }
  }

  if (scope === 'attendance' || scope === 'full' || scope === 'restore') {
    const patch = computeArrayPatch(before.attendance ?? [], after.attendance ?? []);
    if (patch.before.length > 0 || patch.addedIds.length > 0) {
      snapshot.attendancePatch = patch;
      affectedCount += patch.before.length + patch.addedIds.length;
    }
  }

  if (scope === 'tkj' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.tkjConfig) !== JSON.stringify(after.tkjConfig) && before.tkjConfig) {
      snapshot.tkjConfig = before.tkjConfig;
      affectedCount += 1;
    }
    const patch = computeArrayPatch(before.tkjRecords ?? [], after.tkjRecords ?? []);
    if (patch.before.length > 0 || patch.addedIds.length > 0) {
      snapshot.tkjRecordsPatch = patch;
      affectedCount += patch.before.length + patch.addedIds.length;
    }
  }

  if (scope === 'schedule' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.pjokSchedules) !== JSON.stringify(after.pjokSchedules)) {
      snapshot.pjokSchedules = before.pjokSchedules ?? [];
      affectedCount += Math.max(
        1,
        Math.abs((after.pjokSchedules?.length ?? 0) - (before.pjokSchedules?.length ?? 0))
      );
    }
  }

  if (scope === 'agendas' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.pjokAgendas) !== JSON.stringify(after.pjokAgendas)) {
      snapshot.pjokAgendas = before.pjokAgendas ?? [];
      affectedCount += Math.max(
        1,
        Math.abs((after.pjokAgendas?.length ?? 0) - (before.pjokAgendas?.length ?? 0))
      );
    }
  }

  if (scope === 'resources' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.teachingResources) !== JSON.stringify(after.teachingResources)) {
      snapshot.teachingResources = before.teachingResources ?? [];
      affectedCount += 1;
    }
  }

  if (scope === 'exam' || scope === 'full' || scope === 'restore') {
    if (
      JSON.stringify(before.examSettings) !== JSON.stringify(after.examSettings) ||
      JSON.stringify(before.examQuestions) !== JSON.stringify(after.examQuestions)
    ) {
      if (before.examSettings) snapshot.examSettings = before.examSettings;
      if (before.examQuestions) snapshot.examQuestions = before.examQuestions;
      affectedCount += 1;
    }
  }

  if (scope === 'lms' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.lmsModules) !== JSON.stringify(after.lmsModules)) {
      snapshot.lmsModules = before.lmsModules ?? [];
      affectedCount += 1;
    }
  }

  if (scope === 'futsal' || scope === 'full' || scope === 'restore') {
    if (JSON.stringify(before.futsalRegistrations) !== JSON.stringify(after.futsalRegistrations)) {
      snapshot.futsalRegistrations = before.futsalRegistrations ?? [];
      affectedCount += 1;
    }
  }

  if (affectedCount === 0) return null;

  const label = CHANGE_HISTORY_SCOPE_LABELS[scope] || 'Data';
  return buildChangeHistoryEntry({
    actor: params.actor || after.settings?.teacherName || 'Guru Admin',
    scope,
    action: params.action || `Ubah ${label}`,
    summary: params.summary || `Perubahan pada bagian ${label} (${affectedCount} item terdampak).`,
    entityCount: affectedCount,
    snapshot,
  });
}

export function parseHistorySnapshot(entry: ChangeHistoryEntry): ChangeHistorySnapshot | null {
  if (!entry.restorable || !entry.snapshotJson) return null;
  try {
    const parsed = JSON.parse(entry.snapshotJson) as Partial<ChangeHistorySnapshot>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return null;
    return parsed as ChangeHistorySnapshot;
  } catch {
    return null;
  }
}

export function describeSnapshotContents(entry: ChangeHistoryEntry): string[] {
  const snap = parseHistorySnapshot(entry);
  if (!snap) return [];
  const items: string[] = [];
  if (snap.settings) items.push('Pengaturan Sekolah & visibilitas menu');
  if (snap.curriculum) items.push('Konfigurasi Materi Inti, Semester, dan KKM');
  if (snap.gradesPatch) {
    items.push(
      `Nilai PJOK (${snap.gradesPatch.before.length} dipulihkan, ${snap.gradesPatch.addedIds.length} tambahan dibatalkan)`
    );
  }
  if (snap.studentsPatch) {
    items.push(
      `Data Siswa (${snap.studentsPatch.before.length} dipulihkan, ${snap.studentsPatch.addedIds.length} tambahan dibatalkan)`
    );
  }
  if (snap.attendancePatch) {
    items.push(
      `Absensi (${snap.attendancePatch.before.length} dipulihkan, ${snap.attendancePatch.addedIds.length} tambahan dibatalkan)`
    );
  }
  if (snap.tkjConfig) items.push('Panduan & Norma Penilaian TKJ');
  if (snap.tkjRecordsPatch) {
    items.push(
      `Hasil Tes TKJ (${snap.tkjRecordsPatch.before.length} dipulihkan, ${snap.tkjRecordsPatch.addedIds.length} tambahan dibatalkan)`
    );
  }
  if (snap.pjokSchedules) items.push(`Jadwal Pelajaran PJOK (${snap.pjokSchedules.length} entri)`);
  if (snap.pjokAgendas) items.push(`Agenda Pembelajaran PJOK (${snap.pjokAgendas.length} entri)`);
  if (snap.teachingResources) items.push(`Daftar Sumber Ajar (${snap.teachingResources.length} item)`);
  if (snap.examSettings || snap.examQuestions) {
    items.push(`Bank Soal & Pengaturan Ujian (${snap.examQuestions?.length ?? 0} soal)`);
  }
  if (snap.lmsModules) items.push(`Modul LMS & LK (${snap.lmsModules.length} modul)`);
  if (snap.futsalRegistrations) items.push(`Pendaftaran Ekskul Futsal (${snap.futsalRegistrations.length} peserta)`);
  return items;
}

export function applyPatchToList<T extends { id: string }>(
  currentList: T[],
  patch: ArrayDiffPatch<T>
): T[] {
  const addedSet = new Set(patch.addedIds ?? []);
  const restoreMap = new Map<string, T>();
  for (const prev of patch.before ?? []) {
    if (prev && prev.id) restoreMap.set(prev.id, prev);
  }

  const nextList: T[] = [];
  const handledIds = new Set<string>();

  for (const item of currentList) {
    if (addedSet.has(item.id)) {
      continue;
    }
    if (restoreMap.has(item.id)) {
      nextList.push(restoreMap.get(item.id)!);
      handledIds.add(item.id);
    } else {
      nextList.push(item);
    }
  }

  for (const [id, prev] of restoreMap.entries()) {
    if (!handledIds.has(id)) {
      nextList.push(prev);
    }
  }

  return nextList;
}

export function applySnapshotToPayload(
  current: AdminDashboardPayload,
  snapshot: ChangeHistorySnapshot
): {
  nextPayload: AdminDashboardPayload;
  touchedScopes: ChangeHistoryScope[];
} {
  const next: AdminDashboardPayload = { ...current };
  const touched: ChangeHistoryScope[] = [];

  if (snapshot.settings) {
    next.settings = {
      ...current.settings,
      ...snapshot.settings,
      // Preserve existing media URLs if stripped from snapshot
      logoUrl: snapshot.settings.logoUrl ?? current.settings.logoUrl,
      heroImageUrl: snapshot.settings.heroImageUrl ?? current.settings.heroImageUrl,
      whatsappGatewayToken:
        snapshot.settings.whatsappGatewayToken ?? current.settings.whatsappGatewayToken,
    };
    touched.push('settings');
  }

  if (snapshot.curriculum) {
    if (Array.isArray(snapshot.curriculum.availableMaterials)) {
      next.availableMaterials = snapshot.curriculum.availableMaterials;
    }
    if (Array.isArray(snapshot.curriculum.availableSemesters)) {
      next.availableSemesters = snapshot.curriculum.availableSemesters;
    }
    if (snapshot.curriculum.semesterKkm) {
      next.semesterKkm = snapshot.curriculum.semesterKkm;
    }
    if (snapshot.curriculum.classKkm) {
      next.classKkm = snapshot.curriculum.classKkm;
    }
    if (snapshot.curriculum.semesterMaterials) {
      next.semesterMaterials = snapshot.curriculum.semesterMaterials;
    }
    touched.push('curriculum');
  }

  if (snapshot.gradesPatch) {
    next.grades = applyPatchToList(current.grades ?? [], snapshot.gradesPatch);
    touched.push('grades');
  }

  if (snapshot.studentsPatch) {
    const currentMap = new Map((current.students ?? []).map((s) => [s.id, s]));
    const fullBefore = snapshot.studentsPatch.before.map((partial) => {
      const existing = currentMap.get(partial.id);
      return {
        ...(existing ?? {}),
        ...partial,
        photoUrl: partial.photoUrl ?? existing?.photoUrl,
        qrImageUrl: partial.qrImageUrl ?? existing?.qrImageUrl,
      } as AdminStudentSummary;
    });
    next.students = applyPatchToList(current.students ?? [], {
      before: fullBefore,
      addedIds: snapshot.studentsPatch.addedIds,
    });
    touched.push('students');
  }

  if (snapshot.attendancePatch) {
    next.attendance = applyPatchToList(current.attendance ?? [], snapshot.attendancePatch);
    touched.push('attendance');
  }

  if (snapshot.tkjConfig) {
    next.tkjConfig = snapshot.tkjConfig;
    touched.push('tkj');
  }

  if (snapshot.tkjRecordsPatch) {
    next.tkjRecords = applyPatchToList(current.tkjRecords ?? [], snapshot.tkjRecordsPatch);
    if (!touched.includes('tkj')) touched.push('tkj');
  }

  if (snapshot.pjokSchedules) {
    next.pjokSchedules = snapshot.pjokSchedules;
    touched.push('schedule');
  }

  if (snapshot.pjokAgendas) {
    next.pjokAgendas = snapshot.pjokAgendas;
    touched.push('agendas');
  }

  if (snapshot.teachingResources) {
    next.teachingResources = snapshot.teachingResources;
    touched.push('resources');
  }

  if (snapshot.examSettings) {
    next.examSettings = snapshot.examSettings;
    if (!touched.includes('exam')) touched.push('exam');
  }
  if (snapshot.examQuestions) {
    next.examQuestions = snapshot.examQuestions;
    if (!touched.includes('exam')) touched.push('exam');
  }

  if (snapshot.lmsModules) {
    next.lmsModules = snapshot.lmsModules;
    touched.push('lms');
  }

  if (snapshot.futsalRegistrations) {
    next.futsalRegistrations = snapshot.futsalRegistrations;
    touched.push('futsal');
  }

  return { nextPayload: next, touchedScopes: touched };
}

export function normalizeChangeHistoryList(rawList: unknown): ChangeHistoryEntry[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const validScopes = new Set<ChangeHistoryScope>(
    Object.keys(CHANGE_HISTORY_SCOPE_LABELS) as ChangeHistoryScope[]
  );
  const out: ChangeHistoryEntry[] = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Partial<ChangeHistoryEntry>;
    const id = String(obj.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 96);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const rawScope = String(obj.scope ?? 'full') as ChangeHistoryScope;
    const scope: ChangeHistoryScope = validScopes.has(rawScope) ? rawScope : 'full';
    const snapshotJson =
      typeof obj.snapshotJson === 'string' && obj.snapshotJson.length <= MAX_HISTORY_SNAPSHOT_CHARS
        ? obj.snapshotJson
        : undefined;

    out.push({
      id,
      timestamp: String(obj.timestamp ?? new Date().toISOString()).slice(0, 64),
      actor: String(obj.actor ?? 'Guru Admin').trim().slice(0, 100),
      scope,
      action: String(obj.action ?? 'Ubah Data').trim().slice(0, 80),
      summary: String(obj.summary ?? '').trim().slice(0, 260),
      ...(typeof obj.entityCount === 'number' && Number.isFinite(obj.entityCount)
        ? { entityCount: Math.max(0, Math.round(obj.entityCount)) }
        : {}),
      restorable: Boolean(obj.restorable && snapshotJson),
      ...(obj.note ? { note: String(obj.note).trim().slice(0, 280) } : {}),
      ...(snapshotJson ? { snapshotJson } : {}),
    });
  }
  return out
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, MAX_CHANGE_HISTORY_ENTRIES);
}

const LOCAL_HISTORY_KEY = 'pjok_change_history_v1';

export function readLocalChangeHistory(): ChangeHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return normalizeChangeHistoryList(parsed);
  } catch {
    return [];
  }
}

export function saveLocalChangeHistory(list: ChangeHistoryEntry[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = normalizeChangeHistoryList(list);
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Retry with fewer entries if storage quota is tight
    try {
      window.localStorage.setItem(
        LOCAL_HISTORY_KEY,
        JSON.stringify(trimmed.slice(0, 12))
      );
    } catch {
      // ignore storage quota errors
    }
  }
}
