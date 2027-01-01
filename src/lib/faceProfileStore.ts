import {
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { StudentFaceProfileRecord } from '../types.ts';
import {
  FACE_MODEL_VERSION,
  sanitizeFaceDescriptor,
} from '../utils/faceRecognition.ts';
import { db, sha256Hex } from './firebase.ts';

const FACE_SHARD_IDS = [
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

const FACE_SHARD_MAX_ENTRIES = 120;
const LOCAL_FACE_PREFIX = 'pjok_face_profile_v1:';

function getFaceShardIdFromReportId(reportId: string): string {
  const parsed = Number.parseInt(reportId.slice(0, 2), 16);
  const idx = Number.isFinite(parsed) ? parsed % 10 : 0;
  return `shard_${idx}`;
}

export async function computeStudentFaceReportId(nis: string): Promise<string> {
  const cleanNis = String(nis || '').trim();
  return sha256Hex(`smpn2pjok_${cleanNis}`);
}

function sanitizeFaceProfileEntry(
  reportId: string,
  raw: unknown
): StudentFaceProfileRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const descriptor = sanitizeFaceDescriptor(obj.descriptor);
  if (!descriptor) return null;
  const studentId =
    typeof obj.studentId === 'string' && obj.studentId.trim().length > 0
      ? obj.studentId.trim().slice(0, 128)
      : '';
  if (!studentId) return null;
  const sampleCountRaw = Number(obj.sampleCount);
  const sampleCount =
    Number.isFinite(sampleCountRaw) && sampleCountRaw >= 1
      ? Math.min(5, Math.round(sampleCountRaw))
      : 3;
  const enrolledBy = obj.enrolledBy === 'admin' ? 'admin' : 'student';
  const enrolledAt =
    typeof obj.enrolledAt === 'string' && obj.enrolledAt.trim().length > 0
      ? obj.enrolledAt.trim().slice(0, 64)
      : new Date().toISOString();
  const modelVersion =
    typeof obj.modelVersion === 'string' && obj.modelVersion.trim().length > 0
      ? obj.modelVersion.trim().slice(0, 64)
      : FACE_MODEL_VERSION;

  return {
    reportId,
    studentId,
    descriptor,
    sampleCount,
    modelVersion,
    enrolledBy,
    enrolledAt,
  };
}

function readLocalFaceProfile(reportId: string): StudentFaceProfileRecord | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_FACE_PREFIX}${reportId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeFaceProfileEntry(reportId, parsed);
  } catch {
    return null;
  }
}

function writeLocalFaceProfile(profile: StudentFaceProfileRecord): void {
  try {
    localStorage.setItem(
      `${LOCAL_FACE_PREFIX}${profile.reportId}`,
      JSON.stringify(profile)
    );
  } catch {
    // ignore quota errors
  }
}

function removeLocalFaceProfile(reportId: string): void {
  try {
    localStorage.removeItem(`${LOCAL_FACE_PREFIX}${reportId}`);
  } catch {
    // ignore
  }
}

/**
 * Fetches a single student's enrolled face profile from their shard (1 read).
 */
export async function fetchStudentFaceProfileCloud(
  nis: string
): Promise<StudentFaceProfileRecord | null> {
  const cleanNis = String(nis || '').trim();
  if (!cleanNis) return null;
  const reportId = await computeStudentFaceReportId(cleanNis);
  const shardId = getFaceShardIdFromReportId(reportId);
  try {
    const snap = await getDoc(doc(db, 'face_profile_shards', shardId));
    if (snap.exists()) {
      const entries = snap.data().entries as Record<string, unknown> | undefined;
      const entry = sanitizeFaceProfileEntry(reportId, entries?.[reportId]);
      if (entry) {
        writeLocalFaceProfile(entry);
        return entry;
      }
      // If shard exists and entry was deleted by Admin, clear stale local cache
      removeLocalFaceProfile(reportId);
      return null;
    }
    return readLocalFaceProfile(reportId);
  } catch {
    return readLocalFaceProfile(reportId);
  }
}

/**
 * Atomically saves (upserts) a single student's normalized 128-D face descriptor
 * into their assigned shard inside /face_profile_shards.
 */
