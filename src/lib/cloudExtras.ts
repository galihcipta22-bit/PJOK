import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type {
  AiReferenceRecord,
  ChangeHistoryEntry,
  LessonPlanRecord,
  TeachingResourceItem,
} from '../types.ts';
import {
  LESSON_PLAN_MAX_LONG,
  LESSON_PLAN_MAX_MEDIUM,
  LESSON_PLAN_MAX_SHORT,
  normalizeLessonPlanList,
  normalizeLessonPlanRecord,
  readLocalLessonPlans,
  saveLocalLessonPlans,
} from '../utils/lessonPlans.ts';
import {
  MAX_CHANGE_HISTORY_ENTRIES,
  MAX_HISTORY_SNAPSHOT_CHARS,
  normalizeChangeHistoryList,
  readLocalChangeHistory,
  saveLocalChangeHistory,
} from '../utils/changeHistory.ts';
import {
  createDefaultTeachingResources,
  normalizeAiReferenceList,
  normalizeTeachingResourceItem,
  normalizeTeachingResourceList,
  readLocalAiReferences,
  readLocalTeachingResources,
  sanitizeExternalUrl,
  saveLocalAiReferences,
  saveLocalTeachingResources,
} from '../utils/teachingResources.ts';
import { auth, db } from './firebase.ts';

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  return cleaned || `${prefix}_${Date.now()}`;
}

