import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { AchievementRecord, AchievementStatus, AchievementTierId } from '../types.ts';
import {
  ACHIEVEMENT_IMAGE_MAX_CHARS,
  buildAchievementAssetId,
  computeSemesterSlug,
  getAchievementTier,
  sanitizeBonusMap,
} from '../utils/achievements.ts';
import { db, sha256Hex } from './firebase.ts';

const ACHIEVEMENT_SHARD_IDS = [
  'shard_0',
  'shard_1',
  'shard_2',
  'shard_3',
  'shard_4',
  'shard_5',
  'shard_6',
  'shard_7',
  'shard_8',
  'shard_9',
] as const;

const ACHIEVEMENT_SHARD_MAX_ENTRIES = 120;
const LOCAL_MEDIA_PREFIX = 'pjok_ach_media_v1:';

export async function computeAchievementReportId(nis: string): Promise<string> {
  const cleanNis = String(nis || '').trim();
  return sha256Hex(`smpn2pjok_${cleanNis}`);
}

export function getAchievementShardIdFromReportId(reportId: string): string {
  const parsed = Number.parseInt(reportId.slice(0, 2), 16);
  const idx = Number.isFinite(parsed) ? parsed % 10 : 0;
  return `shard_${idx}`;
}

export function buildAchievementEntryId(
  reportId: string,
  semesterSlug: string
): string {
  const shortHash = reportId.slice(0, 24);
  const safeSem = semesterSlug.slice(0, 32);
  return `${shortHash}_${safeSem}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function sanitizeAchievementStatus(raw: unknown): AchievementStatus {
  if (raw === 'approved' || raw === 'rejected') return raw;
  return 'pending';
}

function sanitizeAchievementEntry(
  entryId: string,
  raw: unknown
): AchievementRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const reportId = typeof obj.reportId === 'string' ? obj.reportId.trim().slice(0, 128) : '';
  const studentId = typeof obj.studentId === 'string' ? obj.studentId.trim().slice(0, 128) : '';
  const studentName = typeof obj.studentName === 'string' ? obj.studentName.trim().slice(0, 160) : '';
  const studentNis = typeof obj.studentNis === 'string' ? obj.studentNis.trim().slice(0, 64) : '';
  const className = typeof obj.className === 'string' ? obj.className.trim().slice(0, 64) : '';
  const semester = typeof obj.semester === 'string' ? obj.semester.trim().slice(0, 80) : '';
  const semesterSlug =
    typeof obj.semesterSlug === 'string' && obj.semesterSlug.trim()
      ? obj.semesterSlug.trim().slice(0, 48)
      : computeSemesterSlug(semester);
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 180) : '';
  if (!reportId || !studentId || !title || !semester) return null;

  const tier = getAchievementTier(Number(obj.tierId) || 1);
  const certId =
    typeof obj.certificateAssetId === 'string' ? obj.certificateAssetId.trim().slice(0, 128) : '';
  const photoId =
    typeof obj.photoAssetId === 'string' ? obj.photoAssetId.trim().slice(0, 128) : '';

  return {
    id: entryId,
    reportId,
    studentId,
    studentName: studentName || 'Siswa',
    studentNis,
    className: className || '-',
    semester,
    semesterSlug,
    title,
    organizer: typeof obj.organizer === 'string' ? obj.organizer.trim().slice(0, 160) : '',
    eventDate: typeof obj.eventDate === 'string' ? obj.eventDate.trim().slice(0, 32) : '',
    categoryLabel:
      typeof obj.categoryLabel === 'string' ? obj.categoryLabel.trim().slice(0, 120) : '',
    matchedMaterialCode:
      typeof obj.matchedMaterialCode === 'string'
        ? obj.matchedMaterialCode.trim().slice(0, 64)
        : '',
    matchedMaterialName:
      typeof obj.matchedMaterialName === 'string'
        ? obj.matchedMaterialName.trim().slice(0, 120)
        : '',
    tierId: tier.id as AchievementTierId,
    tierLabel: tier.label,
    points: tier.points,
    certificateAssetId: certId,
    photoAssetId: photoId,
    status: sanitizeAchievementStatus(obj.status),
    adminNote: typeof obj.adminNote === 'string' ? obj.adminNote.trim().slice(0, 500) : '',
    submittedAt:
      typeof obj.submittedAt === 'string' && obj.submittedAt.trim()
        ? obj.submittedAt.trim().slice(0, 64)
        : new Date().toISOString(),
    reviewedAt:
      typeof obj.reviewedAt === 'string' && obj.reviewedAt.trim()
        ? obj.reviewedAt.trim().slice(0, 64)
        : undefined,
    reviewedBy:
      typeof obj.reviewedBy === 'string' && obj.reviewedBy.trim()
        ? obj.reviewedBy.trim().slice(0, 120)
        : undefined,
    appliedBonuses: sanitizeBonusMap(obj.appliedBonuses),
  };
}

function readLocalMedia(assetId: string): string {
  try {
    return localStorage.getItem(`${LOCAL_MEDIA_PREFIX}${assetId}`) || '';
  } catch {
    return '';
  }
}

function writeLocalMedia(assetId: string, dataUrl: string): void {
  try {
    localStorage.setItem(`${LOCAL_MEDIA_PREFIX}${assetId}`, dataUrl);
  } catch {
    // ignore quota errors
  }
}

function removeLocalMedia(assetId: string): void {
  try {
    localStorage.removeItem(`${LOCAL_MEDIA_PREFIX}${assetId}`);
  } catch {
    // ignore
  }
}

export async function saveAchievementMediaCloud(params: {
  assetId: string;
  reportId: string;
  kind: 'cert' | 'photo';
  dataUrl: string;
}): Promise<void> {
  const { assetId, reportId, kind, dataUrl } = params;
  if (!assetId || !dataUrl.startsWith('data:image/')) {
    throw new Error('Data foto bukti tidak valid.');
  }
  if (dataUrl.length > ACHIEVEMENT_IMAGE_MAX_CHARS + 20_000) {
    throw new Error('Ukuran gambar melebihi batas aman Firestore.');
  }

  const ref = doc(db, 'achievement_media', assetId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, {
        id: assetId,
        reportId: reportId.slice(0, 128),
        kind,
        dataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(ref, {
        dataUrl,
        updatedAt: serverTimestamp(),
      });
    }
  });
  writeLocalMedia(assetId, dataUrl);
}

export async function fetchAchievementMediaCloud(assetId: string): Promise<string> {
  const cleanId = String(assetId || '').trim();
  if (!cleanId) return '';
  try {
    const snap = await getDoc(doc(db, 'achievement_media', cleanId));
    if (snap.exists()) {
      const dataUrl = String(snap.data().dataUrl || '');
      if (dataUrl.startsWith('data:image/')) {
        writeLocalMedia(cleanId, dataUrl);
        return dataUrl;
      }
    }
  } catch {
    // fallback to local cache if offline
  }
  return readLocalMedia(cleanId);
}

export async function fetchStudentAchievementsByNisCloud(
  nis: string
): Promise<AchievementRecord[]> {
  const cleanNis = String(nis || '').trim();
  if (!cleanNis) return [];
  const reportId = await computeAchievementReportId(cleanNis);
  const shardId = getAchievementShardIdFromReportId(reportId);
  try {
    const snap = await getDoc(doc(db, 'achievement_shards', shardId));
    if (!snap.exists()) return [];
    const entries = (snap.data().entries ?? {}) as Record<string, unknown>;
    const list: AchievementRecord[] = [];
    Object.entries(entries).forEach(([entryId, raw]) => {
      const rec = sanitizeAchievementEntry(entryId, raw);
      if (rec && rec.reportId === reportId) {
        list.push(rec);
      }
    });
    return list.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  } catch {
    return [];
  }
}

export async function fetchStudentAchievementForSemesterCloud(
  nis: string,
  semester: string
): Promise<AchievementRecord | null> {
  const cleanNis = String(nis || '').trim();
  if (!cleanNis || !semester) return null;
  const reportId = await computeAchievementReportId(cleanNis);
  const semesterSlug = computeSemesterSlug(semester);
  const entryId = buildAchievementEntryId(reportId, semesterSlug);
  const shardId = getAchievementShardIdFromReportId(reportId);

  try {
    const snap = await getDoc(doc(db, 'achievement_shards', shardId));
    if (!snap.exists()) return null;
    const entries = (snap.data().entries ?? {}) as Record<string, unknown>;
    return sanitizeAchievementEntry(entryId, entries[entryId]);
  } catch {
    return null;
  }
}

export async function submitStudentAchievementCloud(params: {
  studentId: string;
  studentName: string;
  studentNis: string;
  className: string;
  semester: string;
  title: string;
  organizer: string;
  eventDate: string;
  categoryLabel: string;
  matchedMaterialCode: string;
  matchedMaterialName: string;
  tierId: AchievementTierId;
  certificateDataUrl: string;
  photoDataUrl: string;
}): Promise<AchievementRecord> {
  const cleanNis = String(params.studentNis || '').trim();
  const cleanTitle = String(params.title || '').trim();
  if (!cleanNis) throw new Error('NIS siswa tidak valid.');
  if (!cleanTitle) throw new Error('Nama kejuaraan wajib diisi.');

  const tier = getAchievementTier(params.tierId);
  const reportId = await computeAchievementReportId(cleanNis);
  const semesterSlug = computeSemesterSlug(params.semester);
  const shardId = getAchievementShardIdFromReportId(reportId);
  const entryId = buildAchievementEntryId(reportId, semesterSlug);
  const certificateAssetId = buildAchievementAssetId(reportId, semesterSlug, 'cert');
  const photoAssetId = buildAchievementAssetId(reportId, semesterSlug, 'photo');

  // Pre-check higher-tier rule before uploading images
  const shardRef = doc(db, 'achievement_shards', shardId);
  try {
    const preSnap = await getDoc(shardRef);
    if (preSnap.exists()) {
      const existingEntries = (preSnap.data().entries ?? {}) as Record<string, unknown>;
      const existingRec = sanitizeAchievementEntry(entryId, existingEntries[entryId]);
      if (existingRec && existingRec.status !== 'rejected' && tier.points <= existingRec.points) {
        throw new Error(
          `Kamu sudah mengunggah "${existingRec.tierLabel}" (${existingRec.points} poin) pada semester ini. Kamu hanya dapat menggantinya dengan prestasi yang tingkatannya lebih tinggi.`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('hanya dapat menggantinya')) {
      throw err;
    }
  }

  // Upload both compressed proof images first
  await Promise.all([
    saveAchievementMediaCloud({
      assetId: certificateAssetId,
      reportId,
      kind: 'cert',
      dataUrl: params.certificateDataUrl,
    }),
    saveAchievementMediaCloud({
      assetId: photoAssetId,
      reportId,
      kind: 'photo',
      dataUrl: params.photoDataUrl,
    }),
  ]);

  let savedRecord: AchievementRecord | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(shardRef);
    const existingEntries = snap.exists()
      ? ((snap.data().entries ?? {}) as Record<string, unknown>)
      : {};
    const prev = sanitizeAchievementEntry(entryId, existingEntries[entryId]);

    if (prev && prev.status !== 'rejected' && tier.points <= prev.points) {
      throw new Error(
        `Penggantian ditolak: "${prev.tierLabel}" (${prev.points} poin) masih lebih tinggi atau sama dengan pengajuan baru (${tier.points} poin).`
      );
    }

    // Preserve previous appliedBonuses if upgrading an already-approved achievement
    // so Admin can safely compute the delta / rollback when confirming the new higher tier!
    const carriedBonuses =
      prev && prev.status === 'approved' && prev.appliedBonuses
        ? sanitizeBonusMap(prev.appliedBonuses)
        : {};

    const record: AchievementRecord = {
      id: entryId,
      reportId,
      studentId: params.studentId.trim().slice(0, 128),
      studentName: params.studentName.trim().slice(0, 160),
      studentNis: cleanNis.slice(0, 64),
      className: params.className.trim().slice(0, 64),
      semester: params.semester.trim().slice(0, 80),
      semesterSlug,
      title: cleanTitle.slice(0, 180),
      organizer: params.organizer.trim().slice(0, 160),
      eventDate: params.eventDate.trim().slice(0, 32),
      categoryLabel: params.categoryLabel.trim().slice(0, 120),
      matchedMaterialCode: params.matchedMaterialCode.trim().slice(0, 64),
      matchedMaterialName: params.matchedMaterialName.trim().slice(0, 120),
      tierId: tier.id,
      tierLabel: tier.label,
      points: tier.points,
      certificateAssetId,
      photoAssetId,
      status: 'pending',
      adminNote: '',
      submittedAt: new Date().toISOString(),
      appliedBonuses: carriedBonuses,
    };

    savedRecord = record;

    if (!snap.exists()) {
      tx.set(shardRef, {
        id: shardId,
        entries: { [entryId]: record },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (
      !(entryId in existingEntries) &&
      Object.keys(existingEntries).length >= ACHIEVEMENT_SHARD_MAX_ENTRIES
    ) {
      throw new Error(
        'Kapasitas penyimpanan data prestasi pada shard ini penuh. Hubungi guru admin.'
      );
    }

    tx.update(shardRef, {
      [`entries.${entryId}`]: record,
      updatedAt: serverTimestamp(),
    });
  });

  if (!savedRecord) {
    throw new Error('Gagal menyimpan data prestasi.');
  }
  return savedRecord;
}

function buildAchievementsListFromShards(
  shardEntriesMap: Map<string, Record<string, unknown>>
): AchievementRecord[] {
  const list: AchievementRecord[] = [];
  shardEntriesMap.forEach((entries) => {
    Object.entries(entries).forEach(([entryId, raw]) => {
      const rec = sanitizeAchievementEntry(entryId, raw);
      if (rec) list.push(rec);
    });
  });
  return list.sort((a, b) => {
    // Pending first, then newest submittedAt
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (b.status === 'pending' && a.status !== 'pending') return 1;
    return b.submittedAt.localeCompare(a.submittedAt);
  });
}

export function subscribeAllAchievementsCloud(
  onUpdate: (records: AchievementRecord[]) => void
): Unsubscribe {
  const shardEntriesMap = new Map<string, Record<string, unknown>>();
  const unsubs: Unsubscribe[] = ACHIEVEMENT_SHARD_IDS.map((shardId) =>
    onSnapshot(
      doc(db, 'achievement_shards', shardId),
      (snap) => {
        if (snap.exists()) {
          shardEntriesMap.set(
            shardId,
            (snap.data().entries ?? {}) as Record<string, unknown>
          );
        } else {
          shardEntriesMap.delete(shardId);
        }
        onUpdate(buildAchievementsListFromShards(shardEntriesMap));
      },
      (err) => {
        console.warn(`Achievement shard ${shardId} listener warning:`, err);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeStudentAchievementsByNisCloud(
  nis: string,
  onUpdate: (records: AchievementRecord[]) => void
): Unsubscribe {
  let active = true;
  let unsub: Unsubscribe | null = null;

  void (async () => {
    const cleanNis = String(nis || '').trim();
    if (!cleanNis) return;
    const reportId = await computeAchievementReportId(cleanNis);
    if (!active) return;
    const shardId = getAchievementShardIdFromReportId(reportId);
    unsub = onSnapshot(
      doc(db, 'achievement_shards', shardId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate([]);
          return;
        }
        const entries = (snap.data().entries ?? {}) as Record<string, unknown>;
        const mine: AchievementRecord[] = [];
        Object.entries(entries).forEach(([entryId, raw]) => {
          const rec = sanitizeAchievementEntry(entryId, raw);
          if (rec && rec.reportId === reportId) {
            mine.push(rec);
          }
        });
        onUpdate(mine.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
      },
      () => {
        // silent listener warning
      }
    );
  })();

  return () => {
    active = false;
    unsub?.();
  };
}

/**
 * Admin-only review update (approve with appliedBonuses or reject with note).
 */
export async function reviewAchievementCloud(params: {
  record: AchievementRecord;
  status: 'approved' | 'rejected';
  matchedMaterialCode: string;
  matchedMaterialName: string;
  adminNote: string;
  reviewedBy: string;
  appliedBonuses: Record<string, number>;
}): Promise<AchievementRecord> {
  const { record } = params;
  const shardId = getAchievementShardIdFromReportId(record.reportId);
  const shardRef = doc(db, 'achievement_shards', shardId);

  const updated: AchievementRecord = {
    ...record,
    status: params.status,
    matchedMaterialCode: params.matchedMaterialCode.trim().slice(0, 64),
    matchedMaterialName: params.matchedMaterialName.trim().slice(0, 120),
    adminNote: params.adminNote.trim().slice(0, 500),
    reviewedAt: new Date().toISOString(),
    reviewedBy: params.reviewedBy.trim().slice(0, 120),
    appliedBonuses: sanitizeBonusMap(params.appliedBonuses),
  };

  await updateDoc(shardRef, {
    [`entries.${record.id}`]: updated,
    updatedAt: serverTimestamp(),
  });

  return updated;
}

/**
 * Admin-only deletion of an achievement record and its proof images.
 */
export async function deleteAchievementCloud(
  record: AchievementRecord
): Promise<void> {
  const shardId = getAchievementShardIdFromReportId(record.reportId);
  const shardRef = doc(db, 'achievement_shards', shardId);

  await updateDoc(shardRef, {
    [`entries.${record.id}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });

  const mediaDeletes: Promise<void>[] = [];
  if (record.certificateAssetId) {
    removeLocalMedia(record.certificateAssetId);
    mediaDeletes.push(
      deleteDoc(doc(db, 'achievement_media', record.certificateAssetId)).catch(() => undefined)
    );
  }
  if (record.photoAssetId) {
    removeLocalMedia(record.photoAssetId);
    mediaDeletes.push(
      deleteDoc(doc(db, 'achievement_media', record.photoAssetId)).catch(() => undefined)
    );
  }
  await Promise.all(mediaDeletes);
}