export async function saveStudentFaceProfileCloud(params: {
  nis: string;
  studentId: string;
  descriptor: number[];
  sampleCount: number;
  enrolledBy: 'student' | 'admin';
}): Promise<StudentFaceProfileRecord> {
  const cleanNis = String(params.nis || '').trim();
  const cleanStudentId = String(params.studentId || '').trim();
  if (!cleanNis || !cleanStudentId) {
    throw new Error('NIS atau ID siswa tidak valid.');
  }
  const cleanDescriptor = sanitizeFaceDescriptor(params.descriptor);
  if (!cleanDescriptor) {
    throw new Error('Data ciri wajah (descriptor) tidak valid.');
  }

  const reportId = await computeStudentFaceReportId(cleanNis);
  const shardId = getFaceShardIdFromReportId(reportId);
  const shardRef = doc(db, 'face_profile_shards', shardId);

  const record: StudentFaceProfileRecord = {
    reportId,
    studentId: cleanStudentId.slice(0, 128),
    descriptor: cleanDescriptor,
    sampleCount: Math.max(1, Math.min(5, Math.round(params.sampleCount))),
    modelVersion: FACE_MODEL_VERSION,
    enrolledBy: params.enrolledBy,
    enrolledAt: new Date().toISOString(),
  };

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(shardRef);
    if (!snap.exists()) {
      tx.set(shardRef, {
        id: shardId,
        entries: { [reportId]: record },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existingEntries = (snap.data().entries ?? {}) as Record<string, unknown>;
    if (!(reportId in existingEntries) && Object.keys(existingEntries).length >= FACE_SHARD_MAX_ENTRIES) {
      throw new Error(
        'Kapasitas penyimpanan data wajah pada shard ini penuh. Hubungi guru admin.'
      );
    }

    tx.update(shardRef, {
      [`entries.${reportId}`]: record,
      updatedAt: serverTimestamp(),
    });
  });

  writeLocalFaceProfile(record);
  return record;
}

/**
 * Deletes a student's enrolled face profile from Firestore (Admin-only per rules).
 */
export async function deleteStudentFaceProfileCloud(
  nis: string
): Promise<void> {
  const cleanNis = String(nis || '').trim();
  if (!cleanNis) return;
  const reportId = await computeStudentFaceReportId(cleanNis);
  const shardId = getFaceShardIdFromReportId(reportId);
  const shardRef = doc(db, 'face_profile_shards', shardId);

  try {
    await updateDoc(shardRef, {
      [`entries.${reportId}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Re-throw permission errors so Admin UI surfaces them honestly
    throw err;
  } finally {
    removeLocalFaceProfile(reportId);
  }
}

/**
 * Parses all shard snapshots into a Map keyed by studentId.
 */
function buildFaceProfileMapFromEntries(
  shardEntriesMap: Map<string, Record<string, unknown>>
): Map<string, StudentFaceProfileRecord> {
  const byStudentId = new Map<string, StudentFaceProfileRecord>();
  shardEntriesMap.forEach((entries) => {
    Object.entries(entries).forEach(([reportId, raw]) => {
      const clean = sanitizeFaceProfileEntry(reportId, raw);
      if (clean) {
        const existing = byStudentId.get(clean.studentId);
        if (!existing || clean.enrolledAt >= existing.enrolledAt) {
          byStudentId.set(clean.studentId, clean);
        }
      }
    });
  });
  return byStudentId;
}

/**
 * Loads all enrolled face profiles in 10 parallel shard reads.
 */
export async function fetchAllFaceProfilesCloud(): Promise<
  Map<string, StudentFaceProfileRecord>
> {
  const shardEntriesMap = new Map<string, Record<string, unknown>>();
  await Promise.all(
    FACE_SHARD_IDS.map(async (shardId) => {
      try {
        const snap = await getDoc(doc(db, 'face_profile_shards', shardId));
        if (snap.exists()) {
          shardEntriesMap.set(
            shardId,
            (snap.data().entries ?? {}) as Record<string, unknown>
          );
        }
      } catch {
        // ignore missing or offline shard
      }
    })
  );
  return buildFaceProfileMapFromEntries(shardEntriesMap);
}

/**
 * Subscribes in real time to all 10 face profile shards so new student enrollments
 * appear instantly inside Admin Face Scan without reloading.
 */
export function subscribeFaceProfilesCloud(
  onUpdate: (profilesByStudentId: Map<string, StudentFaceProfileRecord>) => void
): Unsubscribe {
  const shardEntriesMap = new Map<string, Record<string, unknown>>();
  const unsubs: Unsubscribe[] = FACE_SHARD_IDS.map((shardId) =>
    onSnapshot(
      doc(db, 'face_profile_shards', shardId),
      (snap) => {
        if (snap.exists()) {
          shardEntriesMap.set(
            shardId,
            (snap.data().entries ?? {}) as Record<string, unknown>
          );
        } else {
          shardEntriesMap.delete(shardId);
        }
        onUpdate(buildFaceProfileMapFromEntries(shardEntriesMap));
      },
      (err) => {
        console.warn(`Face profile shard ${shardId} listener warning:`, err);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}