export async function syncTeachingResourcesToCloud(
  resources: TeachingResourceItem[],
  deletedIds?: string[]
): Promise<TeachingResourceItem[]> {
  const normalized = normalizeTeachingResourceList(resources);
  saveLocalTeachingResources(normalized);

  const user = auth.currentUser;
  if (!user) return normalized;
  const ownerUid = user.uid;

  for (const item of normalized) {
    const id = sanitizeId(item.id, 'res');
    const safeUrl = sanitizeExternalUrl(item.url);
    if (!safeUrl) continue;
    await setDoc(doc(db, 'teaching_resources', id), {
      id,
      title: item.title.slice(0, 180),
      bookType: item.bookType,
      gradeLevel: item.gradeLevel,
      curriculum: item.curriculum.slice(0, 80),
      publisher: item.publisher.slice(0, 120),
      author: (item.author ?? '').slice(0, 120),
      year: item.year.slice(0, 32),
      materialCodes: item.materialCodes.slice(0, 20),
      description: item.description.slice(0, 600),
      url: safeUrl,
      isDefault: Boolean(item.isDefault),
      clientUpdatedAt: item.updatedAt.slice(0, 64),
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const delId of deletedIds ?? []) {
    const id = sanitizeId(delId, 'res');
    await deleteDoc(doc(db, 'teaching_resources', id)).catch(() => undefined);
  }

  return normalized;
}

export async function syncAiReferenceToCloud(
  record: AiReferenceRecord
): Promise<void> {
  const current = readLocalAiReferences();
  saveLocalAiReferences([record, ...current.filter((r) => r.id !== record.id)]);

  const user = auth.currentUser;
  if (!user) return;
  const id = sanitizeId(record.id, 'air');
  await setDoc(doc(db, 'ai_references', id), {
    id,
    prompt: record.prompt.slice(0, 1000),
    answer: record.answer.slice(0, 16000),
    topic: record.topic.slice(0, 120),
    gradeLevel: record.gradeLevel,
    materialName: (record.materialName ?? '').slice(0, 120),
    clientCreatedAt: record.createdAt.slice(0, 64),
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAiReferenceFromCloud(id: string): Promise<void> {
  const next = readLocalAiReferences().filter((r) => r.id !== id);
  saveLocalAiReferences(next);

  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(id, 'air');
  await deleteDoc(doc(db, 'ai_references', safeId)).catch(() => undefined);
}

export async function syncChangeHistoryEntryToCloud(
  entry: ChangeHistoryEntry,
  allHistory: ChangeHistoryEntry[]
): Promise<void> {
  const trimmed = normalizeChangeHistoryList(allHistory);
  saveLocalChangeHistory(trimmed);

  const user = auth.currentUser;
  if (!user) return;
  const id = sanitizeId(entry.id, 'chg');
  const safeSnapshot =
    typeof entry.snapshotJson === 'string' &&
    entry.snapshotJson.length <= MAX_HISTORY_SNAPSHOT_CHARS
      ? entry.snapshotJson
      : '';

  await setDoc(doc(db, 'change_history', id), {
    id,
    timestamp: entry.timestamp.slice(0, 64),
    actor: entry.actor.slice(0, 100),
    scope: entry.scope,
    action: entry.action.slice(0, 80),
    summary: entry.summary.slice(0, 260),
    entityCount:
      typeof entry.entityCount === 'number' && Number.isFinite(entry.entityCount)
        ? Math.max(0, Math.round(entry.entityCount))
        : 0,
    restorable: Boolean(entry.restorable && safeSnapshot),
    note: (entry.note ?? '').slice(0, 280),
    snapshotJson: safeSnapshot,
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
  });

  // Prune older cloud entries beyond MAX_CHANGE_HISTORY_ENTRIES
  try {
    const snap = await getDocs(
      query(collection(db, 'change_history'), where('ownerUid', '==', user.uid))
    );
    if (snap.docs.length > MAX_CHANGE_HISTORY_ENTRIES) {
      const sorted = [...snap.docs].sort((a, b) =>
        String(b.data().timestamp ?? '').localeCompare(
          String(a.data().timestamp ?? '')
        )
      );
      const stale = sorted.slice(MAX_CHANGE_HISTORY_ENTRIES);
      for (const s of stale) {
        await deleteDoc(doc(db, 'change_history', s.id)).catch(() => undefined);
      }
    }
  } catch {
    // non-fatal pruning failure
  }
}

export async function deleteChangeHistoryEntryFromCloud(
  id: string
): Promise<void> {
  const next = readLocalChangeHistory().filter((item) => item.id !== id);
  saveLocalChangeHistory(next);

  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(id, 'chg');
  await deleteDoc(doc(db, 'change_history', safeId)).catch(() => undefined);
}

export async function syncLessonPlanToCloud(
  plan: LessonPlanRecord
): Promise<LessonPlanRecord> {
  const norm = normalizeLessonPlanRecord(plan) ?? plan;
  const current = readLocalLessonPlans();
  const next = normalizeLessonPlanList([
    norm,
    ...current.filter((p) => p.id !== norm.id),
  ]);
  saveLocalLessonPlans(next);

  const user = auth.currentUser;
  if (!user) return norm;
  const id = sanitizeId(norm.id, 'rpp');
  await setDoc(doc(db, 'lesson_plans', id), {
    id,
    title: norm.title.slice(0, LESSON_PLAN_MAX_SHORT),
    curriculum: norm.curriculum.slice(0, 100),
    schoolName: norm.schoolName.slice(0, 140),
    teacherName: norm.teacherName.slice(0, 120),
    teacherNip: norm.teacherNip.slice(0, 64),
    ...(norm.principalName ? { principalName: norm.principalName.slice(0, 120) } : {}),
    ...(norm.principalNip ? { principalNip: norm.principalNip.slice(0, 64) } : {}),
    academicYear: norm.academicYear.slice(0, 80),
    gradeLevel: norm.gradeLevel,
    ...(norm.materialCode ? { materialCode: norm.materialCode.slice(0, 64) } : {}),
    materialName: norm.materialName.slice(0, 120),
    duration: norm.duration.slice(0, 80),
    meetingCount: norm.meetingCount.slice(0, 60),
    ...(typeof norm.kktp === 'number' ? { kktp: norm.kktp } : {}),
    learningModel: norm.learningModel.slice(0, 120),
    profilPelajarPancasila: norm.profilPelajarPancasila.slice(0, LESSON_PLAN_MAX_MEDIUM),
    facilities: norm.facilities.slice(0, LESSON_PLAN_MAX_MEDIUM),
    learningObjectives: norm.learningObjectives.slice(0, LESSON_PLAN_MAX_LONG),
    meaningfulUnderstanding: norm.meaningfulUnderstanding.slice(0, LESSON_PLAN_MAX_LONG),
    openingActivity: norm.openingActivity.slice(0, LESSON_PLAN_MAX_LONG),
    coreActivity: norm.coreActivity.slice(0, LESSON_PLAN_MAX_LONG),
    closingActivity: norm.closingActivity.slice(0, LESSON_PLAN_MAX_LONG),
    assessment: norm.assessment.slice(0, LESSON_PLAN_MAX_LONG),
    enrichmentRemedial: norm.enrichmentRemedial.slice(0, LESSON_PLAN_MAX_MEDIUM),
    references: norm.references.slice(0, LESSON_PLAN_MAX_MEDIUM),
    source: norm.source,
    clientCreatedAt: norm.createdAt.slice(0, 64),
    clientUpdatedAt: norm.updatedAt.slice(0, 64),
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return norm;
}

export async function deleteLessonPlanFromCloud(id: string): Promise<void> {
  const next = readLocalLessonPlans().filter((p) => p.id !== id);
  saveLocalLessonPlans(next);

  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeId(id, 'rpp');
  await deleteDoc(doc(db, 'lesson_plans', safeId)).catch(() => undefined);
}

export async function loadCloudExtras(ownerUid: string): Promise<{
  teachingResources: TeachingResourceItem[];
  aiReferenceHistory: AiReferenceRecord[];
  lessonPlans: LessonPlanRecord[];
  changeHistory: ChangeHistoryEntry[];
}> {
  const [resSnap, aiSnap, histSnap, rppSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'teaching_resources'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'ai_references'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'change_history'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'lesson_plans'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
  ]);

  let teachingResources: TeachingResourceItem[] = [];
  if (resSnap && resSnap.docs.length > 0) {
    resSnap.docs.forEach((d) => {
      const data = d.data();
      const norm = normalizeTeachingResourceItem({
        id: d.id,
        title: data.title,
        bookType: data.bookType,
        gradeLevel: data.gradeLevel,
        curriculum: data.curriculum,
        publisher: data.publisher,
        author: data.author || undefined,
        year: data.year,
        materialCodes: data.materialCodes,
        description: data.description,
        url: data.url,
        isDefault: Boolean(data.isDefault),
        updatedAt: data.clientUpdatedAt || new Date().toISOString(),
      });
      if (norm) teachingResources.push(norm);
    });
  } else {
    const local = readLocalTeachingResources();
    teachingResources = local.length > 0 ? local : createDefaultTeachingResources();
  }
  saveLocalTeachingResources(teachingResources);

  const aiMap = new Map<string, AiReferenceRecord>();
  readLocalAiReferences().forEach((r) => aiMap.set(r.id, r));
  if (aiSnap) {
    aiSnap.docs.forEach((d) => {
      const data = d.data();
      const item: AiReferenceRecord = {
        id: d.id,
        prompt: String(data.prompt ?? ''),
        answer: String(data.answer ?? ''),
        topic: String(data.topic ?? ''),
        gradeLevel:
          data.gradeLevel === 'VII' ||
          data.gradeLevel === 'VIII' ||
          data.gradeLevel === 'IX'
            ? data.gradeLevel
            : 'SEMUA',
        ...(data.materialName ? { materialName: String(data.materialName) } : {}),
        createdAt: String(data.clientCreatedAt ?? new Date().toISOString()),
      };
      if (item.prompt && item.answer) aiMap.set(item.id, item);
    });
  }
  const aiReferenceHistory = normalizeAiReferenceList(Array.from(aiMap.values()));
  saveLocalAiReferences(aiReferenceHistory);

  const histMap = new Map<string, ChangeHistoryEntry>();
  readLocalChangeHistory().forEach((h) => histMap.set(h.id, h));
  if (histSnap) {
    histSnap.docs.forEach((d) => {
      const data = d.data();
      histMap.set(d.id, {
        id: d.id,
        timestamp: String(data.timestamp ?? new Date().toISOString()),
        actor: String(data.actor ?? 'Guru Admin'),
        scope: String(data.scope ?? 'full') as ChangeHistoryEntry['scope'],
        action: String(data.action ?? 'Ubah Data'),
        summary: String(data.summary ?? ''),
        entityCount: typeof data.entityCount === 'number' ? data.entityCount : 0,
        restorable: Boolean(data.restorable && data.snapshotJson),
        ...(data.note ? { note: String(data.note) } : {}),
        ...(data.snapshotJson ? { snapshotJson: String(data.snapshotJson) } : {}),
      });
    });
  }
  const changeHistory = normalizeChangeHistoryList(Array.from(histMap.values()));
  saveLocalChangeHistory(changeHistory);

  const rppMap = new Map<string, LessonPlanRecord>();
  readLocalLessonPlans().forEach((p) => rppMap.set(p.id, p));
  if (rppSnap) {
    rppSnap.docs.forEach((d) => {
      const data = d.data();
      const norm = normalizeLessonPlanRecord({
        id: d.id,
        title: data.title,
        curriculum: data.curriculum,
        schoolName: data.schoolName,
        teacherName: data.teacherName,
        teacherNip: data.teacherNip,
        principalName: data.principalName,
        principalNip: data.principalNip,
        academicYear: data.academicYear,
        gradeLevel: data.gradeLevel,
        materialCode: data.materialCode,
        materialName: data.materialName,
        duration: data.duration,
        meetingCount: data.meetingCount,
        kktp: data.kktp,
        learningModel: data.learningModel,
        profilPelajarPancasila: data.profilPelajarPancasila,
        facilities: data.facilities,
        learningObjectives: data.learningObjectives,
        meaningfulUnderstanding: data.meaningfulUnderstanding,
        openingActivity: data.openingActivity,
        coreActivity: data.coreActivity,
        closingActivity: data.closingActivity,
        assessment: data.assessment,
        enrichmentRemedial: data.enrichmentRemedial,
        references: data.references,
        source: data.source,
        createdAt: data.clientCreatedAt || new Date().toISOString(),
        updatedAt: data.clientUpdatedAt || new Date().toISOString(),
      });
      if (norm) rppMap.set(norm.id, norm);
    });
  }
  const lessonPlans = normalizeLessonPlanList(Array.from(rppMap.values()));
  saveLocalLessonPlans(lessonPlans);

  return {
    teachingResources,
    aiReferenceHistory,
    lessonPlans,
    changeHistory,
  };
}
