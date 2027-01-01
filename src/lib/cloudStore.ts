import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import { cacheResolvedMedia } from '../components/CloudImage.tsx';
import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  AttendanceRecord,
  DeviceCategory,
  ExamAttemptRecord,
  ExamQuestion,
  ExamQuestionStat,
  ExamSettings,
  FutsalGenderCategory,
  FutsalRegistrationRecord,
  GradeRecord,
  LmsModule,
  LmsModuleProgress,
  MaterialCode,
  MaterialDefinition,
  NotificationRecord,
  PjokAgendaEntry,
  PjokScheduleEntry,
  PublicExamPayload,
  PublicLmsPayload,
  PublicOverviewResponse,
  PublicSchedulePayload,
  SchoolSettings,
  StudentOnlineActivity,
  StudentPortalPayload,
  StudentPresenceRecord,
  StudentRecord,
  TkjAssessmentRecord,
  TkjConfig,
  TopStudentOverviewItem,
  VisitorDailyStats,
  VisitorLogEvent,
  VisitorPageKey,
  VisitorStatsSummary,
} from '../types.ts';
import {
  createDefaultPjokSchedules,
  normalizePjokAgendaEntry,
  normalizePjokAgendaList,
  normalizePjokScheduleList,
  readLocalAdminAgendas,
  saveLocalAdminAgendas,
  saveLocalPublicSchedule,
  sortPjokAgendaEntries,
} from '../utils/pjokSchedule.ts';
import {
  cloneDefaultTkjConfig,
  normalizeTkjConfig,
  recomputeTkjRecordScores,
} from '../utils/tkjAssessment.ts';
import {
  resolveHomeroomName,
  resolveHomeroomWhatsapp,
} from '../utils/homeroomTeachers.ts';
import {
  STUDENT_PRESENCE_ONLINE_TTL_MS,
  createEmptyVisitorDailyStats,
  createEmptyVisitorStatsSummary,
  mergeStudentPresenceMaps,
  normalizeDeviceCategory,
  normalizeStudentActivity,
  normalizeVisitorPageKey,
  parsePresenceTimestamp,
} from '../utils/presence.ts';
import {
  mergeFutsalRegistrationLists,
  readLocalFutsalRegistrations,
  saveLocalFutsalRegistrations,
} from './cloudAdminOperations.ts';
import { loadCloudExtras } from './cloudExtras.ts';
import {
  DEFAULT_CLASS_KKM,
  DEFAULT_SEED_SCORE,
  DEFAULT_SEMESTERS,
  PJOK_MATERIALS,
  analyzeTalent,
  computeAttendanceRate,
  computeFutStats,
  extractActiveClasses,
  getDefaultMaterialList,
  hasLegacyDefaultMaterials,
  isFactorySeedGrade,
  isLegacy18SeedStudents,
  isOldDeterministicSeedGrades,
  isOutdatedDefaultMaterials,
  isPrevious7DefaultMaterials,
  migrateLegacyGrades,
  normalizeClassKkmMap,
  normalizeMaterialList,
  normalizeSemesterMaterialsMap,
  reconcileAllGradesConsistency,
  resolveActiveMaterialsForSemester,
  resolveMaterialCodeAlias,
  stripSeedDefaultAttendance,
} from '../utils/athleteAnalytics.ts';
import {
  DEFAULT_EXAM_QUESTIONS,
  DEFAULT_EXAM_SETTINGS,
  normalizeExamQuestionList,
  normalizeExamSettings,
} from '../utils/examBank.ts';
import { buildAutoGradeDescription } from '../utils/gradeDescription.ts';
import {
  DEFAULT_LMS_MODULES,
  computeStudentLmsSummary,
  mergeStudentLmsProgressMaps,
  normalizeLmsModuleList,
} from '../utils/lmsDefaults.ts';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  sanitizeFirestoreId,
  sha256Hex,
} from './firebase.ts';

export const AUTHORIZED_ADMIN_EMAIL = 'galihcipta22@gmail.com';
export const CLOUD_ADMIN_TOKEN = 'cloud-admin:galihpjok26';

export function isCloudAdminToken(token: string | undefined | null): boolean {
  return typeof token === 'string' && token.startsWith('cloud-admin:');
}

const DEFAULT_KKM = 78;
const LEGACY_TEACHER_NIP = '19920514 201903 1 008';
const CURRENT_TEACHER_NIP = '19890526 202221 1 006';
const FIRESTORE_BATCH_LIMIT = 180;
const REPORT_BATCH_LIMIT = 40;
const CREATE_WITH_EXISTS_BATCH_LIMIT = 15;
const BATCH_WAVE_CONCURRENCY = 3;
const BATCH_PACE_MS = 100;

function pauseBatchPace(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, BATCH_PACE_MS));
}

function createSmartBatchQueue(
  label: string,
  maxOps = FIRESTORE_BATCH_LIMIT,
  maxCreateWithExists = CREATE_WITH_EXISTS_BATCH_LIMIT
) {
  const batches: Array<{
    batch: ReturnType<typeof writeBatch>;
    ops: number;
    createExistsOps: number;
  }> = [];

  const getActive = (isCreateWithExists: boolean) => {
    const last = batches[batches.length - 1];
    if (
      !last ||
      last.ops >= maxOps ||
      (isCreateWithExists && last.createExistsOps >= maxCreateWithExists)
    ) {
      const next = { batch: writeBatch(db), ops: 0, createExistsOps: 0 };
      batches.push(next);
      return next;
    }
    return last;
  };

  return {
    addSet(
      ref: DocumentReference,
      data: Record<string, unknown>,
      usesExistsRule = true
    ) {
      const entry = getActive(usesExistsRule);
      entry.batch.set(ref, data);
      entry.ops += 1;
      if (usesExistsRule) entry.createExistsOps += 1;
    },
    addUpdate(ref: DocumentReference, data: Record<string, unknown>) {
      const entry = getActive(false);
      entry.batch.update(ref, data);
      entry.ops += 1;
    },
    addDelete(ref: DocumentReference) {
      const entry = getActive(false);
      entry.batch.delete(ref);
      entry.ops += 1;
    },
    async commitAll(waveSize = BATCH_WAVE_CONCURRENCY) {
      for (let i = 0; i < batches.length; i += waveSize) {
        const wave = batches.slice(i, i + waveSize);
        await Promise.all(
          wave.map((entry, idx) =>
            withCloudRetry(
              () => entry.batch.commit(),
              batches.length > 1 ? `${label}_b${i + idx + 1}` : label
            )
          )
        );
        if (i + waveSize < batches.length) {
          await pauseBatchPace();
        }
      }
    },
  };
}

function isNonRetryableFirestoreError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /permission-denied|insufficient permissions|unauthenticated|resource-exhausted|quota|invalid-argument|unsupported field value|not-found|already-exists/i.test(
    msg
  );
}

function wrapCloudStageError(err: unknown, label: string): Error {
  const raw = err instanceof Error ? err.message : String(err);
  const prefix = `[${label}]`;
  const msg = raw.includes(prefix) ? raw : `${prefix} ${raw}`;
  return new Error(msg);
}

async function withCloudRetry<T>(
  fn: () => Promise<T>,
  label: string,
  maxAttempts = 3
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (isNonRetryableFirestoreError(err) || attempt === maxAttempts) {
        throw wrapCloudStageError(err, label);
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        /unavailable|deadline-exceeded|aborted|internal|unknown|cancelled|network|failed to fetch|offline|timeout|reset/i.test(
          msg
        );
      if (!isTransient) {
        throw wrapCloudStageError(err, label);
      }
      console.warn(
        `Cloud Firestore transient retry (${attempt}/${maxAttempts}) [${label}]:`,
        msg
      );
      await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
    }
  }
  throw wrapCloudStageError(lastError, label);
}

export function formatCloudSyncWarning(
  rawMsg: string,
  context: 'load' | 'grade'
): string {
  let stageTag = '';
  let coreMsg = (rawMsg || '').trim();

  const bracketMatch = coreMsg.match(/^\[([a-zA-Z0-9_:-]+)\]\s*(.*)$/s);
  if (bracketMatch) {
    stageTag = bracketMatch[1];
    coreMsg = bracketMatch[2].trim();
  }

  if (coreMsg.startsWith('{') && coreMsg.includes('"error"')) {
    try {
      const parsed = JSON.parse(coreMsg) as {
        error?: unknown;
        operationType?: unknown;
        path?: unknown;
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        const op =
          typeof parsed.operationType === 'string' ? parsed.operationType : '';
        const path = typeof parsed.path === 'string' ? parsed.path : '';
        const parsedStage = [op, path].filter(Boolean).join(' ');
        if (!stageTag && parsedStage) stageTag = parsedStage;
        coreMsg = parsed.error.trim();
      }
    } catch {
      // keep raw coreMsg if not valid JSON
    }
  }

  const compactCore = coreMsg.replace(/\s+/g, ' ').slice(0, 95);
  const detailParts = [stageTag ? `[${stageTag}]` : '', compactCore].filter(
    Boolean
  );
  const detailSuffix =
    detailParts.length > 0 ? ` (Detail: ${detailParts.join(' ')})` : '';

  if (/quota|resource-exhausted/i.test(coreMsg)) {
    return context === 'load'
      ? 'Batas kuota harian Cloud Firestore tercapai (reset otomatis keesokan hari), sehingga data ditampilkan dari server lokal. Semua data siswa & nilai tetap aman.'
      : 'Batas kuota harian Cloud Firestore tercapai saat menyinkronkan nilai (reset otomatis keesokan hari). Data tetap aman tersimpan di server lokal.';
  }

  if (/permission-denied|insufficient permissions|unauthenticated/i.test(coreMsg)) {
    return `Izin akun Admin Cloud Firestore ditolak atau sesi Google kedaluwarsa. Klik "Hubungkan Cloud Google" dengan akun ${AUTHORIZED_ADMIN_EMAIL}${detailSuffix}.`;
  }

  if (/invalid-argument|unsupported field value/i.test(coreMsg)) {
    return `Format data ditolak Cloud Firestore saat menyinkronkan nilai${detailSuffix}.`;
  }

  if (
    /unavailable|deadline-exceeded|timeout|network|failed to fetch|offline|aborted|unknown|cancelled/i.test(
      coreMsg
    )
  ) {
    return context === 'load'
      ? `Koneksi atau waktu tunggu Cloud Firestore habis saat menyinkronkan. Klik "Sinkronkan Ulang Cloud" di header untuk mencoba lagi${detailSuffix}.`
      : `Koneksi ke Cloud Firestore terputus atau timeout saat menyinkronkan nilai. Klik "Sinkronkan Ulang Cloud" di header untuk menyinkronkan ke semua perangkat${detailSuffix}.`;
  }

  return context === 'load'
    ? `Sinkronisasi Cloud Firestore sementara tertunda. Data ditampilkan dari database server lokal${detailSuffix}.`
    : `Sinkronisasi nilai ke Cloud Firestore tertunda. Klik "Sinkronkan Ulang Cloud" di header untuk menyinkronkan ke semua perangkat${detailSuffix}.`;
}

function clampOptionalScore(val: number | null | undefined): number | null {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(0, Math.min(100, Math.round(val)))
    : null;
}

function normalizeTeacherNip(nip: unknown): string {
  const value = String(nip ?? '');
  return value === LEGACY_TEACHER_NIP ? CURRENT_TEACHER_NIP : value;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out as T;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(
    val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      Object.getPrototypeOf(val) === Object.prototype
  );
}

function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : null) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

function stableEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!stableEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const aKeys = Object.keys(a).filter((k) => a[k] !== undefined);
    const bKeys = Object.keys(b).filter((k) => b[k] !== undefined);
    if (aKeys.length !== bKeys.length) return false;
    for (const k of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!stableEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

export function isFirebaseAdminReady(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === AUTHORIZED_ADMIN_EMAIL
  );
}

export async function signInAdminWithGoogle(
  displayName = 'Galih Cipta Setia, S.Pd.'
): Promise<{ uid: string; email: string }> {
  const current = auth.currentUser;
  let user = current;
  if (
    !user ||
    !user.emailVerified ||
    user.email?.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL
  ) {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      user = cred.user;
    } catch (popupErr) {
      const code =
        typeof (popupErr as { code?: unknown })?.code === 'string'
          ? (popupErr as { code: string }).code
          : '';
      if (code === 'auth/popup-blocked') {
        throw new Error(
          'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba masuk kembali.'
        );
      }
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        throw new Error('Jendela login Google ditutup sebelum proses masuk selesai.');
      }
      if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        throw new Error(
          `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan domain tersebut di Firebase Console → Authentication → Settings → Authorized domains.`
        );
      }
      if (code === 'auth/network-request-failed') {
        throw new Error(
          'Koneksi ke Google Authentication gagal. Periksa koneksi internet Anda lalu coba lagi.'
        );
      }
      throw popupErr;
    }
  }

  if (!user || !user.email) {
    throw new Error('Login Google tidak mengembalikan alamat email.');
  }
  if (!user.emailVerified) {
    throw new Error('Email akun Google belum terverifikasi.');
  }
  if (user.email.toLowerCase() !== AUTHORIZED_ADMIN_EMAIL) {
    await signOut(auth);
    throw new Error(
      `Akun ${user.email} bukan admin guru PJOK terdaftar (${AUTHORIZED_ADMIN_EMAIL}).`
    );
  }

  // Ensure /admins/{uid} document exists
  const adminRef = doc(db, 'admins', user.uid);
  try {
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid: user.uid,
        email: user.email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(adminRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
  }

  return { uid: user.uid, email: user.email };
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export async function uploadMediaAssetIfDataUrl(
  rawUrl: string | undefined,
  kind: 'photo' | 'qr' | 'logo' | 'hero'
): Promise<string> {
  const value = (rawUrl ?? '').trim();
  if (!value) return '';
  if (!value.startsWith('data:')) return value;

  if (value.length > 470000) {
    throw new Error(
      'Ukuran file gambar melebihi batas aman penyimpanan cloud (maksimal ~350KB setelah kompresi). Gunakan gambar beresolusi lebih kecil.'
    );
  }

  const user = auth.currentUser;
  if (!user) return value;

  const mimeMatch = /^data:([^;]+);base64,/.exec(value);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const digest = await sha256Hex(`${kind}:${value}`);
  const assetId = sanitizeFirestoreId(`asset-${kind}-${digest.slice(0, 24)}`);
  const mediaRef = `firestore-media://${assetId}`;
  cacheResolvedMedia(mediaRef, value);

  const ref = doc(db, 'media_assets', assetId);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: assetId,
        kind,
        mimeType,
        dataUrl: value,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `media_assets/${assetId}`);
  }

  return mediaRef;
}

const DEFAULT_HERO_IMAGE_URL =
  '/src/assets/images/hero_sports_arena_1794923888842.jpg';

function buildPublicSettings(
  settings: SchoolSettings,
  includeHero = true
): SchoolSettings {
  const base: SchoolSettings = {
    schoolName: settings.schoolName,
    teacherName: settings.teacherName,
    teacherNip: settings.teacherNip || '',
    principalName: settings.principalName || '',
    principalNip: settings.principalNip || '',
    schoolAddress: settings.schoolAddress || '',
    activeSemester: settings.activeSemester,
    logoUrl: settings.logoUrl || '',
    whatsappGatewayUrl: '',
    whatsappGatewayToken: '',
    socialLinks: {
      instagram: settings.socialLinks?.instagram || '',
      youtube: settings.socialLinks?.youtube || '',
      facebook: settings.socialLinks?.facebook || '',
      tiktok: settings.socialLinks?.tiktok || '',
    },
    lmsMenuEnabled: settings.lmsMenuEnabled !== false,
    futsalMenuEnabled: settings.futsalMenuEnabled !== false,
    pjokScheduleMenuEnabled: settings.pjokScheduleMenuEnabled !== false,
  };
  if (includeHero) {
    base.heroImageUrl = settings.heroImageUrl?.trim() || DEFAULT_HERO_IMAGE_URL;
  }
  return base;
}

function computeOverviewSnapshot(params: {
  settings: SchoolSettings;
  students: StudentRecord[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  materials: MaterialDefinition[];
  semesters: string[];
  semesterKkm: Record<string, number>;
  classKkm: Record<string, number>;
  semesterMaterials?: Record<string, MaterialCode[]>;
  availableClasses: string[];
  selectedClass: string;
  selectedSemester: string;
}): PublicOverviewResponse {
  const {
    settings,
    students,
    grades,
    attendance,
    materials,
    semesters,
    semesterKkm,
    classKkm,
    semesterMaterials,
    availableClasses,
    selectedClass,
    selectedSemester,
  } = params;

  const activeSemMaterials = resolveActiveMaterialsForSemester(
    materials,
    semesterMaterials,
    selectedSemester
  );
  const activeSemCodeSet = new Set(
    activeSemMaterials.map((m) => resolveMaterialCodeAlias(m.code))
  );

  const filteredStudents =
    selectedClass === 'Semua Kelas'
      ? students
      : students.filter((s) => s.className === selectedClass);
  const filteredIds = new Set(filteredStudents.map((s) => s.id));

  const studentComposites: number[] = [];
  const studentPraktiks: number[] = [];
  const studentPengetahuans: number[] = [];

  filteredStudents.forEach((student) => {
    const sGrades = grades.filter(
      (g) =>
        g.studentId === student.id &&
        g.semester === selectedSemester &&
        activeSemCodeSet.has(resolveMaterialCodeAlias(g.materialCode))
    );
    const pVals = sGrades
      .map((g) => g.praktikScore)
      .filter((v): v is number => typeof v === 'number');
    const kVals = sGrades
      .map((g) => g.pengetahuanScore)
      .filter((v): v is number => typeof v === 'number');
    if (pVals.length > 0 && kVals.length > 0) {
      const avgP = pVals.reduce((sum, v) => sum + v, 0) / pVals.length;
      const avgK = kVals.reduce((sum, v) => sum + v, 0) / kVals.length;
      studentPraktiks.push(avgP);
      studentPengetahuans.push(avgK);
      studentComposites.push((avgP + avgK) / 2);
    } else if (pVals.length > 0 || kVals.length > 0) {
      const avgP = pVals.length
        ? pVals.reduce((sum, v) => sum + v, 0) / pVals.length
        : 0;
      const avgK = kVals.length
        ? kVals.reduce((sum, v) => sum + v, 0) / kVals.length
        : 0;
      if (pVals.length) studentPraktiks.push(avgP);
      if (kVals.length) studentPengetahuans.push(avgK);
      studentComposites.push(
        pVals.length && kVals.length ? (avgP + avgK) / 2 : avgP || avgK
      );
    }
  });

  const highestScore =
    studentComposites.length > 0
      ? Math.round(Math.max(...studentComposites))
      : 0;
  const lowestScore =
    studentComposites.length > 0
      ? Math.round(Math.min(...studentComposites))
      : 0;
  const averageScore =
    studentComposites.length > 0
      ? Math.round(
          studentComposites.reduce((a, b) => a + b, 0) /
            studentComposites.length
        )
      : 0;
  const averagePraktik =
    studentPraktiks.length > 0
      ? Math.round(
          studentPraktiks.reduce((a, b) => a + b, 0) /
            studentPraktiks.length
        )
      : 0;
  const averagePengetahuan =
    studentPengetahuans.length > 0
      ? Math.round(
          studentPengetahuans.reduce((a, b) => a + b, 0) /
            studentPengetahuans.length
        )
      : 0;

  const scopedAttendance = attendance.filter((a) =>
    filteredIds.has(a.studentId)
  );
  const attendanceRate = computeAttendanceRate(scopedAttendance);

  const semesterHistory = semesters.map((semester) => {
    const semCodeSet = new Set(
      resolveActiveMaterialsForSemester(
        materials,
        semesterMaterials,
        semester
      ).map((m) => resolveMaterialCodeAlias(m.code))
    );
    const sGrades = grades.filter(
      (g) =>
        g.semester === semester &&
        filteredIds.has(g.studentId) &&
        semCodeSet.has(resolveMaterialCodeAlias(g.materialCode))
    );
    const pVals = sGrades
      .map((g) => g.praktikScore)
      .filter((v): v is number => typeof v === 'number');
    const kVals = sGrades
      .map((g) => g.pengetahuanScore)
      .filter((v): v is number => typeof v === 'number');
    if (pVals.length === 0 && kVals.length === 0) {
      return { semester, avgPraktik: 0, avgPengetahuan: 0, avgTotal: 0 };
    }
    const avgP = pVals.length
      ? Math.round(pVals.reduce((sum, v) => sum + v, 0) / pVals.length)
      : 0;
    const avgK = kVals.length
      ? Math.round(kVals.reduce((sum, v) => sum + v, 0) / kVals.length)
      : 0;
    return {
      semester,
      avgPraktik: avgP,
      avgPengetahuan: avgK,
      avgTotal: Math.round((avgP + avgK) / 2),
    };
  });

  const classComparison = availableClasses.map((cls) => {
    const clsStudents = students.filter((s) => s.className === cls);
    const clsComposites: number[] = [];
    const clsPraktiks: number[] = [];
    const clsK: number[] = [];
    clsStudents.forEach((st) => {
      const stGrades = grades.filter(
        (g) =>
          g.studentId === st.id &&
          g.semester === selectedSemester &&
          activeSemCodeSet.has(resolveMaterialCodeAlias(g.materialCode))
      );
      const pVals = stGrades
        .map((g) => g.praktikScore)
        .filter((v): v is number => typeof v === 'number');
      const kVals = stGrades
        .map((g) => g.pengetahuanScore)
        .filter((v): v is number => typeof v === 'number');
      if (pVals.length > 0 || kVals.length > 0) {
        const p = pVals.length
          ? pVals.reduce((a, b) => a + b, 0) / pVals.length
          : 0;
        const k = kVals.length
          ? kVals.reduce((a, b) => a + b, 0) / kVals.length
          : 0;
        if (pVals.length) clsPraktiks.push(p);
        if (kVals.length) clsK.push(k);
        clsComposites.push(
          pVals.length && kVals.length ? (p + k) / 2 : p || k
        );
      }
    });
    return {
      className: cls,
      avgPraktik:
        clsPraktiks.length > 0
          ? Math.round(
              clsPraktiks.reduce((a, b) => a + b, 0) / clsPraktiks.length
            )
          : 0,
      avgPengetahuan:
        clsK.length > 0
          ? Math.round(clsK.reduce((a, b) => a + b, 0) / clsK.length)
          : 0,
      highest:
        clsComposites.length > 0 ? Math.round(Math.max(...clsComposites)) : 0,
      lowest:
        clsComposites.length > 0 ? Math.round(Math.min(...clsComposites)) : 0,
      studentCount: clsStudents.length,
    };
  }).filter((c) => c.studentCount > 0);

  const materialBreakdown = activeSemMaterials.map((mat) => {
    const mGrades = grades.filter(
      (g) =>
        g.semester === selectedSemester &&
        g.materialCode === mat.code &&
        filteredIds.has(g.studentId)
    );
    const pVals = mGrades
      .map((g) => g.praktikScore)
      .filter((v): v is number => typeof v === 'number');
    const kVals = mGrades
      .map((g) => g.pengetahuanScore)
      .filter((v): v is number => typeof v === 'number');
    return {
      materialCode: mat.code,
      materialName: mat.name,
      avgPraktik:
        pVals.length > 0
          ? Math.round(pVals.reduce((s, v) => s + v, 0) / pVals.length)
          : 0,
      avgPengetahuan:
        kVals.length > 0
          ? Math.round(kVals.reduce((s, v) => s + v, 0) / kVals.length)
          : 0,
    };
  });

  const buildTop5ForMaterial = (matCode: string): TopStudentOverviewItem[] => {
    return filteredStudents
      .map((stu) => {
        const stuGrades = grades.filter(
          (g) =>
            g.studentId === stu.id &&
            g.semester === selectedSemester &&
            (matCode === 'ALL'
              ? activeSemCodeSet.has(resolveMaterialCodeAlias(g.materialCode))
              : g.materialCode === matCode)
        );
        const pVals = stuGrades
          .map((g) => g.praktikScore)
          .filter((v): v is number => typeof v === 'number');
        const kVals = stuGrades
          .map((g) => g.pengetahuanScore)
          .filter((v): v is number => typeof v === 'number');
        if (matCode === 'ALL') {
          if (pVals.length === 0 && kVals.length === 0) return null;
        } else if (pVals.length === 0 && !kVals.some((v) => v > 0)) {
          return null;
        }

        const avgP = pVals.length
          ? Math.round(pVals.reduce((sum, v) => sum + v, 0) / pVals.length)
          : null;
        const avgK = kVals.length
          ? Math.round(kVals.reduce((sum, v) => sum + v, 0) / kVals.length)
          : null;
        const avgCombined =
          avgP !== null && avgK !== null
            ? Math.round((avgP + avgK) / 2)
            : (avgP ?? avgK);
        if (avgCombined === null) return null;

        const bestMatGrade = [...stuGrades]
          .map((g) => {
            const p = g.praktikScore;
            const k = g.pengetahuanScore;
            const mAvg =
              p !== null && k !== null ? (p + k) / 2 : (p ?? k ?? -1);
            return { name: g.materialName, mAvg };
          })
          .sort((a, b) => b.mAvg - a.mAvg)[0];

        const firstName = stu.name.split(' ')[0];
        return {
          name: stu.name,
          shortName:
            firstName.length > 10 ? `${firstName.slice(0, 9)}.` : firstName,
          className: stu.className,
          avgPraktik: avgP,
          avgPengetahuan: avgK,
          avgCombined,
          bestMaterialName:
            bestMatGrade && bestMatGrade.mAvg >= 0 ? bestMatGrade.name : '-',
        };
      })
      .filter((item): item is TopStudentOverviewItem => item !== null)
      .sort(
        (a, b) =>
          b.avgCombined - a.avgCombined ||
          (b.avgPraktik ?? 0) - (a.avgPraktik ?? 0) ||
          (b.avgPengetahuan ?? 0) - (a.avgPengetahuan ?? 0)
      )
      .slice(0, 5);
  };

  const top5ByMaterial: Record<string, TopStudentOverviewItem[]> = {
    ALL: buildTop5ForMaterial('ALL'),
  };
  activeSemMaterials.forEach((mat) => {
    top5ByMaterial[mat.code] = buildTop5ForMaterial(mat.code);
  });

  return {
    settings: buildPublicSettings(settings),
    availableClasses,
    availableSemesters: semesters,
    semesterKkm,
    classKkm,
    availableMaterials: activeSemMaterials.map((m) => ({
      code: m.code as MaterialCode,
      name: m.name,
      ...(m.kktp !== undefined ? { kktp: m.kktp } : {}),
      ...(m.description ? { description: m.description } : {}),
    })),
    ...(semesterMaterials ? { semesterMaterials } : {}),
    selectedClass,
    selectedSemester,
    summary: {
      totalStudents: filteredStudents.length,
      highestScore,
      lowestScore,
      averageScore,
      averagePraktik,
      averagePengetahuan,
      attendanceRate,
    },
    semesterHistory,
    classComparison,
    materialBreakdown,
    top5ByMaterial,
  };
}

function buildStudentReportPayload(params: {
  student: StudentRecord;
  settings: SchoolSettings;
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  notifications: NotificationRecord[];
  semesters: string[];
  semesterKkm: Record<string, number>;
  classKkm: Record<string, number>;
  materials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  lmsModules?: LmsModule[];
  lmsProgress?: Record<string, LmsModuleProgress>;
  tkjConfig?: TkjConfig;
  tkjRecords?: TkjAssessmentRecord[];
  attendanceUpdatedAt?: string;
}): StudentPortalPayload {
  const {
    student,
    settings,
    grades,
    attendance,
    notifications,
    semesters,
    semesterKkm,
    classKkm,
    materials,
    semesterMaterials,
    lmsModules,
    lmsProgress,
    tkjConfig,
    tkjRecords,
    attendanceUpdatedAt,
  } = params;

  const sGrades = grades.filter((g) => g.studentId === student.id);
  const sTkjRecords = (tkjRecords ?? [])
    .filter((r) => r.studentId === student.id)
    .map((r) => recomputeTkjRecordScores(r, student.gender, tkjConfig));
  const sAttendance = attendance
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    .map((a) => ({
      id: a.id,
      studentId: a.studentId,
      date: a.date,
      time: a.time,
      status: a.status,
      method: a.method,
      whatsappNotified: Boolean(a.whatsappNotified),
      whatsappMessage: '',
      behaviorGrade:
        a.behaviorGrade === 'A' ||
        a.behaviorGrade === 'B' ||
        a.behaviorGrade === 'C' ||
        a.behaviorGrade === 'D'
          ? a.behaviorGrade
          : 'B',
      ...(a.behaviorNote ? { behaviorNote: String(a.behaviorNote).slice(0, 400) } : {}),
      ...(a.materialTopic ? { materialTopic: String(a.materialTopic).slice(0, 160) } : {}),
    }));
  void notifications;
  const sNotifs: NotificationRecord[] = [];

  const activeSem = settings.activeSemester || semesters[0] || '';
  const activeSemMaterials = resolveActiveMaterialsForSemester(
    materials,
    semesterMaterials,
    activeSem
  );
  const futStats = computeFutStats(
    student,
    sGrades,
    sAttendance,
    activeSem,
    activeSemMaterials,
    sTkjRecords,
    tkjConfig
  );
  const activeSemGrades = sGrades.filter((g) => g.semester === activeSem);
  const talent = analyzeTalent(student, activeSemGrades, sAttendance, futStats);

  const cleanGrades = sGrades.map((g) => stripUndefined({ ...g }));
  const publishedLmsModules = lmsModules
    ? normalizeLmsModuleList(lmsModules).filter((m) => m.isPublished)
    : undefined;

  return sanitizeForFirestore({
    student: {
      id: student.id,
      nis: student.nis,
      name: student.name,
      className: student.className,
      gender: student.gender,
      rfidUid: student.rfidUid,
      parentName: 'Wali Murid Terdaftar',
      parentWhatsapp: 'Terlindungi Privasi',
      photoUrl: student.photoUrl || '',
      qrCodeValue: student.qrCodeValue || `SMPN2PJOK:${student.nis}`,
      qrImageUrl: student.qrImageUrl || '',
      primarySportInterest: resolveHomeroomName(
        student.className,
        student.primarySportInterest
      ),
      nonAcademicActivity: resolveHomeroomWhatsapp(
        student.className,
        student.nonAcademicActivity
      ),
    },
    settings: buildPublicSettings(settings, false),
    grades: cleanGrades,
    attendance: sAttendance,
    notifications: sNotifs,
    availableSemesters: semesters,
    semesterKkm,
    classKkm,
    availableMaterials: materials.map((m) => ({
      code: m.code as MaterialCode,
      name: m.name,
      ...(m.kktp !== undefined ? { kktp: m.kktp } : {}),
      ...(m.description ? { description: m.description } : {}),
    })),
    ...(semesterMaterials ? { semesterMaterials } : {}),
    futStats,
    talent,
    ...(publishedLmsModules ? { lmsModules: publishedLmsModules } : {}),
    ...(lmsProgress ? { lmsProgress } : {}),
    ...(tkjConfig ? { tkjConfig: normalizeTkjConfig(tkjConfig) } : {}),
    ...(sTkjRecords.length > 0 ? { tkjRecords: sTkjRecords } : {}),
    ...(attendanceUpdatedAt ? { attendanceUpdatedAt } : {}),
  });
}

function normalizePublicOverview(
  rawChosen: PublicOverviewResponse
): PublicOverviewResponse | null {
  if (
    isOutdatedDefaultMaterials(rawChosen.availableMaterials) ||
    !rawChosen.classKkm ||
    (rawChosen.summary?.totalStudents === 18 &&
      rawChosen.availableMaterials?.length === 7)
  ) {
    return null;
  }
  const activeComparison = (rawChosen.classComparison ?? []).filter(
    (c) => c.studentCount > 0
  );
  const activeClasses =
    activeComparison.length > 0
      ? activeComparison.map((c) => c.className)
      : rawChosen.availableClasses ?? [];
  const safeSelectedClass =
    rawChosen.selectedClass === 'Semua Kelas' ||
    activeClasses.includes(rawChosen.selectedClass)
      ? rawChosen.selectedClass
      : 'Semua Kelas';
  return {
    ...rawChosen,
    classKkm: normalizeClassKkmMap(rawChosen.classKkm),
    availableClasses: activeClasses,
    classComparison: activeComparison,
    selectedClass: safeSelectedClass,
    settings: {
      ...rawChosen.settings,
      teacherNip:
        rawChosen.settings.teacherNip === LEGACY_TEACHER_NIP
          ? CURRENT_TEACHER_NIP
          : rawChosen.settings.teacherNip,
      heroImageUrl:
        rawChosen.settings.heroImageUrl?.trim() || DEFAULT_HERO_IMAGE_URL,
    },
  };
}

function normalizeStudentReport(
  payload: StudentPortalPayload | null
): StudentPortalPayload | null {
  if (!payload) return null;
  if (
    isOutdatedDefaultMaterials(payload.availableMaterials) ||
    !payload.classKkm
  ) {
    return null;
  }
  const activeSem =
    payload.settings?.activeSemester ||
    payload.availableSemesters?.[0] ||
    DEFAULT_SEMESTERS[2];
  const effectiveMaterials =
    payload.availableMaterials?.length > 0
      ? normalizeMaterialList(payload.availableMaterials)
      : getDefaultMaterialList();
  const reconciled = reconcileAllGradesConsistency({
    students: [payload.student],
    materials: effectiveMaterials,
    grades: payload.grades ?? [],
  });
  const syncedGrades = reconciled.grades;
  const cleanAttResult = stripSeedDefaultAttendance(payload.attendance ?? []);
  const syncedAttendance = cleanAttResult.attendance;
  const activeSemGrades = syncedGrades.filter((g) => g.semester === activeSem);
  const normalizedTkjConfig = payload.tkjConfig
    ? normalizeTkjConfig(payload.tkjConfig)
    : undefined;
  const normalizedTkjRecords = Array.isArray(payload.tkjRecords)
    ? payload.tkjRecords.map((r) =>
        recomputeTkjRecordScores(r, payload.student.gender, normalizedTkjConfig)
      )
    : undefined;
  const activeSemMaterials = resolveActiveMaterialsForSemester(
    effectiveMaterials,
    payload.semesterMaterials,
    activeSem
  );
  const recomputedFutStats = computeFutStats(
    payload.student,
    syncedGrades,
    syncedAttendance,
    activeSem,
    activeSemMaterials,
    normalizedTkjRecords,
    normalizedTkjConfig
  );
  const recomputedTalent = analyzeTalent(
    payload.student,
    activeSemGrades,
    syncedAttendance,
    recomputedFutStats
  );
  return {
    ...payload,
    ...(normalizedTkjConfig ? { tkjConfig: normalizedTkjConfig } : {}),
    ...(normalizedTkjRecords ? { tkjRecords: normalizedTkjRecords } : {}),
    grades: syncedGrades,
    attendance: syncedAttendance,
    futStats: recomputedFutStats,
    talent: recomputedTalent,
    classKkm: normalizeClassKkmMap(payload.classKkm),
    settings:
      payload.settings?.teacherNip === LEGACY_TEACHER_NIP
        ? {
            ...payload.settings,
            teacherNip: CURRENT_TEACHER_NIP,
          }
        : payload.settings,
  };
}

export async function getPublicOverviewFromCloud(
  selectedClass: string,
  selectedSemester: string
): Promise<PublicOverviewResponse | null> {
  try {
    const indexSnap = await getDoc(doc(db, 'public_portal', 'index'));
    if (!indexSnap.exists()) return null;
    const indexOverview = indexSnap.data().overview as
      | PublicOverviewResponse
      | undefined;
    if (!indexOverview) return null;

    const targetSem =
      selectedSemester &&
      indexOverview.availableSemesters.includes(selectedSemester)
        ? selectedSemester
        : indexOverview.settings.activeSemester;
    const targetCls =
      selectedClass === 'Semua Kelas' ||
      indexOverview.availableClasses.includes(selectedClass)
        ? selectedClass
        : 'Semua Kelas';

    const hash = await sha256Hex(`${targetCls}::${targetSem}`);
    const snapId = `ov_${hash.slice(0, 24)}`;
    const snap = await getDoc(doc(db, 'public_portal', snapId));
    const rawChosen =
      snap.exists() && snap.data().overview
        ? (snap.data().overview as PublicOverviewResponse)
        : indexOverview;
    return normalizePublicOverview(rawChosen);
  } catch (err) {
    console.warn('Cloud public overview fallback:', err);
    return null;
  }
}

export function subscribePublicOverviewFromCloud(
  selectedClass: string,
  selectedSemester: string,
  onUpdate: (overview: PublicOverviewResponse) => void
): Unsubscribe {
  let active = true;
  let unsubDoc: Unsubscribe | null = null;

  void (async () => {
    try {
      const targetCls = selectedClass || 'Semua Kelas';
      const targetSem = selectedSemester || DEFAULT_SEMESTERS[2];
      const hash = await sha256Hex(`${targetCls}::${targetSem}`);
      const snapId = `ov_${hash.slice(0, 24)}`;
      if (!active) return;

      unsubDoc = onSnapshot(
        doc(db, 'public_portal', snapId),
        (snap) => {
          if (!active || !snap.exists()) return;
          const raw = snap.data().overview as PublicOverviewResponse | undefined;
          if (!raw) return;
          const normalized = normalizePublicOverview(raw);
          if (normalized) onUpdate(normalized);
        },
        (error) => {
          console.warn('Public overview live subscription warning:', error.message);
        }
      );
    } catch (err) {
      console.warn('Public overview subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    if (unsubDoc) unsubDoc();
  };
}

export async function getPublicExamFromCloud(): Promise<PublicExamPayload | null> {
  try {
    const snap = await getDoc(doc(db, 'public_exam', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      settings: normalizeExamSettings(data.settings as Partial<ExamSettings>),
      questions: normalizeExamQuestionList(
        data.questions as ExamQuestion[] | undefined
      ),
    };
  } catch (err) {
    console.warn('Cloud public exam fallback:', err);
    return null;
  }
}

export function subscribePublicExamFromCloud(
  onUpdate: (exam: PublicExamPayload) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'public_exam', 'main'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onUpdate({
        settings: normalizeExamSettings(data.settings as Partial<ExamSettings>),
        questions: normalizeExamQuestionList(
          data.questions as ExamQuestion[] | undefined
        ),
      });
    },
    (error) => {
      console.warn('Public exam live subscription warning:', error.message);
    }
  );
}

function sanitizeExamPayloadForCloud(params: {
  examSettings?: ExamSettings;
  examQuestions?: ExamQuestion[];
}): { settings: ExamSettings; questions: ExamQuestion[] } {
  const settings = normalizeExamSettings(
    params.examSettings ?? DEFAULT_EXAM_SETTINGS
  );
  const questions = normalizeExamQuestionList(
    params.examQuestions ?? DEFAULT_EXAM_QUESTIONS
  )
    .slice(0, 500)
    .map((q) => {
      const cleaned: ExamQuestion = {
        id: sanitizeFirestoreId(q.id, 'exq'),
        question: q.question.slice(0, 800),
        options: [
          (q.options[0] ?? '').slice(0, 320),
          (q.options[1] ?? '').slice(0, 320),
          (q.options[2] ?? '').slice(0, 320),
          (q.options[3] ?? '').slice(0, 320),
        ],
        correctIndex: q.correctIndex,
        topic: (q.topic || 'Umum PJOK').slice(0, 80),
        ...(q.explanation ? { explanation: q.explanation.slice(0, 500) } : {}),
        ...(q.updatedAt ? { updatedAt: q.updatedAt.slice(0, 64) } : {}),
      };
      return stripUndefined(
        cleaned as unknown as Record<string, unknown>
      ) as unknown as ExamQuestion;
    });
  return sanitizeForFirestore({ settings, questions }) as {
    settings: ExamSettings;
    questions: ExamQuestion[];
  };
}

async function upsertPublicExamDoc(params: {
  ownerUid: string;
  examSettings?: ExamSettings;
  examQuestions?: ExamQuestion[];
}): Promise<{ settings: ExamSettings; questions: ExamQuestion[] }> {
  const { ownerUid, examSettings, examQuestions } = params;
  const cleanExam = sanitizeExamPayloadForCloud({ examSettings, examQuestions });
  const examRef = doc(db, 'public_exam', 'main');
  try {
    const existingSnap = await getDoc(examRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (
        !stableEqual(existingData.settings, cleanExam.settings) ||
        !stableEqual(existingData.questions, cleanExam.questions)
      ) {
        await updateDoc(examRef, {
          settings: cleanExam.settings,
          questions: cleanExam.questions,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(examRef, {
        id: 'main',
        settings: cleanExam.settings,
        questions: cleanExam.questions,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'public_exam/main');
  }
  return cleanExam;
}

export async function getPublicLmsFromCloud(): Promise<PublicLmsPayload | null> {
  try {
    const snap = await getDoc(doc(db, 'public_lms', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      modules: normalizeLmsModuleList(
        data.modules as LmsModule[] | undefined
      ),
      studentMenuEnabled:
        typeof data.studentMenuEnabled === 'boolean'
          ? data.studentMenuEnabled
          : true,
    };
  } catch (err) {
    console.warn('Cloud public LMS fallback:', err);
    return null;
  }
}

export function subscribePublicLmsFromCloud(
  onUpdate: (lms: PublicLmsPayload) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'public_lms', 'main'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onUpdate({
        modules: normalizeLmsModuleList(
          data.modules as LmsModule[] | undefined
        ),
        studentMenuEnabled:
          typeof data.studentMenuEnabled === 'boolean'
            ? data.studentMenuEnabled
            : true,
      });
    },
    (error) => {
      console.warn('Public LMS live subscription warning:', error.message);
    }
  );
}

function sanitizeLmsModulesForCloud(
  modules?: LmsModule[]
): LmsModule[] {
  return normalizeLmsModuleList(modules ?? DEFAULT_LMS_MODULES)
    .slice(0, 100)
    .map((m) =>
      sanitizeForFirestore(
        stripUndefined({
          ...m,
          id: sanitizeFirestoreId(m.id, 'lms'),
          updatedAt: m.updatedAt ? m.updatedAt.slice(0, 64) : undefined,
        } as unknown as Record<string, unknown>)
      ) as unknown as LmsModule
    );
}

async function upsertPublicLmsDoc(params: {
  ownerUid: string;
  lmsModules?: LmsModule[];
  studentMenuEnabled?: boolean;
}): Promise<LmsModule[]> {
  const { ownerUid, lmsModules, studentMenuEnabled } = params;
  const cleanModules = sanitizeLmsModulesForCloud(lmsModules);
  const cleanStudentMenuEnabled = studentMenuEnabled !== false;
  const lmsRef = doc(db, 'public_lms', 'main');
  try {
    const existingSnap = await getDoc(lmsRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const existingVisible =
        typeof existingData.studentMenuEnabled === 'boolean'
          ? existingData.studentMenuEnabled
          : true;
      if (
        !stableEqual(existingData.modules, cleanModules) ||
        existingVisible !== cleanStudentMenuEnabled
      ) {
        await updateDoc(lmsRef, {
          modules: cleanModules,
          studentMenuEnabled: cleanStudentMenuEnabled,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(lmsRef, {
        id: 'main',
        modules: cleanModules,
        studentMenuEnabled: cleanStudentMenuEnabled,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'public_lms/main');
  }
  return cleanModules;
}

export async function getPublicScheduleFromCloud(): Promise<PublicSchedulePayload | null> {
  try {
    const snap = await getDoc(doc(db, 'public_schedule', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const payload: PublicSchedulePayload = {
      entries: normalizePjokScheduleList(
        data.entries as PjokScheduleEntry[] | undefined
      ),
      publicEnabled:
        typeof data.publicEnabled === 'boolean' ? data.publicEnabled : true,
    };
    saveLocalPublicSchedule(payload);
    return payload;
  } catch (err) {
    console.warn('Cloud public schedule fallback:', err);
    return null;
  }
}

export function subscribePublicScheduleFromCloud(
  onUpdate: (schedule: PublicSchedulePayload) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'public_schedule', 'main'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      const payload: PublicSchedulePayload = {
        entries: normalizePjokScheduleList(
          data.entries as PjokScheduleEntry[] | undefined
        ),
        publicEnabled:
          typeof data.publicEnabled === 'boolean' ? data.publicEnabled : true,
      };
      saveLocalPublicSchedule(payload);
      onUpdate(payload);
    },
    (error) => {
      console.warn('Public schedule live subscription warning:', error.message);
    }
  );
}

function sanitizePjokSchedulesForCloud(
  entries?: PjokScheduleEntry[]
): PjokScheduleEntry[] {
  return normalizePjokScheduleList(entries ?? [])
    .slice(0, 200)
    .map((entry) =>
      sanitizeForFirestore(
        stripUndefined({
          ...entry,
          id: sanitizeFirestoreId(entry.id, 'sch'),
          updatedAt: entry.updatedAt ? entry.updatedAt.slice(0, 64) : undefined,
        } as unknown as Record<string, unknown>)
      ) as unknown as PjokScheduleEntry
    );
}

async function upsertPublicScheduleDoc(params: {
  ownerUid: string;
  entries?: PjokScheduleEntry[];
  publicEnabled?: boolean;
  teacherName?: string;
  availableClasses?: string[];
}): Promise<PjokScheduleEntry[]> {
  const { ownerUid, entries, publicEnabled, teacherName, availableClasses } =
    params;
  const resolvedEntries =
    Array.isArray(entries)
      ? entries
      : createDefaultPjokSchedules(teacherName, availableClasses);
  const cleanEntries = sanitizePjokSchedulesForCloud(resolvedEntries);
  const cleanPublicEnabled = publicEnabled !== false;
  const scheduleRef = doc(db, 'public_schedule', 'main');
  try {
    const existingSnap = await getDoc(scheduleRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const existingVisible =
        typeof existingData.publicEnabled === 'boolean'
          ? existingData.publicEnabled
          : true;
      if (
        !stableEqual(existingData.entries, cleanEntries) ||
        existingVisible !== cleanPublicEnabled
      ) {
        await updateDoc(scheduleRef, {
          entries: cleanEntries,
          publicEnabled: cleanPublicEnabled,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(scheduleRef, {
        id: 'main',
        entries: cleanEntries,
        publicEnabled: cleanPublicEnabled,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    saveLocalPublicSchedule({
      entries: cleanEntries,
      publicEnabled: cleanPublicEnabled,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'public_schedule/main');
  }
  return cleanEntries;
}

export async function getStudentReportFromCloudByNis(
  nis: string
): Promise<StudentPortalPayload | null> {
  const cleanNis = nis.trim();
  if (!cleanNis) return null;
  try {
    const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
    const snap = await getDoc(doc(db, 'student_reports', reportId));
    if (!snap.exists()) return null;
    const payload = (snap.data().payload as StudentPortalPayload) ?? null;
    return normalizeStudentReport(payload);
  } catch (err) {
    console.warn('Cloud student report fallback:', err);
    return null;
  }
}

export function subscribeStudentReportFromCloudByNis(
  nis: string,
  onUpdate: (report: StudentPortalPayload) => void
): Unsubscribe {
  const cleanNis = nis.trim();
  if (!cleanNis) return () => {};

  let active = true;
  let unsubDoc: Unsubscribe | null = null;

  void (async () => {
    try {
      const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
      if (!active) return;
      unsubDoc = onSnapshot(
        doc(db, 'student_reports', reportId),
        (snap) => {
          if (!active || !snap.exists()) return;
          const raw = (snap.data().payload as StudentPortalPayload) ?? null;
          const normalized = normalizeStudentReport(raw);
          if (normalized) onUpdate(normalized);
        },
        (error) => {
          console.warn('Student report live subscription warning:', error.message);
        }
      );
    } catch (err) {
      console.warn('Student report subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    if (unsubDoc) unsubDoc();
  };
}

function sanitizeStudentLmsProgressMapForCloud(
  progressMap: Record<string, LmsModuleProgress> | undefined | null
): Record<string, LmsModuleProgress> {
  if (!progressMap || typeof progressMap !== 'object') return {};
  const cleaned: Record<string, LmsModuleProgress> = {};
  Object.entries(progressMap)
    .slice(0, 100)
    .forEach(([modId, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      const safeModId = sanitizeFirestoreId(entry.moduleId || modId, 'lms');
      cleaned[safeModId] = stripUndefined({
        moduleId: safeModId,
        lk1Completed: Boolean(entry.lk1Completed),
        ...(entry.lk1CompletedAt
          ? { lk1CompletedAt: String(entry.lk1CompletedAt).slice(0, 64) }
          : {}),
        lk1PointsEarned: Math.max(0, Math.round(Number(entry.lk1PointsEarned) || 0)),
        lk2Completed: Boolean(entry.lk2Completed),
        lk2Score: Math.max(0, Math.min(100, Math.round(Number(entry.lk2Score) || 0))),
        lk2CorrectCount: Math.max(0, Math.round(Number(entry.lk2CorrectCount) || 0)),
        lk2TotalQuestions: Math.max(0, Math.round(Number(entry.lk2TotalQuestions) || 0)),
        lk2PointsEarned: Math.max(0, Math.round(Number(entry.lk2PointsEarned) || 0)),
        ...(entry.lk2CompletedAt
          ? { lk2CompletedAt: String(entry.lk2CompletedAt).slice(0, 64) }
          : {}),
        ...(entry.resetAt ? { resetAt: String(entry.resetAt).slice(0, 64) } : {}),
        updatedAt: String(entry.updatedAt || new Date().toISOString()).slice(0, 64),
      } as unknown as Record<string, unknown>) as unknown as LmsModuleProgress;
    });
  return sanitizeForFirestore(cleaned);
}

export const LMS_RECAP_SHARD_IDS = Array.from(
  { length: 10 },
  (_, idx) => `shard_${idx}`
);

export function getLmsShardIdFromReportId(reportId: string): string {
  const parsed = Number.parseInt(reportId.slice(0, 2), 16);
  const bucket = Number.isFinite(parsed) ? parsed % 10 : 0;
  return `shard_${bucket}`;
}

async function upsertLmsShardEntry(
  reportId: string,
  progressMap: Record<string, LmsModuleProgress>
): Promise<Record<string, LmsModuleProgress>> {
  const shardId = getLmsShardIdFromReportId(reportId);
  const shardRef = doc(db, 'lms_recap_shards', shardId);
  return await withCloudRetry(
    () =>
      runTransaction(db, async (tx) => {
        const shardSnap = await tx.get(shardRef);
        if (!shardSnap.exists()) {
          tx.set(shardRef, {
            id: shardId,
            entries: { [reportId]: progressMap },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return progressMap;
        }
        const existingEntries =
          (shardSnap.data().entries as
            | Record<string, Record<string, LmsModuleProgress>>
            | undefined) ?? {};
        const existingEntry = existingEntries[reportId]
          ? sanitizeStudentLmsProgressMapForCloud(existingEntries[reportId])
          : undefined;
        const mergedEntry = sanitizeStudentLmsProgressMapForCloud(
          mergeStudentLmsProgressMaps(progressMap, existingEntry)
        );
        if (existingEntry && stableEqual(existingEntry, mergedEntry)) {
          return mergedEntry;
        }
        tx.update(shardRef, {
          [`entries.${reportId}`]: mergedEntry,
          updatedAt: serverTimestamp(),
        });
        return mergedEntry;
      }),
    'student_lms_shard_upsert'
  );
}

async function upsertLmsShardsBatchAsAdmin(
  entriesByReportId: Map<string, Record<string, LmsModuleProgress>>,
  overwrite = false
): Promise<void> {
  if (entriesByReportId.size === 0) return;
  const byShard = new Map<
    string,
    Array<[string, Record<string, LmsModuleProgress>]>
  >();
  entriesByReportId.forEach((progMap, reportId) => {
    const clean = sanitizeStudentLmsProgressMapForCloud(progMap);
    if (!overwrite && Object.keys(clean).length === 0) return;
    const shardId = getLmsShardIdFromReportId(reportId);
    const list = byShard.get(shardId) ?? [];
    list.push([reportId, clean]);
    byShard.set(shardId, list);
  });

  await Promise.all(
    Array.from(byShard.entries()).map(async ([shardId, items]) => {
      const shardRef = doc(db, 'lms_recap_shards', shardId);
      await withCloudRetry(
        () =>
          runTransaction(db, async (tx) => {
            const snap = await tx.get(shardRef);
            if (!snap.exists()) {
              const entries: Record<string, Record<string, LmsModuleProgress>> =
                {};
              items.forEach(([rId, prog]) => {
                if (Object.keys(prog).length > 0) {
                  entries[rId] = prog;
                }
              });
              if (Object.keys(entries).length === 0) return;
              tx.set(shardRef, {
                id: shardId,
                entries,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              return;
            }
            const existingEntries =
              (snap.data().entries as
                | Record<string, Record<string, LmsModuleProgress>>
                | undefined) ?? {};
            const mergedEntries: Record<
              string,
              Record<string, LmsModuleProgress>
            > = { ...existingEntries };
            let changed = false;
            items.forEach(([rId, prog]) => {
              const existingOne = existingEntries[rId]
                ? sanitizeStudentLmsProgressMapForCloud(existingEntries[rId])
                : undefined;
              if (overwrite) {
                if (Object.keys(prog).length === 0) {
                  if (existingOne) {
                    delete mergedEntries[rId];
                    changed = true;
                  }
                } else if (!existingOne || !stableEqual(existingOne, prog)) {
                  mergedEntries[rId] = prog;
                  changed = true;
                }
                return;
              }
              const mergedOne = sanitizeStudentLmsProgressMapForCloud(
                mergeStudentLmsProgressMaps(prog, existingOne)
              );
              if (!existingOne || !stableEqual(existingOne, mergedOne)) {
                mergedEntries[rId] = mergedOne;
                changed = true;
              }
            });
            if (!changed) return;
            tx.update(shardRef, {
              entries: mergedEntries,
              updatedAt: serverTimestamp(),
            });
          }),
        `admin_lms_shard_batch_${shardId}`
      );
    })
  );
}

export async function fetchLmsRecapShardsFromCloud(
  students: Array<{ id: string; nis: string }>
): Promise<Record<string, Record<string, LmsModuleProgress>>> {
  if (!students.length) return {};
  const reportIdToStudentId = new Map<string, string>();
  await Promise.all(
    students.map(async (stu) => {
      const cleanNis = stu.nis.trim();
      if (!cleanNis) return;
      const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
      reportIdToStudentId.set(rId, stu.id);
    })
  );

  const shardSnaps = await Promise.all(
    LMS_RECAP_SHARD_IDS.map((shardId) =>
      getDoc(doc(db, 'lms_recap_shards', shardId)).catch(() => null)
    )
  );

  const result: Record<string, Record<string, LmsModuleProgress>> = {};
  shardSnaps.forEach((snap) => {
    if (!snap || !snap.exists()) return;
    const entries = snap.data().entries as
      | Record<string, Record<string, LmsModuleProgress>>
      | undefined;
    if (!entries || typeof entries !== 'object') return;
    Object.entries(entries).forEach(([rId, rawProg]) => {
      const sid = reportIdToStudentId.get(rId);
      if (!sid || !rawProg || typeof rawProg !== 'object') return;
      const cleanProg = sanitizeStudentLmsProgressMapForCloud(rawProg);
      if (Object.keys(cleanProg).length === 0) return;
      result[sid] = mergeStudentLmsProgressMaps(cleanProg, result[sid]);
    });
  });

  return result;
}

export function subscribePublicLmsShardsFromCloud(
  students: Array<{ id: string; nis: string }>,
  onUpdate: (
    progressByStudent: Record<string, Record<string, LmsModuleProgress>>
  ) => void
): Unsubscribe {
  if (!students.length) return () => {};
  let active = true;
  const shardUnsubscribes: Unsubscribe[] = [];

  void (async () => {
    try {
      const reportIdToStudentId = new Map<string, string>();
      await Promise.all(
        students.map(async (stu) => {
          const cleanNis = stu.nis.trim();
          if (!cleanNis) return;
          const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
          reportIdToStudentId.set(rId, stu.id);
        })
      );
      if (!active) return;

      const shardCache = new Map<
        string,
        Record<string, Record<string, LmsModuleProgress>>
      >();

      const emitAggregated = () => {
        if (!active) return;
        const aggregated: Record<string, Record<string, LmsModuleProgress>> =
          {};
        shardCache.forEach((entries) => {
          Object.entries(entries).forEach(([rId, rawProg]) => {
            const sid = reportIdToStudentId.get(rId);
            if (!sid || !rawProg || typeof rawProg !== 'object') return;
            const cleanProg = sanitizeStudentLmsProgressMapForCloud(rawProg);
            if (Object.keys(cleanProg).length === 0) return;
            aggregated[sid] = mergeStudentLmsProgressMaps(
              cleanProg,
              aggregated[sid]
            );
          });
        });
        if (Object.keys(aggregated).length > 0) {
          onUpdate(aggregated);
        }
      };

      LMS_RECAP_SHARD_IDS.forEach((shardId) => {
        const unsub = onSnapshot(
          doc(db, 'lms_recap_shards', shardId),
          (snap) => {
            if (!active) return;
            if (!snap.exists()) {
              shardCache.delete(shardId);
              return;
            }
            const entries = snap.data().entries as
              | Record<string, Record<string, LmsModuleProgress>>
              | undefined;
            if (entries && typeof entries === 'object') {
              shardCache.set(shardId, entries);
              emitAggregated();
            }
          },
          (error) => {
            console.warn(
              `LMS recap shard ${shardId} live subscription warning:`,
              error.message
            );
          }
        );
        shardUnsubscribes.push(unsub);
      });
    } catch (err) {
      console.warn('LMS recap shards subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    shardUnsubscribes.forEach((u) => u());
  };
}

interface CloudPresenceShardEntry {
  isOnline: boolean;
  lastSeenAt: string;
  loggedInAt?: string;
  loggedOutAt?: string;
  activity?: StudentOnlineActivity;
  loginCount?: number;
  deviceType?: DeviceCategory;
  lastDurationSec?: number;
  totalOnlineSeconds?: number;
}

function sanitizePresenceShardEntry(
  raw: unknown
): CloudPresenceShardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lastSeenAt =
    typeof obj.lastSeenAt === 'string' && obj.lastSeenAt.trim()
      ? obj.lastSeenAt.trim().slice(0, 64)
      : new Date().toISOString();
  const loginCount =
    typeof obj.loginCount === 'number' && Number.isFinite(obj.loginCount)
      ? Math.max(0, Math.round(obj.loginCount))
      : undefined;
  const lastDurationSec =
    typeof obj.lastDurationSec === 'number' &&
    Number.isFinite(obj.lastDurationSec)
      ? Math.max(0, Math.round(obj.lastDurationSec))
      : undefined;
  const totalOnlineSeconds =
    typeof obj.totalOnlineSeconds === 'number' &&
    Number.isFinite(obj.totalOnlineSeconds)
      ? Math.max(0, Math.round(obj.totalOnlineSeconds))
      : undefined;

  const clean: CloudPresenceShardEntry = {
    isOnline: Boolean(obj.isOnline),
    lastSeenAt,
    ...(typeof obj.loggedInAt === 'string' && obj.loggedInAt.trim()
      ? { loggedInAt: obj.loggedInAt.trim().slice(0, 64) }
      : {}),
    ...(typeof obj.loggedOutAt === 'string' && obj.loggedOutAt.trim()
      ? { loggedOutAt: obj.loggedOutAt.trim().slice(0, 64) }
      : {}),
    activity: normalizeStudentActivity(
      typeof obj.activity === 'string' ? obj.activity : undefined
    ),
    ...(typeof obj.deviceType === 'string'
      ? { deviceType: normalizeDeviceCategory(obj.deviceType) }
      : {}),
    ...(loginCount !== undefined ? { loginCount } : {}),
    ...(lastDurationSec !== undefined ? { lastDurationSec } : {}),
    ...(totalOnlineSeconds !== undefined ? { totalOnlineSeconds } : {}),
  };
  return stripUndefined(clean as unknown as Record<string, unknown>) as unknown as CloudPresenceShardEntry;
}

export async function updateStudentPresenceInCloud(params: {
  nis: string;
  isOnline: boolean;
  activity?: StudentOnlineActivity;
  deviceType?: DeviceCategory;
  loggedInAt?: string;
  loggedOutAt?: string;
  markLogin?: boolean;
  markLogout?: boolean;
}): Promise<boolean> {
  const cleanNis = params.nis.trim();
  if (!cleanNis) return false;
  let shardPath = 'student_presence_shards';
  try {
    const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
    const shardId = getLmsShardIdFromReportId(reportId);
    shardPath = `student_presence_shards/${shardId}`;
    const shardRef = doc(db, 'student_presence_shards', shardId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    await withCloudRetry(
      () =>
        runTransaction(db, async (tx) => {
          const snap = await tx.get(shardRef);
          const existingEntries = snap.exists()
            ? ((snap.data().entries as
                | Record<string, CloudPresenceShardEntry>
                | undefined) ?? {})
            : {};
          const prev = sanitizePresenceShardEntry(existingEntries[reportId]);

          const nextLoggedInAt = params.markLogin
            ? nowIso
            : params.loggedInAt ||
              prev?.loggedInAt ||
              (params.isOnline ? nowIso : undefined);
          const nextLoggedOutAt = params.markLogout
            ? params.loggedOutAt || nowIso
            : params.isOnline
              ? undefined
              : params.loggedOutAt || prev?.loggedOutAt;

          const nextLoginCount = params.markLogin
            ? (prev?.loginCount ?? 0) + 1
            : prev?.loginCount ?? (params.isOnline ? 1 : 0);

          let nextLastDurationSec = prev?.lastDurationSec;
          let nextTotalOnlineSec = prev?.totalOnlineSeconds ?? 0;
          if (params.markLogout) {
            const startMs =
              parsePresenceTimestamp(prev?.loggedInAt) ||
              parsePresenceTimestamp(prev?.lastSeenAt);
            if (startMs > 0 && nowMs >= startMs) {
              const sessionSec = Math.min(
                60 * 60 * 12,
                Math.max(1, Math.floor((nowMs - startMs) / 1000))
              );
              nextLastDurationSec = sessionSec;
              nextTotalOnlineSec += sessionSec;
            }
          }

          const nextDevice = params.deviceType || prev?.deviceType;

          const entry = stripUndefined({
            isOnline: params.isOnline,
            lastSeenAt: nowIso,
            ...(nextLoggedInAt ? { loggedInAt: nextLoggedInAt.slice(0, 64) } : {}),
            ...(nextLoggedOutAt ? { loggedOutAt: nextLoggedOutAt.slice(0, 64) } : {}),
            activity: normalizeStudentActivity(
              params.activity ?? prev?.activity ?? 'Portal'
            ),
            ...(nextDevice ? { deviceType: nextDevice } : {}),
            ...(nextLoginCount > 0 ? { loginCount: nextLoginCount } : {}),
            ...(nextLastDurationSec !== undefined
              ? { lastDurationSec: nextLastDurationSec }
              : {}),
            ...(nextTotalOnlineSec > 0
              ? { totalOnlineSeconds: nextTotalOnlineSec }
              : {}),
          } as unknown as Record<string, unknown>) as unknown as CloudPresenceShardEntry;

          if (!snap.exists()) {
            tx.set(shardRef, {
              id: shardId,
              entries: { [reportId]: entry },
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return;
          }

          tx.update(shardRef, {
            [`entries.${reportId}`]: entry,
            updatedAt: serverTimestamp(),
          });
        }),
      'student_presence_shard_upsert'
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('missing or insufficient permissions')) {
      handleFirestoreError(err, OperationType.WRITE, shardPath);
    }
    console.warn('Cloud student presence update warning:', msg);
    return false;
  }
}

function getLocalDateKeyClient(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseCloudVisitorStatsDoc(
  rawData: Record<string, unknown> | undefined,
  studentsByReportId?: Map<string, string>
): VisitorStatsSummary {
  const base = createEmptyVisitorStatsSummary();
  if (!rawData) return base;

  const pageViewsRaw = (rawData.pageViewsBySection ?? {}) as Record<
    string,
    unknown
  >;
  const dailyBucketsRaw = (rawData.dailyBuckets ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const activeVisitorsRaw = (rawData.activeVisitors ?? {}) as Record<
    string,
    unknown
  >;
  const recentEventsRaw = Array.isArray(rawData.recentEvents)
    ? (rawData.recentEvents as Array<Record<string, unknown>>)
    : [];

  const nowMs = Date.now();
  let activePublicVisitors = 0;
  Object.values(activeVisitorsRaw).forEach((val) => {
    const tsStr =
      typeof val === 'string'
        ? val
        : val && typeof val === 'object'
          ? String((val as Record<string, unknown>).ts ?? '')
          : '';
    const tsMs = parsePresenceTimestamp(tsStr);
    if (tsMs > 0 && nowMs - tsMs <= STUDENT_PRESENCE_ONLINE_TTL_MS) {
      activePublicVisitors += 1;
    }
  });

  const dailyStats: Record<string, VisitorDailyStats> = {};
  Object.entries(dailyBucketsRaw).forEach(([dateKey, dObj]) => {
    if (!dObj || typeof dObj !== 'object') return;
    const empty = createEmptyVisitorDailyStats(dateKey);
    const rawPages = (dObj.byPage ?? {}) as Record<string, unknown>;
    const rawHours = (dObj.byHour ?? {}) as Record<string, unknown>;
    const byHour: Record<string, number> = {};
    Object.entries(rawHours).forEach(([hr, cnt]) => {
      if (typeof cnt === 'number' && Number.isFinite(cnt)) {
        byHour[hr] = Math.max(0, Math.round(cnt));
      }
    });
    dailyStats[dateKey] = {
      ...empty,
      date: dateKey,
      visits: Math.max(0, Math.round(Number(dObj.visits) || 0)),
      pageViews: Math.max(0, Math.round(Number(dObj.pageViews) || 0)),
      uniqueVisitors: Math.max(
        0,
        Math.round(Number(dObj.uniqueVisitors) || 0)
      ),
      studentLogins: Math.max(0, Math.round(Number(dObj.studentLogins) || 0)),
      mobileVisits: Math.max(0, Math.round(Number(dObj.mobileVisits) || 0)),
      desktopVisits: Math.max(0, Math.round(Number(dObj.desktopVisits) || 0)),
      byPage: {
        dashboard: Math.max(0, Math.round(Number(rawPages.dashboard) || 0)),
        exam: Math.max(0, Math.round(Number(rawPages.exam) || 0)),
        futsal: Math.max(0, Math.round(Number(rawPages.futsal) || 0)),
        student_portal: Math.max(
          0,
          Math.round(Number(rawPages.student_portal) || 0)
        ),
      },
      byHour,
    };
  });

  const recentEvents: VisitorLogEvent[] = recentEventsRaw
    .map((ev) => {
      const ref =
        typeof ev.studentRef === 'string' && ev.studentRef
          ? ev.studentRef
          : undefined;
      const resolvedStudentId =
        (ref && studentsByReportId?.get(ref)) || undefined;
      return {
        id: String(ev.id ?? ''),
        timestamp: String(ev.ts ?? ev.timestamp ?? ''),
        kind: (ev.kind === 'student_login' ||
        ev.kind === 'student_logout' ||
        ev.kind === 'student_activity'
          ? ev.kind
          : 'public_visit') as VisitorLogEvent['kind'],
        page: String(ev.page ?? 'dashboard'),
        deviceType: normalizeDeviceCategory(
          typeof ev.device === 'string'
            ? ev.device
            : typeof ev.deviceType === 'string'
              ? ev.deviceType
              : undefined
        ),
        ...(resolvedStudentId ? { studentId: resolvedStudentId } : {}),
        ...(ref ? { studentRef: ref } : {}),
      };
    })
    .filter((ev) => ev.id && ev.timestamp);

  return {
    totalVisits: Math.max(0, Math.round(Number(rawData.totalVisits) || 0)),
    totalPageViews: Math.max(
      0,
      Math.round(Number(rawData.totalPageViews) || 0)
    ),
    totalStudentLogins: Math.max(
      0,
      Math.round(Number(rawData.totalStudentLogins) || 0)
    ),
    deviceBreakdown: {
      mobile: Math.max(0, Math.round(Number(rawData.deviceMobile) || 0)),
      desktop: Math.max(0, Math.round(Number(rawData.deviceDesktop) || 0)),
    },
    pageBreakdown: {
      dashboard: Math.max(0, Math.round(Number(pageViewsRaw.dashboard) || 0)),
      exam: Math.max(0, Math.round(Number(pageViewsRaw.exam) || 0)),
      futsal: Math.max(0, Math.round(Number(pageViewsRaw.futsal) || 0)),
      student_portal: Math.max(
        0,
        Math.round(Number(pageViewsRaw.student_portal) || 0)
      ),
    },
    dailyStats,
    recentEvents,
    activePublicVisitors,
    updatedAt: firestoreTimestampToIso(
      rawData.updatedAt,
      new Date().toISOString()
    ),
  };
}

export async function recordVisitorStatsInCloud(params: {
  sessionId?: string;
  kind: 'public_visit' | 'student_login' | 'student_logout';
  page: VisitorPageKey | string;
  deviceType: DeviceCategory;
  studentNis?: string;
  isNewSession?: boolean;
  isNewDayVisitor?: boolean;
  eventId?: string;
}): Promise<boolean> {
  const docRef = doc(db, 'public_visitor_stats', 'summary');
  try {
    const cleanNis = (params.studentNis ?? '').trim();
    const studentRef = cleanNis
      ? await sha256Hex(`smpn2pjok_${cleanNis}`)
      : undefined;
    const now = new Date();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const dateKey = getLocalDateKeyClient(now);
    const hourKey = String(now.getHours()).padStart(2, '0');
    const pageKey = normalizeVisitorPageKey(params.page);
    const cleanSessId = String(params.sessionId ?? '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    const evId =
      params.eventId ||
      `cld_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

    await withCloudRetry(
      () =>
        runTransaction(db, async (tx) => {
          const snap = await tx.get(docRef);
          const raw = snap.exists()
            ? (snap.data() as Record<string, unknown>)
            : {};

          let totalVisits = Math.max(
            0,
            Math.round(Number(raw.totalVisits) || 0)
          );
          let totalPageViews = Math.max(
            0,
            Math.round(Number(raw.totalPageViews) || 0)
          );
          let totalStudentLogins = Math.max(
            0,
            Math.round(Number(raw.totalStudentLogins) || 0)
          );
          let deviceMobile = Math.max(
            0,
            Math.round(Number(raw.deviceMobile) || 0)
          );
          let deviceDesktop = Math.max(
            0,
            Math.round(Number(raw.deviceDesktop) || 0)
          );

          const rawPages = (raw.pageViewsBySection ?? {}) as Record<
            string,
            unknown
          >;
          const pageViewsBySection: Record<VisitorPageKey, number> = {
            dashboard: Math.max(0, Math.round(Number(rawPages.dashboard) || 0)),
            exam: Math.max(0, Math.round(Number(rawPages.exam) || 0)),
            futsal: Math.max(0, Math.round(Number(rawPages.futsal) || 0)),
            student_portal: Math.max(
              0,
              Math.round(Number(rawPages.student_portal) || 0)
            ),
          };

          const rawBuckets = (raw.dailyBuckets ?? {}) as Record<
            string,
            Record<string, unknown>
          >;
          const dailyBuckets: Record<string, Record<string, unknown>> = {};
          Object.keys(rawBuckets)
            .sort((a, b) => b.localeCompare(a))
            .slice(0, 29)
            .forEach((k) => {
              if (rawBuckets[k] && typeof rawBuckets[k] === 'object') {
                dailyBuckets[k] = { ...rawBuckets[k] };
              }
            });

          const curBucket = (dailyBuckets[dateKey] ?? {}) as Record<
            string,
            unknown
          >;
          const curBucketPages = (curBucket.byPage ?? {}) as Record<
            string,
            unknown
          >;
          const curBucketHours = (curBucket.byHour ?? {}) as Record<
            string,
            unknown
          >;
          const nextBucket = {
            visits: Math.max(0, Math.round(Number(curBucket.visits) || 0)),
            pageViews: Math.max(
              0,
              Math.round(Number(curBucket.pageViews) || 0)
            ),
            uniqueVisitors: Math.max(
              0,
              Math.round(Number(curBucket.uniqueVisitors) || 0)
            ),
            studentLogins: Math.max(
              0,
              Math.round(Number(curBucket.studentLogins) || 0)
            ),
            mobileVisits: Math.max(
              0,
              Math.round(Number(curBucket.mobileVisits) || 0)
            ),
            desktopVisits: Math.max(
              0,
              Math.round(Number(curBucket.desktopVisits) || 0)
            ),
            byPage: {
              dashboard: Math.max(
                0,
                Math.round(Number(curBucketPages.dashboard) || 0)
              ),
              exam: Math.max(0, Math.round(Number(curBucketPages.exam) || 0)),
              futsal: Math.max(
                0,
                Math.round(Number(curBucketPages.futsal) || 0)
              ),
              student_portal: Math.max(
                0,
                Math.round(Number(curBucketPages.student_portal) || 0)
              ),
            },
            byHour: Object.fromEntries(
              Object.entries(curBucketHours).map(([h, v]) => [
                h,
                Math.max(0, Math.round(Number(v) || 0)),
              ])
            ) as Record<string, number>,
          };

          if (params.kind === 'public_visit') {
            totalPageViews += 1;
            nextBucket.pageViews += 1;
            pageViewsBySection[pageKey] += 1;
            nextBucket.byPage[pageKey] += 1;
            nextBucket.byHour[hourKey] = (nextBucket.byHour[hourKey] ?? 0) + 1;
            if (params.isNewSession) {
              totalVisits += 1;
              nextBucket.visits += 1;
              if (params.deviceType === 'Mobile') {
                deviceMobile += 1;
                nextBucket.mobileVisits += 1;
              } else {
                deviceDesktop += 1;
                nextBucket.desktopVisits += 1;
              }
            }
            if (params.isNewDayVisitor) {
              nextBucket.uniqueVisitors += 1;
            }
          } else if (params.kind === 'student_login') {
            totalStudentLogins += 1;
            totalVisits += 1;
            totalPageViews += 1;
            pageViewsBySection.student_portal += 1;
            nextBucket.studentLogins += 1;
            nextBucket.visits += 1;
            nextBucket.pageViews += 1;
            nextBucket.byPage.student_portal += 1;
            nextBucket.byHour[hourKey] = (nextBucket.byHour[hourKey] ?? 0) + 1;
            if (params.deviceType === 'Mobile') {
              deviceMobile += 1;
              nextBucket.mobileVisits += 1;
            } else {
              deviceDesktop += 1;
              nextBucket.desktopVisits += 1;
            }
          }

          dailyBuckets[dateKey] = nextBucket;
          const trimmedDailyBuckets: Record<string, Record<string, unknown>> =
            {};
          Object.keys(dailyBuckets)
            .sort((a, b) => b.localeCompare(a))
            .slice(0, 30)
            .forEach((k) => {
              trimmedDailyBuckets[k] = dailyBuckets[k];
            });

          const rawActive = (raw.activeVisitors ?? {}) as Record<
            string,
            unknown
          >;
          const activeEntries: Array<[string, string]> = [];
          Object.entries(rawActive).forEach(([sKey, sVal]) => {
            const tsStr =
              typeof sVal === 'string'
                ? sVal
                : sVal && typeof sVal === 'object'
                  ? String((sVal as Record<string, unknown>).ts ?? '')
                  : '';
            const tsMs = parsePresenceTimestamp(tsStr);
            if (tsMs > 0 && nowMs - tsMs <= STUDENT_PRESENCE_ONLINE_TTL_MS) {
              activeEntries.push([sKey, tsStr]);
            }
          });
          if (cleanSessId && params.kind === 'public_visit') {
            const filtered = activeEntries.filter(([k]) => k !== cleanSessId);
            filtered.push([cleanSessId, nowIso]);
            activeEntries.splice(0, activeEntries.length, ...filtered);
          } else if (cleanSessId && params.kind === 'student_login') {
            const filtered = activeEntries.filter(([k]) => k !== cleanSessId);
            activeEntries.splice(0, activeEntries.length, ...filtered);
          }
          const activeVisitors: Record<string, string> = Object.fromEntries(
            activeEntries
              .sort((a, b) => b[1].localeCompare(a[1]))
              .slice(0, 100)
          );

          const prevEvents = Array.isArray(raw.recentEvents)
            ? (raw.recentEvents as Array<Record<string, unknown>>)
            : [];
          const nextEvent = stripUndefined({
            id: evId.slice(0, 96),
            ts: nowIso,
            kind: params.kind,
            page: String(params.page).slice(0, 48),
            device: params.deviceType,
            ...(studentRef ? { studentRef } : {}),
          });
          const recentEvents = prevEvents.some((e) => e.id === nextEvent.id)
            ? prevEvents.slice(0, 50)
            : [nextEvent, ...prevEvents].slice(0, 50);

          const payload = sanitizeForFirestore({
            id: 'summary',
            totalVisits,
            totalPageViews,
            totalStudentLogins,
            deviceMobile,
            deviceDesktop,
            pageViewsBySection,
            dailyBuckets: trimmedDailyBuckets,
            activeVisitors,
            recentEvents,
          });

          if (!snap.exists()) {
            tx.set(docRef, {
              ...payload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return;
          }

          tx.update(docRef, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        }),
      'public_visitor_stats_upsert'
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('missing or insufficient permissions')) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        'public_visitor_stats/summary'
      );
    }
    console.warn('Cloud visitor stats update warning:', msg);
    return false;
  }
}

export async function fetchPublicVisitorStatsFromCloud(
  students: Array<{ id: string; nis: string }>
): Promise<VisitorStatsSummary> {
  try {
    const reportIdToStudentId = new Map<string, string>();
    await Promise.all(
      students.map(async (stu) => {
        const cleanNis = stu.nis.trim();
        if (!cleanNis) return;
        const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
        reportIdToStudentId.set(rId, stu.id);
      })
    );
    const snap = await getDoc(doc(db, 'public_visitor_stats', 'summary'));
    if (!snap.exists()) return createEmptyVisitorStatsSummary();
    return parseCloudVisitorStatsDoc(
      snap.data() as Record<string, unknown>,
      reportIdToStudentId
    );
  } catch (err) {
    console.warn('Cloud visitor stats fetch warning:', err);
    return createEmptyVisitorStatsSummary();
  }
}

export function subscribePublicVisitorStatsFromCloud(
  students: Array<{ id: string; nis: string }>,
  onUpdate: (stats: VisitorStatsSummary) => void
): Unsubscribe {
  let active = true;
  let unsub: Unsubscribe | null = null;

  void (async () => {
    try {
      const reportIdToStudentId = new Map<string, string>();
      await Promise.all(
        students.map(async (stu) => {
          const cleanNis = stu.nis.trim();
          if (!cleanNis) return;
          const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
          reportIdToStudentId.set(rId, stu.id);
        })
      );
      if (!active) return;

      unsub = onSnapshot(
        doc(db, 'public_visitor_stats', 'summary'),
        (snap) => {
          if (!active || !snap.exists()) return;
          onUpdate(
            parseCloudVisitorStatsDoc(
              snap.data() as Record<string, unknown>,
              reportIdToStudentId
            )
          );
        },
        (error) => {
          console.warn(
            'Visitor stats live subscription warning:',
            error.message
          );
        }
      );
    } catch (err) {
      console.warn('Visitor stats subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    if (unsub) unsub();
  };
}

export async function fetchPublicPresenceShardsFromCloud(
  students: Array<{ id: string; nis: string }>
): Promise<Record<string, StudentPresenceRecord>> {
  if (!students.length) return {};
  const reportIdToStudentId = new Map<string, string>();
  await Promise.all(
    students.map(async (stu) => {
      const cleanNis = stu.nis.trim();
      if (!cleanNis) return;
      const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
      reportIdToStudentId.set(rId, stu.id);
    })
  );

  const shardSnaps = await Promise.all(
    LMS_RECAP_SHARD_IDS.map((shardId) =>
      getDoc(doc(db, 'student_presence_shards', shardId)).catch(() => null)
    )
  );

  let result: Record<string, StudentPresenceRecord> = {};
  shardSnaps.forEach((snap) => {
    if (!snap || !snap.exists()) return;
    const entries = snap.data().entries as
      | Record<string, CloudPresenceShardEntry>
      | undefined;
    if (!entries || typeof entries !== 'object') return;
    const mapped: Record<string, StudentPresenceRecord> = {};
    Object.entries(entries).forEach(([rId, rawEntry]) => {
      const sid = reportIdToStudentId.get(rId);
      const clean = sanitizePresenceShardEntry(rawEntry);
      if (!sid || !clean) return;
      mapped[sid] = { studentId: sid, ...clean };
    });
    result = mergeStudentPresenceMaps(mapped, result);
  });

  return result;
}

export function subscribePublicPresenceShardsFromCloud(
  students: Array<{ id: string; nis: string }>,
  onUpdate: (onlineStudents: Record<string, StudentPresenceRecord>) => void
): Unsubscribe {
  if (!students.length) return () => {};
  let active = true;
  const shardUnsubscribes: Unsubscribe[] = [];

  void (async () => {
    try {
      const reportIdToStudentId = new Map<string, string>();
      await Promise.all(
        students.map(async (stu) => {
          const cleanNis = stu.nis.trim();
          if (!cleanNis) return;
          const rId = await sha256Hex(`smpn2pjok_${cleanNis}`);
          reportIdToStudentId.set(rId, stu.id);
        })
      );
      if (!active) return;

      const shardCache = new Map<
        string,
        Record<string, CloudPresenceShardEntry>
      >();

      const emitAggregated = () => {
        if (!active) return;
        let aggregated: Record<string, StudentPresenceRecord> = {};
        shardCache.forEach((entries) => {
          const mapped: Record<string, StudentPresenceRecord> = {};
          Object.entries(entries).forEach(([rId, rawEntry]) => {
            const sid = reportIdToStudentId.get(rId);
            const clean = sanitizePresenceShardEntry(rawEntry);
            if (!sid || !clean) return;
            mapped[sid] = { studentId: sid, ...clean };
          });
          aggregated = mergeStudentPresenceMaps(mapped, aggregated);
        });
        onUpdate(aggregated);
      };

      LMS_RECAP_SHARD_IDS.forEach((shardId) => {
        const unsub = onSnapshot(
          doc(db, 'student_presence_shards', shardId),
          (snap) => {
            if (!active) return;
            if (!snap.exists()) {
              shardCache.delete(shardId);
              emitAggregated();
              return;
            }
            const entries = snap.data().entries as
              | Record<string, CloudPresenceShardEntry>
              | undefined;
            if (entries && typeof entries === 'object') {
              shardCache.set(shardId, entries);
              emitAggregated();
            }
          },
          (error) => {
            console.warn(
              `Student presence shard ${shardId} live subscription warning:`,
              error.message
            );
          }
        );
        shardUnsubscribes.push(unsub);
      });
    } catch (err) {
      console.warn('Student presence shards subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    shardUnsubscribes.forEach((u) => u());
  };
}

export async function getStudentLmsProgressFromCloudByNis(
  nis: string
): Promise<Record<string, LmsModuleProgress> | null> {
  const cleanNis = nis.trim();
  if (!cleanNis) return null;
  try {
    const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
    const shardId = getLmsShardIdFromReportId(reportId);
    const [snap, shardSnap] = await Promise.all([
      getDoc(doc(db, 'lms_student_progress', reportId)).catch(() => null),
      getDoc(doc(db, 'lms_recap_shards', shardId)).catch(() => null),
    ]);
    const directRaw = snap?.exists()
      ? (snap.data().progress as Record<string, LmsModuleProgress> | undefined)
      : undefined;
    const shardEntries = shardSnap?.exists()
      ? (shardSnap.data().entries as
          | Record<string, Record<string, LmsModuleProgress>>
          | undefined)
      : undefined;
    const shardRaw = shardEntries?.[reportId];
    if (!directRaw && !shardRaw) return null;
    return sanitizeStudentLmsProgressMapForCloud(
      mergeStudentLmsProgressMaps(directRaw, shardRaw)
    );
  } catch (err) {
    console.warn('Cloud student LMS progress fetch fallback:', err);
    return null;
  }
}

export function subscribeStudentLmsProgressFromCloudByNis(
  nis: string,
  onUpdate: (progress: Record<string, LmsModuleProgress>) => void
): Unsubscribe {
  const cleanNis = nis.trim();
  if (!cleanNis) return () => {};

  let active = true;
  let unsubDoc: Unsubscribe | null = null;
  let unsubShard: Unsubscribe | null = null;

  void (async () => {
    try {
      const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
      const shardId = getLmsShardIdFromReportId(reportId);
      if (!active) return;

      let latestDirect: Record<string, LmsModuleProgress> | undefined;
      let latestShard: Record<string, LmsModuleProgress> | undefined;
      const emit = () => {
        if (!active || (!latestDirect && !latestShard)) return;
        onUpdate(
          sanitizeStudentLmsProgressMapForCloud(
            mergeStudentLmsProgressMaps(latestDirect, latestShard)
          )
        );
      };

      unsubDoc = onSnapshot(
        doc(db, 'lms_student_progress', reportId),
        (snap) => {
          if (!active || !snap.exists()) return;
          const raw = snap.data().progress as
            | Record<string, LmsModuleProgress>
            | undefined;
          if (raw && typeof raw === 'object') {
            latestDirect = sanitizeStudentLmsProgressMapForCloud(raw);
            emit();
          }
        },
        (error) => {
          console.warn(
            'Student LMS progress live subscription warning:',
            error.message
          );
        }
      );

      unsubShard = onSnapshot(
        doc(db, 'lms_recap_shards', shardId),
        (snap) => {
          if (!active || !snap.exists()) return;
          const entries = snap.data().entries as
            | Record<string, Record<string, LmsModuleProgress>>
            | undefined;
          const raw = entries?.[reportId];
          if (raw && typeof raw === 'object') {
            latestShard = sanitizeStudentLmsProgressMapForCloud(raw);
            emit();
          }
        },
        (error) => {
          console.warn(
            'Student LMS shard subscription warning:',
            error.message
          );
        }
      );
    } catch (err) {
      console.warn('Student LMS progress subscription setup failed:', err);
    }
  })();

  return () => {
    active = false;
    if (unsubDoc) unsubDoc();
    if (unsubShard) unsubShard();
  };
}

export async function saveStudentLmsProgressToCloud(params: {
  nis: string;
  studentId?: string;
  progressMap: Record<string, LmsModuleProgress>;
}): Promise<{
  synced: boolean;
  progressMap: Record<string, LmsModuleProgress>;
  reason?: string;
}> {
  const cleanNis = params.nis.trim();
  if (!cleanNis) {
    return {
      synced: false,
      progressMap: params.progressMap,
      reason: 'invalid_nis',
    };
  }
  try {
    const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
    const shardId = getLmsShardIdFromReportId(reportId);
    const progressRef = doc(db, 'lms_student_progress', reportId);
    const shardRef = doc(db, 'lms_recap_shards', shardId);
    const reportRef = doc(db, 'student_reports', reportId);
    const [progressSnap, shardSnap, reportSnap] = await Promise.all([
      getDoc(progressRef).catch(() => null),
      getDoc(shardRef).catch(() => null),
      getDoc(reportRef).catch(() => null),
    ]);

    const existingDocProg = progressSnap?.exists()
      ? (progressSnap.data().progress as
          | Record<string, LmsModuleProgress>
          | undefined)
      : undefined;
    const shardEntries = shardSnap?.exists()
      ? (shardSnap.data().entries as
          | Record<string, Record<string, LmsModuleProgress>>
          | undefined)
      : undefined;
    const existingShardProg = shardEntries?.[reportId];
    const reportData = reportSnap?.exists()
      ? (reportSnap.data() as {
          studentId?: string;
          ownerUid?: string;
          payload?: StudentPortalPayload;
        })
      : null;
    const reportProg = reportData?.payload?.lmsProgress;

    const mergedCloud = mergeStudentLmsProgressMaps(
      params.progressMap,
      mergeStudentLmsProgressMaps(
        mergeStudentLmsProgressMaps(existingDocProg, existingShardProg),
        reportProg
      )
    );
    const cleanProgress = sanitizeStudentLmsProgressMapForCloud(mergedCloud);

    if (
      Object.keys(cleanProgress).length === 0 &&
      !progressSnap?.exists() &&
      !existingShardProg
    ) {
      return { synced: true, progressMap: cleanProgress };
    }

    if (progressSnap?.exists()) {
      await withCloudRetry(
        () =>
          updateDoc(progressRef, {
            progress: cleanProgress,
            updatedAt: serverTimestamp(),
          }),
        'student_lms_progress_update'
      );
    } else {
      const safeStudentId =
        reportData?.studentId ||
        sanitizeFirestoreId(params.studentId || 'stu', 'stu');
      await withCloudRetry(
        () =>
          setDoc(progressRef, {
            id: reportId,
            studentId: safeStudentId,
            progress: cleanProgress,
            ...(reportData?.ownerUid ? { ownerUid: reportData.ownerUid } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        'student_lms_progress_create'
      );
    }

    const finalShardProgress = await upsertLmsShardEntry(
      reportId,
      cleanProgress
    );

    return { synced: true, progressMap: finalShardProgress };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn('Cloud student LMS progress write warning:', reason);
    return { synced: false, progressMap: params.progressMap, reason };
  }
}

async function upsertPublicPortalSnapshots(params: {
  ownerUid: string;
  settings: SchoolSettings;
  students: StudentRecord[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  materials: MaterialDefinition[];
  semesters: string[];
  semesterKkm: Record<string, number>;
  classKkm: Record<string, number>;
  semesterMaterials?: Record<string, MaterialCode[]>;
}): Promise<void> {
  const {
    ownerUid,
    settings,
    students,
    grades,
    attendance,
    materials,
    semesters,
    semesterKkm,
    classKkm,
    semesterMaterials,
  } = params;

  const availableClasses = extractActiveClasses(students);

  const defaultOverview = sanitizeForFirestore(
    computeOverviewSnapshot({
      settings,
      students,
      grades,
      attendance,
      materials,
      semesters,
      semesterKkm,
      classKkm,
      semesterMaterials,
      availableClasses,
      selectedClass: 'Semua Kelas',
      selectedSemester: settings.activeSemester || semesters[0] || '',
    })
  );

  const existingPublicSnap = await getDocs(
    query(collection(db, 'public_portal'), where('ownerUid', '==', ownerUid))
  ).catch((err) =>
    handleFirestoreError(err, OperationType.LIST, 'public_portal')
  );
  const existingPublicMap = new Map(
    existingPublicSnap.docs.map((d) => [d.id, d.data()])
  );

  let pubBatch = writeBatch(db);
  let pubOps = 0;
  const commitPubBatch = async (force = false) => {
    if (pubOps >= REPORT_BATCH_LIMIT || (force && pubOps > 0)) {
      await withCloudRetry(() => pubBatch.commit(), 'public_portal_batch');
      pubBatch = writeBatch(db);
      pubOps = 0;
      if (!force) await pauseBatchPace();
    }
  };

  // Queue index document only if changed or new
  const indexRef = doc(db, 'public_portal', 'index');
  const existingIndex = existingPublicMap.get('index');
  if (existingIndex) {
    if (!stableEqual(existingIndex.overview, defaultOverview)) {
      pubBatch.update(indexRef, {
        overview: defaultOverview,
        updatedAt: serverTimestamp(),
      });
      pubOps += 1;
      await commitPubBatch();
    }
  } else {
    pubBatch.set(indexRef, {
      id: 'index',
      overview: defaultOverview,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    pubOps += 1;
    await commitPubBatch();
  }

  // Queue per class+semester snapshots only if changed or new & clean up removed ones
  const targetSnapIds = new Set<string>(['index']);
  const allClassChoices = ['Semua Kelas', ...availableClasses];
  for (const cls of allClassChoices) {
    for (const sem of semesters) {
      const hash = await sha256Hex(`${cls}::${sem}`);
      const snapId = `ov_${hash.slice(0, 24)}`;
      targetSnapIds.add(snapId);
      const overview = sanitizeForFirestore(
        computeOverviewSnapshot({
          settings,
          students,
          grades,
          attendance,
          materials,
          semesters,
          semesterKkm,
          classKkm,
          semesterMaterials,
          availableClasses,
          selectedClass: cls,
          selectedSemester: sem,
        })
      );
      const snapRef = doc(db, 'public_portal', snapId);
      const existingSnapData = existingPublicMap.get(snapId);
      if (existingSnapData) {
        if (!stableEqual(existingSnapData.overview, overview)) {
          pubBatch.update(snapRef, {
            overview,
            updatedAt: serverTimestamp(),
          });
          pubOps += 1;
          await commitPubBatch();
        }
      } else {
        pubBatch.set(snapRef, {
          id: snapId,
          overview,
          ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pubOps += 1;
        await commitPubBatch();
      }
    }
  }

  for (const pDoc of existingPublicSnap.docs) {
    if (!targetSnapIds.has(pDoc.id)) {
      pubBatch.delete(doc(db, 'public_portal', pDoc.id));
      pubOps += 1;
      await commitPubBatch();
    }
  }
  await commitPubBatch(true);
}

let cloudSyncQueue: Promise<void> = Promise.resolve();

export function enqueueCloudSync<T>(task: () => Promise<T>): Promise<T> {
  const run = cloudSyncQueue.then(task);
  cloudSyncQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function waitForPendingCloudSync(): Promise<void> {
  return cloudSyncQueue;
}

export async function syncGradeDeltaToCloud(params: {
  payload: AdminDashboardPayload;
  savedGrades: GradeRecord[];
  createdStudents?: AdminStudentSummary[];
  createdNotifications?: NotificationRecord[];
  semestersChanged?: boolean;
}): Promise<void> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return;
    const ownerUid = user.uid;

    const {
      payload,
      savedGrades,
      createdStudents = [],
      createdNotifications = [],
      semestersChanged = false,
    } = params;

    const classKkm = normalizeClassKkmMap(payload.classKkm);

    // Ensure /app_config/main exists; if not, perform full initial cloud sync instead
    const configRef = doc(db, 'app_config', 'main');
    const configSnap = await getDoc(configRef).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'app_config/main')
    );
    if (!configSnap.exists()) {
      await syncFullDatabaseToCloudInternal(payload);
      return;
    }

    if (semestersChanged) {
      await updateDoc(configRef, {
        semesters: payload.availableSemesters,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'app_config/main')
      );
    }

    const dedupedGrades = Array.from(
      new Map(
        savedGrades.map((g) => [sanitizeFirestoreId(g.id, 'grd'), g])
      ).values()
    );
    const notificationsToSync = createdNotifications.slice(0, 40);

    // 1. Ensure ALL students referenced by createdStudents, dedupedGrades, and notifications exist in Cloud /students first so Firestore exists() rules pass
    const referencedStudentIds = new Set<string>([
      ...createdStudents.map((s) => sanitizeFirestoreId(s.id, 'stu')),
      ...dedupedGrades.map((g) => sanitizeFirestoreId(g.studentId, 'stu')),
      ...notificationsToSync.map((n) => sanitizeFirestoreId(n.studentId, 'stu')),
    ]);
    const studentByIdMap = new Map<string, AdminStudentSummary>();
    payload.students.forEach((s) =>
      studentByIdMap.set(sanitizeFirestoreId(s.id, 'stu'), s)
    );
    createdStudents.forEach((s) =>
      studentByIdMap.set(sanitizeFirestoreId(s.id, 'stu'), s)
    );
    const createdStudentIdSet = new Set(
      createdStudents.map((s) => sanitizeFirestoreId(s.id, 'stu'))
    );

    if (referencedStudentIds.size > 0) {
      const existingStuMap = new Map<string, boolean>();
      const refIds = Array.from(referencedStudentIds);
      if (refIds.length <= 25) {
        const snaps = await Promise.all(
          refIds.map((sId) => getDoc(doc(db, 'students', sId)))
        );
        snaps.forEach((s) => existingStuMap.set(s.id, s.exists()));
      } else {
        const snap = await getDocs(
          query(collection(db, 'students'), where('ownerUid', '==', ownerUid))
        ).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'students')
        );
        snap.docs.forEach((d) => existingStuMap.set(d.id, true));
      }

      const studentsToUpsert = refIds
        .filter((sId) => createdStudentIdSet.has(sId) || !existingStuMap.get(sId))
        .map((sId) => studentByIdMap.get(sId))
        .filter((s): s is AdminStudentSummary => Boolean(s));

      if (studentsToUpsert.length > 0) {
        let stuBatch = writeBatch(db);
        let stuOps = 0;
        const commitStu = async (force = false) => {
          if (stuOps >= FIRESTORE_BATCH_LIMIT || (force && stuOps > 0)) {
            await withCloudRetry(() => stuBatch.commit(), 'delta_students_batch');
            stuBatch = writeBatch(db);
            stuOps = 0;
            if (!force) await pauseBatchPace();
          }
        };

        for (const stu of studentsToUpsert) {
          const sId = sanitizeFirestoreId(stu.id, 'stu');
          const ref = doc(db, 'students', sId);
          const safeNis = (String(stu.nis || sId).trim() || sId).slice(0, 32);
          const stuFields = {
            nis: safeNis,
            name: (String(stu.name || '').trim() || `Siswa ${safeNis}`).slice(
              0,
              120
            ),
            className: (String(stu.className || '').trim() || 'VII A').slice(
              0,
              32
            ),
            gender: stu.gender === 'P' ? 'P' : 'L',
            rfidUid: (stu.rfidUid || '').slice(0, 64),
            parentName: (stu.parentName || '').slice(0, 120),
            parentWhatsapp: (stu.parentWhatsapp || '').slice(0, 32),
            photoUrl: (stu.photoUrl || '').slice(0, 500),
            qrCodeValue: (stu.qrCodeValue || `SMPN2PJOK:${safeNis}`).slice(
              0,
              200
            ),
            qrImageUrl: (stu.qrImageUrl || '').slice(0, 500),
            primarySportInterest: resolveHomeroomName(
              stu.className,
              stu.primarySportInterest
            ).slice(0, 80),
            nonAcademicActivity: resolveHomeroomWhatsapp(
              stu.className,
              stu.nonAcademicActivity
            ).slice(0, 120),
          };
          if (existingStuMap.get(sId)) {
            stuBatch.update(ref, { ...stuFields, updatedAt: serverTimestamp() });
          } else {
            stuBatch.set(ref, {
              id: sId,
              ...stuFields,
              ownerUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          stuOps += 1;
          await commitStu();
        }
        await commitStu(true);
      }
    }

    // 2. Upsert only modified/created grades
    if (dedupedGrades.length > 0) {
      const existingGradeDataMap = new Map<string, Record<string, unknown>>();
      if (dedupedGrades.length <= 25) {
        const snaps = await Promise.all(
          dedupedGrades.map((g) =>
            getDoc(doc(db, 'grades', sanitizeFirestoreId(g.id, 'grd')))
          )
        );
        snaps.forEach((s) => {
          if (s.exists()) existingGradeDataMap.set(s.id, s.data());
        });
      } else {
        const snap = await getDocs(
          query(collection(db, 'grades'), where('ownerUid', '==', ownerUid))
        ).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'grades')
        );
        snap.docs.forEach((d) => existingGradeDataMap.set(d.id, d.data()));
      }

      const gradeQueue = createSmartBatchQueue('delta_grades_batch');

      for (const g of dedupedGrades) {
        const gId = sanitizeFirestoreId(g.id, 'grd');
        const sId = sanitizeFirestoreId(g.studentId, 'stu');
        if (!studentByIdMap.has(sId)) continue;
        const ref = doc(db, 'grades', gId);
        const existing = existingGradeDataMap.get(gId);
        const cleanRemedial = (g.remedialDetail || '').slice(0, 495);
        const cleanBhvGrade =
          g.behaviorGrade === 'A' ||
          g.behaviorGrade === 'B' ||
          g.behaviorGrade === 'C' ||
          g.behaviorGrade === 'D'
            ? g.behaviorGrade
            : undefined;
        const cleanBhvNote = (g.behaviorNote || '').slice(0, 400);
        const safeSemester = (
          String(g.semester || '').trim() ||
          payload.settings.activeSemester ||
          'Ganjil 2026/2027'
        ).slice(0, 64);
        const safeMatCode = (
          String(g.materialCode || '').trim() || 'ATLETIK'
        ).slice(0, 64);
        const safeMatName = (
          String(g.materialName || '').trim() || safeMatCode
        ).slice(0, 120);
        const gradeFields = stripUndefined({
          semester: safeSemester,
          materialCode: safeMatCode,
          materialName: safeMatName,
          praktikScore: clampOptionalScore(g.praktikScore),
          pengetahuanScore: clampOptionalScore(g.pengetahuanScore),
          teacherNote: (g.teacherNote || '').slice(0, 495),
          ...(cleanRemedial || (existing && 'remedialDetail' in existing)
            ? { remedialDetail: cleanRemedial }
            : {}),
          ...(cleanBhvGrade
            ? { behaviorGrade: cleanBhvGrade }
            : existing && 'behaviorGrade' in existing
              ? { behaviorGrade: 'B' as const }
              : {}),
          ...(cleanBhvNote || (existing && 'behaviorNote' in existing)
            ? { behaviorNote: cleanBhvNote }
            : {}),
          updatedAt: (g.updatedAt || new Date().toISOString()).slice(0, 64),
        });
        if (existing) {
          gradeQueue.addUpdate(ref, {
            ...gradeFields,
            serverUpdatedAt: serverTimestamp(),
          });
        } else {
          gradeQueue.addSet(
            ref,
            {
              id: gId,
              studentId: sId,
              ...gradeFields,
              ownerUid,
              createdAt: serverTimestamp(),
              serverUpdatedAt: serverTimestamp(),
            },
            true
          );
        }
      }
      await gradeQueue.commitAll();
    }

    // 3. Insert newly created notifications (capped at newest 40 per bulk burst; check exists so existing IDs don't violate update rule)
    if (notificationsToSync.length > 0) {
      const notifSnaps = await Promise.all(
        notificationsToSync.map((n) =>
          getDoc(doc(db, 'notifications', sanitizeFirestoreId(n.id, 'notif')))
        )
      );
      const existingNotifIds = new Set(
        notifSnaps.filter((s) => s.exists()).map((s) => s.id)
      );

      const notifQueue = createSmartBatchQueue('delta_notifications_batch');
      for (const n of notificationsToSync) {
        const nId = sanitizeFirestoreId(n.id, 'notif');
        const sId = sanitizeFirestoreId(n.studentId, 'stu');
        if (existingNotifIds.has(nId) || !studentByIdMap.has(sId)) continue;
        notifQueue.addSet(
          doc(db, 'notifications', nId),
          {
            id: nId,
            studentId: sId,
            targetRole: n.targetRole || 'all',
            type: n.type || 'GRADE_UPDATE',
            title: (n.title || 'Pembaruan').slice(0, 195),
            message: (n.message || '-').slice(0, 780),
            isRead: Boolean(n.isRead),
            whatsappSent: Boolean(n.whatsappSent),
            whatsappUrl: (n.whatsappUrl || '').slice(0, 1180),
            clientCreatedAt: n.createdAt || new Date().toISOString(),
            ownerUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          true
        );
      }
      await notifQueue.commitAll();
    }

    // 4. Refresh only affected student_reports/{nisHash}
    const affectedStudentIds = new Set<string>([
      ...dedupedGrades.map((g) => g.studentId),
      ...createdStudents.map((s) => s.id),
    ]);
    const affectedStudents = payload.students.filter((s) =>
      affectedStudentIds.has(s.id)
    );

    if (affectedStudents.length > 0) {
      const cleanGrades = payload.grades.map((g) =>
        stripUndefined({
          ...g,
          id: sanitizeFirestoreId(g.id, 'grd'),
          studentId: sanitizeFirestoreId(g.studentId, 'stu'),
        })
      );
      const cleanAtt = payload.attendance.map((a) => ({
        ...a,
        id: sanitizeFirestoreId(a.id, 'att'),
        studentId: sanitizeFirestoreId(a.studentId, 'stu'),
      }));
      const cleanNotifs = payload.notifications.map((n) => ({
        ...n,
        id: sanitizeFirestoreId(n.id, 'notif'),
        studentId: sanitizeFirestoreId(n.studentId, 'stu'),
      }));

      const reportTargets = await Promise.all(
        affectedStudents.map(async (stu) => ({
          stu,
          rId: await sha256Hex(`smpn2pjok_${stu.nis.trim()}`),
        }))
      );

      const existingReportDataMap = new Map<string, Record<string, unknown>>();
      if (reportTargets.length <= 25) {
        const snaps = await Promise.all(
          reportTargets.map((t) => getDoc(doc(db, 'student_reports', t.rId)))
        );
        snaps.forEach((s) => {
          if (s.exists()) existingReportDataMap.set(s.id, s.data());
        });
      } else {
        const snap = await getDocs(
          query(
            collection(db, 'student_reports'),
            where('ownerUid', '==', ownerUid)
          )
        ).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'student_reports')
        );
        snap.docs.forEach((d) => existingReportDataMap.set(d.id, d.data()));
      }

      let rBatch = writeBatch(db);
      let rOps = 0;
      const commitReports = async (force = false) => {
        if (rOps >= REPORT_BATCH_LIMIT || (force && rOps > 0)) {
          await withCloudRetry(() => rBatch.commit(), 'delta_student_reports_batch');
          rBatch = writeBatch(db);
          rOps = 0;
          if (!force) await pauseBatchPace();
        }
      };

      for (const { stu, rId } of reportTargets) {
        const safeStu = {
          ...stu,
          id: sanitizeFirestoreId(stu.id, 'stu'),
        };
        const existingDoc = existingReportDataMap.get(rId);
        const existingLmsProg = (
          existingDoc?.payload as StudentPortalPayload | undefined
        )?.lmsProgress;
        const mergedStuLmsProg = mergeStudentLmsProgressMaps(
          payload.studentLmsProgress?.[stu.id] ??
            payload.studentLmsProgress?.[safeStu.id],
          existingLmsProg
        );
        const reportPayload = sanitizeForFirestore(
          buildStudentReportPayload({
            student: safeStu,
            settings: payload.settings,
            grades: cleanGrades,
            attendance: cleanAtt,
            notifications: cleanNotifs,
            semesters: payload.availableSemesters,
            semesterKkm: payload.semesterKkm,
            classKkm,
            materials: payload.availableMaterials,
            semesterMaterials: payload.semesterMaterials,
            lmsModules: payload.lmsModules,
            lmsProgress:
              Object.keys(mergedStuLmsProg).length > 0
                ? mergedStuLmsProg
                : undefined,
            tkjConfig: payload.tkjConfig,
            tkjRecords: payload.tkjRecords,
          })
        );
        const reportRef = doc(db, 'student_reports', rId);
        if (existingDoc) {
          rBatch.update(reportRef, {
            payload: reportPayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          rBatch.set(reportRef, {
            id: rId,
            studentId: safeStu.id,
            payload: reportPayload,
            ownerUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        rOps += 1;
        await commitReports();
      }
      await commitReports(true);
    }

    // 5. Refresh all public_portal snapshots via diffed stableEqual (unchanged docs cost 0 writes, missing classes self-heal)
    await upsertPublicPortalSnapshots({
      ownerUid,
      settings: payload.settings,
      students: payload.students,
      grades: payload.grades,
      attendance: payload.attendance,
      materials: payload.availableMaterials,
      semesters: payload.availableSemesters,
      semesterKkm: payload.semesterKkm,
      classKkm,
      semesterMaterials: payload.semesterMaterials,
    });
  });
}

async function syncStudentReportsSubset(params: {
  ownerUid: string;
  students: AdminStudentSummary[];
  allStudents?: AdminStudentSummary[];
  settings: SchoolSettings;
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  notifications: NotificationRecord[];
  semesters: string[];
  semesterKkm: Record<string, number>;
  classKkm: Record<string, number>;
  materials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  lmsModules?: LmsModule[];
  studentLmsProgress?: Record<string, Record<string, LmsModuleProgress>>;
  tkjConfig?: TkjConfig;
  tkjRecords?: TkjAssessmentRecord[];
  attendanceUpdatedAtByStudent?: Record<string, string>;
  pruneOrphans?: boolean;
  authoritativeLmsProgress?: boolean;
}): Promise<void> {
  const {
    ownerUid,
    students,
    allStudents = students,
    settings,
    grades,
    attendance,
    notifications,
    semesters,
    semesterKkm,
    classKkm,
    materials,
    semesterMaterials,
    lmsModules,
    studentLmsProgress,
    tkjConfig,
    tkjRecords,
    attendanceUpdatedAtByStudent,
    pruneOrphans = false,
    authoritativeLmsProgress = false,
  } = params;

  if (students.length === 0 && !pruneOrphans) return;

  const cleanGrades = grades.map((g) => ({
    ...g,
    id: sanitizeFirestoreId(g.id, 'grd'),
    studentId: sanitizeFirestoreId(g.studentId, 'stu'),
  }));
  const cleanAtt = attendance.map((a) => ({
    ...a,
    id: sanitizeFirestoreId(a.id, 'att'),
    studentId: sanitizeFirestoreId(a.studentId, 'stu'),
  }));
  const cleanNotifs = notifications.map((n) => ({
    ...n,
    id: sanitizeFirestoreId(n.id, 'notif'),
    studentId: sanitizeFirestoreId(n.studentId, 'stu'),
  }));

  const reportTargets = await Promise.all(
    students.map(async (stu) => ({
      rawId: stu.id,
      stu: { ...stu, id: sanitizeFirestoreId(stu.id, 'stu') },
      rId: await sha256Hex(`smpn2pjok_${stu.nis.trim()}`),
    }))
  );

  const existingReportMap = new Map<string, Record<string, unknown>>();
  if (!pruneOrphans && reportTargets.length <= 25) {
    const snaps = await Promise.all(
      reportTargets.map((t) => getDoc(doc(db, 'student_reports', t.rId)))
    );
    snaps.forEach((s) => {
      if (s.exists()) existingReportMap.set(s.id, s.data());
    });
  } else {
    const snap = await getDocs(
      query(collection(db, 'student_reports'), where('ownerUid', '==', ownerUid))
    ).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'student_reports')
    );
    snap.docs.forEach((d) => existingReportMap.set(d.id, d.data()));
  }

  let batch = writeBatch(db);
  let ops = 0;
  const commitIfNeeded = async (force = false) => {
    if (ops >= REPORT_BATCH_LIMIT || (force && ops > 0)) {
      await withCloudRetry(() => batch.commit(), 'student_reports_subset');
      batch = writeBatch(db);
      ops = 0;
      if (!force) await pauseBatchPace();
    }
  };

  for (const { rawId, stu, rId } of reportTargets) {
    const existing = existingReportMap.get(rId);
    const existingPayloadObj = existing?.payload as
      | StudentPortalPayload
      | undefined;
    const existingLmsProg = existingPayloadObj?.lmsProgress;
    const directStuLmsProg =
      studentLmsProgress?.[rawId] ?? studentLmsProgress?.[stu.id];
    const mergedStuLmsProg = authoritativeLmsProgress
      ? (directStuLmsProg ?? {})
      : mergeStudentLmsProgressMaps(directStuLmsProg, existingLmsProg);
    const attTsCandidates = [
      attendanceUpdatedAtByStudent?.ALL,
      attendanceUpdatedAtByStudent?.[rawId],
      attendanceUpdatedAtByStudent?.[stu.id],
      existingPayloadObj?.attendanceUpdatedAt,
    ].filter((v): v is string => typeof v === 'string' && v.length > 0);
    const resolvedAttUpdatedAt =
      attTsCandidates.length > 0
        ? attTsCandidates.reduce((best, cur) =>
            (Date.parse(cur) || 0) > (Date.parse(best) || 0) ? cur : best
          )
        : undefined;
    const reportPayload = sanitizeForFirestore(
      buildStudentReportPayload({
        student: stu,
        settings,
        grades: cleanGrades,
        attendance: cleanAtt,
        notifications: cleanNotifs,
        semesters,
        semesterKkm,
        classKkm,
        materials,
        semesterMaterials,
        lmsModules,
        lmsProgress:
          Object.keys(mergedStuLmsProg).length > 0
            ? mergedStuLmsProg
            : undefined,
        tkjConfig: tkjConfig ?? existingPayloadObj?.tkjConfig,
        tkjRecords: tkjRecords ?? existingPayloadObj?.tkjRecords,
        attendanceUpdatedAt: resolvedAttUpdatedAt,
      })
    );
    const reportRef = doc(db, 'student_reports', rId);
    if (existing) {
      if (!stableEqual(existing.payload, reportPayload)) {
        batch.update(reportRef, {
          payload: reportPayload,
          updatedAt: serverTimestamp(),
        });
        ops += 1;
        await commitIfNeeded();
      }
    } else {
      batch.set(reportRef, {
        id: rId,
        studentId: stu.id,
        payload: reportPayload,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      ops += 1;
      await commitIfNeeded();
    }
  }

  if (pruneOrphans) {
    const validReportIds = new Set(
      await Promise.all(
        allStudents.map((s) => sha256Hex(`smpn2pjok_${s.nis.trim()}`))
      )
    );
    for (const oldId of existingReportMap.keys()) {
      if (!validReportIds.has(oldId)) {
        batch.delete(doc(db, 'student_reports', oldId));
        ops += 1;
        await commitIfNeeded();
      }
    }
  }

  await commitIfNeeded(true);
}

export async function syncConfigAndOverviewToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;

    const configRef = doc(db, 'app_config', 'main');
    const configSnap = await getDoc(configRef).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'app_config/main')
    );
    if (!configSnap.exists()) {
      return await syncFullDatabaseToCloudInternal(payload);
    }

    const [safeLogoUrl, safeHeroImageUrl] = await Promise.all([
      uploadMediaAssetIfDataUrl(payload.settings.logoUrl, 'logo'),
      uploadMediaAssetIfDataUrl(payload.settings.heroImageUrl, 'hero'),
    ]);
    const cleanSettings: SchoolSettings = {
      ...payload.settings,
      logoUrl: safeLogoUrl,
      heroImageUrl: safeHeroImageUrl,
      whatsappGatewayToken:
        payload.settings.whatsappGatewayToken === 'CONFIGURED'
          ? ''
          : payload.settings.whatsappGatewayToken || '',
    };
    const classKkm = normalizeClassKkmMap(payload.classKkm);
    const semesterMaterials = normalizeSemesterMaterialsMap(
      payload.semesterMaterials,
      payload.availableMaterials,
      payload.availableSemesters
    );

    const configFields = {
      schoolName: cleanSettings.schoolName,
      teacherName: cleanSettings.teacherName,
      teacherNip: cleanSettings.teacherNip || '',
      principalName: (cleanSettings.principalName || '').slice(0, 120),
      principalNip: (cleanSettings.principalNip || '').slice(0, 64),
      schoolAddress: cleanSettings.schoolAddress || '',
      activeSemester: cleanSettings.activeSemester,
      logoUrl: cleanSettings.logoUrl || '',
      heroImageUrl: cleanSettings.heroImageUrl || '',
      whatsappGatewayUrl: cleanSettings.whatsappGatewayUrl || '',
      whatsappGatewayToken: cleanSettings.whatsappGatewayToken || '',
      socialLinks: cleanSettings.socialLinks,
      materials: payload.availableMaterials,
      semesters: payload.availableSemesters,
      semesterKkm: payload.semesterKkm,
      classKkm,
      semesterMaterials,
      lmsMenuEnabled: cleanSettings.lmsMenuEnabled !== false,
      futsalMenuEnabled: cleanSettings.futsalMenuEnabled !== false,
      pjokScheduleMenuEnabled: cleanSettings.pjokScheduleMenuEnabled !== false,
    };

    const existingCfg = configSnap.data();
    const configChanged = Object.entries(configFields).some(
      ([k, v]) => !stableEqual(existingCfg[k], v)
    );
    if (configChanged) {
      await updateDoc(configRef, {
        ...configFields,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, 'app_config/main')
      );
    }

    // Only refresh student_reports if settings shown on student portal or curriculum/KKM changed
    const studentVisibleConfigChanged =
      !stableEqual(existingCfg.schoolName, configFields.schoolName) ||
      !stableEqual(existingCfg.teacherName, configFields.teacherName) ||
      !stableEqual(existingCfg.teacherNip, configFields.teacherNip) ||
      !stableEqual(existingCfg.principalName ?? '', configFields.principalName) ||
      !stableEqual(existingCfg.principalNip ?? '', configFields.principalNip) ||
      !stableEqual(existingCfg.schoolAddress, configFields.schoolAddress) ||
      !stableEqual(existingCfg.activeSemester, configFields.activeSemester) ||
      !stableEqual(existingCfg.logoUrl, configFields.logoUrl) ||
      !stableEqual(existingCfg.socialLinks, configFields.socialLinks) ||
      !stableEqual(existingCfg.materials, configFields.materials) ||
      !stableEqual(existingCfg.semesters, configFields.semesters) ||
      !stableEqual(existingCfg.semesterKkm, configFields.semesterKkm) ||
      !stableEqual(existingCfg.classKkm, configFields.classKkm) ||
      !stableEqual(
        existingCfg.semesterMaterials ?? {},
        configFields.semesterMaterials
      ) ||
      !stableEqual(existingCfg.futsalMenuEnabled, configFields.futsalMenuEnabled);

    if (studentVisibleConfigChanged) {
      await syncStudentReportsSubset({
        ownerUid,
        students: payload.students,
        settings: cleanSettings,
        grades: payload.grades,
        attendance: payload.attendance,
        notifications: payload.notifications,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        materials: payload.availableMaterials,
        semesterMaterials,
        lmsModules: payload.lmsModules,
        studentLmsProgress: payload.studentLmsProgress,
        tkjConfig: payload.tkjConfig,
        tkjRecords: payload.tkjRecords,
      });
    }

    await upsertPublicPortalSnapshots({
      ownerUid,
      settings: cleanSettings,
      students: payload.students,
      grades: payload.grades,
      attendance: payload.attendance,
      materials: payload.availableMaterials,
      semesters: payload.availableSemesters,
      semesterKkm: payload.semesterKkm,
      classKkm,
      semesterMaterials,
    });

    const syncedExam = await upsertPublicExamDoc({
      ownerUid,
      examSettings: payload.examSettings,
      examQuestions: payload.examQuestions,
    });
    const syncedLms = await upsertPublicLmsDoc({
      ownerUid,
      lmsModules: payload.lmsModules,
      studentMenuEnabled: cleanSettings.lmsMenuEnabled !== false,
    });
    const syncedScheduleEntries = await upsertPublicScheduleDoc({
      ownerUid,
      entries: payload.pjokSchedules,
      publicEnabled: cleanSettings.pjokScheduleMenuEnabled !== false,
      teacherName: cleanSettings.teacherName,
      availableClasses: payload.availableClasses,
    });

    return {
      ...payload,
      settings: cleanSettings,
      classKkm,
      examSettings: syncedExam.settings,
      examQuestions: syncedExam.questions,
      lmsModules: syncedLms,
      pjokSchedules: syncedScheduleEntries,
    };
  });
}

export async function syncExamBankToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const syncedExam = await upsertPublicExamDoc({
      ownerUid: user.uid,
      examSettings: payload.examSettings,
      examQuestions: payload.examQuestions,
    });
    return {
      ...payload,
      examSettings: syncedExam.settings,
      examQuestions: syncedExam.questions,
    };
  });
}

export async function syncLmsModulesToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const studentMenuEnabled = payload.settings.lmsMenuEnabled !== false;
    const syncedModules = await upsertPublicLmsDoc({
      ownerUid: user.uid,
      lmsModules: payload.lmsModules,
      studentMenuEnabled,
    });
    try {
      const configRef = doc(db, 'app_config', 'main');
      const cfgSnap = await getDoc(configRef);
      if (cfgSnap.exists()) {
        const currentCfg = cfgSnap.data();
        const prevVisible =
          typeof currentCfg.lmsMenuEnabled === 'boolean'
            ? currentCfg.lmsMenuEnabled
            : true;
        if (prevVisible !== studentMenuEnabled) {
          await updateDoc(configRef, {
            lmsMenuEnabled: studentMenuEnabled,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      console.warn('Sync app_config lmsMenuEnabled skipped:', err);
    }
    return {
      ...payload,
      settings: {
        ...payload.settings,
        lmsMenuEnabled: studentMenuEnabled,
      },
      lmsModules: syncedModules,
    };
  });
}

export async function syncPjokScheduleToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const publicEnabled = payload.settings.pjokScheduleMenuEnabled !== false;
    const syncedEntries = await upsertPublicScheduleDoc({
      ownerUid: user.uid,
      entries: payload.pjokSchedules,
      publicEnabled,
      teacherName: payload.settings.teacherName,
      availableClasses: payload.availableClasses,
    });
    try {
      const configRef = doc(db, 'app_config', 'main');
      const cfgSnap = await getDoc(configRef);
      if (cfgSnap.exists()) {
        const currentCfg = cfgSnap.data();
        const prevVisible =
          typeof currentCfg.pjokScheduleMenuEnabled === 'boolean'
            ? currentCfg.pjokScheduleMenuEnabled
            : true;
        if (prevVisible !== publicEnabled) {
          await updateDoc(configRef, {
            pjokScheduleMenuEnabled: publicEnabled,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      console.warn('Sync app_config pjokScheduleMenuEnabled skipped:', err);
    }
    return {
      ...payload,
      settings: {
        ...payload.settings,
        pjokScheduleMenuEnabled: publicEnabled,
      },
      pjokSchedules: syncedEntries,
    };
  });
}

function serializePjokAgendaForFirestore(
  entry: PjokAgendaEntry,
  ownerUid: string
) {
  const safeId = sanitizeFirestoreId(entry.id, 'agd');
  const safeNotes = String(entry.teachingNotes ?? '').trim().slice(0, 600);
  const safePresent =
    Number.isFinite(entry.presentCount) && entry.presentCount >= 0
      ? Math.min(500, Math.round(entry.presentCount))
      : 0;
  const safeTotal =
    typeof entry.totalStudentsCount === 'number' &&
    Number.isFinite(entry.totalStudentsCount) &&
    entry.totalStudentsCount >= 0
      ? Math.min(500, Math.round(entry.totalStudentsCount))
      : undefined;

  return sanitizeForFirestore({
    id: safeId,
    date: String(entry.date).trim().slice(0, 10),
    semester: String(entry.semester || 'Ganjil 2026/2027').trim().slice(0, 64),
    className: String(entry.className).trim().slice(0, 32),
    scheduleId: String(entry.scheduleId ?? '').trim().slice(0, 96),
    scheduleSlotLabel: String(entry.scheduleSlotLabel ?? '').trim().slice(0, 100),
    materialTaught: String(entry.materialTaught).trim().slice(0, 200),
    presentCount: safePresent,
    ...(safeTotal !== undefined ? { totalStudentsCount: safeTotal } : {}),
    attendanceSummaryText: String(entry.attendanceSummaryText ?? '')
      .trim()
      .slice(0, 120),
    teachingNotes: safeNotes,
    teacherName: String(entry.teacherName ?? '').trim().slice(0, 120),
    clientUpdatedAt: String(
      entry.updatedAt || new Date().toISOString()
    ).slice(0, 64),
    ownerUid,
  });
}

export async function syncPjokAgendasDeltaToCloud(
  payload: AdminDashboardPayload,
  opts?: {
    affectedAgendaIds?: string[];
    deletedAgendaIds?: string[];
  }
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;
    const allAgendas = normalizePjokAgendaList(payload.pjokAgendas ?? []);
    saveLocalAdminAgendas(allAgendas);

    const affectedSet = new Set(
      (opts?.affectedAgendaIds ?? []).map((id) => sanitizeFirestoreId(id, 'agd'))
    );
    const deletedSet = new Set(
      (opts?.deletedAgendaIds ?? []).map((id) => sanitizeFirestoreId(id, 'agd'))
    );
    const targetAgendas =
      affectedSet.size > 0
        ? allAgendas.filter((a) =>
            affectedSet.has(sanitizeFirestoreId(a.id, 'agd'))
          )
        : allAgendas;

    if (targetAgendas.length > 0 || deletedSet.size > 0) {
      const existingMap = new Map<string, Record<string, unknown>>();
      const idsToCheck = Array.from(
        new Set([
          ...targetAgendas.map((a) => sanitizeFirestoreId(a.id, 'agd')),
          ...Array.from(deletedSet),
        ])
      );
      if (idsToCheck.length <= 25) {
        const snaps = await Promise.all(
          idsToCheck.map((id) => getDoc(doc(db, 'pjok_agendas', id)))
        );
        snaps.forEach((s) => {
          if (s.exists()) existingMap.set(s.id, s.data());
        });
      } else {
        const listSnap = await getDocs(
          query(collection(db, 'pjok_agendas'), where('ownerUid', '==', ownerUid))
        ).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'pjok_agendas')
        );
        listSnap.docs.forEach((d) => existingMap.set(d.id, d.data()));
      }

      const queue = createSmartBatchQueue('pjok_agendas_delta');
      for (const item of targetAgendas) {
        const serialized = serializePjokAgendaForFirestore(item, ownerUid);
        const ref = doc(db, 'pjok_agendas', serialized.id);
        if (existingMap.has(serialized.id)) {
          const { id: _id, ownerUid: _owner, ...updatable } = serialized;
          queue.addUpdate(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        } else {
          queue.addSet(ref, {
            ...serialized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const delId of deletedSet) {
        if (existingMap.has(delId)) {
          queue.addDelete(doc(db, 'pjok_agendas', delId));
        }
      }
      await queue.commitAll();
    }

    return {
      ...payload,
      pjokAgendas: allAgendas,
    };
  });
}

function firestoreTimestampToIso(val: unknown, fallbackIso: string): string {
  if (val && typeof val === 'object' && 'toDate' in val) {
    try {
      const d = (val as { toDate: () => Date }).toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        return d.toISOString();
      }
    } catch {
      // ignore conversion errors
    }
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return fallbackIso;
}

export async function submitFutsalRegistrationToCloud(
  record: FutsalRegistrationRecord
): Promise<boolean> {
  try {
    const safeId = sanitizeFirestoreId(record.id, 'fut');
    const ref = doc(db, 'futsal_registrations', safeId);
    await setDoc(ref, {
      id: safeId,
      fullName: String(record.fullName || '').trim().slice(0, 120),
      className: String(record.className || '').trim().slice(0, 32),
      category: record.category === 'Putri' ? 'Putri' : 'Putra',
      source: 'public_form',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Cloud futsal submission skipped:', err);
    return false;
  }
}

export async function fetchFutsalRegistrationsFromCloud(): Promise<
  FutsalRegistrationRecord[]
> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) {
    return [];
  }
  const snap = await getDocs(
    query(
      collection(db, 'futsal_registrations'),
      where('source', 'in', ['public_form', 'admin'])
    )
  ).catch((err) =>
    handleFirestoreError(err, OperationType.LIST, 'futsal_registrations')
  );
  const nowIso = new Date().toISOString();
  return snap.docs
    .map((docSnap) => {
      const data = docSnap.data();
      const cat: FutsalGenderCategory =
        data.category === 'Putri' ? 'Putri' : 'Putra';
      const src: 'public_form' | 'admin' =
        data.source === 'admin' ? 'admin' : 'public_form';
      return {
        id: String(data.id ?? docSnap.id),
        fullName: String(data.fullName ?? ''),
        className: String(data.className ?? ''),
        category: cat,
        source: src,
        createdAt: firestoreTimestampToIso(data.createdAt, nowIso),
        updatedAt: firestoreTimestampToIso(data.updatedAt, nowIso),
      };
    })
    .filter((item) => item.fullName.length >= 2 && item.className.length >= 1)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function upsertFutsalRegistrationsBatchToCloud(params: {
  ownerUid: string;
  registrations: FutsalRegistrationRecord[];
  pruneMissing?: boolean;
}): Promise<void> {
  const { ownerUid, registrations, pruneMissing = false } = params;
  const existingSnap = await getDocs(
    query(
      collection(db, 'futsal_registrations'),
      where('source', 'in', ['public_form', 'admin'])
    )
  ).catch((err) =>
    handleFirestoreError(err, OperationType.LIST, 'futsal_registrations')
  );
  const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
  const targetIds = new Set<string>();

  for (const item of registrations) {
    const safeId = sanitizeFirestoreId(item.id, 'fut');
    targetIds.add(safeId);
    const ref = doc(db, 'futsal_registrations', safeId);
    const safeName = String(item.fullName || '').trim().slice(0, 120);
    const safeClass = String(item.className || '').trim().slice(0, 32);
    const safeCategory: FutsalGenderCategory =
      item.category === 'Putri' ? 'Putri' : 'Putra';
    if (safeName.length < 2 || !safeClass) continue;

    const existing = existingMap.get(safeId);
    if (existing) {
      const changed =
        String(existing.fullName ?? '') !== safeName ||
        String(existing.className ?? '') !== safeClass ||
        String(existing.category ?? '') !== safeCategory ||
        String(existing.ownerUid ?? '') !== ownerUid;
      if (changed) {
        await updateDoc(ref, {
          fullName: safeName,
          className: safeClass,
          category: safeCategory,
          ownerUid,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        id: safeId,
        fullName: safeName,
        className: safeClass,
        category: safeCategory,
        source: item.source === 'public_form' ? 'public_form' : 'admin',
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (pruneMissing) {
    for (const oldId of existingMap.keys()) {
      if (!targetIds.has(oldId)) {
        await deleteDoc(doc(db, 'futsal_registrations', oldId));
      }
    }
  }
}

export async function syncFutsalRegistrationsToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    await upsertFutsalRegistrationsBatchToCloud({
      ownerUid: user.uid,
      registrations: payload.futsalRegistrations ?? [],
      pruneMissing: true,
    });
    return payload;
  });
}

export async function syncStudentLmsProgressDeltaToCloud(
  payload: AdminDashboardPayload,
  targetStudentIds?: string[],
  overwrite = false
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;
    const classKkm = normalizeClassKkmMap(payload.classKkm);

    const targetStudents =
      targetStudentIds && targetStudentIds.length > 0
        ? payload.students.filter((s) => targetStudentIds.includes(s.id))
        : payload.students.filter(
            (s) =>
              payload.studentLmsProgress?.[s.id] &&
              Object.keys(payload.studentLmsProgress[s.id]).length > 0
          );

    if (targetStudents.length > 0) {
      await syncStudentReportsSubset({
        ownerUid,
        students: targetStudents,
        allStudents: payload.students,
        settings: payload.settings,
        grades: payload.grades,
        attendance: payload.attendance,
        notifications: payload.notifications,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        materials: payload.availableMaterials,
        semesterMaterials: payload.semesterMaterials,
        lmsModules: payload.lmsModules,
        studentLmsProgress: payload.studentLmsProgress,
        tkjConfig: payload.tkjConfig,
        tkjRecords: payload.tkjRecords,
        authoritativeLmsProgress: overwrite,
      });

      const shardEntriesMap = new Map<
        string,
        Record<string, LmsModuleProgress>
      >();

      await Promise.all(
        targetStudents.map(async (stu) => {
          const cleanNis = stu.nis.trim();
          if (!cleanNis) return;
          const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
          const progRef = doc(db, 'lms_student_progress', reportId);
          const safeSid = sanitizeFirestoreId(stu.id, 'stu');
          const stuProg = sanitizeStudentLmsProgressMapForCloud(
            payload.studentLmsProgress?.[stu.id] ??
              payload.studentLmsProgress?.[safeSid] ??
              {}
          );
          const existingSnap = await getDoc(progRef).catch(() => null);
          if (existingSnap?.exists()) {
            const existingData = existingSnap.data();
            const merged = overwrite
              ? stuProg
              : sanitizeStudentLmsProgressMapForCloud(
                  mergeStudentLmsProgressMaps(
                    stuProg,
                    existingData.progress as
                      | Record<string, LmsModuleProgress>
                      | undefined
                  )
                );
            shardEntriesMap.set(reportId, merged);
            await updateDoc(progRef, {
              progress: merged,
              ...(!existingData.ownerUid ? { ownerUid } : {}),
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(
                err,
                OperationType.WRITE,
                `lms_student_progress/${reportId}`
              )
            );
          } else if (Object.keys(stuProg).length > 0) {
            shardEntriesMap.set(reportId, stuProg);
            await setDoc(progRef, {
              id: reportId,
              studentId: safeSid,
              progress: stuProg,
              ownerUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(
                err,
                OperationType.WRITE,
                `lms_student_progress/${reportId}`
              )
            );
          } else if (overwrite) {
            shardEntriesMap.set(reportId, {});
          }
        })
      );

      await upsertLmsShardsBatchAsAdmin(shardEntriesMap, overwrite);
    }

    return payload;
  });
}

export function subscribeAdminStudentLmsProgressFromCloud(
  onUpdate: (
    progressByStudent: Record<string, Record<string, LmsModuleProgress>>
  ) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) return () => {};
  const qReports = query(
    collection(db, 'student_reports'),
    where('ownerUid', '==', user.uid)
  );
  const qDirectLms = query(
    collection(db, 'lms_student_progress'),
    where('ownerUid', '==', user.uid)
  );

  let latestFromReports: Record<string, Record<string, LmsModuleProgress>> = {};
  let latestFromDirect: Record<string, Record<string, LmsModuleProgress>> = {};

  const emitMerged = () => {
    const merged: Record<string, Record<string, LmsModuleProgress>> = {};
    const sids = new Set([
      ...Object.keys(latestFromReports),
      ...Object.keys(latestFromDirect),
    ]);
    sids.forEach((sid) => {
      merged[sid] = mergeStudentLmsProgressMaps(
        latestFromDirect[sid],
        latestFromReports[sid]
      );
    });
    onUpdate(merged);
  };

  const unsubReports = onSnapshot(
    qReports,
    (snapshot) => {
      const next: Record<string, Record<string, LmsModuleProgress>> = {};
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data() as {
          studentId?: string;
          payload?: StudentPortalPayload;
        };
        const sid = data.studentId || data.payload?.student?.id;
        const prog = data.payload?.lmsProgress;
        if (sid && prog && typeof prog === 'object' && Object.keys(prog).length > 0) {
          next[sid] = prog;
        }
      });
      latestFromReports = next;
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'student_reports');
    }
  );

  const unsubDirect = onSnapshot(
    qDirectLms,
    (snapshot) => {
      const next: Record<string, Record<string, LmsModuleProgress>> = {};
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data() as {
          studentId?: string;
          progress?: Record<string, LmsModuleProgress>;
        };
        const sid = data.studentId;
        const prog = data.progress;
        if (sid && prog && typeof prog === 'object' && Object.keys(prog).length > 0) {
          next[sid] = prog;
        }
      });
      latestFromDirect = next;
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'lms_student_progress');
    }
  );

  return () => {
    unsubReports();
    unsubDirect();
  };
}

/**
 * Writes a single scanned attendance record directly to Firestore without
 * reading/deleting unrelated records from other devices. Safe for concurrent
 * cross-device Face Scan / QR / RFID logging.
 */
export async function upsertSingleAttendanceToCloud(
  record: AttendanceRecord,
  notification?: NotificationRecord | null
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) return false;
  const ownerUid = user.uid;
  const attId = sanitizeFirestoreId(record.id, 'att');
  const stuId = sanitizeFirestoreId(record.studentId, 'stu');
  const ref = doc(db, 'attendance', attId);
  const cleanWaUrl = (record.whatsappUrl || '').slice(0, 1180);
  const cleanNotifiedAt = (record.notifiedAt || '').slice(0, 64);
  const cleanBehaviorGrade =
    record.behaviorGrade === 'A' ||
    record.behaviorGrade === 'B' ||
    record.behaviorGrade === 'C' ||
    record.behaviorGrade === 'D'
      ? record.behaviorGrade
      : undefined;

  const docData: Record<string, unknown> = {
    id: attId,
    studentId: stuId,
    date: record.date,
    time: record.time,
    status: record.status,
    method: record.method,
    whatsappNotified: Boolean(record.whatsappNotified),
    whatsappMessage: (record.whatsappMessage || '').slice(0, 780),
    ...(cleanWaUrl ? { whatsappUrl: cleanWaUrl } : {}),
    ...(cleanNotifiedAt ? { notifiedAt: cleanNotifiedAt } : {}),
    ...(cleanBehaviorGrade ? { behaviorGrade: cleanBehaviorGrade } : {}),
    ...(record.behaviorNote
      ? { behaviorNote: record.behaviorNote.slice(0, 400) }
      : {}),
    ...(record.materialTopic
      ? { materialTopic: record.materialTopic.slice(0, 160) }
      : {}),
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, docData).catch((err) =>
    handleFirestoreError(err, OperationType.WRITE, `attendance/${attId}`)
  );

  if (notification) {
    const notifId = sanitizeFirestoreId(notification.id, 'notif');
    const notifRef = doc(db, 'notifications', notifId);
    const cleanNotifWaUrl = (notification.whatsappUrl || '').slice(0, 1180);
    await setDoc(notifRef, {
      id: notifId,
      studentId: stuId,
      targetRole: notification.targetRole,
      type: notification.type,
      title: notification.title.slice(0, 180),
      message: notification.message.slice(0, 780),
      isRead: Boolean(notification.isRead),
      whatsappSent: Boolean(notification.whatsappSent),
      ...(cleanNotifWaUrl ? { whatsappUrl: cleanNotifWaUrl } : {}),
      clientCreatedAt: (notification.createdAt || new Date().toISOString()).slice(
        0,
        64
      ),
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `notifications/${notifId}`)
    );
  }

  return true;
}

/**
 * Live Firestore listener on the Admin's attendance collection so Face Scans,
 * QR scans, or RFID taps performed on any other phone/tablet/browser appear
 * instantly in Log Kehadiran Real-Time on all open devices.
 */
export function subscribeAdminAttendanceFromCloud(
  onUpdate: (records: AttendanceRecord[]) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) {
    return () => {};
  }
  const q = query(
    collection(db, 'attendance'),
    where('ownerUid', '==', user.uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const records: AttendanceRecord[] = [];
      snap.docs.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const studentId = typeof d.studentId === 'string' ? d.studentId : '';
        const date = typeof d.date === 'string' ? d.date : '';
        const time = typeof d.time === 'string' ? d.time : '';
        if (!studentId || !date || !time) return;
        const status =
          d.status === 'Hadir' ||
          d.status === 'Terlambat' ||
          d.status === 'Izin' ||
          d.status === 'Sakit' ||
          d.status === 'Alpa'
            ? d.status
            : 'Hadir';
        const method =
          d.method === 'QR_SCAN' ||
          d.method === 'RFID_TAP' ||
          d.method === 'NFC_TAP' ||
          d.method === 'FACE_SCAN' ||
          d.method === 'MANUAL'
            ? d.method
            : 'MANUAL';
        const behaviorGrade =
          d.behaviorGrade === 'A' ||
          d.behaviorGrade === 'B' ||
          d.behaviorGrade === 'C' ||
          d.behaviorGrade === 'D'
            ? d.behaviorGrade
            : undefined;
        records.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          studentId,
          date,
          time,
          status,
          method,
          whatsappNotified: Boolean(d.whatsappNotified),
          whatsappMessage:
            typeof d.whatsappMessage === 'string' ? d.whatsappMessage : '',
          whatsappUrl:
            typeof d.whatsappUrl === 'string' ? d.whatsappUrl : undefined,
          notifiedAt:
            typeof d.notifiedAt === 'string' ? d.notifiedAt : undefined,
          behaviorGrade,
          behaviorNote:
            typeof d.behaviorNote === 'string' ? d.behaviorNote : undefined,
          materialTopic:
            typeof d.materialTopic === 'string' ? d.materialTopic : undefined,
        });
      });
      onUpdate(records);
    },
    (err) => {
      console.warn('Live attendance listener warning:', err);
    }
  );
}

export async function syncAttendanceDeltaToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;

    const configSnap = await getDoc(doc(db, 'app_config', 'main')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'app_config/main')
    );
    if (!configSnap.exists()) {
      return await syncFullDatabaseToCloudInternal(payload);
    }

    const targetStudentIds = new Set(
      payload.students.map((s) => sanitizeFirestoreId(s.id, 'stu'))
    );
    const affectedStudentIds = new Set<string>();

    const [existingAttSnap, existingNotifSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'attendance'), where('ownerUid', '==', ownerUid))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'attendance')),
      getDocs(
        query(collection(db, 'notifications'), where('ownerUid', '==', ownerUid))
      ).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'notifications')
      ),
    ]);

    const existingAttMap = new Map(
      existingAttSnap.docs.map((d) => [d.id, d.data()])
    );
    const cleanAtt = payload.attendance
      .map((a) => ({
        ...a,
        id: sanitizeFirestoreId(a.id, 'att'),
        studentId: sanitizeFirestoreId(a.studentId, 'stu'),
      }))
      .filter((a) => targetStudentIds.has(a.studentId));
    const targetAttIds = new Set(cleanAtt.map((a) => a.id));

    const attQueue = createSmartBatchQueue('delta_attendance_batch');

    for (const a of cleanAtt) {
      const ref = doc(db, 'attendance', a.id);
      const existing = existingAttMap.get(a.id);
      const cleanWaUrl = (a.whatsappUrl || '').slice(0, 1180);
      const cleanNotifiedAt = (a.notifiedAt || '').slice(0, 64);
      const cleanBehaviorGrade =
        a.behaviorGrade === 'A' ||
        a.behaviorGrade === 'B' ||
        a.behaviorGrade === 'C' ||
        a.behaviorGrade === 'D'
          ? a.behaviorGrade
          : undefined;
      const cleanBehaviorNote = (a.behaviorNote || '').slice(0, 400);
      const cleanMaterialTopic = (a.materialTopic || '').slice(0, 160);
      const attFields = {
        date: a.date,
        time: a.time,
        status: a.status,
        method: a.method,
        whatsappNotified: Boolean(a.whatsappNotified),
        whatsappMessage: (a.whatsappMessage || '').slice(0, 780),
        ...(cleanWaUrl || (existing && 'whatsappUrl' in existing)
          ? { whatsappUrl: cleanWaUrl }
          : {}),
        ...(cleanNotifiedAt || (existing && 'notifiedAt' in existing)
          ? { notifiedAt: cleanNotifiedAt }
          : {}),
        ...(cleanBehaviorGrade
          ? { behaviorGrade: cleanBehaviorGrade }
          : existing && 'behaviorGrade' in existing
            ? { behaviorGrade: 'B' as const }
            : {}),
        ...(cleanBehaviorNote || (existing && 'behaviorNote' in existing)
          ? { behaviorNote: cleanBehaviorNote }
          : {}),
        ...(cleanMaterialTopic || (existing && 'materialTopic' in existing)
          ? { materialTopic: cleanMaterialTopic }
          : {}),
      };
      if (existing) {
        const changed = Object.entries(attFields).some(
          ([k, v]) => !stableEqual(existing[k], v)
        );
        if (changed) {
          attQueue.addUpdate(ref, { ...attFields, updatedAt: serverTimestamp() });
          affectedStudentIds.add(a.studentId);
        }
      } else {
        attQueue.addSet(
          ref,
          {
            id: a.id,
            studentId: a.studentId,
            ...attFields,
            ownerUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          true
        );
        affectedStudentIds.add(a.studentId);
      }
    }
    for (const [oldId, oldData] of existingAttMap.entries()) {
      if (!targetAttIds.has(oldId)) {
        attQueue.addDelete(doc(db, 'attendance', oldId));
        if (typeof oldData.studentId === 'string') {
          affectedStudentIds.add(oldData.studentId);
        }
      }
    }
    await attQueue.commitAll();

    const existingNotifMap = new Map(
      existingNotifSnap.docs.map((d) => [d.id, d.data()])
    );
    const cleanNotifs = payload.notifications
      .map((n) => ({
        ...n,
        id: sanitizeFirestoreId(n.id, 'notif'),
        studentId: sanitizeFirestoreId(n.studentId, 'stu'),
      }))
      .filter((n) => targetStudentIds.has(n.studentId));
    const targetNotifIds = new Set(cleanNotifs.map((n) => n.id));

    const notifQueue = createSmartBatchQueue('delta_att_notifications_batch');
    for (const n of cleanNotifs) {
      const ref = doc(db, 'notifications', n.id);
      const notifFields = {
        isRead: Boolean(n.isRead),
        whatsappSent: Boolean(n.whatsappSent),
      };
      const existing = existingNotifMap.get(n.id);
      if (existing) {
        if (
          Boolean(existing.isRead) !== notifFields.isRead ||
          Boolean(existing.whatsappSent) !== notifFields.whatsappSent
        ) {
          notifQueue.addUpdate(ref, {
            ...notifFields,
            updatedAt: serverTimestamp(),
          });
          affectedStudentIds.add(n.studentId);
        }
      } else {
        notifQueue.addSet(
          ref,
          {
            id: n.id,
            studentId: n.studentId,
            targetRole: n.targetRole || 'all',
            type: n.type || 'GRADE_UPDATE',
            title: (n.title || 'Pembaruan').slice(0, 195),
            message: (n.message || '-').slice(0, 780),
            ...notifFields,
            whatsappUrl: (n.whatsappUrl || '').slice(0, 1180),
            clientCreatedAt: n.createdAt || new Date().toISOString(),
            ownerUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          true
        );
        affectedStudentIds.add(n.studentId);
      }
    }
    for (const [oldId, oldData] of existingNotifMap.entries()) {
      if (!targetNotifIds.has(oldId)) {
        notifQueue.addDelete(doc(db, 'notifications', oldId));
        if (typeof oldData.studentId === 'string') {
          affectedStudentIds.add(oldData.studentId);
        }
      }
    }
    await notifQueue.commitAll();

    const affectedStudents = payload.students.filter((s) =>
      affectedStudentIds.has(sanitizeFirestoreId(s.id, 'stu'))
    );
    const classKkm = normalizeClassKkmMap(payload.classKkm);

    if (affectedStudents.length > 0) {
      await syncStudentReportsSubset({
        ownerUid,
        students: affectedStudents,
        allStudents: payload.students,
        settings: payload.settings,
        grades: payload.grades,
        attendance: cleanAtt,
        notifications: cleanNotifs,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        materials: payload.availableMaterials,
        semesterMaterials: payload.semesterMaterials,
        lmsModules: payload.lmsModules,
        studentLmsProgress: payload.studentLmsProgress,
        tkjConfig: payload.tkjConfig,
        tkjRecords: payload.tkjRecords,
        attendanceUpdatedAtByStudent: payload.attendanceUpdatedAtByStudent,
      });

      await upsertPublicPortalSnapshots({
        ownerUid,
        settings: payload.settings,
        students: payload.students,
        grades: payload.grades,
        attendance: cleanAtt,
        materials: payload.availableMaterials,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        semesterMaterials: payload.semesterMaterials,
      });
    }

    return payload;
  });
}

export async function syncStudentsDeltaToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;

    const configSnap = await getDoc(doc(db, 'app_config', 'main')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'app_config/main')
    );
    if (!configSnap.exists()) {
      return await syncFullDatabaseToCloudInternal(payload);
    }

    const migratedStudents: AdminStudentSummary[] = [];
    for (const stu of payload.students) {
      const [safePhoto, safeQr] = await Promise.all([
        uploadMediaAssetIfDataUrl(stu.photoUrl, 'photo'),
        uploadMediaAssetIfDataUrl(stu.qrImageUrl, 'qr'),
      ]);
      migratedStudents.push({
        ...stu,
        id: sanitizeFirestoreId(stu.id, 'stu'),
        photoUrl: safePhoto,
        qrImageUrl: safeQr,
      });
    }

    const existingStudentsSnap = await getDocs(
      query(collection(db, 'students'), where('ownerUid', '==', ownerUid))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'students'));
    const existingStudentMap = new Map(
      existingStudentsSnap.docs.map((d) => [d.id, d.data()])
    );
    const targetStudentIds = new Set(migratedStudents.map((s) => s.id));

    const deletedStudentIds = Array.from(existingStudentMap.keys()).filter(
      (id) => !targetStudentIds.has(id)
    );
    // If a student was deleted, run full diffed sync to clean up orphaned grades/attendance/notifications
    if (deletedStudentIds.length > 0) {
      return await syncFullDatabaseToCloudInternal({
        ...payload,
        students: migratedStudents,
      });
    }

    const addedStudentIds = new Set<string>();
    const changedStudents: AdminStudentSummary[] = [];

    let stuBatch = writeBatch(db);
    let stuOps = 0;
    const commitStu = async (force = false) => {
      if (stuOps >= FIRESTORE_BATCH_LIMIT || (force && stuOps > 0)) {
        await withCloudRetry(() => stuBatch.commit(), 'students_delta_batch');
        stuBatch = writeBatch(db);
        stuOps = 0;
      }
    };

    for (const stu of migratedStudents) {
      const ref = doc(db, 'students', stu.id);
      const safeNis = (String(stu.nis || stu.id).trim() || stu.id).slice(0, 32);
      const safeName = (
        String(stu.name || '').trim() || `Siswa ${safeNis}`
      ).slice(0, 120);
      const safeClass = (String(stu.className || '').trim() || 'VII A').slice(
        0,
        32
      );
      const stuFields = {
        nis: safeNis,
        name: safeName,
        className: safeClass,
        gender: stu.gender === 'P' ? 'P' : 'L',
        rfidUid: (stu.rfidUid || '').slice(0, 64),
        parentName: (stu.parentName || '').slice(0, 120),
        parentWhatsapp: (stu.parentWhatsapp || '').slice(0, 32),
        photoUrl: (stu.photoUrl || '').slice(0, 500),
        qrCodeValue: (stu.qrCodeValue || `SMPN2PJOK:${safeNis}`).slice(0, 200),
        qrImageUrl: (stu.qrImageUrl || '').slice(0, 500),
        primarySportInterest: resolveHomeroomName(
          safeClass,
          stu.primarySportInterest
        ).slice(0, 80),
        nonAcademicActivity: resolveHomeroomWhatsapp(
          safeClass,
          stu.nonAcademicActivity
        ).slice(0, 120),
      };
      const existing = existingStudentMap.get(stu.id);
      if (existing) {
        const changed = Object.entries(stuFields).some(
          ([k, v]) => !stableEqual(existing[k], v)
        );
        if (changed) {
          stuBatch.update(ref, { ...stuFields, updatedAt: serverTimestamp() });
          stuOps += 1;
          changedStudents.push(stu);
          await commitStu();
        }
      } else {
        stuBatch.set(ref, {
          id: stu.id,
          ...stuFields,
          ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        stuOps += 1;
        addedStudentIds.add(stu.id);
        changedStudents.push(stu);
        await commitStu();
      }
    }
    await commitStu(true);

    // Seed initial default grades for newly added students without scanning all grades
    if (addedStudentIds.size > 0) {
      const newGrades = payload.grades.filter((g) =>
        addedStudentIds.has(sanitizeFirestoreId(g.studentId, 'stu'))
      );
      const newGradeQueue = createSmartBatchQueue('students_new_grades_batch');
      for (const g of newGrades) {
        const gId = sanitizeFirestoreId(g.id, 'grd');
        const sId = sanitizeFirestoreId(g.studentId, 'stu');
        const cleanRemedial = (g.remedialDetail || '').slice(0, 495);
        const cleanBhvGrade =
          g.behaviorGrade === 'A' ||
          g.behaviorGrade === 'B' ||
          g.behaviorGrade === 'C' ||
          g.behaviorGrade === 'D'
            ? g.behaviorGrade
            : undefined;
        const cleanBhvNote = (g.behaviorNote || '').slice(0, 400);
        newGradeQueue.addSet(
          doc(db, 'grades', gId),
          {
            id: gId,
            studentId: sId,
            ...stripUndefined({
              semester: (
                String(g.semester || '').trim() ||
                payload.settings.activeSemester ||
                'Ganjil 2026/2027'
              ).slice(0, 64),
              materialCode: (
                String(g.materialCode || '').trim() || 'ATLETIK'
              ).slice(0, 64),
              materialName: (
                String(g.materialName || '').trim() || 'ATLETIK'
              ).slice(0, 120),
              praktikScore:
                typeof g.praktikScore === 'number' ? g.praktikScore : null,
              pengetahuanScore:
                typeof g.pengetahuanScore === 'number'
                  ? g.pengetahuanScore
                  : null,
              teacherNote: (g.teacherNote || '').slice(0, 495),
              ...(cleanRemedial ? { remedialDetail: cleanRemedial } : {}),
              ...(cleanBhvGrade ? { behaviorGrade: cleanBhvGrade } : {}),
              ...(cleanBhvNote ? { behaviorNote: cleanBhvNote } : {}),
              updatedAt: (g.updatedAt || new Date().toISOString()).slice(0, 64),
            }),
            ownerUid,
            createdAt: serverTimestamp(),
            serverUpdatedAt: serverTimestamp(),
          },
          true
        );
      }
      await newGradeQueue.commitAll();
    }

    const classKkm = normalizeClassKkmMap(payload.classKkm);
    if (changedStudents.length > 0) {
      await syncStudentReportsSubset({
        ownerUid,
        students: changedStudents,
        allStudents: migratedStudents,
        settings: payload.settings,
        grades: payload.grades,
        attendance: payload.attendance,
        notifications: payload.notifications,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        materials: payload.availableMaterials,
        semesterMaterials: payload.semesterMaterials,
        tkjConfig: payload.tkjConfig,
        tkjRecords: payload.tkjRecords,
      });

      await upsertPublicPortalSnapshots({
        ownerUid,
        settings: payload.settings,
        students: migratedStudents,
        grades: payload.grades,
        attendance: payload.attendance,
        materials: payload.availableMaterials,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        semesterMaterials: payload.semesterMaterials,
      });
    }

    return {
      ...payload,
      students: migratedStudents,
      classKkm,
    };
  });
}

function serializeTkjRecordForFirestore(
  rec: TkjAssessmentRecord,
  ownerUid: string
) {
  const safeId = sanitizeFirestoreId(rec.id, 'tkj');
  const safeStudentId = sanitizeFirestoreId(rec.studentId, 'stu');
  const optNum = (v: number | null | undefined) =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;
  return sanitizeForFirestore({
    id: safeId,
    studentId: safeStudentId,
    semester: String(rec.semester ?? '').slice(0, 80),
    edcMethod: rec.edcMethod === 'beep_test' ? 'beep_test' : 'run_1200m',
    edcRunSeconds: optNum(rec.edcRunSeconds),
    edcBeepLevel: optNum(rec.edcBeepLevel),
    edcScore: optNum(rec.edcScore),
    stgPushUpReps: optNum(rec.stgPushUpReps),
    stgSitUpReps: optNum(rec.stgSitUpReps),
    stgPushUpScore: optNum(rec.stgPushUpScore),
    stgSitUpScore: optNum(rec.stgSitUpScore),
    stgScore: optNum(rec.stgScore),
    spdSprintSeconds: optNum(rec.spdSprintSeconds),
    spdScore: optNum(rec.spdScore),
    agtShuttleReps: optNum(rec.agtShuttleReps),
    agtScore: optNum(rec.agtScore),
    flxVsitCm: optNum(rec.flxVsitCm),
    flxScore: optNum(rec.flxScore),
    expJumpCm: optNum(rec.expJumpCm),
    expScore: optNum(rec.expScore),
    notes: String(rec.notes ?? '').slice(0, 480),
    testedAt: rec.testedAt ? String(rec.testedAt).slice(0, 64) : null,
    clientUpdatedAt: String(
      rec.updatedAt || new Date().toISOString()
    ).slice(0, 64),
    ownerUid,
  });
}

export async function upsertTkjConfigToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;
    const cleanConfig = normalizeTkjConfig(
      payload.tkjConfig ?? cloneDefaultTkjConfig()
    );
    const cfgRef = doc(db, 'tkj_config', 'main');
    const existingSnap = await getDoc(cfgRef).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'tkj_config/main')
    );
    const configPayload = sanitizeForFirestore({
      id: 'main',
      config: cleanConfig,
      ownerUid,
    });
    if (existingSnap.exists()) {
      await withCloudRetry(
        () =>
          updateDoc(cfgRef, {
            config: configPayload.config,
            updatedAt: serverTimestamp(),
          }),
        'tkj_config_update'
      );
    } else {
      await withCloudRetry(
        () =>
          setDoc(cfgRef, {
            ...configPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        'tkj_config_create'
      );
    }

    const stuMap = new Map(payload.students.map((s) => [s.id, s]));
    const nextRecords = (payload.tkjRecords ?? []).map((r) =>
      recomputeTkjRecordScores(r, stuMap.get(r.studentId)?.gender ?? 'L', cleanConfig)
    );
    if (nextRecords.length > 0) {
      const queue = createSmartBatchQueue('tkj_config_recompute_records');
      for (const rec of nextRecords) {
        const serialized = serializeTkjRecordForFirestore(rec, ownerUid);
        queue.addUpdate(doc(db, 'tkj_records', serialized.id), {
          edcScore: serialized.edcScore,
          stgPushUpScore: serialized.stgPushUpScore,
          stgSitUpScore: serialized.stgSitUpScore,
          stgScore: serialized.stgScore,
          spdScore: serialized.spdScore,
          agtScore: serialized.agtScore,
          flxScore: serialized.flxScore,
          expScore: serialized.expScore,
          clientUpdatedAt: serialized.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        });
      }
      await queue.commitAll();
    }

    const classKkm = normalizeClassKkmMap(payload.classKkm);
    await syncStudentReportsSubset({
      ownerUid,
      students: payload.students,
      allStudents: payload.students,
      settings: payload.settings,
      grades: payload.grades,
      attendance: payload.attendance,
      notifications: payload.notifications,
      semesters: payload.availableSemesters,
      semesterKkm: payload.semesterKkm,
      classKkm,
      materials: payload.availableMaterials,
      semesterMaterials: payload.semesterMaterials,
      lmsModules: payload.lmsModules,
      studentLmsProgress: payload.studentLmsProgress,
      tkjConfig: cleanConfig,
      tkjRecords: nextRecords,
    });

    return {
      ...payload,
      tkjConfig: cleanConfig,
      tkjRecords: nextRecords,
    };
  });
}

export async function syncTkjRecordsDeltaToCloud(
  payload: AdminDashboardPayload,
  opts?: {
    affectedRecordIds?: string[];
    deletedRecordIds?: string[];
    affectedStudentIds?: string[];
  }
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(async () => {
    const user = auth.currentUser;
    if (!user || !isFirebaseAdminReady()) return payload;
    const ownerUid = user.uid;
    const cleanConfig = normalizeTkjConfig(
      payload.tkjConfig ?? cloneDefaultTkjConfig()
    );
    const affectedRecordSet = new Set(
      (opts?.affectedRecordIds ?? []).map((id) => sanitizeFirestoreId(id, 'tkj'))
    );
    const deletedRecordSet = new Set(
      (opts?.deletedRecordIds ?? []).map((id) => sanitizeFirestoreId(id, 'tkj'))
    );
    const allRecords = payload.tkjRecords ?? [];
    const targetRecords =
      affectedRecordSet.size > 0
        ? allRecords.filter((r) =>
            affectedRecordSet.has(sanitizeFirestoreId(r.id, 'tkj'))
          )
        : allRecords;

    if (targetRecords.length > 0 || deletedRecordSet.size > 0) {
      const existingSnapMap = new Map<string, Record<string, unknown>>();
      const idsToCheck = Array.from(
        new Set([
          ...targetRecords.map((r) => sanitizeFirestoreId(r.id, 'tkj')),
          ...Array.from(deletedRecordSet),
        ])
      );
      if (idsToCheck.length <= 25) {
        const snaps = await Promise.all(
          idsToCheck.map((id) => getDoc(doc(db, 'tkj_records', id)))
        );
        snaps.forEach((s) => {
          if (s.exists()) existingSnapMap.set(s.id, s.data());
        });
      } else {
        const listSnap = await getDocs(
          query(collection(db, 'tkj_records'), where('ownerUid', '==', ownerUid))
        ).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'tkj_records')
        );
        listSnap.docs.forEach((d) => existingSnapMap.set(d.id, d.data()));
      }

      const queue = createSmartBatchQueue('tkj_records_delta');
      for (const rec of targetRecords) {
        const serialized = serializeTkjRecordForFirestore(rec, ownerUid);
        const ref = doc(db, 'tkj_records', serialized.id);
        if (existingSnapMap.has(serialized.id)) {
          const {
            id: _id,
            studentId: _sid,
            semester: _sem,
            ownerUid: _owner,
            ...updatable
          } = serialized;
          queue.addUpdate(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        } else {
          queue.addSet(ref, {
            ...serialized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const delId of deletedRecordSet) {
        if (existingSnapMap.has(delId)) {
          queue.addDelete(doc(db, 'tkj_records', delId));
        }
      }
      await queue.commitAll();
    }

    const affectedStuSet = new Set(opts?.affectedStudentIds ?? []);
    const affectedStudents =
      affectedStuSet.size > 0
        ? payload.students.filter((s) => affectedStuSet.has(s.id))
        : payload.students;
    if (affectedStudents.length > 0) {
      const classKkm = normalizeClassKkmMap(payload.classKkm);
      await syncStudentReportsSubset({
        ownerUid,
        students: affectedStudents,
        allStudents: payload.students,
        settings: payload.settings,
        grades: payload.grades,
        attendance: payload.attendance,
        notifications: payload.notifications,
        semesters: payload.availableSemesters,
        semesterKkm: payload.semesterKkm,
        classKkm,
        materials: payload.availableMaterials,
        semesterMaterials: payload.semesterMaterials,
        lmsModules: payload.lmsModules,
        studentLmsProgress: payload.studentLmsProgress,
        tkjConfig: cleanConfig,
        tkjRecords: allRecords,
      });
    }

    return payload;
  });
}

export async function syncFullDatabaseToCloud(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  return enqueueCloudSync(() => syncFullDatabaseToCloudInternal(payload));
}

async function syncFullDatabaseToCloudInternal(
  payload: AdminDashboardPayload
): Promise<AdminDashboardPayload> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) {
    throw new Error('Admin belum terautentikasi ke Firebase Cloud.');
  }
  const ownerUid = user.uid;

  // 1. Upload any dataUrl images (logo, hero banner, student photos, student QR images) to /media_assets
  const safeLogoUrl = await uploadMediaAssetIfDataUrl(
    payload.settings.logoUrl,
    'logo'
  );
  const safeHeroImageUrl = await uploadMediaAssetIfDataUrl(
    payload.settings.heroImageUrl,
    'hero'
  );
  const cleanSettings: SchoolSettings = {
    ...payload.settings,
    logoUrl: safeLogoUrl,
    heroImageUrl: safeHeroImageUrl,
    whatsappGatewayToken:
      payload.settings.whatsappGatewayToken === 'CONFIGURED'
        ? ''
        : payload.settings.whatsappGatewayToken || '',
  };

  const migratedStudents: AdminStudentSummary[] = [];
  for (const stu of payload.students) {
    const safePhoto = await uploadMediaAssetIfDataUrl(stu.photoUrl, 'photo');
    const safeQr = await uploadMediaAssetIfDataUrl(stu.qrImageUrl, 'qr');
    migratedStudents.push({
      ...stu,
      id: sanitizeFirestoreId(stu.id, 'stu'),
      photoUrl: safePhoto,
      qrImageUrl: safeQr,
    });
  }

  const classKkm = normalizeClassKkmMap(payload.classKkm);
  const semesterMaterials = normalizeSemesterMaterialsMap(
    payload.semesterMaterials,
    payload.availableMaterials,
    payload.availableSemesters
  );

  // 2. Write /app_config/main only if missing or changed
  const configRef = doc(db, 'app_config', 'main');
  const configSnap = await getDoc(configRef).catch((err) =>
    handleFirestoreError(err, OperationType.GET, 'app_config/main')
  );
  const configFields = {
    schoolName: cleanSettings.schoolName,
    teacherName: cleanSettings.teacherName,
    teacherNip: cleanSettings.teacherNip || '',
    principalName: (cleanSettings.principalName || '').slice(0, 120),
    principalNip: (cleanSettings.principalNip || '').slice(0, 64),
    schoolAddress: cleanSettings.schoolAddress || '',
    activeSemester: cleanSettings.activeSemester,
    logoUrl: cleanSettings.logoUrl || '',
    heroImageUrl: cleanSettings.heroImageUrl || '',
    whatsappGatewayUrl: cleanSettings.whatsappGatewayUrl || '',
    whatsappGatewayToken: cleanSettings.whatsappGatewayToken || '',
    socialLinks: cleanSettings.socialLinks,
    materials: payload.availableMaterials,
    semesters: payload.availableSemesters,
    semesterKkm: payload.semesterKkm,
    classKkm,
    semesterMaterials,
    lmsMenuEnabled: cleanSettings.lmsMenuEnabled !== false,
    futsalMenuEnabled: cleanSettings.futsalMenuEnabled !== false,
    pjokScheduleMenuEnabled: cleanSettings.pjokScheduleMenuEnabled !== false,
  };
  try {
    if (configSnap.exists()) {
      const existingCfg = configSnap.data();
      const changed = Object.entries(configFields).some(
        ([k, v]) => !stableEqual(existingCfg[k], v)
      );
      if (changed) {
        await updateDoc(configRef, {
          ...configFields,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(configRef, {
        id: 'main',
        ...configFields,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/main');
  }

  // 3. Upsert /students FIRST in batches (only changed/new/deleted!)
  const existingStudentsSnap = await getDocs(
    query(collection(db, 'students'), where('ownerUid', '==', ownerUid))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'students'));
  const existingStudentMap = new Map(
    existingStudentsSnap.docs.map((d) => [d.id, d.data()])
  );
  const targetStudentIds = new Set(migratedStudents.map((s) => s.id));

  let stuBatch = writeBatch(db);
  let stuOps = 0;
  const commitStuBatchIfNeeded = async (force = false) => {
    if (stuOps >= FIRESTORE_BATCH_LIMIT || (force && stuOps > 0)) {
      await withCloudRetry(() => stuBatch.commit(), 'full_students_batch');
      stuBatch = writeBatch(db);
      stuOps = 0;
    }
  };

  for (const stu of migratedStudents) {
    const ref = doc(db, 'students', stu.id);
    const safeNis = (String(stu.nis || stu.id).trim() || stu.id).slice(0, 32);
    const safeName = (
      String(stu.name || '').trim() || `Siswa ${safeNis}`
    ).slice(0, 120);
    const safeClass = (String(stu.className || '').trim() || 'VII A').slice(
      0,
      32
    );
    const stuFields = {
      nis: safeNis,
      name: safeName,
      className: safeClass,
      gender: stu.gender === 'P' ? 'P' : 'L',
      rfidUid: (stu.rfidUid || '').slice(0, 64),
      parentName: (stu.parentName || '').slice(0, 120),
      parentWhatsapp: (stu.parentWhatsapp || '').slice(0, 32),
      photoUrl: (stu.photoUrl || '').slice(0, 500),
      qrCodeValue: (stu.qrCodeValue || `SMPN2PJOK:${safeNis}`).slice(0, 200),
      qrImageUrl: (stu.qrImageUrl || '').slice(0, 500),
      primarySportInterest: resolveHomeroomName(
        safeClass,
        stu.primarySportInterest
      ).slice(0, 80),
      nonAcademicActivity: resolveHomeroomWhatsapp(
        safeClass,
        stu.nonAcademicActivity
      ).slice(0, 120),
    };
    const existing = existingStudentMap.get(stu.id);
    if (existing) {
      const changed = Object.entries(stuFields).some(
        ([k, v]) => !stableEqual(existing[k], v)
      );
      if (changed) {
        stuBatch.update(ref, { ...stuFields, updatedAt: serverTimestamp() });
        stuOps += 1;
        await commitStuBatchIfNeeded();
      }
    } else {
      stuBatch.set(ref, {
        id: stu.id,
        ...stuFields,
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      stuOps += 1;
      await commitStuBatchIfNeeded();
    }
  }

  for (const oldId of existingStudentMap.keys()) {
    if (!targetStudentIds.has(oldId)) {
      stuBatch.delete(doc(db, 'students', oldId));
      stuOps += 1;
      await commitStuBatchIfNeeded();
    }
  }
  await commitStuBatchIfNeeded(true);

  // 4. Sync /grades (only changed/new/deleted!)
  const existingGradesSnap = await getDocs(
    query(collection(db, 'grades'), where('ownerUid', '==', ownerUid))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'grades'));
  const existingGradeMap = new Map(
    existingGradesSnap.docs.map((d) => [d.id, d.data()])
  );
  const cleanGrades = payload.grades
    .map((g) => ({
      ...g,
      id: sanitizeFirestoreId(g.id, 'grd'),
      studentId: sanitizeFirestoreId(g.studentId, 'stu'),
    }))
    .filter((g) => targetStudentIds.has(g.studentId));
  const targetGradeIds = new Set(cleanGrades.map((g) => g.id));

  const gradeQueue = createSmartBatchQueue('full_grades_batch');

  for (const g of cleanGrades) {
    const ref = doc(db, 'grades', g.id);
    const existing = existingGradeMap.get(g.id);
    const clampOptional = (val: number | null | undefined): number | null =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(0, Math.min(100, Math.round(val)))
        : null;
    const safeSemester = (
      String(g.semester || '').trim() ||
      cleanSettings.activeSemester ||
      'Ganjil 2026/2027'
    ).slice(0, 64);
    const safeMatCode = (
      String(g.materialCode || '').trim() || 'ATLETIK'
    ).slice(0, 64);
    const safeMatName = (
      String(g.materialName || '').trim() || safeMatCode
    ).slice(0, 120);
    const cleanRemedial = (g.remedialDetail || '').slice(0, 495);
    const cleanBhvGrade =
      g.behaviorGrade === 'A' ||
      g.behaviorGrade === 'B' ||
      g.behaviorGrade === 'C' ||
      g.behaviorGrade === 'D'
        ? g.behaviorGrade
        : undefined;
    const cleanBhvNote = (g.behaviorNote || '').slice(0, 400);
    const gradeFields = stripUndefined({
      semester: safeSemester,
      materialCode: safeMatCode,
      materialName: safeMatName,
      praktikScore: clampOptional(g.praktikScore),
      pengetahuanScore: clampOptional(g.pengetahuanScore),
      teacherNote: (g.teacherNote || '').slice(0, 495),
      ...(cleanRemedial || (existing && 'remedialDetail' in existing)
        ? { remedialDetail: cleanRemedial }
        : {}),
      ...(cleanBhvGrade
        ? { behaviorGrade: cleanBhvGrade }
        : existing && 'behaviorGrade' in existing
          ? { behaviorGrade: 'B' as const }
          : {}),
      ...(cleanBhvNote || (existing && 'behaviorNote' in existing)
        ? { behaviorNote: cleanBhvNote }
        : {}),
      updatedAt: (g.updatedAt || new Date().toISOString()).slice(0, 64),
    });
    if (existing) {
      const changed = Object.entries(gradeFields).some(
        ([k, v]) => !stableEqual(existing[k], v)
      );
      if (changed) {
        gradeQueue.addUpdate(ref, {
          ...gradeFields,
          serverUpdatedAt: serverTimestamp(),
        });
      }
    } else {
      gradeQueue.addSet(
        ref,
        {
          id: g.id,
          studentId: g.studentId,
          ...gradeFields,
          ownerUid,
          createdAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp(),
        },
        true
      );
    }
  }
  for (const oldId of existingGradeMap.keys()) {
    if (!targetGradeIds.has(oldId)) {
      gradeQueue.addDelete(doc(db, 'grades', oldId));
    }
  }
  await gradeQueue.commitAll();

  // 5. Sync /attendance (only changed/new/deleted!)
  const existingAttSnap = await getDocs(
    query(collection(db, 'attendance'), where('ownerUid', '==', ownerUid))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'attendance'));
  const existingAttMap = new Map(
    existingAttSnap.docs.map((d) => [d.id, d.data()])
  );
  const cleanAtt = payload.attendance
    .map((a) => ({
      ...a,
      id: sanitizeFirestoreId(a.id, 'att'),
      studentId: sanitizeFirestoreId(a.studentId, 'stu'),
    }))
    .filter((a) => targetStudentIds.has(a.studentId));
  const targetAttIds = new Set(cleanAtt.map((a) => a.id));

  const attQueue = createSmartBatchQueue('full_attendance_batch');
  for (const a of cleanAtt) {
    const ref = doc(db, 'attendance', a.id);
    const existing = existingAttMap.get(a.id);
    const cleanWaUrl = (a.whatsappUrl || '').slice(0, 1180);
    const cleanNotifiedAt = (a.notifiedAt || '').slice(0, 64);
    const cleanBehaviorGrade =
      a.behaviorGrade === 'A' ||
      a.behaviorGrade === 'B' ||
      a.behaviorGrade === 'C' ||
      a.behaviorGrade === 'D'
        ? a.behaviorGrade
        : undefined;
    const cleanBehaviorNote = (a.behaviorNote || '').slice(0, 400);
    const cleanMaterialTopic = (a.materialTopic || '').slice(0, 160);
    const attFields = {
      date: a.date,
      time: a.time,
      status: a.status,
      method: a.method,
      whatsappNotified: Boolean(a.whatsappNotified),
      whatsappMessage: (a.whatsappMessage || '').slice(0, 780),
      ...(cleanWaUrl || (existing && 'whatsappUrl' in existing)
        ? { whatsappUrl: cleanWaUrl }
        : {}),
      ...(cleanNotifiedAt || (existing && 'notifiedAt' in existing)
        ? { notifiedAt: cleanNotifiedAt }
        : {}),
      ...(cleanBehaviorGrade
        ? { behaviorGrade: cleanBehaviorGrade }
        : existing && 'behaviorGrade' in existing
          ? { behaviorGrade: 'B' as const }
          : {}),
      ...(cleanBehaviorNote || (existing && 'behaviorNote' in existing)
        ? { behaviorNote: cleanBehaviorNote }
        : {}),
      ...(cleanMaterialTopic || (existing && 'materialTopic' in existing)
        ? { materialTopic: cleanMaterialTopic }
        : {}),
    };
    if (existing) {
      const changed = Object.entries(attFields).some(
        ([k, v]) => !stableEqual(existing[k], v)
      );
      if (changed) {
        attQueue.addUpdate(ref, { ...attFields, updatedAt: serverTimestamp() });
      }
    } else {
      attQueue.addSet(
        ref,
        {
          id: a.id,
          studentId: a.studentId,
          ...attFields,
          ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        true
      );
    }
  }
  for (const oldId of existingAttMap.keys()) {
    if (!targetAttIds.has(oldId)) {
      attQueue.addDelete(doc(db, 'attendance', oldId));
    }
  }
  await attQueue.commitAll();

  // 6. Sync /notifications (only changed/new/deleted!)
  const existingNotifSnap = await getDocs(
    query(collection(db, 'notifications'), where('ownerUid', '==', ownerUid))
  ).catch((err) =>
    handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
  const existingNotifMap = new Map(
    existingNotifSnap.docs.map((d) => [d.id, d.data()])
  );
  const cleanNotifs = payload.notifications
    .map((n) => ({
      ...n,
      id: sanitizeFirestoreId(n.id, 'notif'),
      studentId: sanitizeFirestoreId(n.studentId, 'stu'),
    }))
    .filter((n) => targetStudentIds.has(n.studentId));
  const targetNotifIds = new Set(cleanNotifs.map((n) => n.id));

  const notifQueue = createSmartBatchQueue('full_notifications_batch');
  for (const n of cleanNotifs) {
    const ref = doc(db, 'notifications', n.id);
    const notifFields = {
      isRead: Boolean(n.isRead),
      whatsappSent: Boolean(n.whatsappSent),
    };
    const existing = existingNotifMap.get(n.id);
    if (existing) {
      if (
        Boolean(existing.isRead) !== notifFields.isRead ||
        Boolean(existing.whatsappSent) !== notifFields.whatsappSent
      ) {
        notifQueue.addUpdate(ref, {
          ...notifFields,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      notifQueue.addSet(
        ref,
        {
          id: n.id,
          studentId: n.studentId,
          targetRole: n.targetRole || 'all',
          type: n.type || 'GRADE_UPDATE',
          title: (n.title || 'Pembaruan').slice(0, 195),
          message: (n.message || '-').slice(0, 780),
          ...notifFields,
          whatsappUrl: (n.whatsappUrl || '').slice(0, 1180),
          clientCreatedAt: n.createdAt || new Date().toISOString(),
          ownerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        true
      );
    }
  }
  for (const oldId of existingNotifMap.keys()) {
    if (!targetNotifIds.has(oldId)) {
      notifQueue.addDelete(doc(db, 'notifications', oldId));
    }
  }
  await notifQueue.commitAll();

  // 7. Update /student_reports/{nisHash} in batches (only changed/new/deleted!)
  await syncStudentReportsSubset({
    ownerUid,
    students: migratedStudents,
    allStudents: migratedStudents,
    settings: cleanSettings,
    grades: cleanGrades,
    attendance: cleanAtt,
    notifications: cleanNotifs,
    semesters: payload.availableSemesters,
    semesterKkm: payload.semesterKkm,
    classKkm,
    materials: payload.availableMaterials,
    semesterMaterials,
    lmsModules: payload.lmsModules,
    studentLmsProgress: payload.studentLmsProgress,
    tkjConfig: payload.tkjConfig,
    tkjRecords: payload.tkjRecords,
    pruneOrphans: true,
  });

  if (
    payload.studentLmsProgress &&
    Object.keys(payload.studentLmsProgress).length > 0
  ) {
    const fullShardEntries = new Map<string, Record<string, LmsModuleProgress>>();
    await Promise.all(
      migratedStudents.map(async (stu) => {
        const stuProg = payload.studentLmsProgress?.[stu.id];
        if (!stuProg || Object.keys(stuProg).length === 0) return;
        const cleanNis = stu.nis.trim();
        if (!cleanNis) return;
        const reportId = await sha256Hex(`smpn2pjok_${cleanNis}`);
        fullShardEntries.set(reportId, stuProg);
      })
    );
    await upsertLmsShardsBatchAsAdmin(fullShardEntries);
  }

  // 8. Update /public_portal snapshots for cross-device public dashboard (only changed/new/deleted!)
  await upsertPublicPortalSnapshots({
    ownerUid,
    settings: cleanSettings,
    students: migratedStudents,
    grades: cleanGrades,
    attendance: cleanAtt,
    materials: payload.availableMaterials,
    semesters: payload.availableSemesters,
    semesterKkm: payload.semesterKkm,
    classKkm,
    semesterMaterials,
  });

  // 9. Update /public_exam/main and /public_lms/main
  const syncedExam = await upsertPublicExamDoc({
    ownerUid,
    examSettings: payload.examSettings,
    examQuestions: payload.examQuestions,
  });
  const syncedLms = await upsertPublicLmsDoc({
    ownerUid,
    lmsModules: payload.lmsModules,
    studentMenuEnabled: cleanSettings.lmsMenuEnabled !== false,
  });
  const syncedScheduleEntries = await upsertPublicScheduleDoc({
    ownerUid,
    entries: payload.pjokSchedules,
    publicEnabled: cleanSettings.pjokScheduleMenuEnabled !== false,
    teacherName: cleanSettings.teacherName,
    availableClasses: payload.availableClasses,
  });

  // 10. Sync /futsal_registrations when provided
  if (Array.isArray(payload.futsalRegistrations)) {
    try {
      await upsertFutsalRegistrationsBatchToCloud({
        ownerUid,
        registrations: payload.futsalRegistrations,
        pruneMissing: false,
      });
    } catch (futsalErr) {
      console.warn('Futsal registrations cloud sync skipped:', futsalErr);
    }
  }

  // 11. Sync /tkj_config/main and /tkj_records when provided
  const cleanTkjConfig = normalizeTkjConfig(
    payload.tkjConfig ?? cloneDefaultTkjConfig()
  );
  try {
    const tkjCfgRef = doc(db, 'tkj_config', 'main');
    const tkjCfgSnap = await getDoc(tkjCfgRef);
    const serializedCfg = sanitizeForFirestore({
      id: 'main',
      config: cleanTkjConfig,
      ownerUid,
    });
    if (tkjCfgSnap.exists()) {
      if (!stableEqual(tkjCfgSnap.data().config, serializedCfg.config)) {
        await withCloudRetry(
          () =>
            updateDoc(tkjCfgRef, {
              config: serializedCfg.config,
              updatedAt: serverTimestamp(),
            }),
          'full_tkj_config_update'
        );
      }
    } else {
      await withCloudRetry(
        () =>
          setDoc(tkjCfgRef, {
            ...serializedCfg,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        'full_tkj_config_create'
      );
    }

    if (Array.isArray(payload.tkjRecords) && payload.tkjRecords.length > 0) {
      const existingTkjSnap = await getDocs(
        query(collection(db, 'tkj_records'), where('ownerUid', '==', ownerUid))
      );
      const existingTkjMap = new Map(
        existingTkjSnap.docs.map((d) => [d.id, d.data()])
      );
      const tkjQueue = createSmartBatchQueue('full_tkj_records_batch');
      const stuGenderMap = new Map(migratedStudents.map((s) => [s.id, s.gender]));
      for (const rawRec of payload.tkjRecords) {
        const recomputedRec = recomputeTkjRecordScores(
          rawRec,
          stuGenderMap.get(rawRec.studentId) ?? 'L',
          cleanTkjConfig
        );
        const serializedRec = serializeTkjRecordForFirestore(recomputedRec, ownerUid);
        if (!targetStudentIds.has(serializedRec.studentId)) continue;
        const ref = doc(db, 'tkj_records', serializedRec.id);
        const existingRec = existingTkjMap.get(serializedRec.id);
        if (existingRec) {
          const {
            id: _id,
            studentId: _sid,
            semester: _sem,
            ownerUid: _owner,
            ...updatable
          } = serializedRec;
          const changed = Object.entries(updatable).some(
            ([k, v]) => !stableEqual(existingRec[k], v)
          );
          if (changed) {
            tkjQueue.addUpdate(ref, { ...updatable, updatedAt: serverTimestamp() });
          }
        } else {
          tkjQueue.addSet(ref, {
            ...serializedRec,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await tkjQueue.commitAll();
    }
  } catch (tkjErr) {
    console.warn('TKJ cloud full sync skipped:', tkjErr);
  }

  // 12. Sync /pjok_agendas when provided
  const normalizedAgendas = normalizePjokAgendaList(payload.pjokAgendas ?? []);
  if (normalizedAgendas.length > 0) {
    try {
      const existingAgSnap = await getDocs(
        query(collection(db, 'pjok_agendas'), where('ownerUid', '==', ownerUid))
      );
      const existingAgMap = new Map(
        existingAgSnap.docs.map((d) => [d.id, d.data()])
      );
      const agQueue = createSmartBatchQueue('full_pjok_agendas_batch');
      for (const ag of normalizedAgendas) {
        const serializedAg = serializePjokAgendaForFirestore(ag, ownerUid);
        const ref = doc(db, 'pjok_agendas', serializedAg.id);
        const existingAg = existingAgMap.get(serializedAg.id);
        if (existingAg) {
          const { id: _id, ownerUid: _owner, ...updatable } = serializedAg;
          const changed = Object.entries(updatable).some(
            ([k, v]) => !stableEqual(existingAg[k], v)
          );
          if (changed) {
            agQueue.addUpdate(ref, { ...updatable, updatedAt: serverTimestamp() });
          }
        } else {
          agQueue.addSet(ref, {
            ...serializedAg,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await agQueue.commitAll();
      saveLocalAdminAgendas(normalizedAgendas);
    } catch (agErr) {
      console.warn('PJOK agendas full cloud sync skipped:', agErr);
    }
  }

  return {
    ...payload,
    settings: cleanSettings,
    students: migratedStudents,
    grades: cleanGrades,
    attendance: cleanAtt,
    notifications: cleanNotifs,
    classKkm,
    examSettings: syncedExam.settings,
    examQuestions: syncedExam.questions,
    lmsModules: syncedLms,
    pjokSchedules: syncedScheduleEntries,
    pjokAgendas: normalizedAgendas,
    tkjConfig: cleanTkjConfig,
  };
}

export async function loadAdminDashboardFromCloud(
  fallbackPayload: AdminDashboardPayload | null,
  options?: { forcePushAfterMerge?: boolean }
): Promise<AdminDashboardPayload | null> {
  await waitForPendingCloudSync();
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminReady()) return fallbackPayload;
  const ownerUid = user.uid;

  let configSnap;
  try {
    configSnap = await getDoc(doc(db, 'app_config', 'main'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'app_config/main');
  }

  // First-time cloud initialization: seed Cloud Firestore from server database
  if (!configSnap.exists()) {
    if (!fallbackPayload) return null;
    return await syncFullDatabaseToCloudInternal(fallbackPayload);
  }

  const cfg = configSnap.data();
  const [
    studentsSnap,
    gradesSnap,
    attSnap,
    notifSnap,
    reportsSnap,
    lmsProgressSnap,
    futsalSnap,
    tkjConfigSnap,
    tkjRecordsSnap,
    pjokAgendasSnap,
  ] = await Promise.all([
    getDocs(
      query(collection(db, 'students'), where('ownerUid', '==', ownerUid))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'students')),
    getDocs(
      query(collection(db, 'grades'), where('ownerUid', '==', ownerUid))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'grades')),
    getDocs(
      query(collection(db, 'attendance'), where('ownerUid', '==', ownerUid))
    ).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'attendance')
    ),
    getDocs(
      query(collection(db, 'notifications'), where('ownerUid', '==', ownerUid))
    ).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'notifications')
    ),
    getDocs(
      query(collection(db, 'student_reports'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'lms_student_progress'),
        where('ownerUid', '==', ownerUid)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'futsal_registrations'),
        where('source', 'in', ['public_form', 'admin'])
      )
    ).catch(() => null),
    getDoc(doc(db, 'tkj_config', 'main')).catch(() => null),
    getDocs(
      query(collection(db, 'tkj_records'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'pjok_agendas'), where('ownerUid', '==', ownerUid))
    ).catch(() => null),
  ]);

  if (
    studentsSnap.empty &&
    fallbackPayload &&
    fallbackPayload.students.length > 0
  ) {
    try {
      return await syncFullDatabaseToCloud(fallbackPayload);
    } catch (syncErr) {
      if (options?.forcePushAfterMerge) {
        throw syncErr;
      }
      console.warn('Initial cloud student seed failed, using local DB:', syncErr);
      return fallbackPayload;
    }
  }

  const rawTeacherNip = String(cfg.teacherNip ?? '');
  const settings: SchoolSettings = {
    schoolName: String(cfg.schoolName ?? 'SMPN 2 Ciamis'),
    teacherName: String(cfg.teacherName ?? 'Galih Cipta Setia, S.Pd.'),
    teacherNip: normalizeTeacherNip(rawTeacherNip),
    principalName: String(cfg.principalName ?? ''),
    principalNip: String(cfg.principalNip ?? ''),
    schoolAddress: String(cfg.schoolAddress ?? ''),
    activeSemester: String(cfg.activeSemester ?? DEFAULT_SEMESTERS[2]),
    logoUrl: String(cfg.logoUrl ?? ''),
    heroImageUrl: String(
      cfg.heroImageUrl ||
        '/src/assets/images/hero_sports_arena_1794923888842.jpg'
    ),
    whatsappGatewayUrl: String(cfg.whatsappGatewayUrl ?? ''),
    whatsappGatewayToken: String(cfg.whatsappGatewayToken ?? ''),
    socialLinks: (cfg.socialLinks as SchoolSettings['socialLinks']) ?? {
      instagram: '',
      youtube: '',
      facebook: '',
      tiktok: '',
    },
    lmsMenuEnabled:
      typeof cfg.lmsMenuEnabled === 'boolean' ? cfg.lmsMenuEnabled : true,
    futsalMenuEnabled:
      typeof cfg.futsalMenuEnabled === 'boolean' ? cfg.futsalMenuEnabled : true,
    pjokScheduleMenuEnabled:
      typeof cfg.pjokScheduleMenuEnabled === 'boolean'
        ? cfg.pjokScheduleMenuEnabled
        : true,
  };

  const rawMaterials: MaterialDefinition[] = Array.isArray(cfg.materials)
    ? (cfg.materials as MaterialDefinition[])
    : getDefaultMaterialList();

  const legacyMaterialsDetected = hasLegacyDefaultMaterials(rawMaterials);
  const previous7MaterialsDetected = isPrevious7DefaultMaterials(rawMaterials);
  const availableMaterials: MaterialDefinition[] =
    legacyMaterialsDetected || previous7MaterialsDetected
      ? getDefaultMaterialList()
      : normalizeMaterialList(rawMaterials);

  const availableSemesters: string[] = Array.isArray(cfg.semesters)
    ? (cfg.semesters as string[])
    : [...DEFAULT_SEMESTERS];

  const hasStoredClassKkm = Boolean(cfg.classKkm && typeof cfg.classKkm === 'object');
  const semesterKkm: Record<string, number> = {};
  const rawKkm = (cfg.semesterKkm as Record<string, number>) ?? {};
  availableSemesters.forEach((sem) => {
    const val = Number(rawKkm[sem]);
    const valid = Number.isFinite(val) && val >= 0 && val <= 100 ? Math.round(val) : DEFAULT_KKM;
    semesterKkm[sem] = !hasStoredClassKkm && valid === 75 ? DEFAULT_KKM : valid;
  });

  const classKkm = normalizeClassKkmMap(
    (cfg.classKkm as Record<string, number> | undefined) ?? DEFAULT_CLASS_KKM
  );
  const semesterMaterials = normalizeSemesterMaterialsMap(
    cfg.semesterMaterials ?? fallbackPayload?.semesterMaterials,
    availableMaterials,
    availableSemesters
  );

  const rawStudents: StudentRecord[] = studentsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data.id ?? d.id),
      nis: String(data.nis ?? ''),
      name: String(data.name ?? ''),
      className: String(data.className ?? 'VII A'),
      gender: data.gender === 'P' ? 'P' : 'L',
      rfidUid: String(data.rfidUid ?? ''),
      parentName: String(data.parentName ?? ''),
      parentWhatsapp: String(data.parentWhatsapp ?? ''),
      photoUrl: String(data.photoUrl ?? ''),
      qrCodeValue: String(data.qrCodeValue ?? ''),
      qrImageUrl: String(data.qrImageUrl ?? ''),
      primarySportInterest: resolveHomeroomName(
        String(data.className ?? 'VII A'),
        String(data.primarySportInterest ?? '')
      ),
      nonAcademicActivity: resolveHomeroomWhatsapp(
        String(data.className ?? 'VII A'),
        String(data.nonAcademicActivity ?? '')
      ),
    };
  });

  if (
    isLegacy18SeedStudents(rawStudents) &&
    isOutdatedDefaultMaterials(rawMaterials) &&
    fallbackPayload &&
    fallbackPayload.students.length === 224
  ) {
    return await syncFullDatabaseToCloud({
      ...fallbackPayload,
      settings: {
        ...fallbackPayload.settings,
        ...settings,
      },
      classKkm,
      semesterKkm,
    });
  }

  const grades: GradeRecord[] = gradesSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data.id ?? d.id),
      studentId: String(data.studentId ?? ''),
      semester: String(data.semester ?? settings.activeSemester),
      materialCode: String(data.materialCode ?? ''),
      materialName: String(data.materialName ?? ''),
      praktikScore:
        typeof data.praktikScore === 'number' ? data.praktikScore : null,
      pengetahuanScore:
        typeof data.pengetahuanScore === 'number' ? data.pengetahuanScore : null,
      teacherNote: String(data.teacherNote ?? ''),
      remedialDetail: data.remedialDetail ? String(data.remedialDetail) : undefined,
      behaviorGrade:
        data.behaviorGrade === 'A' ||
        data.behaviorGrade === 'B' ||
        data.behaviorGrade === 'C' ||
        data.behaviorGrade === 'D'
          ? (data.behaviorGrade as GradeRecord['behaviorGrade'])
          : undefined,
      behaviorNote: data.behaviorNote ? String(data.behaviorNote) : undefined,
      updatedAt: String(data.updatedAt ?? new Date().toISOString()),
    };
  });

  const attendance: AttendanceRecord[] = attSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        studentId: String(data.studentId ?? ''),
        date: String(data.date ?? ''),
        time: String(data.time ?? ''),
        status: data.status as AttendanceRecord['status'],
        method: data.method as AttendanceRecord['method'],
        whatsappNotified: Boolean(data.whatsappNotified),
        whatsappMessage: String(data.whatsappMessage ?? ''),
        whatsappUrl: data.whatsappUrl ? String(data.whatsappUrl) : undefined,
        notifiedAt: data.notifiedAt ? String(data.notifiedAt) : undefined,
        behaviorGrade:
          data.behaviorGrade === 'A' ||
          data.behaviorGrade === 'B' ||
          data.behaviorGrade === 'C' ||
          data.behaviorGrade === 'D'
            ? (data.behaviorGrade as AttendanceRecord['behaviorGrade'])
            : undefined,
        behaviorNote: data.behaviorNote ? String(data.behaviorNote) : undefined,
        materialTopic: data.materialTopic ? String(data.materialTopic) : undefined,
      };
    })
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const notifications: NotificationRecord[] = notifSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        studentId: String(data.studentId ?? ''),
        targetRole: (data.targetRole as NotificationRecord['targetRole']) ?? 'all',
        type: (data.type as NotificationRecord['type']) ?? 'GRADE_UPDATE',
        title: String(data.title ?? ''),
        message: String(data.message ?? ''),
        isRead: Boolean(data.isRead),
        whatsappSent: Boolean(data.whatsappSent),
        whatsappUrl: data.whatsappUrl ? String(data.whatsappUrl) : undefined,
        createdAt: String(data.clientCreatedAt ?? new Date().toISOString()),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (
    rawStudents.length === 0 &&
    fallbackPayload &&
    fallbackPayload.students.length > 0
  ) {
    return fallbackPayload;
  }

  const missingCloudGrades =
    grades.length === 0 &&
    Boolean(fallbackPayload && fallbackPayload.grades.length > 0);

  let effectiveRawStudents = rawStudents;
  let localHasFresherData = false;

  const cloudStuById = new Map(effectiveRawStudents.map((s) => [s.id, s]));
  const cloudStuByNis = new Map(
    effectiveRawStudents.map((s) => [s.nis.trim(), s])
  );
  const localHasOnlySeedGrades =
    Boolean(fallbackPayload) &&
    fallbackPayload!.grades.length > 0 &&
    fallbackPayload!.grades.every((g) => isFactorySeedGrade(g));

  if (
    fallbackPayload &&
    fallbackPayload.students.length > 0 &&
    (!localHasOnlySeedGrades || options?.forcePushAfterMerge)
  ) {
    const missingStudents = fallbackPayload.students.filter((localStu) => {
      const nisKey = localStu.nis.trim();
      return !cloudStuById.has(localStu.id) && !cloudStuByNis.has(nisKey);
    });
    if (missingStudents.length > 0) {
      effectiveRawStudents = [
        ...effectiveRawStudents,
        ...missingStudents.map((s) => ({
          id: s.id,
          nis: s.nis,
          name: s.name,
          className: s.className,
          gender: s.gender,
          rfidUid: s.rfidUid,
          parentName: s.parentName,
          parentWhatsapp: s.parentWhatsapp,
          photoUrl: s.photoUrl,
          qrCodeValue: s.qrCodeValue,
          qrImageUrl: s.qrImageUrl,
          primarySportInterest: s.primarySportInterest,
          nonAcademicActivity: s.nonAcademicActivity,
        })),
      ];
      missingStudents.forEach((s) => {
        cloudStuById.set(s.id, s);
        cloudStuByNis.set(s.nis.trim(), s);
      });
      localHasFresherData = true;
    }
  }

  const localStuById = new Map(
    (fallbackPayload?.students ?? []).map((s) => [s.id, s])
  );
  const resolveCloudStudentId = (localStudentId: string): string => {
    if (cloudStuById.has(localStudentId)) return localStudentId;
    const localStu = localStuById.get(localStudentId);
    if (localStu) {
      const matched = cloudStuByNis.get(localStu.nis.trim());
      if (matched) return matched.id;
    }
    return localStudentId;
  };

  // Bidirectional timestamp-aware grade & attendance merge so stale Cloud data never overwrites fresher local server edits
  let mergedBaseGrades: GradeRecord[] =
    missingCloudGrades && fallbackPayload
      ? fallbackPayload.grades.map((g) => ({
          ...g,
          studentId: resolveCloudStudentId(g.studentId),
        }))
      : grades;

  if (fallbackPayload && !missingCloudGrades && fallbackPayload.grades.length > 0) {
    const parseTs = (iso?: string) => (iso ? Date.parse(iso) || 0 : 0);
    const cloudMaxTs = grades.reduce(
      (max, g) => Math.max(max, parseTs(g.updatedAt)),
      0
    );
    const localMaxTs = fallbackPayload.grades.reduce(
      (max, g) => Math.max(max, parseTs(g.updatedAt)),
      0
    );
    const cloudHasRealGrades = grades.some((g) => !isFactorySeedGrade(g));

    const cloudGradesPerStuSem = new Map<string, number>();
    const mergedGradeMap = new Map<string, GradeRecord>();
    grades.forEach((g) => {
      mergedGradeMap.set(`${g.studentId}::${g.semester}::${g.materialCode}`, g);
      const stuSemKey = `${g.studentId}::${g.semester}`;
      cloudGradesPerStuSem.set(
        stuSemKey,
        (cloudGradesPerStuSem.get(stuSemKey) ?? 0) + 1
      );
    });

    for (const localG of fallbackPayload.grades) {
      const localIsSeed = isFactorySeedGrade(localG);
      if (localIsSeed && cloudHasRealGrades) continue;

      const resolvedStudentId = resolveCloudStudentId(localG.studentId);
      if (!cloudStuById.has(resolvedStudentId)) continue;

      const candidateG =
        resolvedStudentId === localG.studentId
          ? localG
          : { ...localG, studentId: resolvedStudentId };
      const key = `${candidateG.studentId}::${candidateG.semester}::${candidateG.materialCode}`;
      const cloudG = mergedGradeMap.get(key);
      const localTs = parseTs(candidateG.updatedAt);
      const cloudTs = cloudG ? parseTs(cloudG.updatedAt) : 0;
      const cloudStuSemCount =
        cloudGradesPerStuSem.get(
          `${candidateG.studentId}::${candidateG.semester}`
        ) ?? 0;

      if (!cloudG) {
        if (
          !localIsSeed &&
          (localTs > cloudMaxTs ||
            localMaxTs > cloudMaxTs + 2000 ||
            cloudStuSemCount === 0 ||
            Boolean(options?.forcePushAfterMerge))
        ) {
          mergedGradeMap.set(key, candidateG);
          localHasFresherData = true;
        }
      } else if (
        (!localIsSeed && isFactorySeedGrade(cloudG)) ||
        localTs > cloudTs + 1000
      ) {
        mergedGradeMap.set(key, candidateG);
        localHasFresherData = true;
      }
    }

    if (localHasFresherData) {
      mergedBaseGrades = Array.from(mergedGradeMap.values());
    }
  }

  let effectiveBaseAttendance = attendance;
  if (fallbackPayload) {
    const parseAttMs = (a: AttendanceRecord): number => {
      const normTime = (a.time || '00:00:00').replace(/\./g, ':');
      return a.date ? Date.parse(`${a.date}T${normTime}`) || 0 : 0;
    };
    const localResetMap = fallbackPayload.attendanceUpdatedAtByStudent ?? {};
    const getLocalResetMs = (sid: string): number =>
      Math.max(
        localResetMap.ALL ? Date.parse(localResetMap.ALL) || 0 : 0,
        localResetMap[sid] ? Date.parse(localResetMap[sid]) || 0 : 0
      );

    const attMap = new Map<string, AttendanceRecord>();
    let localAttChanged = false;
    attendance.forEach((a) => {
      const resetMs = getLocalResetMs(a.studentId);
      if (resetMs > parseAttMs(a)) {
        localAttChanged = true;
        return;
      }
      attMap.set(`${a.studentId}::${a.date}`, a);
    });

    for (const localA of fallbackPayload.attendance) {
      const resolvedStudentId = resolveCloudStudentId(localA.studentId);
      if (!cloudStuById.has(resolvedStudentId)) continue;
      const candidateA =
        resolvedStudentId === localA.studentId
          ? localA
          : { ...localA, studentId: resolvedStudentId };
      const key = `${candidateA.studentId}::${candidateA.date}`;
      const cloudA = attMap.get(key);
      if (
        !cloudA ||
        `${candidateA.date} ${candidateA.time}` > `${cloudA.date} ${cloudA.time}`
      ) {
        attMap.set(key, candidateA);
        localAttChanged = true;
      }
    }
    if (localAttChanged) {
      effectiveBaseAttendance = Array.from(attMap.values()).sort((a, b) =>
        `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
      );
      localHasFresherData = true;
    }
  }

  const migratedGrades = legacyMaterialsDetected
    ? migrateLegacyGrades(mergedBaseGrades)
    : mergedBaseGrades;
  const oldSeedGradesDetected = isOldDeterministicSeedGrades(migratedGrades);
  const baseGrades = oldSeedGradesDetected
    ? migratedGrades.map((g) => ({
        ...g,
        praktikScore: DEFAULT_SEED_SCORE,
        pengetahuanScore: DEFAULT_SEED_SCORE,
        teacherNote: buildAutoGradeDescription(
          DEFAULT_SEED_SCORE,
          DEFAULT_SEED_SCORE,
          g.materialName
        ),
        updatedAt: '2026-11-19T08:30:00.000Z',
      }))
    : migratedGrades;

  const reconciledCloudGrades = reconcileAllGradesConsistency({
    students: effectiveRawStudents,
    materials: availableMaterials,
    grades: baseGrades,
  });
  const effectiveGrades = reconciledCloudGrades.grades;

  const strippedCloudAtt = stripSeedDefaultAttendance(effectiveBaseAttendance);
  const effectiveAttendance = strippedCloudAtt.attendance;

  const effectiveTkjConfig = normalizeTkjConfig(
    (tkjConfigSnap && tkjConfigSnap.exists()
      ? (tkjConfigSnap.data().config as Partial<TkjConfig> | undefined)
      : undefined) ?? fallbackPayload?.tkjConfig
  );

  const cloudTkjRecordsMap = new Map<string, TkjAssessmentRecord>();
  if (tkjRecordsSnap) {
    tkjRecordsSnap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      const stuId = String(data.studentId ?? '');
      const sem = String(data.semester ?? '');
      if (!stuId || !sem) return;
      const stuGender =
        effectiveRawStudents.find((s) => s.id === stuId)?.gender ?? 'L';
      cloudTkjRecordsMap.set(
        docSnap.id,
        recomputeTkjRecordScores(
          {
            id: docSnap.id,
            studentId: stuId,
            semester: sem,
            edcMethod:
              data.edcMethod === 'beep_test' ? 'beep_test' : 'run_1200m',
            edcRunSeconds:
              typeof data.edcRunSeconds === 'number'
                ? data.edcRunSeconds
                : null,
            edcBeepLevel:
              typeof data.edcBeepLevel === 'number' ? data.edcBeepLevel : null,
            edcScore: typeof data.edcScore === 'number' ? data.edcScore : null,
            stgPushUpReps:
              typeof data.stgPushUpReps === 'number'
                ? data.stgPushUpReps
                : null,
            stgSitUpReps:
              typeof data.stgSitUpReps === 'number' ? data.stgSitUpReps : null,
            stgPushUpScore:
              typeof data.stgPushUpScore === 'number'
                ? data.stgPushUpScore
                : null,
            stgSitUpScore:
              typeof data.stgSitUpScore === 'number'
                ? data.stgSitUpScore
                : null,
            stgScore: typeof data.stgScore === 'number' ? data.stgScore : null,
            spdSprintSeconds:
              typeof data.spdSprintSeconds === 'number'
                ? data.spdSprintSeconds
                : null,
            spdScore: typeof data.spdScore === 'number' ? data.spdScore : null,
            agtShuttleReps:
              typeof data.agtShuttleReps === 'number'
                ? data.agtShuttleReps
                : null,
            agtScore: typeof data.agtScore === 'number' ? data.agtScore : null,
            flxVsitCm:
              typeof data.flxVsitCm === 'number' ? data.flxVsitCm : null,
            flxScore: typeof data.flxScore === 'number' ? data.flxScore : null,
            expJumpCm:
              typeof data.expJumpCm === 'number' ? data.expJumpCm : null,
            expScore: typeof data.expScore === 'number' ? data.expScore : null,
            notes: typeof data.notes === 'string' ? data.notes : '',
            ...(typeof data.testedAt === 'string' && data.testedAt
              ? { testedAt: data.testedAt }
              : {}),
            updatedAt:
              typeof data.clientUpdatedAt === 'string'
                ? data.clientUpdatedAt
                : firestoreTimestampToIso(data.updatedAt, new Date().toISOString()),
          },
          stuGender,
          effectiveTkjConfig
        )
      );
    });
  }
  (fallbackPayload?.tkjRecords ?? []).forEach((localRec) => {
    const existingCloud = cloudTkjRecordsMap.get(localRec.id);
    const localTs = localRec.updatedAt ? Date.parse(localRec.updatedAt) || 0 : 0;
    const cloudTs = existingCloud?.updatedAt
      ? Date.parse(existingCloud.updatedAt) || 0
      : 0;
    if (!existingCloud || localTs > cloudTs) {
      const stuGender =
        effectiveRawStudents.find((s) => s.id === localRec.studentId)?.gender ??
        'L';
      cloudTkjRecordsMap.set(
        localRec.id,
        recomputeTkjRecordScores(localRec, stuGender, effectiveTkjConfig)
      );
    }
  });
  const effectiveTkjRecords = Array.from(cloudTkjRecordsMap.values());

  const activeSemMaterials = resolveActiveMaterialsForSemester(
    availableMaterials,
    semesterMaterials,
    settings.activeSemester
  );
  const students: AdminStudentSummary[] = effectiveRawStudents
    .map((stu) => {
      const sGrades = effectiveGrades.filter((g) => g.studentId === stu.id);
      const sAtt = effectiveAttendance.filter((a) => a.studentId === stu.id);
      const futStats = computeFutStats(
        stu,
        sGrades,
        sAtt,
        settings.activeSemester,
        activeSemMaterials,
        effectiveTkjRecords,
        effectiveTkjConfig
      );
      const activeSemGrades = sGrades.filter(
        (g) => g.semester === settings.activeSemester
      );
      const talent = analyzeTalent(stu, activeSemGrades, sAtt, futStats);
      return {
        ...stu,
        futStats,
        talent,
        latestAttendance: sAtt[0],
        gradesCount: sGrades.length,
      };
    })
    .sort((a, b) =>
      a.className === b.className
        ? a.name.localeCompare(b.name)
        : a.className.localeCompare(b.className)
    );

  let cloudExamSnapData: {
    settings?: ExamSettings;
    questions?: ExamQuestion[];
  } | null = null;
  let cloudExamDocMissing = false;
  try {
    const examSnap = await getDoc(doc(db, 'public_exam', 'main'));
    if (examSnap.exists()) {
      const data = examSnap.data();
      cloudExamSnapData = {
        settings: normalizeExamSettings(data.settings as Partial<ExamSettings>),
        questions: normalizeExamQuestionList(
          data.questions as ExamQuestion[] | undefined
        ),
      };
    } else {
      cloudExamDocMissing = true;
    }
  } catch (examErr) {
    console.warn('Public exam cloud read skipped:', examErr);
  }

  const effectiveExamSettings = normalizeExamSettings(
    cloudExamSnapData?.settings ??
      fallbackPayload?.examSettings ??
      DEFAULT_EXAM_SETTINGS
  );
  const effectiveExamQuestions = normalizeExamQuestionList(
    cloudExamSnapData?.questions ??
      fallbackPayload?.examQuestions ??
      DEFAULT_EXAM_QUESTIONS
  );
  const localExamDiffers =
    Boolean(options?.forcePushAfterMerge && fallbackPayload?.examSettings) &&
    Boolean(
      cloudExamSnapData &&
        (!stableEqual(
          cloudExamSnapData.settings,
          normalizeExamSettings(fallbackPayload!.examSettings)
        ) ||
          !stableEqual(
            cloudExamSnapData.questions,
            normalizeExamQuestionList(fallbackPayload!.examQuestions)
          ))
    );

  const loadedLmsModules = await getPublicLmsFromCloud().catch(() => null);
  const cloudLmsDocMissing = !loadedLmsModules;
  if (
    typeof cfg.lmsMenuEnabled !== 'boolean' &&
    typeof loadedLmsModules?.studentMenuEnabled === 'boolean'
  ) {
    settings.lmsMenuEnabled = loadedLmsModules.studentMenuEnabled;
  }
  const effectiveLmsModules = normalizeLmsModuleList(
    loadedLmsModules?.modules ??
      fallbackPayload?.lmsModules ??
      DEFAULT_LMS_MODULES
  );
  const localLmsDiffers =
    Boolean(options?.forcePushAfterMerge && fallbackPayload?.lmsModules) &&
    Boolean(
      loadedLmsModules &&
        (!stableEqual(
          loadedLmsModules.modules,
          normalizeLmsModuleList(fallbackPayload!.lmsModules)
        ) ||
          (typeof loadedLmsModules.studentMenuEnabled === 'boolean' &&
            loadedLmsModules.studentMenuEnabled !==
              (fallbackPayload!.settings?.lmsMenuEnabled !== false)))
    );
  const finalLmsModules = localLmsDiffers
    ? normalizeLmsModuleList(fallbackPayload?.lmsModules)
    : effectiveLmsModules;

  const loadedPublicSchedule = await getPublicScheduleFromCloud().catch(() => null);
  const cloudScheduleDocMissing = !loadedPublicSchedule;
  if (
    typeof cfg.pjokScheduleMenuEnabled !== 'boolean' &&
    typeof loadedPublicSchedule?.publicEnabled === 'boolean'
  ) {
    settings.pjokScheduleMenuEnabled = loadedPublicSchedule.publicEnabled;
  }
  const effectiveScheduleEntries = normalizePjokScheduleList(
    loadedPublicSchedule?.entries ??
      fallbackPayload?.pjokSchedules ??
      createDefaultPjokSchedules(
        settings.teacherName,
        extractActiveClasses(effectiveRawStudents)
      )
  );
  const localScheduleDiffers =
    Boolean(
      options?.forcePushAfterMerge &&
        Array.isArray(fallbackPayload?.pjokSchedules)
    ) &&
    Boolean(
      loadedPublicSchedule &&
        (!stableEqual(
          loadedPublicSchedule.entries,
          normalizePjokScheduleList(fallbackPayload!.pjokSchedules)
        ) ||
          loadedPublicSchedule.publicEnabled !==
            (fallbackPayload!.settings?.pjokScheduleMenuEnabled !== false))
    );
  const finalScheduleEntries = localScheduleDiffers
    ? normalizePjokScheduleList(fallbackPayload?.pjokSchedules)
    : effectiveScheduleEntries;

  const cloudStudentLmsProgress: Record<
    string,
    Record<string, LmsModuleProgress>
  > = {};
  if (reportsSnap) {
    reportsSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() as {
        studentId?: string;
        payload?: StudentPortalPayload;
      };
      const sid = data.studentId || data.payload?.student?.id;
      const prog = data.payload?.lmsProgress;
      if (sid && prog && typeof prog === 'object') {
        cloudStudentLmsProgress[sid] = mergeStudentLmsProgressMaps(
          cloudStudentLmsProgress[sid],
          prog
        );
      }
    });
  }
  if (lmsProgressSnap) {
    lmsProgressSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() as {
        studentId?: string;
        progress?: Record<string, LmsModuleProgress>;
      };
      const sid = data.studentId;
      const prog = data.progress;
      if (sid && prog && typeof prog === 'object') {
        cloudStudentLmsProgress[sid] = mergeStudentLmsProgressMaps(
          prog,
          cloudStudentLmsProgress[sid]
        );
      }
    });
  }

  const cloudShardLmsProgress = await fetchLmsRecapShardsFromCloud(
    effectiveRawStudents
  ).catch(() => ({} as Record<string, Record<string, LmsModuleProgress>>));
  Object.entries(cloudShardLmsProgress).forEach(([sid, prog]) => {
    if (prog && typeof prog === 'object') {
      cloudStudentLmsProgress[sid] = mergeStudentLmsProgressMaps(
        prog,
        cloudStudentLmsProgress[sid]
      );
    }
  });

  const studentLmsProgress: Record<
    string,
    Record<string, LmsModuleProgress>
  > = {};
  const allProgressStuIds = new Set([
    ...Object.keys(cloudStudentLmsProgress),
    ...Object.keys(fallbackPayload?.studentLmsProgress ?? {}),
  ]);
  allProgressStuIds.forEach((stuId) => {
    studentLmsProgress[stuId] = mergeStudentLmsProgressMaps(
      fallbackPayload?.studentLmsProgress?.[stuId],
      cloudStudentLmsProgress[stuId]
    );
  });

  const studentsWithLms = students.map((stu) => {
    const lmsSummary = computeStudentLmsSummary(
      finalLmsModules,
      studentLmsProgress[stu.id]
    );
    return {
      ...stu,
      lmsPoints: lmsSummary.totalPoints,
      lmsCompletedLk1: lmsSummary.completedLk1Count,
      lmsCompletedLk2: lmsSummary.completedLk2Count,
    };
  });

  const nowFutsalIso = new Date().toISOString();
  const cloudFutsalRegistrations: FutsalRegistrationRecord[] = futsalSnap
    ? futsalSnap.docs
        .map((docSnap) => {
          const data = docSnap.data();
          return {
            id: String(data.id ?? docSnap.id),
            fullName: String(data.fullName ?? ''),
            className: String(data.className ?? ''),
            category: (data.category === 'Putri'
              ? 'Putri'
              : 'Putra') as FutsalGenderCategory,
            source: (data.source === 'admin'
              ? 'admin'
              : 'public_form') as 'public_form' | 'admin',
            createdAt: firestoreTimestampToIso(data.createdAt, nowFutsalIso),
            updatedAt: firestoreTimestampToIso(data.updatedAt, nowFutsalIso),
          };
        })
        .filter((item) => item.fullName.length >= 2 && item.className.length >= 1)
    : [];

  const mergedFutsalRegistrations = mergeFutsalRegistrationLists(
    cloudFutsalRegistrations,
    mergeFutsalRegistrationLists(
      fallbackPayload?.futsalRegistrations ?? [],
      readLocalFutsalRegistrations()
    )
  );
  saveLocalFutsalRegistrations(mergedFutsalRegistrations);

  const cloudAgendasMap = new Map<string, PjokAgendaEntry>();
  if (pjokAgendasSnap) {
    pjokAgendasSnap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      const item = normalizePjokAgendaEntry({
        id: docSnap.id,
        date: typeof data.date === 'string' ? data.date : '',
        semester: typeof data.semester === 'string' ? data.semester : settings.activeSemester,
        className: typeof data.className === 'string' ? data.className : '',
        scheduleId: typeof data.scheduleId === 'string' ? data.scheduleId : undefined,
        scheduleSlotLabel:
          typeof data.scheduleSlotLabel === 'string' ? data.scheduleSlotLabel : undefined,
        materialTaught:
          typeof data.materialTaught === 'string' ? data.materialTaught : '',
        presentCount:
          typeof data.presentCount === 'number' ? data.presentCount : 0,
        totalStudentsCount:
          typeof data.totalStudentsCount === 'number'
            ? data.totalStudentsCount
            : undefined,
        attendanceSummaryText:
          typeof data.attendanceSummaryText === 'string'
            ? data.attendanceSummaryText
            : undefined,
        teachingNotes:
          typeof data.teachingNotes === 'string' ? data.teachingNotes : '',
        teacherName:
          typeof data.teacherName === 'string' ? data.teacherName : undefined,
        updatedAt:
          typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt
            ? data.clientUpdatedAt
            : firestoreTimestampToIso(data.updatedAt, new Date().toISOString()),
      });
      if (item) cloudAgendasMap.set(item.id, item);
    });
  }
  const localAgendaCandidates = [
    ...(fallbackPayload?.pjokAgendas ?? []),
    ...readLocalAdminAgendas(),
  ];
  localAgendaCandidates.forEach((localAg) => {
    const normalized = normalizePjokAgendaEntry(localAg);
    if (!normalized) return;
    const existingCloud = cloudAgendasMap.get(normalized.id);
    const localTs = normalized.updatedAt ? Date.parse(normalized.updatedAt) || 0 : 0;
    const cloudTs = existingCloud?.updatedAt
      ? Date.parse(existingCloud.updatedAt) || 0
      : 0;
    if (!existingCloud || localTs > cloudTs) {
      cloudAgendasMap.set(normalized.id, normalized);
    }
  });
  const effectivePjokAgendas = sortPjokAgendaEntries(
    Array.from(cloudAgendasMap.values())
  );
  saveLocalAdminAgendas(effectivePjokAgendas);

  const cloudExtras = await loadCloudExtras(ownerUid);

  const loadedPayload: AdminDashboardPayload = {
    settings,
    students: studentsWithLms,
    grades: effectiveGrades,
    attendance: effectiveAttendance,
    notifications,
    availableClasses: extractActiveClasses(studentsWithLms),
    availableSemesters,
    semesterKkm,
    classKkm,
    availableMaterials,
    semesterMaterials,
    examSettings: localExamDiffers
      ? normalizeExamSettings(fallbackPayload?.examSettings)
      : effectiveExamSettings,
    examQuestions: localExamDiffers
      ? normalizeExamQuestionList(fallbackPayload?.examQuestions)
      : effectiveExamQuestions,
    lmsModules: finalLmsModules,
    studentLmsProgress,
    futsalRegistrations: mergedFutsalRegistrations,
    pjokSchedules: finalScheduleEntries,
    pjokAgendas: effectivePjokAgendas,
    teachingResources: cloudExtras.teachingResources,
    aiReferenceHistory: cloudExtras.aiReferenceHistory,
    lessonPlans: cloudExtras.lessonPlans,
    changeHistory: cloudExtras.changeHistory,
    tkjConfig: effectiveTkjConfig,
    tkjRecords: effectiveTkjRecords,
    defaultSnapshotInfo: fallbackPayload?.defaultSnapshotInfo,
  };

  let needsSnapshotHeal =
    cloudExamDocMissing ||
    localExamDiffers ||
    cloudLmsDocMissing ||
    localLmsDiffers ||
    cloudScheduleDocMissing ||
    localScheduleDiffers;
  const alreadyWillAutoSync =
    rawTeacherNip === LEGACY_TEACHER_NIP ||
    legacyMaterialsDetected ||
    previous7MaterialsDetected ||
    oldSeedGradesDetected ||
    missingCloudGrades ||
    localHasFresherData ||
    reconciledCloudGrades.changed ||
    strippedCloudAtt.removedCount > 0 ||
    !hasStoredClassKkm ||
    Boolean(options?.forcePushAfterMerge);

  if (!alreadyWillAutoSync && students.length > 0) {
    try {
      const activeSem =
        settings.activeSemester || availableSemesters[0] || '';
      const activeClasses = loadedPayload.availableClasses;
      const pubTargetIds = ['index'];
      for (const cls of ['Semua Kelas', ...activeClasses]) {
        const hash = await sha256Hex(`${cls}::${activeSem}`);
        pubTargetIds.push(`ov_${hash.slice(0, 24)}`);
      }

      const sampleIndices = Array.from(
        new Set([
          0,
          Math.floor(students.length / 4),
          Math.floor(students.length / 2),
          Math.floor((students.length * 3) / 4),
          students.length - 1,
        ])
      ).filter((idx) => idx >= 0 && idx < students.length);

      const sampleStudents = await Promise.all(
        sampleIndices.map(async (idx) => ({
          stu: students[idx],
          reportId: await sha256Hex(`smpn2pjok_${students[idx].nis.trim()}`),
        }))
      );

      const [pubSnaps, reportSnaps] = await Promise.all([
        Promise.all(
          pubTargetIds.map((id) => getDoc(doc(db, 'public_portal', id)))
        ),
        Promise.all(
          sampleStudents.map(({ reportId }) =>
            getDoc(doc(db, 'student_reports', reportId))
          )
        ),
      ]);

      for (let i = 0; i < pubSnaps.length; i++) {
        const snap = pubSnaps[i];
        if (!snap.exists()) {
          needsSnapshotHeal = true;
          break;
        }
        if (i === 0) {
          const ov = snap.data().overview as
            | {
                totalStudents?: number;
                summary?: { totalStudents?: number };
                settings?: {
                  activeSemester?: string;
                  futsalMenuEnabled?: boolean;
                  pjokScheduleMenuEnabled?: boolean;
                };
              }
            | undefined;
          const ovTotalStudents =
            ov?.summary?.totalStudents ?? ov?.totalStudents;
          if (
            !ov ||
            ovTotalStudents !== students.length ||
            ov.settings?.activeSemester !== activeSem ||
            (ov.settings?.futsalMenuEnabled ?? true) !==
              (settings.futsalMenuEnabled !== false) ||
            (ov.settings?.pjokScheduleMenuEnabled ?? true) !==
              (settings.pjokScheduleMenuEnabled !== false)
          ) {
            needsSnapshotHeal = true;
            break;
          }
        }
      }

      if (!needsSnapshotHeal) {
        for (let i = 0; i < reportSnaps.length; i++) {
          const snap = reportSnaps[i];
          const stu = sampleStudents[i].stu;
          if (!snap.exists()) {
            needsSnapshotHeal = true;
            break;
          }
          const rep = snap.data().payload as StudentPortalPayload | undefined;
          const repGrades = Array.isArray(rep?.grades) ? rep.grades : [];
          const expectedGrades = effectiveGrades.filter(
            (g) => g.studentId === stu.id
          );
          if (
            !rep ||
            rep.settings?.activeSemester !== activeSem ||
            repGrades.length !== expectedGrades.length
          ) {
            needsSnapshotHeal = true;
            break;
          }
          const repMaxTs = repGrades.reduce(
            (m, g) => Math.max(m, g.updatedAt ? Date.parse(g.updatedAt) || 0 : 0),
            0
          );
          const expMaxTs = expectedGrades.reduce(
            (m, g) => Math.max(m, g.updatedAt ? Date.parse(g.updatedAt) || 0 : 0),
            0
          );
          if (expMaxTs > repMaxTs + 1000) {
            needsSnapshotHeal = true;
            break;
          }
        }
      }
    } catch (probeErr) {
      console.warn('Cloud snapshot health probe skipped:', probeErr);
    }
  }

  if (alreadyWillAutoSync || needsSnapshotHeal) {
    try {
      return await syncFullDatabaseToCloud(loadedPayload);
    } catch (syncErr) {
      if (options?.forcePushAfterMerge) {
        throw syncErr;
      }
      console.warn('Cloud migration sync skipped, returning loaded data:', syncErr);
      return loadedPayload;
    }
  }

  return loadedPayload;
}

export async function syncAdminCloudBidirectional(
  fallbackPayload: AdminDashboardPayload | null
): Promise<AdminDashboardPayload | null> {
  return loadAdminDashboardFromCloud(fallbackPayload, {
    forcePushAfterMerge: true,
  });
}

// ============================================================
// Real-Time Exam Attempt Shards (10-shard zero-PII architecture)
// ============================================================

export async function getExamAttemptReportId(nis: string): Promise<string> {
  const cleanNis = nis.trim();
  return sha256Hex(`smpn2pjok_${cleanNis}`);
}

function sanitizeExamAttemptForCloud(
  attempt: ExamAttemptRecord
): ExamAttemptRecord {
  const clampInt = (n: unknown, min = 0, max = 100000): number => {
    const v = Number(n);
    if (!Number.isFinite(v)) return min;
    return Math.max(min, Math.min(max, Math.round(v)));
  };

  const cleanStats: ExamQuestionStat[] | undefined = Array.isArray(
    attempt.questionStats
  )
    ? attempt.questionStats.slice(0, 200).map((s) => ({
        questionId: String(s?.questionId ?? '').slice(0, 64),
        correct: Boolean(s?.correct),
        selectedOriginalIndex:
          typeof s?.selectedOriginalIndex === 'number' &&
          s.selectedOriginalIndex >= 0 &&
          s.selectedOriginalIndex <= 3
            ? Math.round(s.selectedOriginalIndex)
            : null,
      }))
    : undefined;

  const cleaned: ExamAttemptRecord = {
    reportId: sanitizeFirestoreId(attempt.reportId, 'att'),
    studentId: sanitizeFirestoreId(attempt.studentId, 'stu'),
    className: String(attempt.className ?? '').trim().slice(0, 32),
    status: attempt.status === 'submitted' ? 'submitted' : 'in_progress',
    startedAt: String(attempt.startedAt || new Date().toISOString()).slice(0, 64),
    updatedAt: String(attempt.updatedAt || new Date().toISOString()).slice(0, 64),
    answeredCount: clampInt(attempt.answeredCount, 0, 500),
    totalQuestions: clampInt(attempt.totalQuestions, 0, 500),
    correctCount: clampInt(attempt.correctCount, 0, 500),
    wrongCount: clampInt(attempt.wrongCount, 0, 500),
    unansweredCount: clampInt(attempt.unansweredCount, 0, 500),
    score: clampInt(attempt.score, 0, 100),
    elapsedSeconds: clampInt(attempt.elapsedSeconds, 0, 86400),
    shieldCount: clampInt(attempt.shieldCount, 0, 500),
    ...(attempt.submittedAt
      ? { submittedAt: String(attempt.submittedAt).slice(0, 64) }
      : {}),
    ...(attempt.submitReason === 'manual' || attempt.submitReason === 'timeout'
      ? { submitReason: attempt.submitReason }
      : {}),
    ...(attempt.examTitle
      ? { examTitle: String(attempt.examTitle).slice(0, 140) }
      : {}),
    ...(typeof attempt.examVersion === 'number'
      ? { examVersion: clampInt(attempt.examVersion, 1, 100000) }
      : {}),
    ...(typeof attempt.syncedToPengetahuan === 'boolean'
      ? { syncedToPengetahuan: attempt.syncedToPengetahuan }
      : {}),
    ...(attempt.syncedAt ? { syncedAt: String(attempt.syncedAt).slice(0, 64) } : {}),
    ...(attempt.syncedSemester
      ? { syncedSemester: String(attempt.syncedSemester).slice(0, 64) }
      : {}),
    ...(attempt.syncedMaterialCode
      ? { syncedMaterialCode: String(attempt.syncedMaterialCode).slice(0, 64) }
      : {}),
    ...(cleanStats && cleanStats.length > 0 ? { questionStats: cleanStats } : {}),
  };

  return sanitizeForFirestore(
    stripUndefined(cleaned as unknown as Record<string, unknown>)
  ) as unknown as ExamAttemptRecord;
}

export async function upsertStudentExamAttemptToCloud(
  nis: string,
  attempt: ExamAttemptRecord
): Promise<{ synced: boolean; attempt: ExamAttemptRecord; reason?: string }> {
  const cleanNis = nis.trim();
  if (!cleanNis) {
    return { synced: false, attempt, reason: 'invalid_nis' };
  }
  try {
    const reportId = await getExamAttemptReportId(cleanNis);
    const shardId = getLmsShardIdFromReportId(reportId);
    const shardRef = doc(db, 'exam_attempt_shards', shardId);
    const cleanAttempt = sanitizeExamAttemptForCloud({ ...attempt, reportId });

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(shardRef);
      if (!snap.exists()) {
        tx.set(shardRef, {
          id: shardId,
          entries: { [reportId]: cleanAttempt },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(shardRef, {
          [`entries.${reportId}`]: cleanAttempt,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { synced: true, attempt: cleanAttempt };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn('Cloud exam attempt write warning:', reason);
    return { synced: false, attempt, reason };
  }
}

export async function getStudentExamAttemptFromCloudByNis(
  nis: string
): Promise<ExamAttemptRecord | null> {
  const cleanNis = nis.trim();
  if (!cleanNis) return null;
  try {
    const reportId = await getExamAttemptReportId(cleanNis);
    const shardId = getLmsShardIdFromReportId(reportId);
    const snap = await getDoc(doc(db, 'exam_attempt_shards', shardId));
    if (!snap.exists()) return null;
    const entries = snap.data().entries as
      | Record<string, ExamAttemptRecord>
      | undefined;
    return entries?.[reportId] ?? null;
  } catch {
    return null;
  }
}

export function subscribeStudentExamAttemptFromCloudByNis(
  nis: string,
  onUpdate: (attempt: ExamAttemptRecord | null) => void
): Unsubscribe {
  let active = true;
  let unsubShard: Unsubscribe | null = null;
  const cleanNis = nis.trim();
  if (!cleanNis) return () => {};

  void getExamAttemptReportId(cleanNis).then((reportId) => {
    if (!active) return;
    const shardId = getLmsShardIdFromReportId(reportId);
    unsubShard = onSnapshot(
      doc(db, 'exam_attempt_shards', shardId),
      (snap) => {
        if (!active) return;
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        const entries = snap.data().entries as
          | Record<string, ExamAttemptRecord>
          | undefined;
        onUpdate(entries?.[reportId] ?? null);
      },
      (err) => {
        console.warn('Student exam attempt subscription warning:', err.message);
      }
    );
  });

  return () => {
    active = false;
    if (unsubShard) unsubShard();
  };
}

export async function fetchExamAttemptShardsFromCloud(): Promise<
  Record<string, ExamAttemptRecord>
> {
  const merged: Record<string, ExamAttemptRecord> = {};
  const shardIds = Array.from({ length: 10 }, (_, idx) => `shard_${idx}`);
  const snaps = await Promise.all(
    shardIds.map((id) =>
      getDoc(doc(db, 'exam_attempt_shards', id)).catch(() => null)
    )
  );
  for (const snap of snaps) {
    if (!snap || !snap.exists()) continue;
    const entries = snap.data().entries as
      | Record<string, ExamAttemptRecord>
      | undefined;
    if (!entries) continue;
    for (const [rId, rec] of Object.entries(entries)) {
      if (rec && typeof rec === 'object' && rec.studentId) {
        merged[rId] = rec;
      }
    }
  }
  return merged;
}

export function subscribeExamAttemptShardsFromCloud(
  onUpdate: (attemptsByReportId: Record<string, ExamAttemptRecord>) => void
): Unsubscribe {
  const shardStates: Record<string, Record<string, ExamAttemptRecord>> = {};
  const emitMerged = () => {
    const merged: Record<string, ExamAttemptRecord> = {};
    for (const shardEntries of Object.values(shardStates)) {
      for (const [rId, rec] of Object.entries(shardEntries)) {
        if (rec && typeof rec === 'object' && rec.studentId) {
          merged[rId] = rec;
        }
      }
    }
    onUpdate(merged);
  };

  const unsubs: Unsubscribe[] = [];
  for (let i = 0; i < 10; i++) {
    const shardId = `shard_${i}`;
    const unsub = onSnapshot(
      doc(db, 'exam_attempt_shards', shardId),
      (snap) => {
        if (!snap.exists()) {
          shardStates[shardId] = {};
        } else {
          const entries = snap.data().entries as
            | Record<string, ExamAttemptRecord>
            | undefined;
          shardStates[shardId] = entries ? { ...entries } : {};
        }
        emitMerged();
      },
      (err) => {
        console.warn(`Exam attempt shard ${shardId} warning:`, err.message);
      }
    );
    unsubs.push(unsub);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function deleteStudentExamAttemptFromCloud(
  reportId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isFirebaseAdminReady()) {
    return { ok: false, error: 'Google Admin belum terhubung ke Cloud Firestore.' };
  }
  try {
    const shardId = getLmsShardIdFromReportId(reportId);
    const shardRef = doc(db, 'exam_attempt_shards', shardId);
    const snap = await getDoc(shardRef);
    if (!snap.exists()) return { ok: true };
    await updateDoc(shardRef, {
      [`entries.${reportId}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

export async function deleteAllExamAttemptsFromCloud(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isFirebaseAdminReady()) {
    return { ok: false, error: 'Google Admin belum terhubung ke Cloud Firestore.' };
  }
  try {
    const shardIds = Array.from({ length: 10 }, (_, idx) => `shard_${idx}`);
    await Promise.all(
      shardIds.map(async (shardId) => {
        const shardRef = doc(db, 'exam_attempt_shards', shardId);
        const snap = await getDoc(shardRef).catch(() => null);
        if (!snap || !snap.exists()) return;
        await updateDoc(shardRef, {
          entries: {},
          updatedAt: serverTimestamp(),
        });
      })
    );
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

export async function markExamAttemptSyncedInCloud(
  reportId: string,
  meta: {
    syncedSemester: string;
    syncedMaterialCode: string;
    syncedAt?: string;
  }
): Promise<boolean> {
  if (!isFirebaseAdminReady()) return false;
  try {
    const shardId = getLmsShardIdFromReportId(reportId);
    const shardRef = doc(db, 'exam_attempt_shards', shardId);
    const snap = await getDoc(shardRef);
    if (!snap.exists()) return false;
    const entries = snap.data().entries as
      | Record<string, ExamAttemptRecord>
      | undefined;
    const current = entries?.[reportId];
    if (!current) return false;
    const updated = sanitizeExamAttemptForCloud({
      ...current,
      syncedToPengetahuan: true,
      syncedAt: meta.syncedAt || new Date().toISOString(),
      syncedSemester: meta.syncedSemester,
      syncedMaterialCode: meta.syncedMaterialCode,
      updatedAt: new Date().toISOString(),
    });
    await updateDoc(shardRef, {
      [`entries.${reportId}`]: updated,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

