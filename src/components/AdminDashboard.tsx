import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import QRCode from 'qrcode';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Compass,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartPulse,
  History,
  ImagePlus,
  Library,
  Lock,
  Menu,
  MessageCircle,
  Nfc,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  ScanLine,
  Search,
  Settings,
  Share2,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  applyAttendanceScanCloudLocal,
  applyBatchGradesCloudLocal,
  applyDeleteExamQuestionCloudLocal,
  applyDeleteFutsalRegistrationCloudLocal,
  applyDeleteLmsModuleCloudLocal,
  applyDeleteMaterialCloudLocal,
  applyDeletePjokAgendaEntryCloudLocal,
  applyDeletePjokScheduleEntryCloudLocal,
  applyDeleteSemesterCloudLocal,
  applyDeleteStudentCloudLocal,
  applyDeleteTkjRecordCloudLocal,
  applyImportExamQuestionsCloudLocal,
  applyImportGradesCloudLocal,
  applyImportLmsProgressCloudLocal,
  applyImportPjokSchedulesCloudLocal,
  applyImportStudentsCloudLocal,
  applyLinkRfidCloudLocal,
  applyManualAttendanceBatchCloudLocal,
  applyMarkAbsentCloudLocal,
  applyResetAttendanceCloudLocal,
  applyResetDefaultCurriculumCloudLocal,
  applyResetStudentLmsModuleCloudLocal,
  applySaveClassKkmCloudLocal,
  applySaveExamQuestionCloudLocal,
  applySaveExamSettingsCloudLocal,
  applySaveFutsalRegistrationCloudLocal,
  applySaveLmsModuleCloudLocal,
  applySaveMaterialCloudLocal,
  applySavePjokAgendaEntryCloudLocal,
  applySavePjokScheduleEntryCloudLocal,
  applySaveSemesterCloudLocal,
  applySaveSemesterMaterialsCloudLocal,
  applySaveSettingsCloudLocal,
  applySaveStudentCloudLocal,
  applySaveTkjConfigCloudLocal,
  applySaveTkjRecordsBatchCloudLocal,
  applySetFutsalMenuVisibilityCloudLocal,
  applySetLmsMenuVisibilityCloudLocal,
  applySetPjokScheduleVisibilityCloudLocal,
  applySingleGradeCloudLocal,
  applySyncAllGradesCloudLocal,
  mergeFutsalRegistrationLists,
  readLocalFutsalRegistrations,
  saveLocalFutsalRegistrations,
  tryJsonApiFetchWithRetry,
} from '../lib/cloudAdminOperations.ts';
import {
  fetchFutsalRegistrationsFromCloud,
  fetchLmsRecapShardsFromCloud,
  fetchPublicPresenceShardsFromCloud,
  fetchPublicVisitorStatsFromCloud,
  isCloudAdminToken,
  isFirebaseAdminReady,
  saveStudentLmsProgressToCloud,
  subscribeAdminAttendanceFromCloud,
  subscribeAdminStudentLmsProgressFromCloud,
  subscribePublicLmsShardsFromCloud,
  subscribePublicPresenceShardsFromCloud,
  subscribePublicVisitorStatsFromCloud,
  uploadMediaAssetIfDataUrl,
  upsertSingleAttendanceToCloud,
} from '../lib/cloudStore.ts';
import {
  deleteAiReferenceFromCloud,
  deleteChangeHistoryEntryFromCloud,
  deleteLessonPlanFromCloud,
  syncAiReferenceToCloud,
  syncLessonPlanToCloud,
} from '../lib/cloudExtras.ts';
import { auth } from '../lib/firebase.ts';
import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  AchievementRecord,
  AiReferenceRecord,
  AttendanceMethod,
  AttendanceRecord,
  AttendanceStatus,
  BehaviorGrade,
  ChangeHistoryEntry,
  DefaultSnapshotInfo,
  ExamQuestion,
  ExamSettings,
  FutsalGenderCategory,
  FutsalRegistrationRecord,
  GradeRecord,
  LessonPlanRecord,
  LmsModule,
  LmsModuleProgress,
  MaterialCode,
  NotificationRecord,
  PjokAgendaEntry,
  PjokScheduleDay,
  PjokScheduleEntry,
  SchoolSettings,
  StudentPresenceRecord,
  StudentRecord,
  TeachingResourceGrade,
  TeachingResourceItem,
  TeachingResourceType,
  TkjAssessmentRecord,
  TkjConfig,
  VisitorStatsSummary,
} from '../types.ts';
import {
  applySnapshotToPayload,
  normalizeChangeHistoryList,
  parseHistorySnapshot,
  saveLocalChangeHistory,
} from '../utils/changeHistory.ts';
import {
  normalizeLessonPlanList,
  normalizeLessonPlanRecord,
  readLocalLessonPlans,
  saveLocalLessonPlans,
} from '../utils/lessonPlans.ts';
import {
  createDefaultTeachingResources,
  normalizeAiReferenceList,
  normalizeTeachingResourceItem,
  normalizeTeachingResourceList,
  saveLocalAiReferences,
  saveLocalTeachingResources,
} from '../utils/teachingResources.ts';
import {
  createDefaultPjokSchedules,
  normalizePjokAgendaList,
  normalizePjokScheduleList,
} from '../utils/pjokSchedule.ts';
import {
  DEFAULT_TKJ_CONFIG,
  normalizeTkjConfig,
} from '../utils/tkjAssessment.ts';
import {
  buildHomeroomWhatsappUrl,
  getDefaultHomeroomTeacher,
  isDefaultHomeroomName,
  isDefaultHomeroomWhatsapp,
  isLegacyActivityPlaceholder,
  isLegacySportPlaceholder,
  resolveHomeroomName,
  resolveHomeroomWhatsapp,
} from '../utils/homeroomTeachers.ts';
import {
  buildDailyAttendanceRecapSummary,
  buildDailyAttendanceWaMessage,
  buildWhatsappShareUrl,
  downloadDailyAttendanceRecapJpg,
  downloadDailyAttendanceRecapPdf,
} from '../utils/shareDownloadExports.ts';
import {
  createEmptyVisitorStatsSummary,
  describeStudentPresence,
  isStudentCurrentlyOnline,
  mergeStudentPresenceMaps,
  mergeVisitorStatsSummaries,
} from '../utils/presence.ts';
import {
  downloadExamImportTemplate,
  downloadImportTemplate,
  downloadLmsImportTemplate,
  downloadStudentImportTemplate,
  exportExamQuestionsToFile,
  exportGradesToFile,
  exportLmsResultsToExcel,
  exportStudentRecapToFile,
  exportStudentsToFile,
  parseExamSpreadsheetFile,
  parseLmsSpreadsheetFile,
  parseSpreadsheetFile,
  parseStudentSpreadsheetFile,
  type ParsedExamImportRow,
  type ParsedLmsImportRow,
} from '../utils/excelHelper.ts';
import {
  DEFAULT_EXAM_QUESTIONS,
  DEFAULT_EXAM_SETTINGS,
  normalizeExamQuestionList,
  normalizeExamSettings,
} from '../utils/examBank.ts';
import {
  DEFAULT_LMS_MODULES,
  MIN_LMS_LK2_QUESTIONS,
  computeStudentLmsSummary,
  getExamQuestionsForLmsTopic,
  mergeStudentLmsProgressMaps,
  normalizeLmsModuleList,
} from '../utils/lmsDefaults.ts';
import {
  MAX_MATERIAL_DESCRIPTION_LENGTH,
  analyzeTalent,
  computeFutStats,
  extractActiveClasses,
  formatKkmSummaryLabel,
  normalizeClassKkmMap,
  resolveActiveMaterialsForSemester,
  resolveEffectiveKkm,
  resolveMaterialCodeAlias,
  resolveMaterialKktp,
} from '../utils/athleteAnalytics.ts';
import {
  buildAutoGradeDescription,
  getPengetahuanDescription,
  getPraktikDescription,
  isAutoGeneratedGradeDescription,
  resolveUnifiedPengetahuanScore,
} from '../utils/gradeDescription.ts';
import {
  announceAttendanceAlreadyAttended,
  announceAttendanceBatch,
  announceAttendanceError,
  announceAttendanceStudent,
  unlockAttendanceAudio,
} from '../utils/attendanceVoice.ts';
import { exportManualAttendanceSheetPdf } from '../utils/attendanceSheetPdf.ts';
import {
  BEHAVIOR_GRADES,
  BEHAVIOR_GRADE_META,
  computeGradeBehaviorAverage,
  getAutoBehaviorDescription,
  resolveBehaviorGrade,
} from '../utils/behaviorAssessment.ts';
import { AttendanceSheetScannerModal } from './AttendanceSheetScannerModal.tsx';
import {
  GradeSheetScannerModal,
  type GradeSheetScannerApplyItem,
} from './GradeSheetScannerModal.tsx';
import {
  exportLmsResultsToPdf,
  exportStudentRecapToPdf,
  generateMonthlyPdfReport,
} from '../utils/pdfExport.ts';
import { exportStudentReportCardPdf } from '../utils/studentReportCardPdf.ts';
import {
  matchesFractionColumnFilter,
  matchesNumericColumnFilter,
  matchesTextColumnFilter,
} from '../utils/tableFilter.ts';
import {
  deleteAchievementCloud,
  reviewAchievementCloud,
  subscribeAllAchievementsCloud,
} from '../lib/achievementStore.ts';
import { computeAchievementBonusMap } from '../utils/achievements.ts';
import { AdminAchievementsPanel } from './AdminAchievementsPanel.tsx';
import { AdminExamAnalyticsPanel } from './AdminExamAnalyticsPanel.tsx';
import { AdminFaceScanPanel } from './AdminFaceScanPanel.tsx';
import { AdminFutsalTab } from './AdminFutsalTab.tsx';
import { AdminHistoryTab } from './AdminHistoryTab.tsx';
import { AdminOfflineExamPanel } from './AdminOfflineExamPanel.tsx';
import { AdminResourcesTab } from './AdminResourcesTab.tsx';
import { AdminScheduleTab } from './AdminScheduleTab.tsx';
import { AdminShareDownloadTab } from './AdminShareDownloadTab.tsx';
import { AdminTkjTab } from './AdminTkjTab.tsx';
import { AdminVisitorStatsTab } from './AdminVisitorStatsTab.tsx';
import { CloudImage, useResolvedMediaUrl } from './CloudImage.tsx';
import { FutAthleteCard } from './FutAthleteCard.tsx';
import { StudentIdCardModal } from './StudentIdCardModal.tsx';

export interface GradeMutationUpdate {
  savedGrades: GradeRecord[];
  createdStudents?: AdminStudentSummary[];
  createdNotifications?: NotificationRecord[];
  availableSemesters?: string[];
  replaceAllGrades?: boolean;
  removedGradeIds?: string[];
  defaultSnapshotInfo?: DefaultSnapshotInfo;
}

export type AdminRefreshScope =
  | 'full'
  | 'config'
  | 'attendance'
  | 'students'
  | 'exam'
  | 'lms'
  | 'lms_progress'
  | 'futsal'
  | 'schedule'
  | 'agendas'
  | 'tkj'
  | 'pull'
  | 'sync';

interface AdminDashboardProps {
  token: string;
  payload: AdminDashboardPayload;
  onRefresh: (scope?: AdminRefreshScope) => Promise<void>;
  onApplyGradeMutations?: (
    mutation: GradeMutationUpdate
  ) => Promise<{ cloudSynced: boolean; warning?: string }>;
  onCommitCloudPayload?: (
    nextPayload: AdminDashboardPayload,
    scope?:
      | 'config'
      | 'attendance'
      | 'students'
      | 'exam'
      | 'lms'
      | 'lms_progress'
      | 'lms_progress_overwrite'
      | 'futsal'
      | 'schedule'
      | 'agendas'
      | 'resources'
      | 'ai_refs'
      | 'lesson_plans'
      | 'history'
      | 'restore'
      | 'tkj_config'
      | 'tkj_records'
      | 'full',
    targetStudentIds?: string[],
    extraMeta?: {
      affectedTkjRecordIds?: string[];
      deletedTkjRecordIds?: string[];
      affectedAgendaIds?: string[];
      deletedAgendaIds?: string[];
      deletedResourceIds?: string[];
      historyAction?: string;
      historySummary?: string;
    }
  ) => Promise<{ cloudSynced: boolean; warning?: string }>;
  onLmsProgressSync?: (
    nextProgress: Record<string, Record<string, LmsModuleProgress>>,
    mode?: 'merge' | 'authoritative'
  ) => void;
  cloudConnected?: boolean;
  cloudWarning?: string | null;
  onDismissCloudWarning?: () => void;
  onConnectCloud?: () => Promise<void>;
}

type AdminTab =
  | 'analytics'
  | 'grades'
  | 'tkj'
  | 'schedule'
  | 'resources'
  | 'curriculum'
  | 'attendance'
  | 'students'
  | 'visitors'
  | 'exam'
  | 'lms'
  | 'futsal'
  | 'achievements'
  | 'share'
  | 'history'
  | 'settings';

type ImportMode = 'merge' | 'replace';

type PendingImportState =
  | {
      target: 'grades';
      fileName: string;
      mode: ImportMode;
      setAsDefault: boolean;
      rows: Awaited<ReturnType<typeof parseSpreadsheetFile>>;
    }
  | {
      target: 'students';
      fileName: string;
      mode: ImportMode;
      rows: Awaited<ReturnType<typeof parseStudentSpreadsheetFile>>;
    }
  | {
      target: 'exam';
      fileName: string;
      mode: ImportMode;
      rows: ParsedExamImportRow[];
    }
  | {
      target: 'lms_progress';
      fileName: string;
      mode: ImportMode;
      rows: ParsedLmsImportRow[];
    };

const MAX_CLOUD_MEDIA_CHARS = 360000;
const DEFAULT_HERO_IMAGE_URL =
  '/src/assets/images/hero_sports_arena_1794923888842.jpg';
const ATTENDANCE_DEFAULT_META_KEY = 'pjok_attendance_default_meta_v1';
const ATTENDANCE_DEFAULT_RECORDS_KEY = 'pjok_attendance_default_records_v1';
const QR_SAME_CODE_COOLDOWN_MS = 3000;

function compressImageToDataUrl(file: File, maxDim = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const scaleFactors = [1, 0.78, 0.6];
        const qualities = [0.85, 0.7, 0.55, 0.42];
        let best = '';

        for (const sf of scaleFactors) {
          const dim = Math.max(120, Math.round(maxDim * sf));
          const scale = Math.min(1, dim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (const q of qualities) {
            best = canvas.toDataURL('image/jpeg', q);
            if (best.length <= MAX_CLOUD_MEDIA_CHARS) {
              resolve(best);
              return;
            }
          }
        }
        resolve(best);
      };
      img.onerror = () => reject(new Error('Gagal membaca gambar'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function CloudQrDownloadLink({
  qrImageUrl,
  nis,
  name,
}: {
  qrImageUrl: string;
  nis: string;
  name: string;
}) {
  const resolved = useResolvedMediaUrl(qrImageUrl);
  if (!resolved) return null;
  return (
    <a
      href={resolved}
      download={`QR_${nis}_${name.replace(/\s+/g, '_')}.png`}
      title="Unduh gambar QR siswa"
      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
    >
      Unduh QR
    </a>
  );
}

function getLocalDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getLocalTimeStr(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export function AdminDashboard({
  token,
  payload,
  onRefresh,
  onApplyGradeMutations,
  onCommitCloudPayload,
  onLmsProgressSync,
  cloudConnected = false,
  cloudWarning = null,
  onDismissCloudWarning,
  onConnectCloud,
}: AdminDashboardProps) {
  const {
    settings,
    students,
    grades,
    attendance: payloadAttendance,
    notifications,
    availableSemesters,
    semesterKkm,
    classKkm: rawClassKkm,
    availableMaterials,
    semesterMaterials,
    examSettings: rawExamSettings,
    examQuestions: rawExamQuestions,
    lmsModules: rawLmsModules,
    studentLmsProgress: rawStudentLmsProgress,
    tkjConfig: rawTkjConfig,
    tkjRecords: rawTkjRecords,
    defaultSnapshotInfo,
  } = payload;

  const tkjConfig = useMemo(
    () => normalizeTkjConfig(rawTkjConfig ?? DEFAULT_TKJ_CONFIG),
    [rawTkjConfig]
  );

  const tkjRecords = useMemo(
    () => rawTkjRecords ?? [],
    [rawTkjRecords]
  );

  const examSettings = useMemo(
    () => normalizeExamSettings(rawExamSettings ?? DEFAULT_EXAM_SETTINGS),
    [rawExamSettings]
  );

  const examQuestions = useMemo(
    () => normalizeExamQuestionList(rawExamQuestions ?? DEFAULT_EXAM_QUESTIONS),
    [rawExamQuestions]
  );

  const lmsModules = useMemo(
    () => normalizeLmsModuleList(rawLmsModules ?? DEFAULT_LMS_MODULES),
    [rawLmsModules]
  );

  const studentLmsProgress = useMemo(
    () => rawStudentLmsProgress ?? {},
    [rawStudentLmsProgress]
  );

  const classKkm = useMemo(
    () => normalizeClassKkmMap(rawClassKkm),
    [rawClassKkm]
  );

  const activeClasses = useMemo(
    () => extractActiveClasses(students),
    [students]
  );

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [mobileMoreMenuOpen, setMobileMoreMenuOpen] = useState(false);
  const [classFilter, setClassFilter] = useState<string>('Semua Kelas');
  const [semesterFilter, setSemesterFilter] = useState<string>(
    settings.activeSemester
  );
  const [topMaterialFilter, setTopMaterialFilter] = useState<string>('ALL');
  const [pdfMonth, setPdfMonth] = useState<string>(() =>
    getLocalDateStr().slice(0, 7)
  );
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
    waUrl?: string;
  } | null>(null);

  // FUT Preview Modal & Participant Detail Modal
  const [previewStudent, setPreviewStudent] =
    useState<AdminStudentSummary | null>(null);
  const [idCardStudent, setIdCardStudent] =
    useState<AdminStudentSummary | null>(null);
  const [previewSemester, setPreviewSemester] = useState<string>(
    settings.activeSemester
  );
  const [detailStudent, setDetailStudent] =
    useState<AdminStudentSummary | null>(null);
  const [detailSemester, setDetailSemester] = useState<string>(
    settings.activeSemester
  );
  const [inlineMatEditor, setInlineMatEditor] = useState<{
    materialCode: string;
    materialName: string;
    praktikScore: string;
    pengetahuanScore: string;
    teacherNote: string;
    remedialDetail: string;
  } | null>(null);
  const [savingInlineDetail, setSavingInlineDetail] = useState(false);
  const [inlineEditorError, setInlineEditorError] = useState<string | null>(
    null
  );
  const inlineMatEditorRef = useRef<HTMLFormElement | null>(null);

  // Grade Form State
  const [gradeStudentId, setGradeStudentId] = useState<string>(
    students[0]?.id ?? ''
  );
  const [gradeMaterial, setGradeMaterial] = useState<MaterialCode>(
    availableMaterials[0]?.code ?? 'ATLETIK'
  );
  const [gradePraktik, setGradePraktik] = useState<string>('');
  const [gradePengetahuan, setGradePengetahuan] = useState<string>('');
  const [gradeNote, setGradeNote] = useState<string>('');
  const [gradeNoteManual, setGradeNoteManual] = useState<boolean>(false);
  const [gradeRemedialDetail, setGradeRemedialDetail] = useState<string>('');
  const [gradeBehavior, setGradeBehavior] = useState<BehaviorGrade>('B');
  const [gradeBehaviorNote, setGradeBehaviorNote] = useState<string>('');
  const [savingGrade, setSavingGrade] = useState(false);
  const [exportMaterialFilter, setExportMaterialFilter] =
    useState<string>('ALL');
  const [gradeStudentSearch, setGradeStudentSearch] = useState<string>('');
  const [gradeListMaterialFilter, setGradeListMaterialFilter] =
    useState<string>('ATLETIK');
  const [gradeListSearch, setGradeListSearch] = useState<string>('');
  const [inlineEdits, setInlineEdits] = useState<
    Record<string, { praktik: string; pengetahuan: string }>
  >({});
  const [savingBatchGrades, setSavingBatchGrades] = useState(false);
  const [jumpAbsenInput, setJumpAbsenInput] = useState<string>('');
  const [showMobileAbsenGrid, setShowMobileAbsenGrid] = useState<boolean>(false);
  const [highlightedMobileGradeKey, setHighlightedMobileGradeKey] = useState<
    string | null
  >(null);
  const [mobileJumpHint, setMobileJumpHint] = useState<string>('');
  const [exportingRecapPdf, setExportingRecapPdf] = useState(false);
  const [exportingLmsPdf, setExportingLmsPdf] = useState(false);
  const [exportingReportCardStudentId, setExportingReportCardStudentId] =
    useState<string | null>(null);

  // Analytics Recap Table State
  const [recapSearch, setRecapSearch] = useState<string>('');
  const [recapMaterialFilter, setRecapMaterialFilter] = useState<string>('ALL');
  const [recapScoreFocus, setRecapScoreFocus] = useState<
    'ALL' | 'KETERAMPILAN' | 'PENGETAHUAN'
  >('ALL');
  const [recapSort, setRecapSort] = useState<
    | 'name'
    | 'highest'
    | 'lowest'
    | 'remedial'
    | 'keterampilan_desc'
    | 'keterampilan_asc'
    | 'pengetahuan_desc'
    | 'pengetahuan_asc'
  >('name');
  const [recapStatusFilter, setRecapStatusFilter] = useState<
    'ALL' | 'TUNTAS' | 'BELUM_TUNTAS' | 'BELUM_DINILAI'
  >('ALL');
  const [recapShowMaterials, setRecapShowMaterials] = useState<boolean>(false);
  const [recapColFilters, setRecapColFilters] = useState<{
    student: string;
    className: string;
    pengetahuan: string;
    keterampilan: string;
    akhir: string;
    status: 'ALL' | 'TUNTAS' | 'BELUM_TUNTAS' | 'BELUM_DINILAI';
    materials: Record<string, string>;
  }>({
    student: '',
    className: 'ALL',
    pengetahuan: '',
    keterampilan: '',
    akhir: '',
    status: 'ALL',
    materials: {},
  });
  const [top5ColFilters, setTop5ColFilters] = useState<{
    student: string;
    className: string;
    praktik: string;
    pengetahuan: string;
    avg: string;
  }>({
    student: '',
    className: 'ALL',
    praktik: '',
    pengetahuan: '',
    avg: '',
  });
  const [gradeTableColFilters, setGradeTableColFilters] = useState<{
    student: string;
    material: string;
    praktik: string;
    pengetahuan: string;
    avg: string;
  }>({
    student: '',
    material: '',
    praktik: '',
    pengetahuan: '',
    avg: '',
  });
  const [manualAttColFilters, setManualAttColFilters] = useState<{
    student: string;
    className: string;
    savedStatus: 'ALL' | 'Hadir' | 'Izin' | 'Sakit' | 'Alpa' | 'BELUM';
    selectedStatus: 'ALL' | 'Hadir' | 'Izin' | 'Sakit' | 'Alpa' | 'BELUM';
  }>({
    student: '',
    className: 'ALL',
    savedStatus: 'ALL',
    selectedStatus: 'ALL',
  });
  const [attLogColFilters, setAttLogColFilters] = useState<{
    time: string;
    student: string;
    method: 'ALL' | 'RFID_TAP' | 'QR_SCAN' | 'FACE_SCAN' | 'MANUAL';
    status: 'ALL' | 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';
  }>({
    time: '',
    student: '',
    method: 'ALL',
    status: 'ALL',
  });
  const [lmsColFilters, setLmsColFilters] = useState<{
    student: string;
    className: string;
    lk1: string;
    lk2: string;
    points: string;
  }>({
    student: '',
    className: 'ALL',
    lk1: '',
    lk2: '',
    points: '',
  });
  const [detailMatColFilters, setDetailMatColFilters] = useState<{
    material: string;
    praktik: string;
    pengetahuan: string;
    avg: string;
    status: 'ALL' | 'BELOW_KKM' | 'EMPTY' | 'PARTIAL' | 'TUNTAS';
    note: string;
  }>({
    material: '',
    praktik: '',
    pengetahuan: '',
    avg: '',
    status: 'ALL',
    note: '',
  });

  // Attendance State (QR + RFID USB + NFC + Manual Per Kelas)
  const [rfidInput, setRfidInput] = useState('');
  const [attendanceStatus, setAttendanceStatus] =
    useState<AttendanceStatus>('Hadir');
  const [attendanceDate, setAttendanceDate] = useState<string>(() =>
    getLocalDateStr()
  );
  const [manualAttClassFilter, setManualAttClassFilter] =
    useState<string>('Semua Kelas');
  const [manualAttSearch, setManualAttSearch] = useState<string>('');
  const [manualAttDrafts, setManualAttDrafts] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [manualAttBehaviorDrafts, setManualAttBehaviorDrafts] = useState<
    Record<string, BehaviorGrade>
  >({});
  const [manualAttNoteDrafts, setManualAttNoteDrafts] = useState<
    Record<string, string>
  >({});
  const [manualAttMaterialTopic, setManualAttMaterialTopic] =
    useState<string>('');
  const [savingManualAtt, setSavingManualAtt] = useState<boolean>(false);
  const [exportingManualAttPdf, setExportingManualAttPdf] =
    useState<boolean>(false);
  const [blankAttPdfDate, setBlankAttPdfDate] = useState<boolean>(false);
  const [scannerModalOpen, setScannerModalOpen] = useState<boolean>(false);
  const [gradeScannerModalOpen, setGradeScannerModalOpen] =
    useState<boolean>(false);
  const pendingScannedDraftsRef = useRef<Record<string, AttendanceStatus> | null>(
    null
  );
  const [attLogClassFilter, setAttLogClassFilter] =
    useState<string>('Semua Kelas');
  const [attLogDateFilter, setAttLogDateFilter] = useState<string>('');
  const [refreshingAttLogs, setRefreshingAttLogs] = useState<boolean>(false);
  const [resetAttStudentId, setResetAttStudentId] = useState<string>('');
  const [confirmResetAttTarget, setConfirmResetAttTarget] = useState<
    string | null
  >(null);
  const [resettingAttendance, setResettingAttendance] =
    useState<boolean>(false);
  const [pendingScannedAttendance, setPendingScannedAttendance] = useState<
    AttendanceRecord[]
  >([]);
  const [liveCloudAttendance, setLiveCloudAttendance] = useState<
    AttendanceRecord[] | null
  >(null);
  const latestPayloadRef = useRef<AdminDashboardPayload>(payload);
  useEffect(() => {
    latestPayloadRef.current = payload;
  }, [payload]);

  // Live Firestore listener so Face Scan / QR / RFID logs recorded on another
  // phone, tablet, or browser show up instantaneously across all devices.
  useEffect(() => {
    if (!cloudConnected || !isFirebaseAdminReady()) {
      return;
    }
    const unsub = subscribeAdminAttendanceFromCloud((records) => {
      setLiveCloudAttendance(records);
    });
    return () => unsub();
  }, [cloudConnected]);
  const [savingAttendanceDefault, setSavingAttendanceDefault] =
    useState<boolean>(false);
  const [restoringAttendanceDefault, setRestoringAttendanceDefault] =
    useState<boolean>(false);
  const [confirmRestoreAttDefault, setConfirmRestoreAttDefault] =
    useState<boolean>(false);
  const [attendanceDefaultSavedInfo, setAttendanceDefaultSavedInfo] = useState<{
    savedAt: string;
    count: number;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(ATTENDANCE_DEFAULT_META_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { savedAt?: string; count?: number };
      if (parsed && typeof parsed.savedAt === 'string') {
        return {
          savedAt: parsed.savedAt,
          count: typeof parsed.count === 'number' ? parsed.count : 0,
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [cameraActive, setCameraActive] = useState(false);
  const [voiceNotifEnabled, setVoiceNotifEnabled] = useState(true);
  const voiceNotifEnabledRef = useRef(true);
  voiceNotifEnabledRef.current = voiceNotifEnabled;
  const [usbModeActive, setUsbModeActive] = useState(true);
  const [usbSerialConnected, setUsbSerialConnected] = useState(false);
  const [nfcListening, setNfcListening] = useState(false);
  const [unregisteredUid, setUnregisteredUid] = useState<string>('');
  const [linkStudentId, setLinkStudentId] = useState<string>(
    students[0]?.id ?? ''
  );
  const rfidInputRef = useRef<HTMLInputElement | null>(null);
  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const qrCodeLastScanMapRef = useRef<Map<string, number>>(new Map());
  const attRefreshInFlightRef = useRef<boolean>(false);
  const attRefreshQueuedRef = useRef<boolean>(false);
  const recentAttendanceSessionRef = useRef<
    Map<string, { status: string; time: string }>
  >(new Map());
  const scanInFlightKeyRef = useRef<Set<string>>(new Set());
  const scanCallbackRef = useRef<
    (code: string, method: AttendanceMethod) => Promise<void>
  >(async () => {});

  const attendance = useMemo(() => {
    // Prefer live Firestore snapshot when active so scans from other devices
    // appear immediately in Log Kehadiran Real-Time; overlay pending local scans.
    const baseList =
      liveCloudAttendance !== null ? liveCloudAttendance : payloadAttendance;
    if (pendingScannedAttendance.length === 0) return baseList;
    const seenIds = new Set(baseList.map((a) => a.id));
    const seenKeys = new Set(baseList.map((a) => `${a.studentId}::${a.date}`));
    const merged = [...baseList];
    pendingScannedAttendance.forEach((p) => {
      const key = `${p.studentId}::${p.date}`;
      if (!seenIds.has(p.id) && !seenKeys.has(key)) {
        seenIds.add(p.id);
        seenKeys.add(key);
        merged.push(p);
      }
    });
    return merged;
  }, [liveCloudAttendance, payloadAttendance, pendingScannedAttendance]);

  useEffect(() => {
    if (pendingScannedAttendance.length === 0) return;
    const syncedList =
      liveCloudAttendance !== null ? liveCloudAttendance : payloadAttendance;
    const payloadIds = new Set(syncedList.map((a) => a.id));
    const payloadKeys = new Set(
      syncedList.map((a) => `${a.studentId}::${a.date}`)
    );
    setPendingScannedAttendance((prev) => {
      const remaining = prev.filter(
        (p) =>
          !payloadIds.has(p.id) && !payloadKeys.has(`${p.studentId}::${p.date}`)
      );
      return remaining.length === prev.length ? prev : remaining;
    });
  }, [liveCloudAttendance, payloadAttendance, pendingScannedAttendance.length]);

  useEffect(() => {
    if (!defaultSnapshotInfo?.exists || !defaultSnapshotInfo.updatedAt) return;
    setAttendanceDefaultSavedInfo((prev) => {
      if (prev && prev.savedAt >= defaultSnapshotInfo.updatedAt) {
        return prev;
      }
      const next = {
        savedAt: defaultSnapshotInfo.updatedAt,
        count:
          typeof defaultSnapshotInfo.attendanceCount === 'number'
            ? defaultSnapshotInfo.attendanceCount
            : (prev?.count ?? 0),
      };
      try {
        localStorage.setItem(ATTENDANCE_DEFAULT_META_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, [
    defaultSnapshotInfo?.exists,
    defaultSnapshotInfo?.updatedAt,
    defaultSnapshotInfo?.attendanceCount,
  ]);

  const triggerAttendanceSyncRefresh = useCallback(() => {
    if (attRefreshInFlightRef.current) {
      attRefreshQueuedRef.current = true;
      return;
    }
    attRefreshInFlightRef.current = true;
    void onRefresh('attendance')
      .catch(() => {})
      .finally(() => {
        attRefreshInFlightRef.current = false;
        if (attRefreshQueuedRef.current) {
          attRefreshQueuedRef.current = false;
          triggerAttendanceSyncRefresh();
        }
      });
  }, [onRefresh]);

  // Student Editor State
  const [editingStudent, setEditingStudent] = useState<{
    id?: string;
    nis: string;
    name: string;
    className: string;
    gender: 'L' | 'P';
    rfidUid: string;
    parentName: string;
    parentWhatsapp: string;
    photoUrl: string;
    qrCodeValue: string;
    qrImageUrl: string;
    primarySportInterest: string;
    nonAcademicActivity: string;
    pin: string;
  }>({
    nis: '',
    name: '',
    className: activeClasses[0] || 'VII A',
    gender: 'L',
    rfidUid: '',
    parentName: '',
    parentWhatsapp: '',
    photoUrl: '',
    qrCodeValue: '',
    qrImageUrl: '',
    primarySportInterest:
      getDefaultHomeroomTeacher(activeClasses[0] || 'VII A')?.name ?? '',
    nonAcademicActivity:
      getDefaultHomeroomTeacher(activeClasses[0] || 'VII A')?.whatsapp ?? '',
    pin: '123456',
  });
  const [syncingHomeroom, setSyncingHomeroom] = useState(false);
  const [savingStudent, setSavingStudent] = useState(false);
  const [studentDirClassFilter, setStudentDirClassFilter] =
    useState<string>('Semua Kelas');
  const [studentDirSearch, setStudentDirSearch] = useState<string>('');
  const [studentDirOnlineFilter, setStudentDirOnlineFilter] = useState<
    'ALL' | 'ONLINE' | 'OFFLINE'
  >('ALL');
  const [serverOnlineStudents, setServerOnlineStudents] = useState<
    Record<string, StudentPresenceRecord>
  >(() => payload.onlineStudents ?? {});
  const [cloudOnlineStudents, setCloudOnlineStudents] = useState<
    Record<string, StudentPresenceRecord>
  >({});
  const [serverVisitorStats, setServerVisitorStats] =
    useState<VisitorStatsSummary>(
      () => payload.visitorStats ?? createEmptyVisitorStatsSummary()
    );
  const [cloudVisitorStats, setCloudVisitorStats] =
    useState<VisitorStatsSummary>(() => createEmptyVisitorStatsSummary());
  const [refreshingOnlineStatus, setRefreshingOnlineStatus] = useState(false);

  // Curriculum & Semester State
  const [editingMaterial, setEditingMaterial] = useState<{
    originalCode?: string;
    code: string;
    name: string;
    kktp: string;
    description: string;
    codeTouched?: boolean;
  }>({
    code: '',
    name: '',
    kktp: '',
    description: '',
    codeTouched: false,
  });
  const [savingMaterial, setSavingMaterial] = useState(false);

  const [editingSemester, setEditingSemester] = useState<{
    originalName?: string;
    name: string;
    kkm: string;
    setActive: boolean;
  }>({
    name: '',
    kkm: '78',
    setActive: false,
  });
  const [savingSemester, setSavingSemester] = useState(false);
  const [curriculumMaterialSemester, setCurriculumMaterialSemester] =
    useState<string>(
      settings.activeSemester || availableSemesters[0] || 'Ganjil 2026/2027'
    );
  const [savingSemesterMaterials, setSavingSemesterMaterials] = useState(false);

  const [draftClassKkm, setDraftClassKkm] = useState<{
    '7': string;
    '8': string;
    '9': string;
  }>(() => ({
    '7': String(classKkm['7'] ?? 78),
    '8': String(classKkm['8'] ?? 75),
    '9': String(classKkm['9'] ?? 75),
  }));
  const [savingClassKkm, setSavingClassKkm] = useState(false);
  const [resettingDefaultCurriculum, setResettingDefaultCurriculum] =
    useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [resettingDefaultAll, setResettingDefaultAll] = useState(false);
  const [savingDefaultSnapshot, setSavingDefaultSnapshot] = useState(false);

  // Settings State
  const [draftSettings, setDraftSettings] = useState<SchoolSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [cloudActionBusy, setCloudActionBusy] = useState(false);

  // Exam Practice & Question Bank State
  const [examSubTab, setExamSubTab] = useState<
    'settings' | 'offline' | 'analytics'
  >('settings');
  const [draftExamSettings, setDraftExamSettings] =
    useState<ExamSettings>(examSettings);
  const [savingExamSettings, setSavingExamSettings] = useState(false);
  const [editingExamQuestion, setEditingExamQuestion] = useState<{
    id?: string;
    topic: string;
    question: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctIndex: number;
    explanation: string;
  }>({
    topic: 'Sepak Bola',
    question: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctIndex: 0,
    explanation: '',
  });
  const [savingExamQuestion, setSavingExamQuestion] = useState(false);
  const [examSearch, setExamSearch] = useState('');
  const [examImportMode, setExamImportMode] = useState<ImportMode>('merge');
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(
    null
  );

  // LMS & LK Pembelajaran State
  const createEmptyLmsDraft = (nextOrder: number) => ({
    id: undefined as string | undefined,
    order: nextOrder,
    topic: 'Bola Basket',
    title: '',
    summary: '',
    lk1Title: '',
    lk1Content: '',
    lk1MinReadSeconds: 15,
    lk1Points: 50,
    lk2Title: '',
    lk2QuestionCount: MIN_LMS_LK2_QUESTIONS,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
  });
  const [editingLmsModule, setEditingLmsModule] = useState(() =>
    createEmptyLmsDraft(lmsModules.length + 1)
  );
  const [savingLmsModule, setSavingLmsModule] = useState(false);
  const [savingLmsVisibility, setSavingLmsVisibility] = useState(false);
  const [confirmDeleteLmsId, setConfirmDeleteLmsId] = useState<string | null>(
    null
  );
  const [lmsStudentSearch, setLmsStudentSearch] = useState('');
  const [lmsClassFilter, setLmsClassFilter] = useState<string>('Semua Kelas');
  const [lmsPointsStatusFilter, setLmsPointsStatusFilter] = useState<
    'ALL' | 'COMPLETED' | 'ZERO'
  >('ALL');
  const [lmsRecapLastSyncedAt, setLmsRecapLastSyncedAt] = useState<Date | null>(
    null
  );
  const [lmsRecapRefreshing, setLmsRecapRefreshing] = useState(false);
  const [expandedLmsStudentId, setExpandedLmsStudentId] = useState<
    string | null
  >(null);
  const [confirmResetLmsKey, setConfirmResetLmsKey] = useState<string | null>(
    null
  );
  const [resettingLmsKey, setResettingLmsKey] = useState<string | null>(null);
  const [editingLmsQuestion, setEditingLmsQuestion] = useState<{
    id?: string;
    topic: string;
    question: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctIndex: number;
    explanation: string;
  }>({
    topic: 'Bola Basket',
    question: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctIndex: 0,
    explanation: '',
  });
  const [savingLmsQuestion, setSavingLmsQuestion] = useState(false);
  const [confirmDeleteLmsQuestionId, setConfirmDeleteLmsQuestionId] = useState<
    string | null
  >(null);
  const lmsEditorRef = useRef<HTMLFormElement | null>(null);
  const lmsQuestionsSectionRef = useRef<HTMLDivElement | null>(null);

  // Import Mode & Confirmation Modal State
  const [gradeImportMode, setGradeImportMode] = useState<ImportMode>('merge');
  const [setImportAsDefault, setSetImportAsDefault] = useState<boolean>(true);
  const [studentImportMode, setStudentImportMode] =
    useState<ImportMode>('merge');
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(
    null
  );
  const [executingImport, setExecutingImport] = useState(false);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<
    string | null
  >(null);
  const [syncingAllGrades, setSyncingAllGrades] = useState(false);

  // Futsal Extracurricular Database State
  const [refreshingFutsal, setRefreshingFutsal] = useState(false);
  const [savingFutsal, setSavingFutsal] = useState(false);
  const [savingFutsalVisibility, setSavingFutsalVisibility] = useState(false);
  const futsalRegistrations = useMemo(
    () => payload.futsalRegistrations ?? [],
    [payload.futsalRegistrations]
  );

  // Student Achievements (Prestasi) State & Live Listener
  const [achievements, setAchievements] = useState<AchievementRecord[]>([]);
  useEffect(() => {
    const unsub = subscribeAllAchievementsCloud((list) => {
      setAchievements(list);
    });
    return () => unsub();
  }, []);
  const pendingAchievementsCount = useMemo(
    () => achievements.filter((a) => a.status === 'pending').length,
    [achievements]
  );

  // TKJ State
  const [savingTkjRecords, setSavingTkjRecords] = useState(false);
  const [savingTkjConfig, setSavingTkjConfig] = useState(false);

  // Jadwal PJOK & Agenda Pembelajaran State
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [savingScheduleVisibility, setSavingScheduleVisibility] =
    useState(false);
  const [refreshingSchedule, setRefreshingSchedule] = useState(false);
  const [savingAgenda, setSavingAgenda] = useState(false);
  const pjokSchedules = useMemo(() => {
    if (Array.isArray(payload.pjokSchedules)) {
      return normalizePjokScheduleList(payload.pjokSchedules);
    }
    return createDefaultPjokSchedules(settings.teacherName, activeClasses);
  }, [payload.pjokSchedules, settings.teacherName, activeClasses]);
  const pjokAgendas = useMemo(
    () => normalizePjokAgendaList(payload.pjokAgendas ?? []),
    [payload.pjokAgendas]
  );

  // Sumber Ajar & Riwayat Perubahan State
  const [savingResource, setSavingResource] = useState(false);
  const [savingLessonPlan, setSavingLessonPlan] = useState(false);
  const [restoringHistoryId, setRestoringHistoryId] = useState<string | null>(null);
  const teachingResources = useMemo(() => {
    if (Array.isArray(payload.teachingResources) && payload.teachingResources.length > 0) {
      return normalizeTeachingResourceList(payload.teachingResources);
    }
    return createDefaultTeachingResources();
  }, [payload.teachingResources]);
  const aiReferences = useMemo(
    () => normalizeAiReferenceList(payload.aiReferenceHistory ?? []),
    [payload.aiReferenceHistory]
  );
  const lessonPlans = useMemo(() => {
    if (Array.isArray(payload.lessonPlans)) {
      return normalizeLessonPlanList(payload.lessonPlans);
    }
    return readLocalLessonPlans();
  }, [payload.lessonPlans]);
  const changeHistory = useMemo(
    () => normalizeChangeHistoryList(payload.changeHistory ?? []),
    [payload.changeHistory]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    setDraftExamSettings(examSettings);
  }, [examSettings]);

  useEffect(() => {
    setDraftClassKkm({
      '7': String(classKkm['7'] ?? 78),
      '8': String(classKkm['8'] ?? 75),
      '9': String(classKkm['9'] ?? 75),
    });
  }, [classKkm]);

  // Keep selected material, semester & class filter synchronized when lists change
  useEffect(() => {
    if (
      classFilter !== 'Semua Kelas' &&
      !activeClasses.includes(classFilter)
    ) {
      setClassFilter('Semua Kelas');
    }
    if (
      lmsClassFilter !== 'Semua Kelas' &&
      !activeClasses.includes(lmsClassFilter)
    ) {
      setLmsClassFilter('Semua Kelas');
    }
    if (
      manualAttClassFilter !== 'Semua Kelas' &&
      !activeClasses.includes(manualAttClassFilter)
    ) {
      setManualAttClassFilter('Semua Kelas');
    }
    if (
      attLogClassFilter !== 'Semua Kelas' &&
      !activeClasses.includes(attLogClassFilter)
    ) {
      setAttLogClassFilter('Semua Kelas');
    }
    if (
      studentDirClassFilter !== 'Semua Kelas' &&
      !activeClasses.includes(studentDirClassFilter)
    ) {
      setStudentDirClassFilter('Semua Kelas');
    }
  }, [
    activeClasses,
    classFilter,
    lmsClassFilter,
    manualAttClassFilter,
    attLogClassFilter,
    studentDirClassFilter,
  ]);

  useEffect(() => {
    if (pendingScannedDraftsRef.current) {
      const next = pendingScannedDraftsRef.current;
      pendingScannedDraftsRef.current = null;
      setManualAttDrafts(next);
      return;
    }
    setManualAttDrafts({});
  }, [attendanceDate]);

  const fetchLatestLmsRecap = useCallback(async () => {
    if (isCloudAdminToken(token)) return;
    const res = await tryJsonApiFetchWithRetry<{
      studentLmsProgress?: Record<string, Record<string, LmsModuleProgress>>;
    }>(
      '/api/admin/lms/recap',
      { headers: { Authorization: `Bearer ${token}` } },
      false,
      1
    );
    if (res.reachable && res.ok && res.data.studentLmsProgress) {
      onLmsProgressSync?.(res.data.studentLmsProgress, 'merge');
      setLmsRecapLastSyncedAt(new Date());
    }
  }, [token, onLmsProgressSync]);

  // Real-time SSE + lightweight fallback polling while viewing LMS Recap
  useEffect(() => {
    if (activeTab !== 'lms' || isCloudAdminToken(token)) return;
    let active = true;
    void fetchLatestLmsRecap();

    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined' && token) {
      try {
        source = new EventSource(
          `/api/admin/lms/stream?token=${encodeURIComponent(token)}`
        );
        source.addEventListener('lms-progress', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent<string>).data) as {
              studentLmsProgress?: Record<
                string,
                Record<string, LmsModuleProgress>
              >;
            };
            if (parsed.studentLmsProgress) {
              onLmsProgressSync?.(parsed.studentLmsProgress, 'merge');
              setLmsRecapLastSyncedAt(new Date());
            }
          } catch {
            // Ignore malformed SSE payload
          }
        });
      } catch {
        source = null;
      }
    }

    const pollTimer = window.setInterval(() => {
      if (active) void fetchLatestLmsRecap();
    }, 4000);

    return () => {
      active = false;
      if (source) source.close();
      window.clearInterval(pollTimer);
    };
  }, [activeTab, token, fetchLatestLmsRecap, onLmsProgressSync]);

  const studentNisSignature = useMemo(
    () => students.map((s) => `${s.id}::${s.nis.trim()}`).join('|'),
    [students]
  );
  const studentIdentityList = useMemo(
    () => students.map((s) => ({ id: s.id, nis: s.nis })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studentNisSignature]
  );

  // Cloud Firestore real-time subscription for LMS recap shards (works even without Google Cloud Admin login)
  useEffect(() => {
    if (!onLmsProgressSync || studentIdentityList.length === 0) return;
    return subscribePublicLmsShardsFromCloud(
      studentIdentityList,
      (progressByStudent) => {
        onLmsProgressSync(progressByStudent, 'merge');
        setLmsRecapLastSyncedAt(new Date());
      }
    );
  }, [studentIdentityList, onLmsProgressSync]);

  // Additional Cloud Firestore admin listener when Google Admin session is connected
  useEffect(() => {
    if (!cloudConnected || !onLmsProgressSync) return;
    return subscribeAdminStudentLmsProgressFromCloud((progressByStudent) => {
      onLmsProgressSync(progressByStudent, 'merge');
      setLmsRecapLastSyncedAt(new Date());
    });
  }, [cloudConnected, onLmsProgressSync]);

  // Sync payload.onlineStudents + payload.visitorStats + live Cloud Firestore + server polling
  useEffect(() => {
    if (payload.onlineStudents) {
      setServerOnlineStudents((prev) =>
        mergeStudentPresenceMaps(payload.onlineStudents, prev)
      );
    }
    if (payload.visitorStats) {
      setServerVisitorStats((prev) =>
        mergeVisitorStatsSummaries(payload.visitorStats, prev)
      );
    }
  }, [payload.onlineStudents, payload.visitorStats]);

  const fetchLatestOnlineStudents = useCallback(async () => {
    if (isCloudAdminToken(token)) return;
    const res = await tryJsonApiFetchWithRetry<{
      onlineStudents?: Record<string, StudentPresenceRecord>;
      visitorStats?: VisitorStatsSummary;
    }>(
      '/api/admin/online-students',
      { headers: { Authorization: `Bearer ${token}` } },
      false,
      0
    );
    if (res.reachable && res.ok) {
      if (res.data.onlineStudents) {
        setServerOnlineStudents(res.data.onlineStudents);
      }
      if (res.data.visitorStats) {
        setServerVisitorStats((prev) =>
          mergeVisitorStatsSummaries(res.data.visitorStats, prev)
        );
      }
    }
  }, [token]);

  useEffect(() => {
    if (isCloudAdminToken(token)) return;
    void fetchLatestOnlineStudents();
    const timer = window.setInterval(() => {
      void fetchLatestOnlineStudents();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [token, fetchLatestOnlineStudents]);

  useEffect(() => {
    if (studentIdentityList.length === 0) return;
    void fetchPublicPresenceShardsFromCloud(studentIdentityList).then((res) => {
      if (Object.keys(res).length > 0) {
        setCloudOnlineStudents((prev) => mergeStudentPresenceMaps(res, prev));
      }
    });
    const unsubPresence = subscribePublicPresenceShardsFromCloud(
      studentIdentityList,
      (presenceByStudent) => {
        setCloudOnlineStudents(presenceByStudent);
      }
    );

    void fetchPublicVisitorStatsFromCloud(studentIdentityList).then((stats) => {
      setCloudVisitorStats((prev) => mergeVisitorStatsSummaries(stats, prev));
    });
    const unsubVisitors = subscribePublicVisitorStatsFromCloud(
      studentIdentityList,
      (stats) => {
        setCloudVisitorStats(stats);
      }
    );

    return () => {
      unsubPresence();
      unsubVisitors();
    };
  }, [studentIdentityList]);

  const mergedOnlineStudents = useMemo(
    () => mergeStudentPresenceMaps(serverOnlineStudents, cloudOnlineStudents),
    [serverOnlineStudents, cloudOnlineStudents]
  );

  const mergedVisitorStats = useMemo(
    () => mergeVisitorStatsSummaries(serverVisitorStats, cloudVisitorStats),
    [serverVisitorStats, cloudVisitorStats]
  );

  const presenceTick = Math.floor(liveNow.getTime() / 10_000);
  const onlineStudentStats = useMemo(() => {
    const nowMs = Date.now();
    const onlineIds = new Set<string>();
    students.forEach((stu) => {
      if (isStudentCurrentlyOnline(mergedOnlineStudents[stu.id], nowMs)) {
        onlineIds.add(stu.id);
      }
    });
    return {
      nowMs,
      onlineIds,
      onlineCount: onlineIds.size,
      offlineCount: Math.max(0, students.length - onlineIds.size),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, mergedOnlineStudents, presenceTick]);

  async function handleRefreshOnlineStudentsNow() {
    setRefreshingOnlineStatus(true);
    try {
      await Promise.all([
        fetchLatestOnlineStudents(),
        studentIdentityList.length > 0
          ? fetchPublicPresenceShardsFromCloud(studentIdentityList).then((res) => {
              if (Object.keys(res).length > 0) {
                setCloudOnlineStudents((prev) =>
                  mergeStudentPresenceMaps(res, prev)
                );
              }
            })
          : Promise.resolve(),
        studentIdentityList.length > 0
          ? fetchPublicVisitorStatsFromCloud(studentIdentityList).then(
              (stats) => {
                setCloudVisitorStats((prev) =>
                  mergeVisitorStatsSummaries(stats, prev)
                );
              }
            )
          : Promise.resolve(),
      ]);
    } finally {
      setRefreshingOnlineStatus(false);
    }
  }

  const semesterActiveMaterials = useMemo(
    () =>
      resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        semesterFilter
      ),
    [availableMaterials, semesterMaterials, semesterFilter]
  );

  const semesterActiveCodeSet = useMemo(
    () => new Set(semesterActiveMaterials.map((m) => m.code)),
    [semesterActiveMaterials]
  );

  const semesterActiveCanonicalSet = useMemo(
    () =>
      new Set(
        semesterActiveMaterials.map((m) => resolveMaterialCodeAlias(m.code))
      ),
    [semesterActiveMaterials]
  );

  const curriculumActiveMaterials = useMemo(
    () =>
      resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        curriculumMaterialSemester
      ),
    [availableMaterials, semesterMaterials, curriculumMaterialSemester]
  );

  const curriculumActiveCodeSet = useMemo(
    () => new Set(curriculumActiveMaterials.map((m) => m.code)),
    [curriculumActiveMaterials]
  );

  useEffect(() => {
    if (
      semesterActiveMaterials.length > 0 &&
      !semesterActiveMaterials.some((m) => m.code === gradeMaterial)
    ) {
      setGradeMaterial(semesterActiveMaterials[0].code);
    }
    if (
      semesterActiveMaterials.length > 0 &&
      gradeListMaterialFilter !== 'ALL' &&
      !semesterActiveMaterials.some((m) => m.code === gradeListMaterialFilter)
    ) {
      setGradeListMaterialFilter(semesterActiveMaterials[0].code);
    }
    if (
      exportMaterialFilter !== 'ALL' &&
      !semesterActiveMaterials.some((m) => m.code === exportMaterialFilter)
    ) {
      setExportMaterialFilter('ALL');
    }
    if (
      topMaterialFilter !== 'ALL' &&
      !semesterActiveMaterials.some((m) => m.code === topMaterialFilter)
    ) {
      setTopMaterialFilter('ALL');
    }
    if (
      recapMaterialFilter !== 'ALL' &&
      !semesterActiveMaterials.some((m) => m.code === recapMaterialFilter)
    ) {
      setRecapMaterialFilter('ALL');
    }
  }, [
    semesterActiveMaterials,
    gradeMaterial,
    gradeListMaterialFilter,
    exportMaterialFilter,
    topMaterialFilter,
    recapMaterialFilter,
  ]);

  useEffect(() => {
    if (
      availableSemesters.length > 0 &&
      !availableSemesters.includes(semesterFilter)
    ) {
      setSemesterFilter(settings.activeSemester || availableSemesters[0]);
    }
    if (
      availableSemesters.length > 0 &&
      !availableSemesters.includes(curriculumMaterialSemester)
    ) {
      setCurriculumMaterialSemester(
        settings.activeSemester || availableSemesters[0]
      );
    }
  }, [
    availableSemesters,
    semesterFilter,
    curriculumMaterialSemester,
    settings.activeSemester,
  ]);

  // Keep all dependent selections & previews synchronized after any student edit/add/import
  useEffect(() => {
    if (students.length === 0) return;
    if (!students.some((s) => s.id === gradeStudentId)) {
      setGradeStudentId(students[0].id);
    }
    if (!students.some((s) => s.id === linkStudentId)) {
      setLinkStudentId(students[0].id);
    }
    setPreviewStudent((prev) => {
      if (!prev) return null;
      return students.find((s) => s.id === prev.id) ?? null;
    });
    setDetailStudent((prev) => {
      if (!prev) return null;
      return students.find((s) => s.id === prev.id) ?? null;
    });
  }, [students, gradeStudentId, linkStudentId]);

  const previewFutData = useMemo(() => {
    if (!previewStudent) return null;
    const sGrades = grades.filter((g) => g.studentId === previewStudent.id);
    const sAtt = attendance.filter((a) => a.studentId === previewStudent.id);
    const previewActiveMaterials = resolveActiveMaterialsForSemester(
      availableMaterials,
      semesterMaterials,
      previewSemester
    );
    const futStats = computeFutStats(
      previewStudent,
      sGrades,
      sAtt,
      previewSemester,
      previewActiveMaterials,
      tkjRecords,
      tkjConfig
    );
    const previewCanonicalSet = new Set(
      previewActiveMaterials.map((m) => resolveMaterialCodeAlias(m.code))
    );
    const semGrades = sGrades.filter(
      (g) =>
        g.semester === previewSemester &&
        previewCanonicalSet.has(resolveMaterialCodeAlias(g.materialCode))
    );
    const talent = analyzeTalent(previewStudent, semGrades, sAtt, futStats);
    return { futStats, talent };
  }, [
    previewStudent,
    grades,
    attendance,
    previewSemester,
    availableMaterials,
    semesterMaterials,
    tkjRecords,
    tkjConfig,
  ]);

  const detailActiveMaterials = useMemo(
    () =>
      resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        detailSemester
      ),
    [availableMaterials, semesterMaterials, detailSemester]
  );

  const detailFutData = useMemo(() => {
    if (!detailStudent) return null;
    const sGrades = grades.filter((g) => g.studentId === detailStudent.id);
    const sAtt = attendance.filter((a) => a.studentId === detailStudent.id);
    const futStats = computeFutStats(
      detailStudent,
      sGrades,
      sAtt,
      detailSemester,
      detailActiveMaterials,
      tkjRecords,
      tkjConfig
    );
    const detailCanonicalSet = new Set(
      detailActiveMaterials.map((m) => resolveMaterialCodeAlias(m.code))
    );
    const semGrades = sGrades.filter(
      (g) =>
        g.semester === detailSemester &&
        detailCanonicalSet.has(resolveMaterialCodeAlias(g.materialCode))
    );
    const talent = analyzeTalent(detailStudent, semGrades, sAtt, futStats);
    return { futStats, talent };
  }, [
    detailStudent,
    grades,
    attendance,
    detailSemester,
    detailActiveMaterials,
    tkjRecords,
    tkjConfig,
  ]);

  const detailMaterialList = useMemo(() => {
    if (!detailStudent) return detailActiveMaterials;
    const base = [...detailActiveMaterials];
    const seen = new Set(base.map((m) => m.code.trim().toUpperCase()));
    const catalogCanonicalSet = new Set(
      availableMaterials.map((m) => resolveMaterialCodeAlias(m.code))
    );
    grades.forEach((g) => {
      if (g.studentId !== detailStudent.id || g.semester !== detailSemester) {
        return;
      }
      const upper = g.materialCode.trim().toUpperCase();
      const canonical = resolveMaterialCodeAlias(upper);
      if (catalogCanonicalSet.has(canonical)) {
        return;
      }
      if (!seen.has(upper)) {
        seen.add(upper);
        base.push({
          code: g.materialCode,
          name: g.materialName || g.materialCode,
        });
      }
    });
    return base;
  }, [
    detailStudent,
    detailSemester,
    detailActiveMaterials,
    availableMaterials,
    grades,
  ]);

  const unifiedPengetahuanByStudentSem = useMemo(() => {
    const grouped = new Map<string, GradeRecord[]>();
    grades.forEach((g) => {
      const key = `${g.studentId}::${g.semester}`;
      const list = grouped.get(key);
      if (list) list.push(g);
      else grouped.set(key, [g]);
    });
    const result = new Map<string, number | null>();
    grouped.forEach((list, key) => {
      result.set(key, resolveUnifiedPengetahuanScore(list));
    });
    return result;
  }, [grades]);

  useEffect(() => {
    const unifiedK =
      unifiedPengetahuanByStudentSem.get(`${gradeStudentId}::${semesterFilter}`) ??
      null;
    const match = grades.find(
      (g) =>
        g.studentId === gradeStudentId &&
        g.semester === semesterFilter &&
        g.materialCode === gradeMaterial
    );
    if (match) {
      const effectiveK = match.pengetahuanScore ?? unifiedK;
      setGradePraktik(
        match.praktikScore !== null ? String(match.praktikScore) : ''
      );
      setGradePengetahuan(effectiveK !== null ? String(effectiveK) : '');
      const isCustomNote =
        Boolean(match.teacherNote?.trim()) &&
        !isAutoGeneratedGradeDescription(match.teacherNote);
      setGradeNoteManual(isCustomNote);
      setGradeNote(
        isCustomNote
          ? match.teacherNote
          : buildAutoGradeDescription(
              match.praktikScore,
              effectiveK,
              match.materialName
            ) || match.teacherNote || ''
      );
      setGradeRemedialDetail(match.remedialDetail || '');
      setGradeBehavior(resolveBehaviorGrade(match.behaviorGrade));
      setGradeBehaviorNote(match.behaviorNote ?? '');
    } else {
      setGradePraktik('');
      setGradePengetahuan(unifiedK !== null ? String(unifiedK) : '');
      setGradeNote('');
      setGradeNoteManual(false);
      setGradeRemedialDetail('');
      setGradeBehavior('B');
      setGradeBehaviorNote('');
    }
  }, [
    gradeStudentId,
    semesterFilter,
    gradeMaterial,
    grades,
    unifiedPengetahuanByStudentSem,
  ]);

  const selectedGradeMaterialName = useMemo(
    () =>
      semesterActiveMaterials.find((m) => m.code === gradeMaterial)?.name ||
      availableMaterials.find((m) => m.code === gradeMaterial)?.name ||
      gradeMaterial,
    [semesterActiveMaterials, availableMaterials, gradeMaterial]
  );

  const livePraktikDesc = useMemo(
    () => getPraktikDescription(gradePraktik, selectedGradeMaterialName),
    [gradePraktik, selectedGradeMaterialName]
  );

  const livePengetahuanDesc = useMemo(
    () => getPengetahuanDescription(gradePengetahuan),
    [gradePengetahuan]
  );

  const liveAutoGradeDesc = useMemo(
    () =>
      buildAutoGradeDescription(
        gradePraktik,
        gradePengetahuan,
        selectedGradeMaterialName
      ),
    [gradePraktik, gradePengetahuan, selectedGradeMaterialName]
  );

  useEffect(() => {
    if (!gradeNoteManual) {
      setGradeNote(liveAutoGradeDesc);
    }
  }, [gradeNoteManual, liveAutoGradeDesc]);

  const gradeStudentBehaviorAvg = useMemo(() => {
    const studentSemGrades = grades.filter(
      (g) => g.studentId === gradeStudentId && g.semester === semesterFilter
    );
    return computeGradeBehaviorAverage(studentSemGrades);
  }, [grades, gradeStudentId, semesterFilter]);

  const liveGradeBehaviorDesc = useMemo(
    () => getAutoBehaviorDescription(gradeBehavior, selectedGradeMaterialName),
    [gradeBehavior, selectedGradeMaterialName]
  );

  useEffect(() => {
    return () => {
      if (qrScannerRef.current) {
        qrScannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const scopedStudents = useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== 'Semua Kelas' && s.className !== classFilter) {
        return false;
      }
      return true;
    });
  }, [students, classFilter]);

  const top5StudentsMapping = useMemo(() => {
    const mapped = scopedStudents
      .map((stu) => {
        const stuGrades = grades.filter(
          (g) =>
            g.studentId === stu.id &&
            g.semester === semesterFilter &&
            (topMaterialFilter === 'ALL'
              ? semesterActiveCodeSet.has(g.materialCode) ||
                semesterActiveCanonicalSet.has(
                  resolveMaterialCodeAlias(g.materialCode)
                )
              : g.materialCode === topMaterialFilter)
        );
        const pVals = stuGrades
          .map((g) => g.praktikScore)
          .filter((v): v is number => typeof v === 'number');
        const kVals = stuGrades
          .map((g) => g.pengetahuanScore)
          .filter((v): v is number => typeof v === 'number');
        if (topMaterialFilter === 'ALL') {
          if (pVals.length === 0 && kVals.length === 0) return null;
        } else if (pVals.length === 0 && !kVals.some((v) => v > 0)) {
          return null;
        }

        const avgPraktik = pVals.length
          ? Math.round(pVals.reduce((sum, v) => sum + v, 0) / pVals.length)
          : null;
        const avgPengetahuan = kVals.length
          ? Math.round(kVals.reduce((sum, v) => sum + v, 0) / kVals.length)
          : null;
        const avgCombined =
          avgPraktik !== null && avgPengetahuan !== null
            ? Math.round((avgPraktik + avgPengetahuan) / 2)
            : (avgPraktik ?? avgPengetahuan);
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
          student: stu,
          shortName:
            firstName.length > 10 ? `${firstName.slice(0, 9)}.` : firstName,
          avgPraktik,
          avgPengetahuan,
          avgCombined,
          Praktik: avgPraktik ?? 0,
          Pengetahuan: avgPengetahuan ?? 0,
          bestMaterialName:
            bestMatGrade && bestMatGrade.mAvg >= 0 ? bestMatGrade.name : '-',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return mapped
      .sort(
        (a, b) =>
          b.avgCombined - a.avgCombined ||
          (b.avgPraktik ?? 0) - (a.avgPraktik ?? 0) ||
          (b.avgPengetahuan ?? 0) - (a.avgPengetahuan ?? 0)
      )
      .slice(0, 5);
  }, [
    scopedStudents,
    grades,
    semesterFilter,
    topMaterialFilter,
    semesterActiveCodeSet,
    semesterActiveCanonicalSet,
  ]);

  const selectedRecapMaterial = useMemo(
    () =>
      recapMaterialFilter === 'ALL'
        ? null
        : semesterActiveMaterials.find((m) => m.code === recapMaterialFilter) ??
          null,
    [semesterActiveMaterials, recapMaterialFilter]
  );

  const effectiveRecapMaterialFilter = selectedRecapMaterial
    ? selectedRecapMaterial.code
    : 'ALL';

  const allStudentRecapRows = useMemo(() => {
    const gradeLookup = new Map<string, GradeRecord[]>();
    grades.forEach((g) => {
      if (g.semester !== semesterFilter) return;
      const list = gradeLookup.get(g.studentId);
      if (list) list.push(g);
      else gradeLookup.set(g.studentId, [g]);
    });

    const activeMaterialCodes = semesterActiveCodeSet;
    const activeCanonicalSet = semesterActiveCanonicalSet;
    const isSingleMaterial = effectiveRecapMaterialFilter !== 'ALL';

    return scopedStudents.map((stu) => {
      const stuGrades = (gradeLookup.get(stu.id) ?? []).filter(
        (g) =>
          activeMaterialCodes.has(g.materialCode) ||
          activeCanonicalSet.has(resolveMaterialCodeAlias(g.materialCode))
      );
      const perMaterialPraktik: Record<string, number | null> = {};
      semesterActiveMaterials.forEach((mat) => {
        perMaterialPraktik[mat.code] = null;
      });

      const praktikValues: number[] = [];
      let selectedMatGrade: GradeRecord | undefined;
      stuGrades.forEach((g) => {
        if (activeMaterialCodes.has(g.materialCode)) {
          perMaterialPraktik[g.materialCode] = g.praktikScore;
        } else {
          const matchedActive = semesterActiveMaterials.find(
            (m) =>
              resolveMaterialCodeAlias(m.code) ===
              resolveMaterialCodeAlias(g.materialCode)
          );
          if (matchedActive && perMaterialPraktik[matchedActive.code] === null) {
            perMaterialPraktik[matchedActive.code] = g.praktikScore;
          }
        }
        if (
          isSingleMaterial &&
          g.materialCode === effectiveRecapMaterialFilter
        ) {
          selectedMatGrade = g;
        }
        if (typeof g.praktikScore === 'number') {
          praktikValues.push(g.praktikScore);
        }
      });

      let pengetahuanScore = isSingleMaterial
        ? (selectedMatGrade?.pengetahuanScore ??
          unifiedPengetahuanByStudentSem.get(`${stu.id}::${semesterFilter}`) ??
          null)
        : (unifiedPengetahuanByStudentSem.get(`${stu.id}::${semesterFilter}`) ??
          null);

      if (pengetahuanScore === null) {
        const kVals = stuGrades
          .map((g) => g.pengetahuanScore)
          .filter((v): v is number => typeof v === 'number');
        if (kVals.length > 0) {
          pengetahuanScore = Math.round(
            kVals.reduce((sum, v) => sum + v, 0) / kVals.length
          );
        }
      }

      const avgKeterampilan = isSingleMaterial
        ? (selectedMatGrade?.praktikScore ?? null)
        : praktikValues.length
          ? Math.round(
              praktikValues.reduce((sum, v) => sum + v, 0) /
                praktikValues.length
            )
          : null;

      const avgCombined =
        pengetahuanScore !== null && avgKeterampilan !== null
          ? Math.round((pengetahuanScore + avgKeterampilan) / 2)
          : (pengetahuanScore ?? avgKeterampilan);

      const activeKkm = resolveEffectiveKkm({
        className: stu.className,
        semester: semesterFilter,
        semesterKkm,
        classKkm,
      });

      const selectedMatObj = isSingleMaterial
        ? availableMaterials.find(
            (m) => m.code === effectiveRecapMaterialFilter
          )
        : undefined;
      const effectiveThreshold = isSingleMaterial
        ? resolveMaterialKktp(selectedMatObj, activeKkm)
        : activeKkm;

      const focusScore =
        recapScoreFocus === 'KETERAMPILAN'
          ? avgKeterampilan
          : recapScoreFocus === 'PENGETAHUAN'
            ? pengetahuanScore
            : avgCombined;

      const status: 'TUNTAS' | 'BELUM_TUNTAS' | 'BELUM_DINILAI' =
        focusScore === null
          ? 'BELUM_DINILAI'
          : focusScore >= effectiveThreshold
            ? 'TUNTAS'
            : 'BELUM_TUNTAS';

      const statusLabel =
        status === 'TUNTAS'
          ? isSingleMaterial
            ? 'Tuntas KKTP'
            : 'Tuntas KKM'
          : status === 'BELUM_TUNTAS'
            ? 'Belum Tuntas'
            : 'Belum Dinilai';

      return {
        student: stu,
        nis: stu.nis,
        name: stu.name,
        className: stu.className,
        pengetahuanScore,
        avgKeterampilan,
        filledPraktikCount: isSingleMaterial
          ? avgKeterampilan !== null
            ? 1
            : 0
          : praktikValues.length,
        avgCombined,
        focusScore,
        activeKkm,
        status,
        statusLabel,
        perMaterialPraktik,
      };
    });
  }, [
    scopedStudents,
    grades,
    semesterFilter,
    semesterActiveMaterials,
    semesterActiveCodeSet,
    semesterActiveCanonicalSet,
    effectiveRecapMaterialFilter,
    unifiedPengetahuanByStudentSem,
    semesterKkm,
    classKkm,
    recapScoreFocus,
  ]);

  const recapSummaryStats = useMemo(() => {
    const pVals = allStudentRecapRows
      .map((r) => r.pengetahuanScore)
      .filter((v): v is number => v !== null);
    const kVals = allStudentRecapRows
      .map((r) => r.avgKeterampilan)
      .filter((v): v is number => v !== null);

    const avgPengetahuan = pVals.length
      ? String(Math.round(pVals.reduce((sum, v) => sum + v, 0) / pVals.length))
      : '-';
    const avgKeterampilan = kVals.length
      ? String(Math.round(kVals.reduce((sum, v) => sum + v, 0) / kVals.length))
      : '-';

    const tuntasCount = allStudentRecapRows.filter(
      (r) => r.status === 'TUNTAS'
    ).length;
    const belumTuntasCount = allStudentRecapRows.filter(
      (r) => r.status === 'BELUM_TUNTAS'
    ).length;
    const belumDinilaiCount = allStudentRecapRows.filter(
      (r) => r.status === 'BELUM_DINILAI'
    ).length;

    return {
      total: allStudentRecapRows.length,
      avgPengetahuan,
      avgKeterampilan,
      tuntasCount,
      belumTuntasCount,
      belumDinilaiCount,
    };
  }, [allStudentRecapRows]);

  const filteredStudentRecapRows = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    const filtered = allStudentRecapRows.filter((row) => {
      if (recapStatusFilter !== 'ALL' && row.status !== recapStatusFilter) {
        return false;
      }
      if (
        recapColFilters.className !== 'ALL' &&
        row.className !== recapColFilters.className
      ) {
        return false;
      }
      if (
        recapColFilters.status !== 'ALL' &&
        row.status !== recapColFilters.status
      ) {
        return false;
      }
      if (
        recapColFilters.student.trim() &&
        !matchesTextColumnFilter(
          `${row.name} ${row.nis}`,
          recapColFilters.student
        )
      ) {
        return false;
      }
      if (
        !matchesNumericColumnFilter(
          row.pengetahuanScore,
          recapColFilters.pengetahuan
        )
      ) {
        return false;
      }
      if (
        !matchesNumericColumnFilter(
          row.avgKeterampilan,
          recapColFilters.keterampilan
        )
      ) {
        return false;
      }
      if (!matchesNumericColumnFilter(row.avgCombined, recapColFilters.akhir)) {
        return false;
      }
      if (effectiveRecapMaterialFilter === 'ALL' && recapShowMaterials) {
        for (const [matCode, matQuery] of Object.entries(
          recapColFilters.materials
        )) {
          if (
            matQuery.trim() &&
            !matchesNumericColumnFilter(
              row.perMaterialPraktik[matCode] ?? null,
              matQuery
            )
          ) {
            return false;
          }
        }
      }
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.nis.toLowerCase().includes(q) ||
        row.className.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (recapSort === 'highest') {
        const av = a.focusScore ?? -1;
        const bv = b.focusScore ?? -1;
        if (bv !== av) return bv - av;
      } else if (recapSort === 'lowest') {
        const av = a.focusScore ?? Number.POSITIVE_INFINITY;
        const bv = b.focusScore ?? Number.POSITIVE_INFINITY;
        if (av !== bv) return av - bv;
      } else if (recapSort === 'keterampilan_desc') {
        const av = a.avgKeterampilan ?? -1;
        const bv = b.avgKeterampilan ?? -1;
        if (bv !== av) return bv - av;
      } else if (recapSort === 'keterampilan_asc') {
        const av = a.avgKeterampilan ?? Number.POSITIVE_INFINITY;
        const bv = b.avgKeterampilan ?? Number.POSITIVE_INFINITY;
        if (av !== bv) return av - bv;
      } else if (recapSort === 'pengetahuan_desc') {
        const av = a.pengetahuanScore ?? -1;
        const bv = b.pengetahuanScore ?? -1;
        if (bv !== av) return bv - av;
      } else if (recapSort === 'pengetahuan_asc') {
        const av = a.pengetahuanScore ?? Number.POSITIVE_INFINITY;
        const bv = b.pengetahuanScore ?? Number.POSITIVE_INFINITY;
        if (av !== bv) return av - bv;
      } else if (recapSort === 'remedial') {
        const rank = (s: typeof a.status) =>
          s === 'BELUM_TUNTAS' ? 0 : s === 'BELUM_DINILAI' ? 1 : 2;
        const rc = rank(a.status) - rank(b.status);
        if (rc !== 0) return rc;
        const av = a.focusScore ?? Number.POSITIVE_INFINITY;
        const bv = b.focusScore ?? Number.POSITIVE_INFINITY;
        if (av !== bv) return av - bv;
      }
      const clsCmp = a.className.localeCompare(b.className, 'id', {
        numeric: true,
      });
      if (clsCmp !== 0) return clsCmp;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [
    allStudentRecapRows,
    recapSearch,
    recapStatusFilter,
    recapSort,
    recapColFilters,
    effectiveRecapMaterialFilter,
    recapShowMaterials,
  ]);

  const classChartData = useMemo(() => {
    return activeClasses.map((cls) => {
      const clsStudents = students.filter((s) => s.className === cls);
      const clsPraktiks: number[] = [];
      const clsPengetahuans: number[] = [];
      clsStudents.forEach((stu) => {
        const stuGrades = grades.filter(
          (g) =>
            g.studentId === stu.id &&
            g.semester === semesterFilter &&
            (semesterActiveCodeSet.has(g.materialCode) ||
              semesterActiveCanonicalSet.has(
                resolveMaterialCodeAlias(g.materialCode)
              ))
        );
        const pVals = stuGrades
          .map((g) => g.praktikScore)
          .filter((v): v is number => typeof v === 'number');
        const kVals = stuGrades
          .map((g) => g.pengetahuanScore)
          .filter((v): v is number => typeof v === 'number');
        if (pVals.length > 0) {
          clsPraktiks.push(
            pVals.reduce((sum, v) => sum + v, 0) / pVals.length
          );
        }
        if (kVals.length > 0) {
          clsPengetahuans.push(
            kVals.reduce((sum, v) => sum + v, 0) / kVals.length
          );
        }
      });
      return {
        className: cls,
        Praktik: clsPraktiks.length
          ? Math.round(
              clsPraktiks.reduce((a, b) => a + b, 0) / clsPraktiks.length
            )
          : 0,
        Pengetahuan: clsPengetahuans.length
          ? Math.round(
              clsPengetahuans.reduce((a, b) => a + b, 0) /
                clsPengetahuans.length
            )
          : 0,
      };
    });
  }, [
    activeClasses,
    students,
    grades,
    semesterFilter,
    semesterActiveCodeSet,
    semesterActiveCanonicalSet,
  ]);

  const summaryStats = useMemo(() => {
    const composites: number[] = [];
    scopedStudents.forEach((stu) => {
      const stuGrades = grades.filter(
        (g) =>
          g.studentId === stu.id &&
          g.semester === semesterFilter &&
          (semesterActiveCodeSet.has(g.materialCode) ||
            semesterActiveCanonicalSet.has(
              resolveMaterialCodeAlias(g.materialCode)
            ))
      );
      const pVals = stuGrades
        .map((g) => g.praktikScore)
        .filter((v): v is number => typeof v === 'number');
      const kVals = stuGrades
        .map((g) => g.pengetahuanScore)
        .filter((v): v is number => typeof v === 'number');
      if (pVals.length > 0 && kVals.length > 0) {
        const avgP = pVals.reduce((sum, v) => sum + v, 0) / pVals.length;
        const avgK = kVals.reduce((sum, v) => sum + v, 0) / kVals.length;
        composites.push((avgP + avgK) / 2);
      } else if (pVals.length > 0) {
        composites.push(pVals.reduce((sum, v) => sum + v, 0) / pVals.length);
      } else if (kVals.length > 0) {
        composites.push(kVals.reduce((sum, v) => sum + v, 0) / kVals.length);
      }
    });
    const highest = composites.length
      ? Math.round(Math.max(...composites))
      : 0;
    const lowest = composites.length
      ? Math.round(Math.min(...composites))
      : 0;
    const avg = composites.length
      ? String(Math.round(composites.reduce((a, b) => a + b, 0) / composites.length))
      : '0';
    const todayCount = attendance.filter(
      (a) => a.date === attendanceDate && a.status === 'Hadir'
    ).length;
    return { highest, lowest, avg, todayCount };
  }, [
    scopedStudents,
    grades,
    semesterFilter,
    attendance,
    attendanceDate,
    semesterActiveCodeSet,
    semesterActiveCanonicalSet,
  ]);

  async function handleSaveGrade(e: FormEvent) {
    e.preventDefault();
    setSavingGrade(true);
    setFeedbackBanner(null);
    try {
      const reqPayload = {
        studentId: gradeStudentId,
        semester: semesterFilter,
        materialCode: gradeMaterial,
        praktikScore: gradePraktik.trim() === '' ? null : Number(gradePraktik),
        pengetahuanScore:
          gradePengetahuan.trim() === '' ? null : Number(gradePengetahuan),
        teacherNote: gradeNote,
        remedialDetail: gradeRemedialDetail,
        behaviorGrade: resolveBehaviorGrade(gradeBehavior),
        behaviorNote: gradeBehaviorNote.trim().slice(0, 400),
        notifyParentWhatsapp: true,
      };
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        grade?: GradeRecord;
        savedGrades?: GradeRecord[];
        notification?: NotificationRecord;
      }>(
        '/api/admin/grades',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqPayload),
        },
        isCloudAdminToken(token)
      );

      let updatedGrades: GradeRecord[] = [];
      let createdNotification: NotificationRecord | undefined;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan nilai atau keterangan.',
          });
          return;
        }
        updatedGrades =
          apiRes.data.savedGrades && apiRes.data.savedGrades.length > 0
            ? apiRes.data.savedGrades
            : apiRes.data.grade
              ? [apiRes.data.grade]
              : [];
        createdNotification = apiRes.data.notification;
      } else {
        const localRes = applySingleGradeCloudLocal(payload, reqPayload);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        updatedGrades = localRes.savedGrades;
        createdNotification = localRes.notification;
      }

      let cloudNote = '';
      if (updatedGrades.length > 0 && onApplyGradeMutations) {
        const syncRes = await onApplyGradeMutations({
          savedGrades: updatedGrades,
          createdNotifications: createdNotification ? [createdNotification] : [],
        });
        cloudNote = syncRes.cloudSynced
          ? ' & tersinkron ke Cloud Firestore untuk semua perangkat.'
          : ' (tersimpan sementara; hubungkan Google Cloud di header agar tampil di perangkat lain).';
      } else {
        await onRefresh();
      }

      setFeedbackBanner({
        type: 'success',
        text: `Nilai & Nilai Prilaku (${resolveBehaviorGrade(gradeBehavior)}) langsung tersimpan ke data nilai (tidak mengubah Log Kehadiran)${cloudNote}`,
        waUrl: createdNotification?.whatsappUrl,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error && err.message !== 'Failed to fetch'
            ? err.message
            : 'Gagal menyimpan nilai. Silakan coba lagi.',
      });
    } finally {
      setSavingGrade(false);
    }
  }

  async function handleSaveBatchItems(
    items: Array<{
      studentId: string;
      semester: string;
      materialCode: string;
      praktikScore: number | null;
      pengetahuanScore: number | null;
    }>,
    keysToClear: string[]
  ) {
    if (items.length === 0) return;
    setSavingBatchGrades(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        savedGrades?: GradeRecord[];
        createdNotifications?: NotificationRecord[];
        updatedCount?: number;
      }>(
        '/api/admin/grades/batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ items }),
        },
        isCloudAdminToken(token)
      );

      let savedGrades: GradeRecord[] = [];
      let createdNotifications: NotificationRecord[] = [];
      let updatedCount = items.length;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan perubahan nilai.',
          });
          return;
        }
        savedGrades = apiRes.data.savedGrades ?? [];
        createdNotifications = apiRes.data.createdNotifications ?? [];
        updatedCount = apiRes.data.updatedCount ?? items.length;
      } else {
        const localRes = applyBatchGradesCloudLocal(payload, items);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        savedGrades = localRes.savedGrades;
        createdNotifications = localRes.createdNotifications;
        updatedCount = localRes.updatedCount;
      }

      setInlineEdits((prev) => {
        const next = { ...prev };
        keysToClear.forEach((k) => delete next[k]);
        return next;
      });

      let cloudNote = ' & disinkronkan';
      if (savedGrades.length > 0 && onApplyGradeMutations) {
        const syncRes = await onApplyGradeMutations({
          savedGrades,
          createdNotifications,
        });
        cloudNote = syncRes.cloudSynced
          ? ' & tersinkron ke Cloud Firestore untuk semua perangkat'
          : ' (hubungkan Cloud Google di header agar muncul di perangkat lain)';
      } else {
        await onRefresh();
      }

      setFeedbackBanner({
        type: 'success',
        text: `${updatedCount} nilai siswa berhasil disimpan${cloudNote}.`,
        waUrl: createdNotifications[0]?.whatsappUrl,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan nilai massal ke server & Cloud Firestore.',
      });
    } finally {
      setSavingBatchGrades(false);
    }
  }

  async function handleApplyScannedGrades(params: {
    targetClass: string;
    targetSemester: string;
    targetMaterialCode: string;
    items: GradeSheetScannerApplyItem[];
  }) {
    const { targetClass, targetSemester, targetMaterialCode, items } = params;
    const validItems = items
      .filter((item) => studentLookup.has(item.studentId))
      .map((item) => ({
        studentId: item.studentId,
        semester: targetSemester,
        materialCode: targetMaterialCode,
        praktikScore: item.praktikScore,
        pengetahuanScore: item.pengetahuanScore,
        teacherNote: item.note || undefined,
        remedialDetail:
          item.remedialScore !== null
            ? `Nilai Remedial: ${item.remedialScore}`
            : undefined,
      }));

    if (validItems.length === 0) {
      throw new Error(
        'Tidak ada nilai siswa valid dari hasil scan untuk disimpan.'
      );
    }

    setSavingBatchGrades(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        savedGrades?: GradeRecord[];
        createdNotifications?: NotificationRecord[];
        updatedCount?: number;
      }>(
        '/api/admin/grades/batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ items: validItems }),
        },
        isCloudAdminToken(token)
      );

      let savedGrades: GradeRecord[] = [];
      let createdNotifications: NotificationRecord[] = [];
      let updatedCount = validItems.length;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          throw new Error(
            apiRes.data.error || 'Gagal menyimpan hasil scan nilai ke server.'
          );
        }
        savedGrades = apiRes.data.savedGrades ?? [];
        createdNotifications = apiRes.data.createdNotifications ?? [];
        updatedCount = apiRes.data.updatedCount ?? validItems.length;
      } else {
        const localRes = applyBatchGradesCloudLocal(payload, validItems);
        if (!localRes.ok) {
          throw new Error(localRes.error);
        }
        savedGrades = localRes.savedGrades;
        createdNotifications = localRes.createdNotifications;
        updatedCount = localRes.updatedCount;
      }

      if (targetClass && targetClass !== classFilter) {
        setClassFilter(targetClass);
      }
      if (targetSemester && targetSemester !== semesterFilter) {
        setSemesterFilter(targetSemester);
      }
      if (
        targetMaterialCode &&
        targetMaterialCode !== gradeListMaterialFilter
      ) {
        setGradeListMaterialFilter(targetMaterialCode);
      }

      let cloudNote = ' & disinkronkan';
      if (savedGrades.length > 0 && onApplyGradeMutations) {
        const syncRes = await onApplyGradeMutations({
          savedGrades,
          createdNotifications,
        });
        cloudNote = syncRes.cloudSynced
          ? ' & tersinkron ke Cloud Firestore untuk semua perangkat'
          : ' (hubungkan Cloud Google di header agar muncul di perangkat lain)';
      } else {
        await onRefresh();
      }

      const matLabel =
        semesterActiveMaterials.find((m) => m.code === targetMaterialCode)
          ?.name || targetMaterialCode;

      setFeedbackBanner({
        type: 'success',
        text: `${updatedCount} hasil scan lembar nilai (${matLabel} · ${targetSemester}) berhasil direkap${cloudNote}.`,
        waUrl: createdNotifications[0]?.whatsappUrl,
      });
    } finally {
      setSavingBatchGrades(false);
    }
  }

  async function handleSaveInlineMaterialDetail(e: FormEvent) {
    e.preventDefault();
    if (!detailStudent || !inlineMatEditor) return;
    setSavingInlineDetail(true);
    setInlineEditorError(null);
    setFeedbackBanner(null);
    try {
      const reqPayload = {
        studentId: detailStudent.id,
        semester: detailSemester,
        materialCode: inlineMatEditor.materialCode,
        praktikScore:
          inlineMatEditor.praktikScore.trim() === ''
            ? null
            : Number(inlineMatEditor.praktikScore),
        pengetahuanScore:
          inlineMatEditor.pengetahuanScore.trim() === ''
            ? null
            : Number(inlineMatEditor.pengetahuanScore),
        teacherNote: inlineMatEditor.teacherNote,
        remedialDetail: inlineMatEditor.remedialDetail,
        notifyParentWhatsapp: true,
      };
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        grade?: GradeRecord;
        savedGrades?: GradeRecord[];
        notification?: NotificationRecord;
      }>(
        '/api/admin/grades',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqPayload),
        },
        isCloudAdminToken(token)
      );

      let updatedGrades: GradeRecord[] = [];
      let createdNotification: NotificationRecord | undefined;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          const msg = apiRes.data.error || 'Gagal menyimpan detail materi siswa.';
          setInlineEditorError(msg);
          setFeedbackBanner({ type: 'error', text: msg });
          return;
        }
        updatedGrades =
          apiRes.data.savedGrades && apiRes.data.savedGrades.length > 0
            ? apiRes.data.savedGrades
            : apiRes.data.grade
              ? [apiRes.data.grade]
              : [];
        createdNotification = apiRes.data.notification;
      } else {
        const localRes = applySingleGradeCloudLocal(payload, reqPayload);
        if (!localRes.ok) {
          setInlineEditorError(localRes.error);
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        updatedGrades = localRes.savedGrades;
        createdNotification = localRes.notification;
      }

      const savedMaterialName = inlineMatEditor.materialName;
      setInlineMatEditor(null);

      let cloudSuffix = '.';
      if (updatedGrades.length > 0 && onApplyGradeMutations) {
        const syncRes = await onApplyGradeMutations({
          savedGrades: updatedGrades,
          createdNotifications: createdNotification ? [createdNotification] : [],
        });
        cloudSuffix = syncRes.cloudSynced
          ? ' & tersinkron ke Cloud Firestore.'
          : ' (hubungkan Cloud Google di header agar tampil di perangkat lain).';
      } else {
        await onRefresh();
      }
      setFeedbackBanner({
        type: 'success',
        text: `Detail materi "${savedMaterialName}" untuk ${detailStudent.name} berhasil diperbarui${cloudSuffix}`,
        waUrl: createdNotification?.whatsappUrl,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message !== 'Failed to fetch'
          ? err.message
          : 'Gagal menyimpan detail materi. Silakan coba klik simpan kembali.';
      setInlineEditorError(msg);
      setFeedbackBanner({
        type: 'error',
        text: msg,
      });
    } finally {
      setSavingInlineDetail(false);
    }
  }

  async function handleDeleteGrade(id: string) {
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/grades/${id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );
      if (apiRes.reachable && !apiRes.ok) {
        setFeedbackBanner({
          type: 'error',
          text: apiRes.data.error || 'Gagal menghapus data nilai.',
        });
        return;
      }
      if (onApplyGradeMutations) {
        await onApplyGradeMutations({
          savedGrades: [],
          removedGradeIds: [id],
        });
      } else {
        await onRefresh();
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus data nilai.',
      });
    }
  }

  async function handleImportSpreadsheet(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackBanner(null);
    try {
      const parsedRows = await parseSpreadsheetFile(file, semesterFilter);
      const validRows = parsedRows.filter(
        (r) => r.nis.trim().length > 0 || r.name.trim().length > 0
      );
      if (validRows.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'Tidak ditemukan baris siswa yang valid (wajib memiliki kolom NISN atau Nama Siswa).',
        });
        return;
      }
      setPendingImport({
        target: 'grades',
        fileName: file.name,
        mode: gradeImportMode,
        setAsDefault: setImportAsDefault,
        rows: validRows,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Format file tidak terbaca. Gunakan template Excel (.xlsx) atau CSV.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleImportLmsSpreadsheet(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackBanner(null);
    try {
      const parsedRows = await parseLmsSpreadsheetFile(file);
      const validRows = parsedRows.filter(
        (r) => r.nis.trim().length > 0 || r.name.trim().length > 0
      );
      if (validRows.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'Tidak ditemukan baris nilai LMS yang valid (wajib memiliki kolom NISN/Nama Siswa dan Modul LMS).',
        });
        return;
      }
      setPendingImport({
        target: 'lms_progress',
        fileName: file.name,
        mode: 'merge',
        rows: validRows,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Format file nilai LMS tidak terbaca. Gunakan file hasil Export Excel LMS atau Template Excel (.xlsx/.csv).',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function executePendingImport() {
    if (!pendingImport) return;
    setExecutingImport(true);
    setFeedbackBanner(null);
    try {
      if (pendingImport.target === 'grades') {
        const rowsToSend =
          pendingImport.mode === 'merge'
            ? pendingImport.rows.filter(
                (r) =>
                  r.praktikScore !== null ||
                  r.pengetahuanScore !== null ||
                  r.teacherNote.trim().length > 0
              )
            : pendingImport.rows;

        if (rowsToSend.length === 0) {
          setFeedbackBanner({
            type: 'error',
            text: 'Tidak ada baris berisi nilai atau catatan pada file ini. Isi minimal satu nilai Praktik atau Pengetahuan terlebih dahulu.',
          });
          setPendingImport(null);
          return;
        }

        const apiRes = await tryJsonApiFetchWithRetry<{
          mode?: ImportMode;
          createdCount?: number;
          editedCount?: number;
          updatedCount?: number;
          removedCount?: number;
          createdStudents?: number;
          savedGrades?: GradeRecord[];
          createdStudentsList?: AdminStudentSummary[];
          createdNotifications?: NotificationRecord[];
          availableSemesters?: string[];
          savedAsDefault?: boolean;
          defaultSnapshotInfo?: DefaultSnapshotInfo;
          error?: string;
        }>(
          '/api/admin/grades/import',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              rows: rowsToSend,
              mode: pendingImport.mode,
              setAsDefault: pendingImport.setAsDefault,
            }),
          },
          isCloudAdminToken(token)
        );

        let importResult: {
          mode?: ImportMode;
          createdCount?: number;
          editedCount?: number;
          updatedCount?: number;
          removedCount?: number;
          createdStudents?: number;
          savedGrades?: GradeRecord[];
          createdStudentsList?: AdminStudentSummary[];
          createdNotifications?: NotificationRecord[];
          availableSemesters?: string[];
          savedAsDefault?: boolean;
          defaultSnapshotInfo?: DefaultSnapshotInfo;
        };

        if (apiRes.reachable) {
          if (!apiRes.ok) {
            setFeedbackBanner({
              type: 'error',
              text: apiRes.data.error || 'Gagal mengimpor file nilai.',
            });
            return;
          }
          importResult = apiRes.data;
        } else {
          const localRes = applyImportGradesCloudLocal(
            payload,
            rowsToSend,
            pendingImport.mode
          );
          if (!localRes.ok) {
            setFeedbackBanner({ type: 'error', text: localRes.error });
            return;
          }
          importResult = localRes;
        }

        setPendingImport(null);
        let cloudSynced = false;
        if (importResult.savedGrades && onApplyGradeMutations) {
          const syncRes = await onApplyGradeMutations({
            savedGrades: importResult.savedGrades,
            createdStudents: importResult.createdStudentsList ?? [],
            createdNotifications: importResult.createdNotifications ?? [],
            availableSemesters: importResult.availableSemesters,
            replaceAllGrades: importResult.mode === 'replace',
            defaultSnapshotInfo: importResult.defaultSnapshotInfo,
          });
          cloudSynced = syncRes.cloudSynced;
        } else {
          await onRefresh();
        }
        const defaultSuffix = importResult.savedAsDefault
          ? ' Data nilai ini juga otomatis ditetapkan sebagai Default Portal.'
          : '';
        const cloudSuffix = cloudSynced
          ? ' Seluruh nilai telah tersinkron ke Cloud Firestore untuk semua perangkat.'
          : ' Klik "Hubungkan Cloud Google" di header agar nilai tampil di perangkat lain.';
        const summaryMsg =
          importResult.mode === 'replace'
            ? `Replace seluruh nilai berhasil: ${importResult.removedCount ?? 0} entri nilai lama diganti dengan ${importResult.updatedCount ?? 0} data nilai baru (${importResult.createdStudents ?? 0} siswa baru ditambahkan).${defaultSuffix}${cloudSuffix}`
            : `Import nilai berhasil: ${importResult.createdCount ?? 0} nilai baru ditambahkan, ${importResult.editedCount ?? 0} nilai diperbarui (${importResult.createdStudents ?? 0} siswa baru).${defaultSuffix}${cloudSuffix}`;
        setFeedbackBanner({
          type: 'success',
          text: summaryMsg,
        });
        return;
      } else if (pendingImport.target === 'exam') {
        const apiRes = await tryJsonApiFetchWithRetry<{
          mode?: ImportMode;
          createdCount?: number;
          updatedCount?: number;
          removedCount?: number;
          totalCount?: number;
          error?: string;
        }>(
          '/api/admin/exam/questions/import',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              rows: pendingImport.rows,
              mode: pendingImport.mode,
            }),
          },
          isCloudAdminToken(token)
        );

        if (apiRes.reachable) {
          if (!apiRes.ok) {
            setFeedbackBanner({
              type: 'error',
              text: apiRes.data.error || 'Gagal mengimpor file bank soal ujian.',
            });
            return;
          }
          const summaryMsg =
            apiRes.data.mode === 'replace'
              ? `Replace bank soal selesai: ${apiRes.data.removedCount ?? 0} soal lama diganti dengan ${apiRes.data.createdCount ?? 0} soal baru (Total bank: ${apiRes.data.totalCount ?? 0} soal).`
              : `Import bank soal selesai: ${apiRes.data.createdCount ?? 0} soal baru ditambahkan, ${apiRes.data.updatedCount ?? 0} soal diperbarui (Total bank: ${apiRes.data.totalCount ?? 0} soal).`;
          setPendingImport(null);
          await onRefresh('exam');
          setFeedbackBanner({ type: 'success', text: summaryMsg });
          return;
        }

        const localRes = applyImportExamQuestionsCloudLocal(
          payload,
          pendingImport.rows,
          pendingImport.mode
        );
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        setPendingImport(null);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        } else {
          await onRefresh('exam');
        }
        const summaryMsg =
          localRes.mode === 'replace'
            ? `Replace bank soal ke Cloud selesai: ${localRes.removedCount} soal lama diganti dengan ${localRes.createdCount} soal baru (Total bank: ${localRes.questions.length} soal).`
            : `Import bank soal ke Cloud selesai: ${localRes.createdCount} soal baru ditambahkan, ${localRes.updatedCount} soal diperbarui (Total bank: ${localRes.questions.length} soal).`;
        setFeedbackBanner({ type: 'success', text: summaryMsg });
        return;
      } else if (pendingImport.target === 'lms_progress') {
        const apiRes = await tryJsonApiFetchWithRetry<{
          ok?: boolean;
          mode?: ImportMode;
          updatedEntriesCount?: number;
          updatedStudentsCount?: number;
          skippedCount?: number;
          unmatchedCount?: number;
          affectedStudentIds?: string[];
          studentLmsProgress?: Record<string, Record<string, LmsModuleProgress>>;
          error?: string;
        }>(
          '/api/admin/lms/progress/import',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              rows: pendingImport.rows,
              mode: pendingImport.mode,
            }),
          },
          isCloudAdminToken(token)
        );

        let nextPayloadToCommit: AdminDashboardPayload;
        let updatedEntriesCount = 0;
        let updatedStudentsCount = 0;
        let unmatchedCount = 0;
        let affectedStudentIds: string[] = [];

        if (apiRes.reachable) {
          if (!apiRes.ok) {
            setFeedbackBanner({
              type: 'error',
              text: apiRes.data.error || 'Gagal mengimpor file nilai LMS.',
            });
            return;
          }
          const serverMap = apiRes.data.studentLmsProgress ?? {};
          const targetModList = normalizeLmsModuleList(lmsModules);
          nextPayloadToCommit = {
            ...payload,
            studentLmsProgress: serverMap,
            students: payload.students.map((stu) => {
              const sum = computeStudentLmsSummary(
                targetModList,
                serverMap[stu.id]
              );
              return {
                ...stu,
                lmsPoints: sum.totalPoints,
                lmsCompletedLk1: sum.completedLk1Count,
                lmsCompletedLk2: sum.completedLk2Count,
              };
            }),
          };
          updatedEntriesCount = apiRes.data.updatedEntriesCount ?? 0;
          updatedStudentsCount = apiRes.data.updatedStudentsCount ?? 0;
          unmatchedCount = apiRes.data.unmatchedCount ?? 0;
          affectedStudentIds = apiRes.data.affectedStudentIds ?? [];
        } else {
          const localRes = applyImportLmsProgressCloudLocal(
            payload,
            pendingImport.rows,
            pendingImport.mode
          );
          if (!localRes.ok) {
            setFeedbackBanner({ type: 'error', text: localRes.error });
            return;
          }
          nextPayloadToCommit = localRes.nextPayload;
          updatedEntriesCount = localRes.updatedEntriesCount;
          updatedStudentsCount = localRes.updatedStudentsCount;
          unmatchedCount = localRes.unmatchedCount;
          affectedStudentIds = localRes.affectedStudentIds;
        }

        setPendingImport(null);
        let cloudSynced = false;
        if (onCommitCloudPayload) {
          const cloudRes = await onCommitCloudPayload(
            nextPayloadToCommit,
            'lms_progress_overwrite',
            affectedStudentIds
          );
          cloudSynced = cloudRes.cloudSynced;
        } else {
          await onRefresh('lms');
        }
        setLmsRecapLastSyncedAt(new Date());

        const unmatchedSuffix =
          unmatchedCount > 0
            ? ` (${unmatchedCount} baris dilewati karena siswa/modul tidak cocok)`
            : '';
        const cloudSuffix = cloudSynced
          ? ' Tersinkron ke Cloud Firestore untuk seluruh akun siswa.'
          : ' Klik "Hubungkan Cloud Google" agar nilai LMS tersinkron ke perangkat lain.';

        setFeedbackBanner({
          type: 'success',
          text:
            pendingImport.mode === 'replace'
              ? `Replace nilai LMS selesai: ${updatedEntriesCount} entri modul untuk ${updatedStudentsCount} siswa diterapkan.${unmatchedSuffix}${cloudSuffix}`
              : `Import nilai LMS selesai: ${updatedEntriesCount} entri modul untuk ${updatedStudentsCount} siswa diperbarui.${unmatchedSuffix}${cloudSuffix}`,
        });
        return;
      } else {
        const apiRes = await tryJsonApiFetchWithRetry<{
          mode?: ImportMode;
          createdCount?: number;
          updatedCount?: number;
          removedCount?: number;
          error?: string;
        }>(
          '/api/admin/students/import',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              rows: pendingImport.rows,
              mode: pendingImport.mode,
            }),
          },
          isCloudAdminToken(token)
        );

        if (apiRes.reachable) {
          if (!apiRes.ok) {
            setFeedbackBanner({
              type: 'error',
              text: apiRes.data.error || 'Gagal mengimpor data siswa.',
            });
            return;
          }
          const summaryMsg =
            apiRes.data.mode === 'replace'
              ? `Replace seluruh data siswa selesai: ${apiRes.data.createdCount ?? 0} siswa baru, ${apiRes.data.updatedCount ?? 0} siswa diperbarui, ${apiRes.data.removedCount ?? 0} siswa lama dihapus.`
              : `Import siswa (Tambah & Perbarui) selesai: ${apiRes.data.createdCount ?? 0} siswa baru ditambahkan, ${apiRes.data.updatedCount ?? 0} siswa yang diedit diperbarui.`;
          setFeedbackBanner({ type: 'success', text: summaryMsg });
          setPendingImport(null);
          await onRefresh();
          return;
        }

        const localRes = applyImportStudentsCloudLocal(
          payload,
          pendingImport.rows,
          pendingImport.mode
        );
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        setPendingImport(null);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(
            localRes.nextPayload,
            localRes.mode === 'replace' ? 'full' : 'students'
          );
        } else {
          await onRefresh('students');
        }
        const summaryMsg =
          localRes.mode === 'replace'
            ? `Replace seluruh data siswa di Cloud selesai: ${localRes.createdCount} siswa baru, ${localRes.updatedCount} siswa diperbarui, ${localRes.removedCount} siswa lama dihapus.`
            : `Import siswa ke Cloud selesai: ${localRes.createdCount} siswa baru ditambahkan, ${localRes.updatedCount} siswa diperbarui.`;
        setFeedbackBanner({ type: 'success', text: summaryMsg });
        return;
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Terjadi kesalahan saat memproses import data ke server & cloud.',
      });
    } finally {
      setExecutingImport(false);
    }
  }

  async function submitAttendanceScan(
    code: string,
    method: AttendanceMethod,
    statusOverride?: AttendanceStatus,
    payloadOverride?: AdminDashboardPayload
  ): Promise<{
    ok: boolean;
    alreadyAttended?: boolean;
    status?: AttendanceStatus;
    message?: string;
  }> {
    const normalizedCode = code.trim();
    if (!normalizedCode) {
      return { ok: false, message: 'Kode presensi kosong.' };
    }
    unlockAttendanceAudio();
    setUnregisteredUid('');
    const basePayload = payloadOverride ?? latestPayloadRef.current;
    const currentPayload: AdminDashboardPayload = payloadOverride
      ? payloadOverride
      : {
          ...basePayload,
          attendance,
        };

    const extractedNis = normalizedCode.startsWith('SMPN2PJOK:')
      ? normalizedCode.replace('SMPN2PJOK:', '').trim()
      : normalizedCode;
    const normalizeUid = (val: string) =>
      val.replace(/[:\-\s]/g, '').toLowerCase();
    const targetUid = normalizeUid(normalizedCode);

    const matchedStudent = currentPayload.students.find(
      (s) =>
        s.nis === extractedNis ||
        (s.qrCodeValue &&
          s.qrCodeValue.trim().toLowerCase() ===
            normalizedCode.toLowerCase()) ||
        normalizeUid(s.rfidUid) === targetUid ||
        s.id === normalizedCode
    );

    if (matchedStudent) {
      const sessionKey = `${attendanceDate}::${matchedStudent.id}`;
      const baseAttendance = payloadOverride
        ? payloadOverride.attendance
        : attendance;
      const existingOnDate = baseAttendance.find(
        (a) => a.studentId === matchedStudent.id && a.date === attendanceDate
      );
      const sessionRecorded = recentAttendanceSessionRef.current.get(sessionKey);
      const existingInfo = existingOnDate
        ? { status: existingOnDate.status, time: existingOnDate.time }
        : sessionRecorded;

      if (existingInfo) {
        setFeedbackBanner({
          type: 'warning',
          text: `${matchedStudent.name} (${matchedStudent.className}) sudah absen pada tanggal ${attendanceDate} (${existingInfo.status} pukul ${existingInfo.time}). Scan/tap ulang dibatalkan.`,
        });
        announceAttendanceAlreadyAttended(
          matchedStudent.name,
          voiceNotifEnabledRef.current
        );
        setRfidInput('');
        return {
          ok: false,
          alreadyAttended: true,
          message: `${matchedStudent.name} (${matchedStudent.className}) sudah absen pada ${attendanceDate}.`,
        };
      }
    }

    const inFlightKey = `${attendanceDate}::${matchedStudent?.id ?? targetUid}`;
    if (scanInFlightKeyRef.current.has(inFlightKey)) {
      return { ok: false, message: 'Sedang memproses presensi...' };
    }
    scanInFlightKeyRef.current.add(inFlightKey);
    setFeedbackBanner(null);

    try {
      const timeStr = getLocalTimeStr();
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        unregisteredCode?: string;
        alreadyAttended?: boolean;
        student?: { id?: string; name: string; className: string };
        record?: AttendanceRecord;
        existingRecord?: { status: string; time: string };
        whatsappUrl?: string;
      }>(
        '/api/admin/attendance/scan',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            code: normalizedCode,
            method,
            status: statusOverride || attendanceStatus,
            date: attendanceDate,
            time: timeStr,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          if (apiRes.data.alreadyAttended) {
            const stuName =
              apiRes.data.student?.name ?? matchedStudent?.name ?? 'Peserta';
            const stuClass =
              apiRes.data.student?.className ?? matchedStudent?.className ?? '';
            const stuId = apiRes.data.student?.id ?? matchedStudent?.id;
            if (stuId && apiRes.data.existingRecord) {
              recentAttendanceSessionRef.current.set(
                `${attendanceDate}::${stuId}`,
                {
                  status: apiRes.data.existingRecord.status,
                  time: apiRes.data.existingRecord.time,
                }
              );
            }
            setFeedbackBanner({
              type: 'warning',
              text:
                apiRes.data.error ||
                `${stuName}${stuClass ? ` (${stuClass})` : ''} sudah absen pada tanggal ${attendanceDate}. Scan/tap ulang dibatalkan.`,
            });
            announceAttendanceAlreadyAttended(
              stuName,
              voiceNotifEnabledRef.current
            );
            setRfidInput('');
            return {
              ok: false,
              alreadyAttended: true,
              message:
                apiRes.data.error ||
                `${stuName}${stuClass ? ` (${stuClass})` : ''} sudah absen pada ${attendanceDate}.`,
            };
          }
          if (apiRes.data.unregisteredCode) {
            setUnregisteredUid(apiRes.data.unregisteredCode);
          }
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal mencatat presensi.',
          });
          announceAttendanceError(
            apiRes.data.unregisteredCode
              ? 'Kartu belum terdaftar'
              : 'Presensi gagal dicatat',
            voiceNotifEnabledRef.current
          );
          return {
            ok: false,
            message: apiRes.data.error || 'Gagal mencatat presensi.',
          };
        }
        const recordedStuId = apiRes.data.student?.id ?? matchedStudent?.id;
        const recordedStatus =
          apiRes.data.record?.status ?? (statusOverride || attendanceStatus);
        if (recordedStuId) {
          recentAttendanceSessionRef.current.set(
            `${attendanceDate}::${recordedStuId}`,
            {
              status: recordedStatus,
              time: apiRes.data.record?.time ?? timeStr,
            }
          );
        }
        if (apiRes.data.record && apiRes.data.record.studentId) {
          const newRec = apiRes.data.record;
          setPendingScannedAttendance((prev) => {
            const exists = prev.some(
              (p) =>
                p.id === newRec.id ||
                (p.studentId === newRec.studentId && p.date === newRec.date)
            );
            return exists ? prev : [newRec, ...prev];
          });
        }
        setFeedbackBanner({
          type: 'success',
          text: `Presensi tercatat: ${apiRes.data.student?.name} (${apiRes.data.student?.className}) — Status ${apiRes.data.record?.status}.`,
          waUrl: apiRes.data.whatsappUrl,
        });
        announceAttendanceStudent({
          name: apiRes.data.student?.name ?? 'Peserta',
          status: recordedStatus,
          enabled: voiceNotifEnabledRef.current,
        });
        setRfidInput('');
        triggerAttendanceSyncRefresh();
        return {
          ok: true,
          status: recordedStatus,
          message: `Presensi tercatat: ${apiRes.data.student?.name ?? 'Peserta'} (${recordedStatus}).`,
        };
      }

      const localRes = applyAttendanceScanCloudLocal(currentPayload, {
        code: normalizedCode,
        method,
        status: statusOverride || attendanceStatus,
        date: attendanceDate,
        time: timeStr,
      });
      if (!localRes.ok) {
        if (localRes.alreadyAttended) {
          const stuName =
            localRes.student?.name ?? matchedStudent?.name ?? 'Peserta';
          const stuId = localRes.student?.id ?? matchedStudent?.id;
          if (stuId && localRes.existingRecord) {
            recentAttendanceSessionRef.current.set(
              `${attendanceDate}::${stuId}`,
              {
                status: localRes.existingRecord.status,
                time: localRes.existingRecord.time,
              }
            );
          }
          setFeedbackBanner({
            type: 'warning',
            text: localRes.error,
          });
          announceAttendanceAlreadyAttended(
            stuName,
            voiceNotifEnabledRef.current
          );
          setRfidInput('');
          return {
            ok: false,
            alreadyAttended: true,
            message: localRes.error,
          };
        }
        if (localRes.unregisteredCode) {
          setUnregisteredUid(localRes.unregisteredCode);
        }
        setFeedbackBanner({ type: 'error', text: localRes.error });
        announceAttendanceError(
          localRes.unregisteredCode
            ? 'Kartu belum terdaftar'
            : 'Presensi gagal dicatat',
          voiceNotifEnabledRef.current
        );
        return { ok: false, message: localRes.error };
      }
      // Advance ref immediately so rapid back-to-back Face Scans never clobber each other
      latestPayloadRef.current = localRes.nextPayload;
      recentAttendanceSessionRef.current.set(
        `${attendanceDate}::${localRes.student.id}`,
        {
          status: localRes.record.status,
          time: localRes.record.time,
        }
      );
      setPendingScannedAttendance((prev) => {
        const exists = prev.some(
          (p) =>
            p.id === localRes.record.id ||
            (p.studentId === localRes.record.studentId &&
              p.date === localRes.record.date)
        );
        return exists ? prev : [localRes.record, ...prev];
      });
      setFeedbackBanner({
        type: 'success',
        text: `Presensi tercatat & disinkronkan: ${localRes.student.name} (${localRes.student.className}) — Status ${localRes.record.status}.`,
        waUrl: localRes.whatsappUrl,
      });
      announceAttendanceStudent({
        name: localRes.student.name,
        status: localRes.record.status,
        enabled: voiceNotifEnabledRef.current,
      });
      setRfidInput('');

      // Use single-document Firestore upsert when online as Admin so scans from
      // multiple devices/browsers merge atomically without deleting each other.
      if (isFirebaseAdminReady()) {
        const latestNotif =
          localRes.nextPayload.notifications.length >
          currentPayload.notifications.length
            ? localRes.nextPayload.notifications[0]
            : null;
        await upsertSingleAttendanceToCloud(localRes.record, latestNotif).catch(
          (err) => {
            console.warn('Single attendance cloud write warning:', err);
          }
        );
      } else if (onCommitCloudPayload) {
        void onCommitCloudPayload(localRes.nextPayload, 'attendance').catch(
          () => {}
        );
      }
      return {
        ok: true,
        status: localRes.record.status,
        message: `Presensi tercatat: ${localRes.student.name} (${localRes.record.status}).`,
      };
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mencatat presensi. Silakan coba lagi.',
      });
      announceAttendanceError(
        'Presensi gagal dicatat',
        voiceNotifEnabledRef.current
      );
      return { ok: false, message: 'Gagal mencatat presensi.' };
    } finally {
      scanInFlightKeyRef.current.delete(inFlightKey);
    }
  }

  scanCallbackRef.current = async (code: string, method: AttendanceMethod) => {
    await submitAttendanceScan(code, method);
  };

  useEffect(() => {
    if (activeTab !== 'attendance' && cameraActive) {
      void stopQrCamera();
    }
  }, [activeTab, cameraActive]);

  useEffect(() => {
    return () => {
      if (qrScannerRef.current) {
        void qrScannerRef.current.stop().catch(() => {});
        qrScannerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'attendance' || !usbModeActive) return;

    let buffer = '';
    let lastKeyTime = 0;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isOtherField =
        target &&
        target !== rfidInputRef.current &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isOtherField) return;

      // If focus is directly in rfidInputRef, the form's onSubmit handles Enter
      if (target === rfidInputRef.current) return;

      const now = Date.now();
      if (now - lastKeyTime > 180) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (buffer.trim().length >= 4) {
          e.preventDefault();
          const scanned = buffer.trim();
          buffer = '';
          setRfidInput(scanned);
          void scanCallbackRef.current(scanned, 'RFID_TAP');
        } else {
          buffer = '';
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [activeTab, usbModeActive]);

  async function handleConnectUsbSerialReader() {
    unlockAttendanceAudio();
    const nav = navigator as unknown as {
      serial?: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          readable: ReadableStream<Uint8Array> | null;
        }>;
      };
    };
    if (!nav.serial) {
      setUsbModeActive(true);
      rfidInputRef.current?.focus();
      setFeedbackBanner({
        type: 'success',
        text: 'Mode USB Keyboard-Wedge aktif. Langsung tempelkan kartu pada USB RFID/NFC Reader Anda.',
      });
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 9600 });
      setUsbSerialConnected(true);
      setFeedbackBanner({
        type: 'success',
        text: 'USB Serial RFID/NFC Reader terhubung! Tempelkan kartu untuk membaca UID.',
      });
      if (port.readable) {
        const reader = port.readable.getReader();
        const decoder = new TextDecoder();
        let line = '';
        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              line += decoder.decode(value, { stream: true });
              const parts = line.split(/[\r\n]+/);
              line = parts.pop() || '';
              for (const uid of parts) {
                if (uid.trim().length >= 4) {
                  await scanCallbackRef.current(uid.trim(), 'RFID_TAP');
                }
              }
            }
          } catch {
            setUsbSerialConnected(false);
          }
        })();
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Pemilihan port USB Serial dibatalkan. Anda tetap bisa langsung tap menggunakan mode USB Keyboard Reader.',
      });
    }
  }

  async function handleLinkUnregisteredCard() {
    if (!unregisteredUid || !linkStudentId) return;
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/students/link-rfid',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            studentId: linkStudentId,
            rfidUid: unregisteredUid,
          }),
        },
        isCloudAdminToken(token)
      );
      if (apiRes.reachable) {
        if (apiRes.ok) {
          const uidToScan = unregisteredUid;
          setUnregisteredUid('');
          await submitAttendanceScan(uidToScan, 'RFID_TAP');
        } else {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menautkan kartu RFID.',
          });
        }
        return;
      }

      const localRes = applyLinkRfidCloudLocal(
        payload,
        linkStudentId,
        unregisteredUid
      );
      if (!localRes.ok) {
        setFeedbackBanner({ type: 'error', text: localRes.error });
        return;
      }
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(localRes.nextPayload, 'students');
      }
      const uidToScan = unregisteredUid;
      setUnregisteredUid('');
      await submitAttendanceScan(
        uidToScan,
        'RFID_TAP',
        undefined,
        localRes.nextPayload
      );
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menautkan kartu RFID.',
      });
    }
  }

  async function startQrCamera() {
    unlockAttendanceAudio();
    setFeedbackBanner(null);
    qrCodeLastScanMapRef.current.clear();
    try {
      if (qrScannerRef.current) {
        try {
          await qrScannerRef.current.stop();
        } catch {
          // ignore previous scanner stop errors
        }
        qrScannerRef.current = null;
      }
      setCameraActive(true);
      await new Promise((r) => setTimeout(r, 50));
      const scanner = new Html5Qrcode('qr-reader-viewport', {
        verbose: false,
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
      });
      qrScannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 25,
          disableFlip: false,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(180, Math.floor(minEdge * 0.78));
            return { width: size, height: size };
          },
        },
        (decodedText) => {
          const cleanCode = decodedText.trim();
          if (!cleanCode) return;
          const now = Date.now();
          const lastScannedAt = qrCodeLastScanMapRef.current.get(cleanCode);
          if (
            lastScannedAt &&
            now - lastScannedAt < QR_SAME_CODE_COOLDOWN_MS
          ) {
            return;
          }
          qrCodeLastScanMapRef.current.set(cleanCode, now);
          if (qrCodeLastScanMapRef.current.size > 120) {
            for (const [key, ts] of qrCodeLastScanMapRef.current.entries()) {
              if (now - ts >= QR_SAME_CODE_COOLDOWN_MS * 3) {
                qrCodeLastScanMapRef.current.delete(key);
              }
            }
          }
          void scanCallbackRef.current(cleanCode, 'QR_SCAN');
        },
        () => {}
      );
    } catch {
      setCameraActive(false);
      setFeedbackBanner({
        type: 'error',
        text: 'Kamera QR tidak tersedia atau izin ditolak. Gunakan Upload Gambar QR, USB RFID Reader, atau tombol Uji Scan.',
      });
    }
  }

  async function stopQrCamera() {
    qrCodeLastScanMapRef.current.clear();
    if (qrScannerRef.current) {
      try {
        await qrScannerRef.current.stop();
      } catch {
        // ignore stop errors
      }
      qrScannerRef.current = null;
    }
    setCameraActive(false);
  }

  async function handleQrImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    unlockAttendanceAudio();
    try {
      const scanner = new Html5Qrcode('qr-file-temp');
      const decoded = await scanner.scanFile(file, true);
      await submitAttendanceScan(decoded, 'QR_SCAN');
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'QR Code tidak terdeteksi pada gambar yang diunggah.',
      });
      announceAttendanceError(
        'QR Code tidak terdeteksi',
        voiceNotifEnabledRef.current
      );
    } finally {
      e.target.value = '';
    }
  }

  async function handleWebNfcTap() {
    unlockAttendanceAudio();
    const Win = window as unknown as {
      NDEFReader?: new () => {
        scan: () => Promise<void>;
        onreading:
          | ((ev: {
              serialNumber?: string;
              message?: {
                records?: Array<{ recordType?: string; data?: DataView }>;
              };
            }) => void)
          | null;
        onreadingerror: (() => void) | null;
      };
    };
    if (!Win.NDEFReader) {
      setUsbModeActive(true);
      rfidInputRef.current?.focus();
      setFeedbackBanner({
        type: 'error',
        text: 'Web NFC bawaan HP hanya aktif di Chrome Android HTTPS luar iframe. Untuk perangkat ini, gunakan USB RFID/NFC Reader pada kolom di atas (otomatis terbaca).',
      });
      return;
    }
    try {
      const ndef = new Win.NDEFReader();
      await ndef.scan();
      setNfcListening(true);
      setFeedbackBanner({
        type: 'success',
        text: 'Sensor Web NFC aktif! Tempelkan kartu NFC ke bagian belakang perangkat Anda.',
      });
      ndef.onreading = (ev) => {
        let detectedCode = ev.serialNumber || '';
        const textRecord = ev.message?.records?.find(
          (r) => r.recordType === 'text' && r.data
        );
        if (textRecord?.data) {
          const decoded = new TextDecoder().decode(textRecord.data).trim();
          if (decoded) detectedCode = decoded;
        }
        if (detectedCode) {
          void scanCallbackRef.current(detectedCode, 'NFC_TAP');
        }
      };
      ndef.onreadingerror = () => {
        setFeedbackBanner({
          type: 'error',
          text: 'Kartu NFC terbaca tidak sempurna. Tempelkan ulang kartu ke sensor.',
        });
      };
    } catch {
      setNfcListening(false);
      setUsbModeActive(true);
      rfidInputRef.current?.focus();
      setFeedbackBanner({
        type: 'error',
        text: 'Izin sensor Web NFC diblokir browser/iframe. Mode USB RFID/NFC Reader tetap aktif dan siap digunakan.',
      });
    }
  }

  async function handleMarkAbsentClass() {
    unlockAttendanceAudio();
    const targetStudents =
      classFilter && classFilter !== 'Semua Kelas'
        ? students.filter((s) => s.className === classFilter)
        : students;
    const unscannedStudents = targetStudents.filter(
      (s) =>
        !attendance.some(
          (a) => a.studentId === s.id && a.date === attendanceDate
        )
    );

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        count?: number;
        alerts?: Array<{ studentName?: string; whatsappUrl: string }>;
        error?: string;
      }>(
        '/api/admin/attendance/mark-absent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            className: classFilter,
            date: attendanceDate,
            time: getLocalTimeStr(),
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menandai siswa alpa.',
          });
          announceAttendanceError(
            'Gagal mencatat siswa alpa',
            voiceNotifEnabledRef.current
          );
          return;
        }
        const absentVoiceItems =
          apiRes.data.alerts && apiRes.data.alerts.some((a) => Boolean(a.studentName))
            ? apiRes.data.alerts
                .filter((a): a is { studentName: string; whatsappUrl: string } =>
                  Boolean(a.studentName)
                )
                .map((a) => ({ name: a.studentName, status: 'Alpa' as const }))
            : unscannedStudents.map((s) => ({
                name: s.name,
                status: 'Alpa' as const,
              }));
        if (absentVoiceItems.length > 0) {
          announceAttendanceBatch(absentVoiceItems, voiceNotifEnabledRef.current);
        }
        setFeedbackBanner({
          type: 'success',
          text: `${apiRes.data.count ?? 0} siswa yang belum tap dicatat ALPA dan notifikasi WhatsApp orang tua/wali telah dibuat.`,
          waUrl: apiRes.data.alerts?.[0]?.whatsappUrl,
        });
        await onRefresh('attendance');
        return;
      }

      const localRes = applyMarkAbsentCloudLocal(payload, {
        className: classFilter,
        date: attendanceDate,
        time: getLocalTimeStr(),
      });
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(localRes.nextPayload, 'attendance');
      }
      if (unscannedStudents.length > 0) {
        announceAttendanceBatch(
          unscannedStudents.map((s) => ({
            name: s.name,
            status: 'Alpa' as const,
          })),
          voiceNotifEnabledRef.current
        );
      }
      setFeedbackBanner({
        type: 'success',
        text: `${localRes.count} siswa yang belum tap dicatat ALPA dan disinkronkan ke Cloud Firestore.`,
        waUrl: localRes.alerts[0]?.whatsappUrl,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memproses absensi kelas.',
      });
      announceAttendanceError(
        'Gagal memproses absensi kelas',
        voiceNotifEnabledRef.current
      );
    }
  }

  function handleToggleManualStatus(
    studentId: string,
    targetStatus: AttendanceStatus
  ) {
    setManualAttDrafts((prev) => {
      const next = { ...prev };
      if (next[studentId] === targetStatus) {
        delete next[studentId];
      } else {
        next[studentId] = targetStatus;
      }
      return next;
    });
  }

  function handleCheckAllManualHadir() {
    setManualAttDrafts((prev) => {
      const next = { ...prev };
      manualAttStudents.forEach((stu) => {
        next[stu.id] = 'Hadir';
      });
      return next;
    });
  }

  function handleSetManualBehavior(studentId: string, grade: BehaviorGrade) {
    setManualAttBehaviorDrafts((prev) => ({ ...prev, [studentId]: grade }));
  }

  function handleSetManualBehaviorNote(studentId: string, note: string) {
    setManualAttNoteDrafts((prev) => ({ ...prev, [studentId]: note }));
  }

  function handleSetAllManualBehavior(grade: BehaviorGrade) {
    setManualAttBehaviorDrafts((prev) => {
      const next = { ...prev };
      manualAttStudents.forEach((stu) => {
        next[stu.id] = grade;
      });
      return next;
    });
  }

  function handleClearManualAttDrafts() {
    setManualAttDrafts({});
    setManualAttBehaviorDrafts({});
    setManualAttNoteDrafts({});
  }

  async function handleSaveManualAttendance() {
    const touchedIds = new Set<string>([
      ...Object.keys(manualAttDrafts),
      ...Object.keys(manualAttBehaviorDrafts),
      ...Object.keys(manualAttNoteDrafts),
    ]);
    const cleanMaterialTopic = manualAttMaterialTopic.trim().slice(0, 160);
    const entries = Array.from(touchedIds)
      .filter((studentId) => studentLookup.has(studentId))
      .map((studentId) => {
        const savedRecord = attendanceByStudentOnDate.get(studentId);
        const status = manualAttDrafts[studentId] ?? savedRecord?.status;
        if (!status) return null;
        const behaviorGrade = resolveBehaviorGrade(
          manualAttBehaviorDrafts[studentId] ?? savedRecord?.behaviorGrade
        );
        const behaviorNote =
          manualAttNoteDrafts[studentId] !== undefined
            ? manualAttNoteDrafts[studentId].trim().slice(0, 400)
            : (savedRecord?.behaviorNote ?? '').trim().slice(0, 400);
        const itemMaterial =
          cleanMaterialTopic || (savedRecord?.materialTopic ?? '').trim().slice(0, 160);
        return {
          studentId,
          status,
          behaviorGrade,
          behaviorNote,
          ...(itemMaterial ? { materialTopic: itemMaterial } : {}),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (entries.length === 0) {
      setFeedbackBanner({
        type: 'error',
        text: 'Centang keterangan Hadir, Ijin/Dispen, Sakit, atau Alpa minimal untuk 1 siswa sebelum menyimpan.',
      });
      return;
    }

    unlockAttendanceAudio();
    const announcedEntries = entries
      .map((entry) => {
        const stu = studentLookup.get(entry.studentId);
        return stu ? { name: stu.name, status: entry.status } : null;
      })
      .filter((item): item is { name: string; status: AttendanceStatus } =>
        Boolean(item)
      );

    setSavingManualAtt(true);
    setFeedbackBanner(null);
    const timeStr = getLocalTimeStr();

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        count?: number;
        alerts?: Array<{ whatsappUrl: string }>;
        error?: string;
      }>(
        '/api/admin/attendance/manual-batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            date: attendanceDate,
            time: timeStr,
            ...(cleanMaterialTopic ? { materialTopic: cleanMaterialTopic } : {}),
            entries,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan absensi manual.',
          });
          announceAttendanceError(
            'Gagal menyimpan absensi manual',
            voiceNotifEnabledRef.current
          );
          return;
        }
        handleClearManualAttDrafts();
        setFeedbackBanner({
          type: 'success',
          text: `${apiRes.data.count ?? entries.length} absensi & nilai perilaku tanggal ${attendanceDate} berhasil disimpan ke Log Kehadiran dan disinkronkan ke akun siswa & admin.`,
          waUrl: apiRes.data.alerts?.[0]?.whatsappUrl,
        });
        announceAttendanceBatch(announcedEntries, voiceNotifEnabledRef.current);
        await onRefresh('attendance');
        return;
      }

      const localRes = applyManualAttendanceBatchCloudLocal(payload, {
        date: attendanceDate,
        time: timeStr,
        ...(cleanMaterialTopic ? { materialTopic: cleanMaterialTopic } : {}),
        entries,
      });
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(localRes.nextPayload, 'attendance');
      }
      handleClearManualAttDrafts();
      setFeedbackBanner({
        type: 'success',
        text: `${localRes.count} absensi & nilai perilaku tanggal ${attendanceDate} berhasil disimpan ke Log Kehadiran dan disinkronkan ke Cloud Firestore.`,
        waUrl: localRes.alerts[0]?.whatsappUrl,
      });
      announceAttendanceBatch(announcedEntries, voiceNotifEnabledRef.current);
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan absensi manual. Silakan coba lagi.',
      });
      announceAttendanceError(
        'Gagal menyimpan absensi manual',
        voiceNotifEnabledRef.current
      );
    } finally {
      setSavingManualAtt(false);
    }
  }

  async function handlePrintManualAttendancePdf() {
    if (manualAttStudents.length === 0) {
      setFeedbackBanner({
        type: 'error',
        text: 'Tidak ada siswa pada filter kelas saat ini untuk dicetak.',
      });
      return;
    }
    setExportingManualAttPdf(true);
    setFeedbackBanner(null);
    try {
      const fileName = await exportManualAttendanceSheetPdf({
        settings: payload.settings,
        className: manualAttClassFilter,
        date: blankAttPdfDate ? '' : attendanceDate,
        students: manualAttStudents,
        materialTopic: manualAttMaterialTopic.trim(),
      });
      setFeedbackBanner({
        type: 'success',
        text: `PDF Absen Manual & Nilai Prilaku berhasil diunduh (${fileName}). Setelah diisi manual, foto/scan lembaran untuk rekap otomatis.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal membuat PDF absensi manual. Silakan coba kembali.',
      });
    } finally {
      setExportingManualAttPdf(false);
    }
  }

  async function handleExportStudentReportCard(
    targetStudent: StudentRecord,
    targetSemester?: string
  ) {
    setExportingReportCardStudentId(targetStudent.id);
    try {
      await exportStudentReportCardPdf({
        student: targetStudent,
        settings,
        semester: targetSemester || semesterFilter,
        grades,
        attendance,
        availableMaterials,
        semesterMaterials: payload.semesterMaterials,
        semesterKkm: payload.semesterKkm,
        classKkm: payload.classKkm,
        tkjRecords,
        tkjConfig,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: `Gagal membuat PDF Rapor untuk ${targetStudent.name}. Silakan coba lagi.`,
      });
    } finally {
      setExportingReportCardStudentId(null);
    }
  }

  async function handleApplyScannedAttendance(params: {
    targetDate: string;
    targetClass: string;
    entries: Array<{ studentId: string; status: AttendanceStatus }>;
    mode: 'draft' | 'save';
  }) {
    const { targetDate, targetClass, entries, mode } = params;
    const validEntries = entries.filter((item) =>
      studentLookup.has(item.studentId)
    );
    if (validEntries.length === 0) {
      throw new Error('Tidak ada siswa valid pada hasil scan untuk diproses.');
    }

    if (targetClass && targetClass !== manualAttClassFilter) {
      setManualAttClassFilter(targetClass);
    }

    if (mode === 'draft') {
      const nextDraftMap: Record<string, AttendanceStatus> = {};
      validEntries.forEach((item) => {
        nextDraftMap[item.studentId] = item.status;
      });
      if (targetDate && targetDate !== attendanceDate) {
        pendingScannedDraftsRef.current = nextDraftMap;
        setAttendanceDate(targetDate);
      } else {
        setManualAttDrafts((prev) => ({ ...prev, ...nextDraftMap }));
      }
      setFeedbackBanner({
        type: 'success',
        text: `${validEntries.length} hasil scan lembar absen tanggal ${targetDate} diterapkan ke form manual. Periksa kembali lalu klik Simpan Absensi.`,
      });
      return;
    }

    unlockAttendanceAudio();
    const announcedEntries = validEntries
      .map((entry) => {
        const stu = studentLookup.get(entry.studentId);
        return stu ? { name: stu.name, status: entry.status } : null;
      })
      .filter((item): item is { name: string; status: AttendanceStatus } =>
        Boolean(item)
      );

    setSavingManualAtt(true);
    setFeedbackBanner(null);
    const timeStr = getLocalTimeStr();
    const effectiveDate = targetDate || attendanceDate;

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        count?: number;
        alerts?: Array<{ whatsappUrl: string }>;
        error?: string;
      }>(
        '/api/admin/attendance/manual-batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            date: effectiveDate,
            time: timeStr,
            entries: validEntries,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          throw new Error(
            apiRes.data.error || 'Gagal menyimpan hasil scan absensi.'
          );
        }
        if (effectiveDate !== attendanceDate) {
          setAttendanceDate(effectiveDate);
        }
        setManualAttDrafts({});
        setFeedbackBanner({
          type: 'success',
          text: `${apiRes.data.count ?? validEntries.length} hasil scan lembar absen tanggal ${effectiveDate} berhasil direkap ke Log Kehadiran dan disinkronkan ke akun siswa & admin.`,
          waUrl: apiRes.data.alerts?.[0]?.whatsappUrl,
        });
        announceAttendanceBatch(announcedEntries, voiceNotifEnabledRef.current);
        await onRefresh('attendance');
        return;
      }

      const localRes = applyManualAttendanceBatchCloudLocal(payload, {
        date: effectiveDate,
        time: timeStr,
        entries: validEntries,
      });
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(localRes.nextPayload, 'attendance');
      }
      if (effectiveDate !== attendanceDate) {
        setAttendanceDate(effectiveDate);
      }
      setManualAttDrafts({});
      setFeedbackBanner({
        type: 'success',
        text: `${localRes.count} hasil scan lembar absen tanggal ${effectiveDate} berhasil direkap ke Log Kehadiran dan disinkronkan ke Cloud Firestore.`,
        waUrl: localRes.alerts[0]?.whatsappUrl,
      });
      announceAttendanceBatch(announcedEntries, voiceNotifEnabledRef.current);
    } finally {
      setSavingManualAtt(false);
    }
  }

  async function handleResetAttendance(target: 'ALL' | string) {
    const cleanTarget = target === 'ALL' ? 'ALL' : target.trim();
    if (!cleanTarget) return;

    setResettingAttendance(true);
    setFeedbackBanner(null);

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        scope?: string;
        studentName?: string;
        removedCount?: number;
        error?: string;
      }>(
        '/api/admin/attendance/reset',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ studentId: cleanTarget }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal mereset log kehadiran.',
          });
          return;
        }
        if (cleanTarget === 'ALL') {
          setManualAttDrafts({});
          setPendingScannedAttendance([]);
          recentAttendanceSessionRef.current.clear();
        } else {
          setPendingScannedAttendance((prev) =>
            prev.filter((p) => p.studentId !== cleanTarget)
          );
          for (const key of Array.from(recentAttendanceSessionRef.current.keys())) {
            if (key.endsWith(`::${cleanTarget}`)) {
              recentAttendanceSessionRef.current.delete(key);
            }
          }
          setManualAttDrafts((prev) => {
            if (!(cleanTarget in prev)) return prev;
            const next = { ...prev };
            delete next[cleanTarget];
            return next;
          });
        }
        setConfirmResetAttTarget(null);
        const removed = apiRes.data.removedCount ?? 0;
        const targetStu =
          cleanTarget !== 'ALL' ? studentLookup.get(cleanTarget) : undefined;
        setFeedbackBanner({
          type: 'success',
          text:
            cleanTarget === 'ALL'
              ? `Seluruh Log Kehadiran Real-Time (${removed} catatan) berhasil di-reset dan disinkronkan ke semua akun siswa & admin.`
              : `Log Kehadiran Real-Time ${apiRes.data.studentName || targetStu?.name || 'siswa terpilih'} (${removed} catatan) berhasil di-reset dan disinkronkan ke akun siswa & admin.`,
        });
        await onRefresh('attendance');
        return;
      }

      const localRes = applyResetAttendanceCloudLocal(payload, {
        studentId: cleanTarget,
      });
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(localRes.nextPayload, 'attendance');
      }
      if (cleanTarget === 'ALL') {
        setManualAttDrafts({});
        setPendingScannedAttendance([]);
        recentAttendanceSessionRef.current.clear();
      } else {
        setPendingScannedAttendance((prev) =>
          prev.filter((p) => p.studentId !== cleanTarget)
        );
        for (const key of Array.from(recentAttendanceSessionRef.current.keys())) {
          if (key.endsWith(`::${cleanTarget}`)) {
            recentAttendanceSessionRef.current.delete(key);
          }
        }
        setManualAttDrafts((prev) => {
          if (!(cleanTarget in prev)) return prev;
          const next = { ...prev };
          delete next[cleanTarget];
          return next;
        });
      }
      setConfirmResetAttTarget(null);
      setFeedbackBanner({
        type: 'success',
        text:
          cleanTarget === 'ALL'
            ? `Seluruh Log Kehadiran Real-Time (${localRes.removedCount} catatan) berhasil di-reset dan disinkronkan ke Cloud Firestore.`
            : `Log Kehadiran Real-Time ${localRes.studentName || 'siswa terpilih'} (${localRes.removedCount} catatan) berhasil di-reset dan disinkronkan ke Cloud Firestore.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mereset log kehadiran. Silakan coba lagi.',
      });
    } finally {
      setResettingAttendance(false);
    }
  }

  async function handleSaveAttendanceAsDefault() {
    setSavingAttendanceDefault(true);
    setConfirmRestoreAttDefault(false);
    setFeedbackBanner(null);

    const sortedAttendance = attendance
      .slice()
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    const nowIso = new Date().toISOString();
    const nextUpdatedAtMap: Record<string, string> = {
      ...(payload.attendanceUpdatedAtByStudent ?? {}),
    };
    if (sortedAttendance.length === 0) {
      nextUpdatedAtMap.ALL = nowIso;
    } else {
      sortedAttendance.forEach((rec) => {
        if (!nextUpdatedAtMap[rec.studentId]) {
          nextUpdatedAtMap[rec.studentId] = nowIso;
        }
      });
    }

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        defaultSnapshotInfo?: DefaultSnapshotInfo;
        error?: string;
      }>(
        '/api/admin/default-snapshot',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            attendance: sortedAttendance,
            attendanceUpdatedAtByStudent: nextUpdatedAtMap,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable && !apiRes.ok) {
        setFeedbackBanner({
          type: 'error',
          text:
            apiRes.data.error ||
            'Gagal menyimpan Log Kehadiran Real-Time sebagai Default Tersimpan.',
        });
        return;
      }

      const savedAt = apiRes.reachable
        ? (apiRes.data.defaultSnapshotInfo?.updatedAt ?? nowIso)
        : nowIso;
      const savedCount = apiRes.reachable
        ? (apiRes.data.defaultSnapshotInfo?.attendanceCount ??
          sortedAttendance.length)
        : sortedAttendance.length;

      try {
        localStorage.setItem(
          ATTENDANCE_DEFAULT_RECORDS_KEY,
          JSON.stringify({
            attendance: sortedAttendance,
            attendanceUpdatedAtByStudent: nextUpdatedAtMap,
          })
        );
        localStorage.setItem(
          ATTENDANCE_DEFAULT_META_KEY,
          JSON.stringify({ savedAt, count: savedCount })
        );
      } catch {
        // ignore storage quota errors
      }
      setAttendanceDefaultSavedInfo({ savedAt, count: savedCount });

      if (onCommitCloudPayload && (cloudConnected || !apiRes.reachable)) {
        await onCommitCloudPayload(
          {
            ...payload,
            attendance: sortedAttendance,
            attendanceUpdatedAtByStudent: nextUpdatedAtMap,
          },
          'attendance'
        );
      }

      setFeedbackBanner({
        type: 'success',
        text: `Rekap Log Kehadiran Real-Time (${savedCount} catatan) berhasil disimpan sebagai Default Tersimpan dan tidak akan berubah-ubah saat sinkronisasi.`,
      });
      if (apiRes.reachable) {
        await onRefresh('pull');
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan Log Kehadiran Real-Time sebagai Default Tersimpan.',
      });
    } finally {
      setSavingAttendanceDefault(false);
    }
  }

  async function handleRestoreAttendanceDefault() {
    setRestoringAttendanceDefault(true);
    setFeedbackBanner(null);

    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        restoredCount?: number;
        updatedAt?: string;
        attendance?: AttendanceRecord[];
        defaultSnapshotInfo?: DefaultSnapshotInfo;
        error?: string;
      }>(
        '/api/admin/attendance/restore-default',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error ||
              'Belum ada Log Kehadiran Default yang tersimpan. Klik "Simpan Default" terlebih dahulu.',
          });
          setConfirmRestoreAttDefault(false);
          return;
        }
        setPendingScannedAttendance([]);
        recentAttendanceSessionRef.current.clear();
        setManualAttDrafts({});
        setConfirmRestoreAttDefault(false);
        const restoredList = apiRes.data.attendance ?? [];
        const restoredCount = apiRes.data.restoredCount ?? restoredList.length;
        if (onCommitCloudPayload && cloudConnected) {
          await onCommitCloudPayload(
            {
              ...payload,
              attendance: restoredList,
              attendanceUpdatedAtByStudent: {
                ...(payload.attendanceUpdatedAtByStudent ?? {}),
                ALL: new Date().toISOString(),
              },
            },
            'attendance'
          );
        }
        setFeedbackBanner({
          type: 'success',
          text: `Log Kehadiran Real-Time (${restoredCount} catatan) berhasil dipulihkan dari Default Tersimpan.`,
        });
        await onRefresh('attendance');
        return;
      }

      let savedAttendance: AttendanceRecord[] | null = null;
      let savedUpdatedAt: Record<string, string> | undefined;
      try {
        const raw = localStorage.getItem(ATTENDANCE_DEFAULT_RECORDS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            attendance?: AttendanceRecord[];
            attendanceUpdatedAtByStudent?: Record<string, string>;
          };
          if (Array.isArray(parsed.attendance)) {
            savedAttendance = parsed.attendance;
            savedUpdatedAt = parsed.attendanceUpdatedAtByStudent;
          }
        }
      } catch {
        savedAttendance = null;
      }

      if (!savedAttendance) {
        setConfirmRestoreAttDefault(false);
        setFeedbackBanner({
          type: 'error',
          text: 'Belum ada Log Kehadiran Default yang tersimpan di perangkat ini. Klik "Simpan Default" terlebih dahulu.',
        });
        return;
      }

      setPendingScannedAttendance([]);
      recentAttendanceSessionRef.current.clear();
      setManualAttDrafts({});
      setConfirmRestoreAttDefault(false);
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          {
            ...payload,
            attendance: savedAttendance,
            attendanceUpdatedAtByStudent: {
              ...(savedUpdatedAt ?? {}),
              ALL: new Date().toISOString(),
            },
          },
          'attendance'
        );
      }
      setFeedbackBanner({
        type: 'success',
        text: `Log Kehadiran Real-Time (${savedAttendance.length} catatan) berhasil dipulihkan dari Default Tersimpan & disinkronkan ke Cloud.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memulihkan Default Tersimpan log kehadiran.',
      });
    } finally {
      setRestoringAttendanceDefault(false);
    }
  }

  async function handleRefreshAttendanceLogs() {
    setRefreshingAttLogs(true);
    setFeedbackBanner(null);
    try {
      await onRefresh('attendance');
      setFeedbackBanner({
        type: 'success',
        text: 'Log Kehadiran Real-Time berhasil disegarkan.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyegarkan Log Kehadiran Real-Time. Silakan coba lagi.',
      });
    } finally {
      setRefreshingAttLogs(false);
    }
  }

  async function handleStudentPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360);
      setEditingStudent((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memproses foto siswa.',
      });
    }
  }

  async function handleStudentQrUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const qrImageDataUrl = await compressImageToDataUrl(file, 360);
      let decodedText = '';
      try {
        const scanner = new Html5Qrcode('qr-file-temp');
        decodedText = await scanner.scanFile(file, true);
      } catch {
        // Fallback if image is custom badge or needs manual QR text entry
      }
      setEditingStudent((prev) => ({
        ...prev,
        qrImageUrl: qrImageDataUrl,
        qrCodeValue:
          decodedText ||
          prev.qrCodeValue ||
          (prev.nis ? `SMPN2PJOK:${prev.nis}` : ''),
      }));
      if (decodedText) {
        setFeedbackBanner({
          type: 'success',
          text: `QR siswa berhasil dibaca otomatis (${decodedText}). Klik Simpan Data Siswa untuk mengaktifkannya.`,
        });
      } else {
        setFeedbackBanner({
          type: 'error',
          text: 'Gambar QR tersimpan, namun isi teks QR tidak terbaca otomatis. Pastikan gambar QR tajam atau isi Kode QR manual.',
        });
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memproses gambar QR siswa.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleGenerateStudentQr() {
    if (!editingStudent.nis.trim()) {
      setFeedbackBanner({
        type: 'error',
        text: 'Isi NISN siswa terlebih dahulu untuk membuat QR Code otomatis.',
      });
      return;
    }
    const codeValue =
      editingStudent.qrCodeValue.trim() ||
      `SMPN2PJOK:${editingStudent.nis.trim()}`;
    const url = await QRCode.toDataURL(codeValue, {
      width: 280,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    setEditingStudent((prev) => ({
      ...prev,
      qrCodeValue: codeValue,
      qrImageUrl: url,
    }));
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    setSavingStudent(true);
    setFeedbackBanner(null);
    try {
      let preparedStudent = { ...editingStudent };
      if (isFirebaseAdminReady()) {
        const [safePhotoUrl, safeQrUrl] = await Promise.all([
          uploadMediaAssetIfDataUrl(editingStudent.photoUrl, 'photo'),
          uploadMediaAssetIfDataUrl(editingStudent.qrImageUrl, 'qr'),
        ]);
        preparedStudent = {
          ...preparedStudent,
          photoUrl: safePhotoUrl,
          qrImageUrl: safeQrUrl,
        };
      }

      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/students',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(preparedStudent),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan data siswa.',
          });
          return;
        }
        setFeedbackBanner({
          type: 'success',
          text: `Data siswa ${editingStudent.name} berhasil disimpan dan disinkronkan ke seluruh modul${isFirebaseAdminReady() ? ' & Cloud Firestore' : ''}.`,
        });
      } else {
        const localRes = applySaveStudentCloudLocal(payload, preparedStudent);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'students');
        }
        setFeedbackBanner({
          type: 'success',
          text: `Data siswa ${editingStudent.name} berhasil disimpan & disinkronkan ke Cloud Firestore.`,
        });
      }

      const defaultClass = activeClasses[0] || 'VII A';
      const defaultTeacher = getDefaultHomeroomTeacher(defaultClass);
      setEditingStudent({
        nis: '',
        name: '',
        className: defaultClass,
        gender: 'L',
        rfidUid: '',
        parentName: '',
        parentWhatsapp: '',
        photoUrl: '',
        qrCodeValue: '',
        qrImageUrl: '',
        primarySportInterest: defaultTeacher?.name ?? '',
        nonAcademicActivity: defaultTeacher?.whatsapp ?? '',
        pin: '123456',
      });
      if (apiRes.reachable) {
        await onRefresh('students');
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan data siswa atau mengunggah media ke cloud.',
      });
    } finally {
      setSavingStudent(false);
    }
  }

  async function handleDeleteStudent(stu: AdminStudentSummary) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/students/${encodeURIComponent(stu.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus data siswa.',
          });
          return;
        }
      } else {
        const localRes = applyDeleteStudentCloudLocal(payload, stu.id);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'full');
        }
      }

      if (editingStudent.id === stu.id) {
        const defaultClass = activeClasses[0] || 'VII A';
        const defaultTeacher = getDefaultHomeroomTeacher(defaultClass);
        setEditingStudent({
          nis: '',
          name: '',
          className: defaultClass,
          gender: 'L',
          rfidUid: '',
          parentName: '',
          parentWhatsapp: '',
          photoUrl: '',
          qrCodeValue: '',
          qrImageUrl: '',
          primarySportInterest: defaultTeacher?.name ?? '',
          nonAcademicActivity: defaultTeacher?.whatsapp ?? '',
          pin: '123456',
        });
      }
      setConfirmDeleteStudentId(null);
      setFeedbackBanner({
        type: 'success',
        text: `Siswa ${stu.name} (${stu.className}) dihapus. Daftar kelas disinkronkan otomatis.`,
      });
      if (apiRes.reachable) {
        await onRefresh('students');
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus data siswa.',
      });
    }
  }

  async function handleImportStudentsSpreadsheet(
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackBanner(null);
    try {
      const parsedRows = await parseStudentSpreadsheetFile(file);
      const validRows = parsedRows.filter(
        (r) => r.nis.trim().length > 0 && r.name.trim().length > 0
      );
      if (validRows.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'Tidak ditemukan baris siswa yang valid (wajib memiliki kolom NISN dan Nama_Siswa).',
        });
        return;
      }
      setPendingImport({
        target: 'students',
        fileName: file.name,
        mode: studentImportMode,
        rows: validRows,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'File spreadsheet siswa gagal dibaca. Gunakan format .xlsx atau .csv sesuai template.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 320);
      setDraftSettings((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memproses gambar logo.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleHeroImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 960);
      setDraftSettings((prev) => ({ ...prev, heroImageUrl: dataUrl }));
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal memproses gambar banner beranda.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveMaterial(e: FormEvent) {
    e.preventDefault();
    setFeedbackBanner(null);

    const kktpRaw = editingMaterial.kktp.trim();
    if (kktpRaw !== '') {
      const kktpNum = Number(kktpRaw);
      if (!Number.isFinite(kktpNum) || kktpNum < 0 || kktpNum > 100) {
        setFeedbackBanner({
          type: 'error',
          text: 'Nilai KKTP harus berupa angka 0 sampai 100 (atau kosongkan untuk mengikuti KKM).',
        });
        return;
      }
    }
    const parsedKktpPayload = kktpRaw !== '' ? Math.round(Number(kktpRaw)) : null;
    const trimmedDesc = editingMaterial.description
      .trim()
      .slice(0, MAX_MATERIAL_DESCRIPTION_LENGTH);

    setSavingMaterial(true);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/materials',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            originalCode: editingMaterial.originalCode,
            code: editingMaterial.code,
            name: editingMaterial.name,
            kktp: parsedKktpPayload,
            description: trimmedDesc,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan materi inti PJOK.',
          });
          return;
        }
      } else {
        const localRes = applySaveMaterialCloudLocal(payload, {
          originalCode: editingMaterial.originalCode,
          code: editingMaterial.code,
          name: editingMaterial.name,
          kktp: parsedKktpPayload,
          description: trimmedDesc,
        });
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(
            localRes.nextPayload,
            editingMaterial.originalCode ? 'full' : 'config'
          );
        }
      }

      const isEdit = Boolean(editingMaterial.originalCode);
      setFeedbackBanner({
        type: 'success',
        text: isEdit
          ? `Materi "${editingMaterial.name}" (KKTP & deskripsi) berhasil diperbarui dan disinkronkan ke seluruh data nilai & rapor.`
          : `Materi baru "${editingMaterial.name}" berhasil ditambahkan ke portal.`,
      });
      setEditingMaterial({
        code: '',
        name: '',
        kktp: '',
        description: '',
        codeTouched: false,
      });
      if (apiRes.reachable) {
        await onRefresh();
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan materi PJOK.',
      });
    } finally {
      setSavingMaterial(false);
    }
  }

  async function handleDeleteMaterial(code: string, name: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/materials/${encodeURIComponent(code)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus materi PJOK.',
          });
          return;
        }
      } else {
        const localRes = applyDeleteMaterialCloudLocal(payload, code);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'config');
        }
      }

      if (editingMaterial.originalCode === code) {
        setEditingMaterial({
          code: '',
          name: '',
          kktp: '',
          description: '',
          codeTouched: false,
        });
      }
      setFeedbackBanner({
        type: 'success',
        text: `Materi "${name}" (${code}) telah dihapus dari daftar materi aktif.`,
      });
      if (apiRes.reachable) {
        await onRefresh();
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus materi PJOK.',
      });
    }
  }

  async function handleSaveSemester(e: FormEvent) {
    e.preventDefault();
    setSavingSemester(true);
    setFeedbackBanner(null);
    const kkmVal = Math.max(
      0,
      Math.min(100, Math.round(Number(editingSemester.kkm || 78)))
    );
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/semesters',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            originalName: editingSemester.originalName,
            name: editingSemester.name,
            kkm: kkmVal,
            setActive: editingSemester.setActive,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan periode / semester.',
          });
          return;
        }
      } else {
        const localRes = applySaveSemesterCloudLocal(payload, {
          originalName: editingSemester.originalName,
          name: editingSemester.name,
          kkm: kkmVal,
          setActive: editingSemester.setActive,
        });
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(
            localRes.nextPayload,
            editingSemester.originalName ? 'full' : 'config'
          );
        }
      }

      const isEdit = Boolean(editingSemester.originalName);
      if (isEdit && semesterFilter === editingSemester.originalName) {
        setSemesterFilter(editingSemester.name.trim());
      } else if (editingSemester.setActive) {
        setSemesterFilter(editingSemester.name.trim());
      }
      if (
        isEdit &&
        curriculumMaterialSemester === editingSemester.originalName
      ) {
        setCurriculumMaterialSemester(editingSemester.name.trim());
      } else if (editingSemester.setActive) {
        setCurriculumMaterialSemester(editingSemester.name.trim());
      }
      setFeedbackBanner({
        type: 'success',
        text: isEdit
          ? `Periode "${editingSemester.name}" (KKM ${kkmVal}) berhasil diperbarui dan disinkronkan.`
          : `Periode baru "${editingSemester.name}" (KKM ${kkmVal}) berhasil ditambahkan.`,
      });
      setEditingSemester({ name: '', kkm: '78', setActive: false });
      if (apiRes.reachable) {
        await onRefresh();
      }
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan periode semester.',
      });
    } finally {
      setSavingSemester(false);
    }
  }

  async function handleSaveSemesterMaterials(
    targetSemester: string,
    nextCodes: string[],
    successText: string
  ) {
    setSavingSemesterMaterials(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/semester-materials',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            semester: targetSemester,
            activeCodes: nextCodes,
          }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error ||
              'Gagal memperbarui status aktif materi per periode.',
          });
          return;
        }
        await onRefresh('config');
      } else {
        const localRes = applySaveSemesterMaterialsCloudLocal(payload, {
          semester: targetSemester,
          activeCodes: nextCodes,
        });
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'config');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: successText,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan pengaturan materi per semester.',
      });
    } finally {
      setSavingSemesterMaterials(false);
    }
  }

  async function handleToggleMaterialForSemester(
    code: string,
    materialName: string
  ) {
    if (!curriculumMaterialSemester.trim()) return;
    const isCurrentlyActive = curriculumActiveCodeSet.has(code);
    if (isCurrentlyActive && curriculumActiveMaterials.length <= 1) {
      setFeedbackBanner({
        type: 'warning',
        text: `Minimal 1 materi inti harus tetap aktif pada periode "${curriculumMaterialSemester}".`,
      });
      return;
    }

    const nextCodes = availableMaterials
      .filter((m) =>
        m.code === code
          ? !isCurrentlyActive
          : curriculumActiveCodeSet.has(m.code)
      )
      .map((m) => m.code);

    if (nextCodes.length === 0) {
      setFeedbackBanner({
        type: 'warning',
        text: `Minimal 1 materi inti harus tetap aktif pada periode "${curriculumMaterialSemester}".`,
      });
      return;
    }

    await handleSaveSemesterMaterials(
      curriculumMaterialSemester,
      nextCodes,
      isCurrentlyActive
        ? `Materi "${materialName}" dinonaktifkan pada periode "${curriculumMaterialSemester}" (${nextCodes.length}/${availableMaterials.length} materi aktif).`
        : `Materi "${materialName}" diaktifkan kembali pada periode "${curriculumMaterialSemester}" (${nextCodes.length}/${availableMaterials.length} materi aktif).`
    );
  }

  async function handleActivateAllMaterialsForSemester() {
    if (!curriculumMaterialSemester.trim() || availableMaterials.length === 0) {
      return;
    }
    const allCodes = availableMaterials.map((m) => m.code);
    await handleSaveSemesterMaterials(
      curriculumMaterialSemester,
      allCodes,
      `Semua ${allCodes.length} materi inti PJOK diaktifkan untuk periode "${curriculumMaterialSemester}".`
    );
  }

  async function handleSaveClassKkm(e: FormEvent) {
    e.preventDefault();
    setSavingClassKkm(true);
    setFeedbackBanner(null);
    const parseKkm = (raw: string, fallback: number) => {
      const n = Number(raw);
      return Number.isFinite(n)
        ? Math.max(0, Math.min(100, Math.round(n)))
        : fallback;
    };
    const nextMap = {
      '7': parseKkm(draftClassKkm['7'], 78),
      '8': parseKkm(draftClassKkm['8'], 75),
      '9': parseKkm(draftClassKkm['9'], 75),
    };
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/class-kkm',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ classKkm: nextMap }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan KKM per tingkat kelas.',
          });
          return;
        }
        await onRefresh('config');
      } else {
        const nextPayload = applySaveClassKkmCloudLocal(payload, nextMap);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(nextPayload, 'config');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: `KKM tingkat kelas diperbarui (Kelas 7: ${nextMap['7']}, Kelas 8: ${nextMap['8']}, Kelas 9: ${nextMap['9']}).`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan KKM per tingkat kelas.',
      });
    } finally {
      setSavingClassKkm(false);
    }
  }

  async function handleResetDefaultCurriculum() {
    setResettingDefaultCurriculum(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/reset-default-curriculum',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menerapkan materi & KKM default.',
          });
          return;
        }
        await onRefresh();
      } else {
        const nextPayload = applyResetDefaultCurriculumCloudLocal(payload);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(nextPayload, 'config');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: '8 Materi Inti PJOK (termasuk Aktifitas Aquatik) & KKM Kelas 7 (78) berhasil diterapkan sebagai default dan disinkronkan.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menerapkan data default.',
      });
    } finally {
      setResettingDefaultCurriculum(false);
    }
  }

  async function handleSaveCurrentAsDefault() {
    setSavingDefaultSnapshot(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        defaultSnapshotInfo?: DefaultSnapshotInfo;
        error?: string;
      }>(
        '/api/admin/default-snapshot',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (!apiRes.reachable) {
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(payload, 'full');
        }
        setFeedbackBanner({
          type: 'success',
          text: `Seluruh data nilai (${grades.length} entri) & siswa (${students.length} siswa) berhasil dicadangkan ke Cloud Firestore.`,
        });
        return;
      }

      if (!apiRes.ok) {
        setFeedbackBanner({
          type: 'error',
          text:
            apiRes.data.error ||
            'Gagal menyimpan kondisi data saat ini sebagai default.',
        });
        return;
      }
      setFeedbackBanner({
        type: 'success',
        text: `Data nilai (${apiRes.data.defaultSnapshotInfo?.gradesCount ?? grades.length} entri) & siswa (${apiRes.data.defaultSnapshotInfo?.studentsCount ?? students.length} siswa) saat ini berhasil disimpan sebagai Default Portal.`,
      });
      await onRefresh('pull');
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan snapshot default.',
      });
    } finally {
      setSavingDefaultSnapshot(false);
    }
  }

  async function handleResetDefaultAll(factoryReset = false) {
    setResettingDefaultAll(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        restoredFromCustomDefault?: boolean;
        studentsCount?: number;
        gradesCount?: number;
        error?: string;
      }>(
        '/api/admin/reset-default-all',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ factoryReset }),
        },
        isCloudAdminToken(token)
      );

      if (!apiRes.reachable) {
        setConfirmResetAll(false);
        setFeedbackBanner({
          type: 'error',
          text: 'Reset penuh ke setelan awal pabrik hanya tersedia saat terhubung ke server utama portal.',
        });
        return;
      }

      if (!apiRes.ok) {
        setFeedbackBanner({
          type: 'error',
          text: apiRes.data.error || 'Gagal mereset seluruh data ke default.',
        });
        return;
      }
      setConfirmResetAll(false);
      setFeedbackBanner({
        type: 'success',
        text: apiRes.data.restoredFromCustomDefault
          ? `Seluruh data berhasil dipulihkan ke Default Hasil Import (${apiRes.data.studentsCount ?? students.length} siswa, ${apiRes.data.gradesCount ?? 0} entri nilai) dan disinkronkan.`
          : 'Seluruh data portal (8 Materi Inti PJOK, KKM Kelas 7 = 78, 224 siswa dengan nilai awal 75) berhasil direset ke setelan awal pabrik.',
      });
      await onRefresh('full');
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mereset seluruh data ke default.',
      });
    } finally {
      setResettingDefaultAll(false);
    }
  }

  async function handleActivateSemester(name: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/semesters',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name, setActive: true }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal mengaktifkan semester.',
          });
          return;
        }
        await onRefresh('config');
      } else {
        const localRes = applySaveSemesterCloudLocal(payload, {
          name,
          setActive: true,
        });
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'config');
        }
      }

      setSemesterFilter(name);
      setFeedbackBanner({
        type: 'success',
        text: `Periode "${name}" ditetapkan sebagai Semester Aktif portal.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengaktifkan semester.',
      });
    }
  }

  async function handleDeleteSemester(name: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        activeSemester?: string;
      }>(
        '/api/admin/semesters/delete',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name }),
        },
        isCloudAdminToken(token)
      );

      let nextActiveSemester: string | undefined;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus semester.',
          });
          return;
        }
        nextActiveSemester = apiRes.data.activeSemester;
        await onRefresh();
      } else {
        const localRes = applyDeleteSemesterCloudLocal(payload, name);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        nextActiveSemester = localRes.activeSemester;
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'config');
        }
      }

      if (editingSemester.originalName === name) {
        setEditingSemester({ name: '', kkm: '78', setActive: false });
      }
      if (semesterFilter === name && nextActiveSemester) {
        setSemesterFilter(nextActiveSemester);
      }
      if (curriculumMaterialSemester === name && nextActiveSemester) {
        setCurriculumMaterialSemester(nextActiveSemester);
      }
      setFeedbackBanner({
        type: 'success',
        text: `Periode "${name}" dihapus dari daftar semester.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus semester.',
      });
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setFeedbackBanner(null);
    try {
      let preparedSettings = { ...draftSettings };
      if (isFirebaseAdminReady()) {
        const [safeLogoUrl, safeHeroImageUrl] = await Promise.all([
          uploadMediaAssetIfDataUrl(draftSettings.logoUrl, 'logo'),
          uploadMediaAssetIfDataUrl(
            draftSettings.heroImageUrl || DEFAULT_HERO_IMAGE_URL,
            'hero'
          ),
        ]);
        preparedSettings = {
          ...preparedSettings,
          logoUrl: safeLogoUrl,
          heroImageUrl: safeHeroImageUrl,
        };
      }

      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/settings',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(preparedSettings),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan pengaturan portal.',
          });
          return;
        }
        await onRefresh('config');
      } else {
        const nextPayload = applySaveSettingsCloudLocal(
          payload,
          preparedSettings
        );
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(nextPayload, 'config');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: `Pengaturan portal, logo sekolah, dan foto banner beranda berhasil diperbarui${isFirebaseAdminReady() ? ' dan disinkronkan ke Cloud Firestore' : ''}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pengaturan atau logo ke cloud.',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveExamSettings(e: FormEvent) {
    e.preventDefault();
    setSavingExamSettings(true);
    setFeedbackBanner(null);
    try {
      const normalized = normalizeExamSettings(draftExamSettings);
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/exam/settings',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(normalized),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error || 'Gagal menyimpan pengaturan latihan ujian.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applySaveExamSettingsCloudLocal(payload, normalized);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: `Pengaturan Latihan Soal Ujian disimpan (${normalized.questionCount} soal muncul, ${normalized.durationMinutes} menit, ${normalized.isPublished ? 'Tampil di Dashboard' : 'Disembunyikan (Hide)'})${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan pengaturan latihan ujian.',
      });
    } finally {
      setSavingExamSettings(false);
    }
  }

  async function handleToggleExamVisibility(nextVisible: boolean) {
    setSavingExamSettings(true);
    setFeedbackBanner(null);
    setDraftExamSettings((prev) => ({
      ...prev,
      isPublished: nextVisible,
    }));
    try {
      const normalized = normalizeExamSettings({
        ...examSettings,
        ...draftExamSettings,
        isPublished: nextVisible,
      });
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/exam/settings',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(normalized),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error ||
              'Gagal mengubah visibilitas menu Latihan Soal di Dashboard.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applySaveExamSettingsCloudLocal(payload, normalized);
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: nextVisible
          ? `Menu Latihan Soal Ujian sekarang DITAMPILKAN di Dashboard Publik${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`
          : `Menu Latihan Soal Ujian sekarang DISEMBUNYIKAN (Hide) dari Dashboard Publik & navigasi pengunjung${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengubah status tampil/sembunyi Latihan Soal.',
      });
    } finally {
      setSavingExamSettings(false);
    }
  }

  async function handleSaveExamQuestion(e: FormEvent) {
    e.preventDefault();
    setSavingExamQuestion(true);
    setFeedbackBanner(null);
    try {
      const reqBody = {
        id: editingExamQuestion.id,
        topic: editingExamQuestion.topic,
        question: editingExamQuestion.question,
        options: [
          editingExamQuestion.optionA,
          editingExamQuestion.optionB,
          editingExamQuestion.optionC,
          editingExamQuestion.optionD,
        ],
        correctIndex: editingExamQuestion.correctIndex,
        explanation: editingExamQuestion.explanation,
      };
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/exam/questions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqBody),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan soal ujian.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applySaveExamQuestionCloudLocal(payload, reqBody);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      const wasEdit = Boolean(editingExamQuestion.id);
      setEditingExamQuestion({
        topic: editingExamQuestion.topic || 'Sepak Bola',
        question: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctIndex: 0,
        explanation: '',
      });
      setFeedbackBanner({
        type: 'success',
        text: wasEdit
          ? 'Soal ujian berhasil diperbarui dan disinkronkan.'
          : 'Soal ujian baru berhasil ditambahkan ke bank soal.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan soal ujian.',
      });
    } finally {
      setSavingExamQuestion(false);
    }
  }

  async function handleDeleteExamQuestion(qId: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/exam/questions/${encodeURIComponent(qId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus soal ujian.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applyDeleteExamQuestionCloudLocal(payload, qId);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      if (editingExamQuestion.id === qId) {
        setEditingExamQuestion({
          topic: 'Sepak Bola',
          question: '',
          optionA: '',
          optionB: '',
          optionC: '',
          optionD: '',
          correctIndex: 0,
          explanation: '',
        });
      }
      setConfirmDeleteExamId(null);
      setFeedbackBanner({
        type: 'success',
        text: 'Soal ujian dihapus dari bank soal dan disinkronkan.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus soal ujian.',
      });
    }
  }

  function handleResetLmsDraft() {
    setEditingLmsModule({
      id: undefined,
      order: lmsModules.length + 1,
      topic: 'Bola Basket',
      title: '',
      summary: '',
      lk1Title: '',
      lk1Content: '',
      lk1MinReadSeconds: 15,
      lk1Points: 50,
      lk2Title: '',
      lk2QuestionCount: MIN_LMS_LK2_QUESTIONS,
      lk2DurationMinutes: 15,
      lk2Points: 100,
      lk2MinPassScore: 70,
      isPublished: true,
    });
    setEditingLmsQuestion({
      id: undefined,
      topic: 'Bola Basket',
      question: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctIndex: 0,
      explanation: '',
    });
  }

  function handleSelectLmsModuleForEdit(mod: LmsModule, scrollToQuestions = false) {
    setEditingLmsModule({
      id: mod.id,
      order: mod.order,
      topic: mod.topic,
      title: mod.title,
      summary: mod.summary,
      lk1Title: mod.lk1Title,
      lk1Content: mod.lk1Content,
      lk1MinReadSeconds: mod.lk1MinReadSeconds,
      lk1Points: mod.lk1Points,
      lk2Title: mod.lk2Title,
      lk2QuestionCount: Math.max(MIN_LMS_LK2_QUESTIONS, mod.lk2QuestionCount),
      lk2DurationMinutes: mod.lk2DurationMinutes,
      lk2Points: mod.lk2Points,
      lk2MinPassScore: mod.lk2MinPassScore,
      isPublished: mod.isPublished,
    });
    setEditingLmsQuestion({
      id: undefined,
      topic: mod.topic || mod.title,
      question: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctIndex: 0,
      explanation: '',
    });
    setConfirmDeleteLmsQuestionId(null);
    window.setTimeout(() => {
      const target = scrollToQuestions
        ? lmsQuestionsSectionRef.current
        : lmsEditorRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  async function handleSaveLmsQuestion(e: FormEvent) {
    e.preventDefault();
    setSavingLmsQuestion(true);
    setFeedbackBanner(null);
    const activeTopic =
      editingLmsQuestion.topic.trim() ||
      editingLmsModule.topic.trim() ||
      editingLmsModule.title.trim() ||
      'Umum PJOK';
    try {
      const reqBody = {
        id: editingLmsQuestion.id,
        topic: activeTopic,
        question: editingLmsQuestion.question,
        options: [
          editingLmsQuestion.optionA,
          editingLmsQuestion.optionB,
          editingLmsQuestion.optionC,
          editingLmsQuestion.optionD,
        ],
        correctIndex: editingLmsQuestion.correctIndex,
        explanation: editingLmsQuestion.explanation,
      };
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/exam/questions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqBody),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan soal modul LMS.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applySaveExamQuestionCloudLocal(payload, reqBody);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      const wasEdit = Boolean(editingLmsQuestion.id);
      setEditingLmsQuestion({
        id: undefined,
        topic: activeTopic,
        question: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctIndex: 0,
        explanation: '',
      });
      setFeedbackBanner({
        type: 'success',
        text: wasEdit
          ? `Soal & pembahasan topik "${activeTopic}" berhasil diperbarui (tersinkron ke LK 2 & Bank Soal).`
          : `Soal baru topik "${activeTopic}" berhasil ditambahkan ke LK 2 & Bank Soal.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan soal modul LMS.',
      });
    } finally {
      setSavingLmsQuestion(false);
    }
  }

  async function handleDeleteLmsQuestion(qId: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/exam/questions/${encodeURIComponent(qId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus soal modul LMS.',
          });
          return;
        }
        await onRefresh('exam');
      } else {
        const localRes = applyDeleteExamQuestionCloudLocal(payload, qId);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'exam');
        }
      }

      if (editingLmsQuestion.id === qId) {
        setEditingLmsQuestion({
          id: undefined,
          topic: editingLmsModule.topic || 'Bola Basket',
          question: '',
          optionA: '',
          optionB: '',
          optionC: '',
          optionD: '',
          correctIndex: 0,
          explanation: '',
        });
      }
      setConfirmDeleteLmsQuestionId(null);
      setFeedbackBanner({
        type: 'success',
        text: 'Soal dihapus dari modul LMS & Bank Soal Ujian.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus soal modul LMS.',
      });
    }
  }

  async function handleSaveLmsModule(e: FormEvent) {
    e.preventDefault();
    setSavingLmsModule(true);
    setFeedbackBanner(null);
    try {
      const reqBody = {
        ...editingLmsModule,
        lk2QuestionCount: Math.max(
          MIN_LMS_LK2_QUESTIONS,
          Number(editingLmsModule.lk2QuestionCount) || MIN_LMS_LK2_QUESTIONS
        ),
      };
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/lms/modules',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqBody),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyimpan modul LMS.',
          });
          return;
        }
        await onRefresh('lms');
      } else {
        const localRes = applySaveLmsModuleCloudLocal(payload, reqBody);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'lms');
        }
      }

      const wasEdit = Boolean(editingLmsModule.id);
      handleResetLmsDraft();
      setFeedbackBanner({
        type: 'success',
        text: wasEdit
          ? 'Modul LMS (LK 1 & LK 2) beserta pengaturan poin berhasil diperbarui.'
          : 'Modul LMS baru berhasil ditambahkan dan dipublikasikan ke akun siswa.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyimpan modul LMS.',
      });
    } finally {
      setSavingLmsModule(false);
    }
  }

  async function handleToggleLmsStudentMenuVisibility(nextVisible: boolean) {
    setSavingLmsVisibility(true);
    setFeedbackBanner(null);
    setDraftSettings((prev) => ({
      ...prev,
      lmsMenuEnabled: nextVisible,
    }));
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/lms/visibility',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ studentMenuEnabled: nextVisible }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error ||
              'Gagal mengubah visibilitas menu LMS untuk akun siswa.',
          });
          return;
        }
        await onRefresh('lms');
      } else {
        const nextPayload = applySetLmsMenuVisibilityCloudLocal(
          payload,
          nextVisible
        );
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(nextPayload, 'lms');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: nextVisible
          ? `Menu LMS sekarang DITAMPILKAN di portal akun siswa${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`
          : `Menu LMS sekarang DISEMBUNYIKAN (Hide) dari portal akun siswa${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengubah visibilitas menu LMS untuk akun siswa.',
      });
    } finally {
      setSavingLmsVisibility(false);
    }
  }

  async function handleToggleLmsModulePublish(mod: LmsModule) {
    setSavingLmsModule(true);
    setFeedbackBanner(null);
    try {
      const reqBody: LmsModule = {
        ...mod,
        isPublished: !mod.isPublished,
        updatedAt: new Date().toISOString(),
      };
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/lms/modules',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reqBody),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal mengubah status modul LMS.',
          });
          return;
        }
        await onRefresh('lms');
      } else {
        const localRes = applySaveLmsModuleCloudLocal(payload, reqBody);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'lms');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: reqBody.isPublished
          ? `Modul LMS "${mod.title}" sekarang TAMPIL di akun siswa.`
          : `Modul LMS "${mod.title}" sekarang DISEMBUNYIKAN dari akun siswa.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengubah visibilitas modul LMS.',
      });
    } finally {
      setSavingLmsModule(false);
    }
  }

  async function handleDeleteLmsModule(moduleId: string) {
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        `/api/admin/lms/modules/${encodeURIComponent(moduleId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menghapus modul LMS.',
          });
          return;
        }
        await onRefresh('lms');
      } else {
        const localRes = applyDeleteLmsModuleCloudLocal(payload, moduleId);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(localRes.nextPayload, 'lms');
        }
      }

      if (editingLmsModule.id === moduleId) {
        handleResetLmsDraft();
      }
      setConfirmDeleteLmsId(null);
      setFeedbackBanner({
        type: 'success',
        text: 'Modul LMS dihapus dan disinkronkan.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus modul LMS.',
      });
    }
  }

  async function handleRefreshLmsRecapNow() {
    setLmsRecapRefreshing(true);
    try {
      if (!isCloudAdminToken(token)) {
        await fetchLatestLmsRecap();
      }
      const shardProgress =
        await fetchLmsRecapShardsFromCloud(studentIdentityList);
      if (Object.keys(shardProgress).length > 0) {
        onLmsProgressSync?.(shardProgress, 'merge');
      }
      setLmsRecapLastSyncedAt(new Date());
      if (cloudConnected || isCloudAdminToken(token)) {
        await onRefresh('pull');
        setLmsRecapLastSyncedAt(new Date());
      }
    } finally {
      setLmsRecapRefreshing(false);
    }
  }

  async function handleResetStudentLmsModule(
    studentId: string,
    moduleId: string
  ) {
    const opKey = `${studentId}::${moduleId}`;
    setResettingLmsKey(opKey);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        studentLmsProgress?: Record<string, Record<string, LmsModuleProgress>>;
      }>(
        '/api/admin/lms/reset-progress',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ studentId, moduleId }),
        },
        isCloudAdminToken(token)
      );

      const localRes = applyResetStudentLmsModuleCloudLocal(
        payload,
        studentId,
        moduleId
      );
      if (!localRes.ok) {
        setFeedbackBanner({ type: 'error', text: localRes.error });
        return;
      }

      let nextPayloadToCommit = localRes.nextPayload;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal mereset hasil LMS siswa.',
          });
          return;
        }
        if (apiRes.data.studentLmsProgress) {
          const localMap = localRes.nextPayload.studentLmsProgress ?? {};
          const serverMap = apiRes.data.studentLmsProgress;
          const mergedAll: Record<string, Record<string, LmsModuleProgress>> = {};
          const allIds = new Set([
            ...Object.keys(localMap),
            ...Object.keys(serverMap),
          ]);
          allIds.forEach((sId) => {
            mergedAll[sId] = mergeStudentLmsProgressMaps(
              localMap[sId],
              serverMap[sId]
            );
          });
          const targetModList = normalizeLmsModuleList(lmsModules);
          nextPayloadToCommit = {
            ...localRes.nextPayload,
            studentLmsProgress: mergedAll,
            students: localRes.nextPayload.students.map((stu) => {
              const sum = computeStudentLmsSummary(
                targetModList,
                mergedAll[stu.id]
              );
              return {
                ...stu,
                lmsPoints: sum.totalPoints,
                lmsCompletedLk1: sum.completedLk1Count,
                lmsCompletedLk2: sum.completedLk2Count,
              };
            }),
          };
        }
      }

      const targetStu = students.find((s) => s.id === studentId);
      if (targetStu?.nis) {
        const directCloudReset = await saveStudentLmsProgressToCloud({
          nis: targetStu.nis,
          studentId: targetStu.id,
          progressMap:
            nextPayloadToCommit.studentLmsProgress?.[studentId] ?? {},
        });
        if (!directCloudReset.synced && !isFirebaseAdminReady()) {
          setFeedbackBanner({
            type: 'error',
            text: `Reset tersimpan di server lokal, namun sinkron Firestore gagal: ${directCloudReset.reason || 'periksa koneksi internet.'}`,
          });
          return;
        }
      }

      if ((cloudConnected || isFirebaseAdminReady()) && onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayloadToCommit, 'lms_progress', [
          studentId,
        ]);
      } else if (onLmsProgressSync && nextPayloadToCommit.studentLmsProgress) {
        onLmsProgressSync(nextPayloadToCommit.studentLmsProgress, 'merge');
      }

      setConfirmResetLmsKey(null);
      setLmsRecapLastSyncedAt(new Date());
      const stuName = targetStu?.name || 'Siswa';
      const modTitle =
        moduleId === 'ALL'
          ? 'seluruh modul LMS'
          : lmsModules.find((m) => m.id === moduleId)?.title || 'modul LMS';
      setFeedbackBanner({
        type: 'success',
        text: `Hasil ${modTitle} milik ${stuName} berhasil di-reset dan disinkronkan langsung ke Firebase/Firestore secara real-time.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mereset hasil modul LMS siswa.',
      });
    } finally {
      setResettingLmsKey(null);
    }
  }

  async function handleRefreshFutsalRegistrations() {
    setRefreshingFutsal(true);
    setFeedbackBanner(null);
    try {
      const [apiRes, cloudList] = await Promise.all([
        tryJsonApiFetchWithRetry<{ registrations?: FutsalRegistrationRecord[] }>(
          '/api/admin/futsal-registrations',
          { headers: { Authorization: `Bearer ${token}` } },
          isCloudAdminToken(token)
        ),
        isFirebaseAdminReady()
          ? fetchFutsalRegistrationsFromCloud().catch(() => [])
          : Promise.resolve([] as FutsalRegistrationRecord[]),
      ]);

      const serverList =
        apiRes.reachable && apiRes.ok && Array.isArray(apiRes.data?.registrations)
          ? apiRes.data.registrations
          : [];
      const localList = readLocalFutsalRegistrations();

      const merged = mergeFutsalRegistrationLists(
        cloudList,
        mergeFutsalRegistrationLists(serverList, localList)
      );
      saveLocalFutsalRegistrations(merged);

      const nextPayload: AdminDashboardPayload = {
        ...payload,
        futsalRegistrations: merged,
      };
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'futsal');
      }
      setFeedbackBanner({
        type: 'success',
        text: `Data pendaftar ekstrakurikuler Futsal diperbarui (${merged.length} peserta).`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menyegarkan data ekstrakurikuler Futsal.',
      });
    } finally {
      setRefreshingFutsal(false);
    }
  }

  async function handleSaveFutsalRegistration(input: {
    id?: string;
    fullName: string;
    className: string;
    category: FutsalGenderCategory;
  }): Promise<{ ok: boolean; error?: string }> {
    setSavingFutsal(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        registration?: FutsalRegistrationRecord;
        registrations?: FutsalRegistrationRecord[];
      }>(
        input.id
          ? `/api/admin/futsal-registrations/${encodeURIComponent(input.id)}`
          : '/api/admin/futsal-registrations',
        {
          method: input.id ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fullName: input.fullName,
            className: input.className,
            category: input.category,
          }),
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      if (apiRes.reachable) {
        if (!apiRes.ok || !Array.isArray(apiRes.data?.registrations)) {
          return {
            ok: false,
            error:
              apiRes.data?.error || 'Gagal menyimpan data peserta Futsal.',
          };
        }
        saveLocalFutsalRegistrations(apiRes.data.registrations);
        nextPayload = {
          ...payload,
          futsalRegistrations: apiRes.data.registrations,
        };
      } else {
        const localRes = applySaveFutsalRegistrationCloudLocal(payload, {
          id: input.id,
          fullName: input.fullName,
          className: input.className,
          category: input.category,
          source: 'admin',
        });
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        const cloudRes = await onCommitCloudPayload(nextPayload, 'futsal');
        setFeedbackBanner({
          type: cloudRes.cloudSynced ? 'success' : 'warning',
          text: input.id
            ? `Data ${input.fullName} berhasil diperbarui.`
            : `Peserta ${input.fullName} berhasil ditambahkan ke database Futsal.`,
        });
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyimpan data peserta Futsal.',
      };
    } finally {
      setSavingFutsal(false);
    }
  }

  async function handleDeleteFutsalRegistration(id: string) {
    setSavingFutsal(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        registrations?: FutsalRegistrationRecord[];
      }>(
        `/api/admin/futsal-registrations/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      if (apiRes.reachable) {
        if (!apiRes.ok || !Array.isArray(apiRes.data?.registrations)) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data?.error || 'Gagal menghapus data peserta Futsal.',
          });
          return;
        }
        saveLocalFutsalRegistrations(apiRes.data.registrations);
        nextPayload = {
          ...payload,
          futsalRegistrations: apiRes.data.registrations,
        };
      } else {
        const localRes = applyDeleteFutsalRegistrationCloudLocal(payload, id);
        if (!localRes.ok) {
          setFeedbackBanner({ type: 'error', text: localRes.error });
          return;
        }
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'futsal');
      }
      setFeedbackBanner({
        type: 'success',
        text: 'Data pendaftar ekstrakurikuler Futsal berhasil dihapus.',
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal menghapus data pendaftar Futsal.',
      });
    } finally {
      setSavingFutsal(false);
    }
  }

  async function handleToggleFutsalVisibility(nextVisible: boolean) {
    setSavingFutsalVisibility(true);
    setFeedbackBanner(null);
    setDraftSettings((prev) => ({
      ...prev,
      futsalMenuEnabled: nextVisible,
    }));
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/futsal/visibility',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ futsalMenuEnabled: nextVisible }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text:
              apiRes.data.error ||
              'Gagal mengubah visibilitas halaman Ekskul Futsal.',
          });
          return;
        }
        await onRefresh('config');
      } else {
        const nextPayload = applySetFutsalMenuVisibilityCloudLocal(
          payload,
          nextVisible
        );
        if (onCommitCloudPayload) {
          await onCommitCloudPayload(nextPayload, 'config');
        }
      }

      setFeedbackBanner({
        type: 'success',
        text: nextVisible
          ? `Halaman Ekskul Futsal sekarang DITAMPILKAN di portal publik & akun siswa${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`
          : `Halaman Ekskul Futsal sekarang DISEMBUNYIKAN (Hide) dari portal publik & akun siswa${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengubah visibilitas halaman Ekskul Futsal.',
      });
    } finally {
      setSavingFutsalVisibility(false);
    }
  }

  async function handleRefreshSchedules() {
    setRefreshingSchedule(true);
    try {
      await onRefresh('schedule');
    } finally {
      setRefreshingSchedule(false);
    }
  }

  async function handleToggleScheduleVisibility(nextVisible: boolean) {
    setSavingScheduleVisibility(true);
    setFeedbackBanner(null);
    setDraftSettings((prev) => ({
      ...prev,
      pjokScheduleMenuEnabled: nextVisible,
    }));
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{ error?: string }>(
        '/api/admin/schedule/visibility',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ pjokScheduleMenuEnabled: nextVisible }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable && !apiRes.ok) {
        setFeedbackBanner({
          type: 'error',
          text:
            apiRes.data?.error ||
            'Gagal mengubah visibilitas jadwal PJOK di halaman publik.',
        });
        return;
      }

      const nextPayload = applySetPjokScheduleVisibilityCloudLocal(
        payload,
        nextVisible
      );
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'schedule');
      } else {
        await onRefresh('schedule');
      }

      setFeedbackBanner({
        type: 'success',
        text: nextVisible
          ? `Jadwal Pelajaran PJOK sekarang DITAMPILKAN di halaman publik${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`
          : `Jadwal Pelajaran PJOK sekarang DISEMBUNYIKAN (Hide) dari halaman publik${isFirebaseAdminReady() ? ' & disinkronkan ke Cloud' : ''}.`,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Gagal mengubah visibilitas jadwal pelajaran PJOK.',
      });
    } finally {
      setSavingScheduleVisibility(false);
    }
  }

  async function handleSaveScheduleEntry(
    input: Partial<PjokScheduleEntry> & {
      className: string;
      day: PjokScheduleDay;
      startTime: string;
      endTime: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingSchedule(true);
    setFeedbackBanner(null);
    try {
      const isEditing = Boolean(input.id);
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        entries?: PjokScheduleEntry[];
      }>(
        isEditing
          ? `/api/admin/schedule/${encodeURIComponent(input.id!)}`
          : '/api/admin/schedule',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error: apiRes.data?.error || 'Gagal menyimpan jadwal PJOK ke server.',
          };
        }
        const resolvedEntries = Array.isArray(apiRes.data?.entries)
          ? normalizePjokScheduleList(apiRes.data.entries)
          : pjokSchedules;
        nextPayload = {
          ...payload,
          pjokSchedules: resolvedEntries,
        };
      } else {
        const localRes = applySavePjokScheduleEntryCloudLocal(payload, input);
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'schedule');
      } else {
        await onRefresh('schedule');
      }

      setFeedbackBanner({
        type: 'success',
        text: isEditing
          ? `Jadwal PJOK kelas ${input.className} (${input.day}) berhasil diperbarui.`
          : `Jadwal PJOK baru untuk kelas ${input.className} (${input.day}) berhasil ditambahkan.`,
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyimpan jadwal pelajaran PJOK.',
      };
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleDeleteScheduleEntry(
    entryId: string
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingSchedule(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        entries?: PjokScheduleEntry[];
      }>(
        `/api/admin/schedule/${encodeURIComponent(entryId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error: apiRes.data?.error || 'Gagal menghapus jadwal PJOK.',
          };
        }
        nextPayload = {
          ...payload,
          pjokSchedules: Array.isArray(apiRes.data?.entries)
            ? normalizePjokScheduleList(apiRes.data.entries)
            : pjokSchedules.filter((e) => e.id !== entryId),
        };
      } else {
        const localRes = applyDeletePjokScheduleEntryCloudLocal(payload, entryId);
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'schedule');
      } else {
        await onRefresh('schedule');
      }
      setFeedbackBanner({
        type: 'success',
        text: 'Entri jadwal pelajaran PJOK berhasil dihapus.',
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menghapus jadwal pelajaran PJOK.',
      };
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleImportScheduleEntries(
    entries: PjokScheduleEntry[],
    mode: 'merge' | 'replace'
  ): Promise<{
    ok: boolean;
    createdCount?: number;
    updatedCount?: number;
    error?: string;
  }> {
    setSavingSchedule(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        createdCount?: number;
        updatedCount?: number;
        entries?: PjokScheduleEntry[];
      }>(
        '/api/admin/schedule/import',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ entries, mode }),
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      let createdCount = 0;
      let updatedCount = 0;

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error:
              apiRes.data?.error || 'Gagal mengimpor jadwal PJOK ke server.',
          };
        }
        createdCount = Number(apiRes.data?.createdCount ?? entries.length);
        updatedCount = Number(apiRes.data?.updatedCount ?? 0);
        nextPayload = {
          ...payload,
          pjokSchedules: Array.isArray(apiRes.data?.entries)
            ? normalizePjokScheduleList(apiRes.data.entries)
            : normalizePjokScheduleList(entries),
        };
      } else {
        const localRes = applyImportPjokSchedulesCloudLocal(
          payload,
          entries,
          mode
        );
        createdCount = localRes.createdCount;
        updatedCount = localRes.updatedCount;
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'schedule');
      } else {
        await onRefresh('schedule');
      }

      setFeedbackBanner({
        type: 'success',
        text: `Impor Excel jadwal PJOK berhasil (${createdCount} baru, ${updatedCount} diperbarui).`,
      });
      return { ok: true, createdCount, updatedCount };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat mengimpor jadwal pelajaran PJOK.',
      };
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleSaveAgendaEntry(
    input: Partial<PjokAgendaEntry> & {
      date: string;
      className: string;
      materialTaught: string;
      presentCount: number;
      teachingNotes?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingAgenda(true);
    setFeedbackBanner(null);
    try {
      const isEditing = Boolean(input.id);
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        entry?: PjokAgendaEntry;
        entries?: PjokAgendaEntry[];
      }>(
        isEditing
          ? `/api/admin/agendas/${encodeURIComponent(input.id!)}`
          : '/api/admin/agendas',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      let savedId = input.id;
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error:
              apiRes.data?.error ||
              'Gagal menyimpan agenda pembelajaran ke server.',
          };
        }
        const resolvedEntries = Array.isArray(apiRes.data?.entries)
          ? normalizePjokAgendaList(apiRes.data.entries)
          : pjokAgendas;
        savedId = apiRes.data?.entry?.id ?? savedId;
        nextPayload = {
          ...payload,
          pjokAgendas: resolvedEntries,
        };
      } else {
        const localRes = applySavePjokAgendaEntryCloudLocal(payload, input);
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        savedId = localRes.entry.id;
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          nextPayload,
          'agendas',
          undefined,
          savedId ? { affectedAgendaIds: [savedId] } : undefined
        );
      } else {
        await onRefresh('agendas');
      }

      setFeedbackBanner({
        type: 'success',
        text: isEditing
          ? `Agenda pembelajaran Kelas ${input.className} (${input.date}) berhasil diperbarui.`
          : `Agenda pembelajaran Kelas ${input.className} (${input.date}) berhasil dicatat.`,
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyimpan agenda pembelajaran.',
      };
    } finally {
      setSavingAgenda(false);
    }
  }

  async function handleDeleteAgendaEntry(
    agendaId: string
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingAgenda(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        entries?: PjokAgendaEntry[];
      }>(
        `/api/admin/agendas/${encodeURIComponent(agendaId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let nextPayload: AdminDashboardPayload;
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error: apiRes.data?.error || 'Gagal menghapus agenda pembelajaran.',
          };
        }
        nextPayload = {
          ...payload,
          pjokAgendas: Array.isArray(apiRes.data?.entries)
            ? normalizePjokAgendaList(apiRes.data.entries)
            : pjokAgendas.filter((a) => a.id !== agendaId),
        };
      } else {
        const localRes = applyDeletePjokAgendaEntryCloudLocal(payload, agendaId);
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        nextPayload = localRes.nextPayload;
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'agendas', undefined, {
          deletedAgendaIds: [agendaId],
        });
      } else {
        await onRefresh('agendas');
      }
      setFeedbackBanner({
        type: 'success',
        text: 'Catatan agenda pembelajaran berhasil dihapus.',
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menghapus agenda pembelajaran.',
      };
    } finally {
      setSavingAgenda(false);
    }
  }

  async function handleSaveTeachingResource(
    input: Partial<TeachingResourceItem> & {
      title: string;
      url: string;
      bookType: TeachingResourceType;
      gradeLevel: TeachingResourceGrade;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingResource(true);
    setFeedbackBanner(null);
    try {
      const isEditing = Boolean(input.id);
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        resources?: TeachingResourceItem[];
      }>(
        isEditing
          ? `/api/admin/teaching-resources/${encodeURIComponent(input.id!)}`
          : '/api/admin/teaching-resources',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        },
        isCloudAdminToken(token)
      );

      let nextResources: TeachingResourceItem[];
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error: apiRes.data?.error || 'Gagal menyimpan sumber ajar.',
          };
        }
        nextResources = Array.isArray(apiRes.data?.resources)
          ? normalizeTeachingResourceList(apiRes.data.resources)
          : teachingResources;
      } else {
        const normalized = normalizeTeachingResourceItem({
          ...input,
          id:
            input.id ||
            `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          isDefault: Boolean(input.isDefault),
          updatedAt: new Date().toISOString(),
        });
        if (!normalized) {
          return { ok: false, error: 'Judul atau URL sumber ajar tidak valid.' };
        }
        nextResources = isEditing
          ? teachingResources.map((r) => (r.id === normalized.id ? normalized : r))
          : [normalized, ...teachingResources];
      }

      saveLocalTeachingResources(nextResources);
      const nextPayload: AdminDashboardPayload = {
        ...payload,
        teachingResources: nextResources,
      };
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'resources', undefined, {
          historyAction: isEditing ? 'Edit Sumber Ajar' : 'Tambah Sumber Ajar',
          historySummary: `${isEditing ? 'Memperbarui' : 'Menambahkan'} sumber ajar "${input.title}".`,
        });
      }
      setFeedbackBanner({
        type: 'success',
        text: isEditing
          ? `Sumber ajar "${input.title}" berhasil diperbarui.`
          : `Sumber ajar "${input.title}" berhasil ditambahkan.`,
      });
      return { ok: true };
    } finally {
      setSavingResource(false);
    }
  }

  async function handleDeleteTeachingResource(
    id: string
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingResource(true);
    setFeedbackBanner(null);
    try {
      const target = teachingResources.find((r) => r.id === id);
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        resources?: TeachingResourceItem[];
      }>(
        `/api/admin/teaching-resources/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let nextResources: TeachingResourceItem[];
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return { ok: false, error: apiRes.data?.error || 'Gagal menghapus sumber ajar.' };
        }
        nextResources = Array.isArray(apiRes.data?.resources)
          ? normalizeTeachingResourceList(apiRes.data.resources)
          : teachingResources.filter((r) => r.id !== id);
      } else {
        nextResources = teachingResources.filter((r) => r.id !== id);
      }

      saveLocalTeachingResources(nextResources);
      const nextPayload: AdminDashboardPayload = {
        ...payload,
        teachingResources: nextResources,
      };
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'resources', undefined, {
          deletedResourceIds: [id],
          historyAction: 'Hapus Sumber Ajar',
          historySummary: `Menghapus sumber ajar "${target?.title || id}".`,
        });
      }
      setFeedbackBanner({
        type: 'success',
        text: 'Sumber ajar berhasil dihapus.',
      });
      return { ok: true };
    } finally {
      setSavingResource(false);
    }
  }

  async function handleResetTeachingResources(): Promise<{ ok: boolean; error?: string }> {
    setSavingResource(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        resources?: TeachingResourceItem[];
      }>(
        '/api/admin/teaching-resources/reset-defaults',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let nextResources: TeachingResourceItem[];
      if (apiRes.reachable && apiRes.ok && Array.isArray(apiRes.data?.resources)) {
        nextResources = normalizeTeachingResourceList(apiRes.data.resources);
      } else {
        const defaults = createDefaultTeachingResources();
        const custom = teachingResources.filter((r) => !r.isDefault);
        nextResources = [...defaults, ...custom];
      }

      saveLocalTeachingResources(nextResources);
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          { ...payload, teachingResources: nextResources },
          'resources',
          undefined,
          {
            historyAction: 'Reset Buku Bawaan',
            historySummary: 'Memulihkan katalog buku resmi PJOK Kurikulum Merdeka.',
          }
        );
      }
      setFeedbackBanner({
        type: 'success',
        text: 'Daftar buku resmi PJOK Kurikulum Merdeka berhasil dipulihkan.',
      });
      return { ok: true };
    } finally {
      setSavingResource(false);
    }
  }

  async function handleAskAiReference(params: {
    prompt: string;
    gradeLevel: TeachingResourceGrade;
    materialName?: string;
    topic?: string;
  }): Promise<{ ok: boolean; record?: AiReferenceRecord; error?: string }> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken().catch(() => '');
        if (idToken) {
          headers['X-Firebase-Id-Token'] = idToken;
        }
      }

      const res = await fetch('/api/admin/ai/teaching-reference', {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          error: 'Server AI sedang tidak tersedia. Pastikan aplikasi berjalan dengan server backend.',
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        record?: AiReferenceRecord;
        aiReferences?: AiReferenceRecord[];
      };
      if (!res.ok || !data.record) {
        return {
          ok: false,
          error: data.error || 'Gagal mendapatkan referensi ajar dari AI.',
        };
      }

      const nextRefs = normalizeAiReferenceList([
        data.record,
        ...aiReferences.filter((r) => r.id !== data.record!.id),
      ]);
      saveLocalAiReferences(nextRefs);
      if (isFirebaseAdminReady()) {
        await syncAiReferenceToCloud(data.record).catch(() => undefined);
      }
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          { ...payload, aiReferenceHistory: nextRefs },
          'ai_refs'
        );
      }
      return { ok: true, record: data.record };
    } catch {
      return {
        ok: false,
        error: 'Gagal terhubung ke layanan AI referensi ajar. Periksa koneksi Anda.',
      };
    }
  }

  async function handleDeleteAiReference(
    id: string
  ): Promise<{ ok: boolean; error?: string }> {
    const nextRefs = aiReferences.filter((r) => r.id !== id);
    saveLocalAiReferences(nextRefs);
    if (isFirebaseAdminReady()) {
      await deleteAiReferenceFromCloud(id).catch(() => undefined);
    }
    if (!isCloudAdminToken(token)) {
      void fetch(`/api/admin/ai/teaching-reference/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    if (onCommitCloudPayload) {
      await onCommitCloudPayload(
        { ...payload, aiReferenceHistory: nextRefs },
        'ai_refs'
      );
    }
    setFeedbackBanner({
      type: 'success',
      text: 'Catatan referensi AI berhasil dihapus.',
    });
    return { ok: true };
  }

  async function handleSaveLessonPlan(
    planInput: LessonPlanRecord
  ): Promise<{ ok: boolean; plan?: LessonPlanRecord; error?: string }> {
    const normalized = normalizeLessonPlanRecord({
      ...planInput,
      updatedAt: new Date().toISOString(),
    });
    if (!normalized) {
      return { ok: false, error: 'Judul RPP dan Materi Inti wajib diisi.' };
    }
    setSavingLessonPlan(true);
    try {
      const existing = lessonPlans.find((item) => item.id === normalized.id);
      const saved: LessonPlanRecord = {
        ...normalized,
        createdAt: existing?.createdAt || normalized.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const nextPlans = normalizeLessonPlanList([
        saved,
        ...lessonPlans.filter((item) => item.id !== saved.id),
      ]);
      saveLocalLessonPlans(nextPlans);

      if (isFirebaseAdminReady()) {
        await syncLessonPlanToCloud(saved).catch(() => undefined);
      }
      if (!isCloudAdminToken(token)) {
        void fetch('/api/admin/lesson-plans', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(saved),
        }).catch(() => undefined);
      }
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          { ...payload, lessonPlans: nextPlans },
          'lesson_plans'
        );
      }
      return { ok: true, plan: saved };
    } finally {
      setSavingLessonPlan(false);
    }
  }

  async function handleDeleteLessonPlan(
    id: string
  ): Promise<{ ok: boolean; error?: string }> {
    const nextPlans = lessonPlans.filter((item) => item.id !== id);
    saveLocalLessonPlans(nextPlans);
    if (isFirebaseAdminReady()) {
      await deleteLessonPlanFromCloud(id).catch(() => undefined);
    }
    if (!isCloudAdminToken(token)) {
      void fetch(`/api/admin/lesson-plans/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    if (onCommitCloudPayload) {
      await onCommitCloudPayload(
        { ...payload, lessonPlans: nextPlans },
        'lesson_plans'
      );
    }
    return { ok: true };
  }

  async function handleGenerateAiLessonPlan(params: {
    gradeLevel: TeachingResourceGrade;
    materialCode?: string;
    materialName: string;
    materialDescription?: string;
    kktp?: number;
    duration: string;
    meetingCount: string;
    learningModel: string;
    customNotes?: string;
  }): Promise<{ ok: boolean; draft?: LessonPlanRecord; error?: string }> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken().catch(() => '');
        if (idToken) {
          headers['X-Firebase-Id-Token'] = idToken;
        }
      }
      const res = await fetch('/api/admin/ai/generate-rpp', {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          error: 'Server AI sedang tidak tersedia. Pastikan aplikasi berjalan dengan server backend.',
        };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        draft?: LessonPlanRecord;
        error?: string;
      };
      if (!res.ok || !data.draft) {
        return {
          ok: false,
          error: data.error || 'Gagal menyusun RPP otomatis dengan AI.',
        };
      }
      const normalized = normalizeLessonPlanRecord(data.draft);
      if (!normalized) {
        return { ok: false, error: 'Hasil RPP dari AI belum lengkap.' };
      }
      return { ok: true, draft: normalized };
    } catch {
      return {
        ok: false,
        error: 'Gagal terhubung ke layanan AI pembuat RPP. Periksa koneksi Anda.',
      };
    }
  }

  async function handleRestoreHistory(
    entry: ChangeHistoryEntry
  ): Promise<{ ok: boolean; error?: string }> {
    const snapshot = parseHistorySnapshot(entry);
    if (!snapshot) {
      return {
        ok: false,
        error: 'Entri riwayat ini tidak memiliki salinan pemulihan yang valid.',
      };
    }
    setRestoringHistoryId(entry.id);
    setFeedbackBanner(null);
    try {
      const { nextPayload, touchedScopes } = applySnapshotToPayload(payload, snapshot);
      if (touchedScopes.length === 0) {
        return {
          ok: false,
          error: 'Tidak ada data yang dapat dikembalikan dari entri riwayat ini.',
        };
      }

      if (!isCloudAdminToken(token)) {
        const apiRes = await tryJsonApiFetchWithRetry<{ ok?: boolean; error?: string }>(
          '/api/admin/history/restore',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ revisionId: entry.id }),
          },
          false
        );
        if (apiRes.reachable && !apiRes.ok) {
          return {
            ok: false,
            error: apiRes.data?.error || 'Gagal memulihkan data di server.',
          };
        }
      }

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(nextPayload, 'restore', undefined, {
          historyAction: 'Pulihkan Riwayat',
          historySummary: `Mengembalikan data ke kondisi sebelum: "${entry.action}".`,
        });
      } else {
        await onRefresh('full');
      }

      setFeedbackBanner({
        type: 'success',
        text: `Data berhasil dikembalikan ke kondisi sebelum "${entry.action}". Kondisi sebelumnya sudah dicadangkan otomatis.`,
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat mengembalikan data.',
      };
    } finally {
      setRestoringHistoryId(null);
    }
  }

  async function handleDeleteHistoryEntry(
    id: string
  ): Promise<{ ok: boolean; error?: string }> {
    const nextHistory = changeHistory.filter((h) => h.id !== id);
    saveLocalChangeHistory(nextHistory);
    if (isFirebaseAdminReady()) {
      await deleteChangeHistoryEntryFromCloud(id).catch(() => undefined);
    }
    if (!isCloudAdminToken(token)) {
      void fetch(`/api/admin/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    if (onCommitCloudPayload) {
      await onCommitCloudPayload(
        { ...payload, changeHistory: nextHistory },
        'history'
      );
    }
    return { ok: true };
  }

  async function handleSaveTkjConfig(
    nextConfig: TkjConfig
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingTkjConfig(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        tkjConfig?: TkjConfig;
      }>(
        '/api/admin/tkj/config',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tkjConfig: nextConfig }),
        },
        isCloudAdminToken(token)
      );

      let resolvedConfig = nextConfig;
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error:
              apiRes.data?.error ||
              'Gagal menyimpan panduan dan norma TKJ ke server.',
          };
        }
        if (apiRes.data?.tkjConfig) {
          resolvedConfig = apiRes.data.tkjConfig;
        }
      }

      const localRes = applySaveTkjConfigCloudLocal(payload, resolvedConfig);
      if (onCommitCloudPayload) {
        const cloudRes = await onCommitCloudPayload(
          localRes.nextPayload,
          'tkj_config'
        );
        setFeedbackBanner({
          type: cloudRes.cloudSynced ? 'success' : 'warning',
          text: cloudRes.cloudSynced
            ? 'Panduan TKJI & norma konversi Putra/Putri disimpan dan disinkronkan ke Cloud.'
            : 'Panduan TKJI & norma konversi disimpan lokal (hubungkan Cloud Google untuk sinkronisasi).',
        });
      } else {
        await onRefresh('tkj');
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyimpan pengaturan TKJ.',
      };
    } finally {
      setSavingTkjConfig(false);
    }
  }

  async function handleSaveTkjRecordsBatch(
    entries: Array<
      Partial<TkjAssessmentRecord> & { studentId: string; semester: string }
    >
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingTkjRecords(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        savedRecords?: TkjAssessmentRecord[];
        deletedRecordIds?: string[];
        affectedStudentIds?: string[];
      }>(
        '/api/admin/tkj/records/batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ entries }),
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable && !apiRes.ok) {
        return {
          ok: false,
          error: apiRes.data?.error || 'Gagal menyimpan data tes TKJ ke server.',
        };
      }

      const localRes = applySaveTkjRecordsBatchCloudLocal(payload, entries);
      const affectedIds =
        apiRes.reachable && Array.isArray(apiRes.data?.affectedStudentIds)
          ? apiRes.data.affectedStudentIds
          : localRes.affectedStudentIds;
      const savedRecordIds = localRes.savedRecords.map((r) => r.id);
      const deletedIds =
        apiRes.reachable && Array.isArray(apiRes.data?.deletedRecordIds)
          ? apiRes.data.deletedRecordIds
          : localRes.deletedRecordIds;

      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          localRes.nextPayload,
          'tkj_records',
          affectedIds,
          {
            affectedTkjRecordIds: savedRecordIds,
            deletedTkjRecordIds: deletedIds,
          }
        );
      } else {
        await onRefresh('tkj');
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyimpan hasil tes TKJ.',
      };
    } finally {
      setSavingTkjRecords(false);
    }
  }

  async function handleDeleteTkjRecord(
    recordId: string
  ): Promise<{ ok: boolean; error?: string }> {
    setSavingTkjRecords(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
      }>(
        `/api/admin/tkj/records/${encodeURIComponent(recordId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      if (apiRes.reachable && !apiRes.ok) {
        return {
          ok: false,
          error: apiRes.data?.error || 'Gagal menghapus catatan TKJ.',
        };
      }

      const localRes = applyDeleteTkjRecordCloudLocal(payload, recordId);
      if (onCommitCloudPayload) {
        await onCommitCloudPayload(
          localRes.nextPayload,
          'tkj_records',
          localRes.affectedStudentIds,
          {
            deletedTkjRecordIds: [recordId],
          }
        );
      } else {
        await onRefresh('tkj');
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menghapus catatan TKJ.',
      };
    } finally {
      setSavingTkjRecords(false);
    }
  }

  async function handleSyncTkjToPraktikGrade(input: {
    semester: string;
    classFilter: string;
    entries: Array<{ studentId: string; score: number }>;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const targetSemesterMaterials = resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        input.semester
      );
      const targetMat =
        targetSemesterMaterials.find(
          (m) =>
            m.code.toUpperCase() === 'KEBUGARAN_TKJ' ||
            m.code.toUpperCase() === 'KEBUGARAN'
        ) ??
        targetSemesterMaterials[0] ??
        availableMaterials[0];
      if (!targetMat) {
        return {
          ok: false,
          error: 'Belum ada materi inti PJOK untuk target nilai praktik.',
        };
      }
      const items = input.entries.map((e) => {
        const existingGrade = payload.grades.find(
          (g) =>
            g.studentId === e.studentId &&
            g.semester === input.semester &&
            g.materialCode === targetMat.code
        );
        return {
          studentId: e.studentId,
          semester: input.semester,
          materialCode: targetMat.code,
          praktikScore: e.score,
          pengetahuanScore: existingGrade?.pengetahuanScore ?? null,
        };
      });
      const apiRes = await tryJsonApiFetchWithRetry<{
        ok?: boolean;
        error?: string;
        savedGrades?: GradeRecord[];
        createdNotifications?: NotificationRecord[];
      }>(
        '/api/admin/grades/batch',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ items }),
        },
        isCloudAdminToken(token)
      );

      let savedGrades: GradeRecord[] = [];
      let createdNotifications: NotificationRecord[] = [];
      if (apiRes.reachable) {
        if (!apiRes.ok) {
          return {
            ok: false,
            error:
              apiRes.data?.error ||
              'Gagal menerapkan nilai TKJ ke nilai praktik.',
          };
        }
        savedGrades = apiRes.data?.savedGrades ?? [];
        createdNotifications = apiRes.data?.createdNotifications ?? [];
      } else {
        const localRes = applyBatchGradesCloudLocal(payload, items);
        if (!localRes.ok) {
          return { ok: false, error: localRes.error };
        }
        savedGrades = localRes.savedGrades;
        createdNotifications = localRes.createdNotifications;
      }

      if (savedGrades.length > 0 && onApplyGradeMutations) {
        await onApplyGradeMutations({ savedGrades, createdNotifications });
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Terjadi kesalahan saat menyinkronkan nilai TKJ ke nilai praktik.',
      };
    }
  }

  async function applyAchievementGradeBonusItems(
    items: Array<{
      studentId: string;
      semester: string;
      materialCode: string;
      praktikScore: number | null;
      pengetahuanScore: number | null;
    }>
  ): Promise<{ ok: boolean; error?: string }> {
    if (items.length === 0) return { ok: true };
    const apiRes = await tryJsonApiFetchWithRetry<{
      ok?: boolean;
      error?: string;
      savedGrades?: GradeRecord[];
      createdNotifications?: NotificationRecord[];
    }>(
      '/api/admin/grades/batch',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items }),
      },
      isCloudAdminToken(token)
    );

    let savedGrades: GradeRecord[] = [];
    let createdNotifications: NotificationRecord[] = [];
    if (apiRes.reachable) {
      if (!apiRes.ok) {
        return {
          ok: false,
          error: apiRes.data?.error || 'Gagal menyimpan tambahan poin prestasi ke nilai.',
        };
      }
      savedGrades = apiRes.data?.savedGrades ?? [];
      createdNotifications = apiRes.data?.createdNotifications ?? [];
    } else {
      const localRes = applyBatchGradesCloudLocal(payload, items);
      if (!localRes.ok) {
        return { ok: false, error: localRes.error };
      }
      savedGrades = localRes.savedGrades;
      createdNotifications = localRes.createdNotifications;
    }

    if (savedGrades.length > 0 && onApplyGradeMutations) {
      await onApplyGradeMutations({ savedGrades, createdNotifications });
    }
    return { ok: true };
  }

  async function handleApproveAchievement(params: {
    record: AchievementRecord;
    overrideMaterialCode: string;
    adminNote: string;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const { record, overrideMaterialCode, adminNote } = params;
      const targetMaterials = resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        record.semester
      );
      if (targetMaterials.length === 0) {
        return {
          ok: false,
          error: 'Belum ada materi inti PJOK untuk semester tersebut.',
        };
      }
      const matchedMat =
        targetMaterials.find(
          (m) => m.code.toUpperCase() === overrideMaterialCode.trim().toUpperCase()
        ) ?? null;

      const nextBonuses = computeAchievementBonusMap({
        points: record.points,
        matchedMaterialCode: matchedMat?.code ?? '',
        materialCodes: targetMaterials.map((m) => m.code),
      });
      const prevBonuses = record.appliedBonuses ?? {};
      const affectedCodes = Array.from(
        new Set([...targetMaterials.map((m) => m.code), ...Object.keys(prevBonuses)])
      );

      const actualAppliedBonuses: Record<string, number> = {};
      const items = affectedCodes.map((code) => {
        const existingGrade = payload.grades.find(
          (g) =>
            g.studentId === record.studentId &&
            g.semester === record.semester &&
            g.materialCode.toUpperCase() === code.toUpperCase()
        );
        const currentScore =
          typeof existingGrade?.praktikScore === 'number'
            ? existingGrade.praktikScore
            : 0;
        const oldBonus = Number(prevBonuses[code] ?? 0);
        const newBonus = Number(nextBonuses[code] ?? 0);
        const baseScore = Math.max(0, Math.min(100, currentScore - oldBonus));
        const finalScore = Math.min(100, Math.round((baseScore + newBonus) * 10) / 10);
        const actualDelta = Math.max(0, Math.round((finalScore - baseScore) * 10) / 10);
        if (actualDelta > 0) {
          actualAppliedBonuses[code] = actualDelta;
        }
        return {
          studentId: record.studentId,
          semester: record.semester,
          materialCode: code,
          praktikScore: finalScore,
          pengetahuanScore: existingGrade?.pengetahuanScore ?? null,
        };
      });

      const gradeRes = await applyAchievementGradeBonusItems(items);
      if (!gradeRes.ok) return gradeRes;

      await reviewAchievementCloud({
        record,
        status: 'approved',
        matchedMaterialCode: matchedMat?.code ?? '',
        matchedMaterialName: matchedMat?.name ?? 'Di Luar Materi Inti',
        adminNote,
        reviewedBy: settings.teacherName || 'Admin PJOK',
        appliedBonuses: actualAppliedBonuses,
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengonfirmasi prestasi & menerapkan poin.',
      };
    }
  }

  async function handleRejectAchievement(params: {
    record: AchievementRecord;
    adminNote: string;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const { record, adminNote } = params;
      const prevBonuses = record.appliedBonuses ?? {};
      const rollbackEntries = Object.entries(prevBonuses).filter(([, v]) => Number(v) > 0);
      if (rollbackEntries.length > 0) {
        const items = rollbackEntries.map(([code, oldBonus]) => {
          const existingGrade = payload.grades.find(
            (g) =>
              g.studentId === record.studentId &&
              g.semester === record.semester &&
              g.materialCode.toUpperCase() === code.toUpperCase()
          );
          const currentScore =
            typeof existingGrade?.praktikScore === 'number'
              ? existingGrade.praktikScore
              : 0;
          const rolledBack = Math.max(
            0,
            Math.min(100, Math.round((currentScore - Number(oldBonus)) * 10) / 10)
          );
          return {
            studentId: record.studentId,
            semester: record.semester,
            materialCode: code,
            praktikScore: rolledBack,
            pengetahuanScore: existingGrade?.pengetahuanScore ?? null,
          };
        });
        const gradeRes = await applyAchievementGradeBonusItems(items);
        if (!gradeRes.ok) return gradeRes;
      }

      await reviewAchievementCloud({
        record,
        status: 'rejected',
        matchedMaterialCode: record.matchedMaterialCode,
        matchedMaterialName: record.matchedMaterialName,
        adminNote,
        reviewedBy: settings.teacherName || 'Admin PJOK',
        appliedBonuses: {},
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menolak pengajuan prestasi.',
      };
    }
  }

  async function handleDeleteAchievement(
    record: AchievementRecord
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const prevBonuses = record.appliedBonuses ?? {};
      const rollbackEntries = Object.entries(prevBonuses).filter(([, v]) => Number(v) > 0);
      if (rollbackEntries.length > 0) {
        const items = rollbackEntries.map(([code, oldBonus]) => {
          const existingGrade = payload.grades.find(
            (g) =>
              g.studentId === record.studentId &&
              g.semester === record.semester &&
              g.materialCode.toUpperCase() === code.toUpperCase()
          );
          const currentScore =
            typeof existingGrade?.praktikScore === 'number'
              ? existingGrade.praktikScore
              : 0;
          const rolledBack = Math.max(
            0,
            Math.min(100, Math.round((currentScore - Number(oldBonus)) * 10) / 10)
          );
          return {
            studentId: record.studentId,
            semester: record.semester,
            materialCode: code,
            praktikScore: rolledBack,
            pengetahuanScore: existingGrade?.pengetahuanScore ?? null,
          };
        });
        const gradeRes = await applyAchievementGradeBonusItems(items);
        if (!gradeRes.ok) return gradeRes;
      }

      await deleteAchievementCloud(record);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menghapus data prestasi.',
      };
    }
  }

  async function handleImportExamSpreadsheet(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackBanner(null);
    try {
      const parsedRows = await parseExamSpreadsheetFile(file);
      const validRows = parsedRows.filter(
        (r) =>
          r.question.trim().length > 0 &&
          r.options[0].trim().length > 0 &&
          r.options[1].trim().length > 0 &&
          r.options[2].trim().length > 0 &&
          r.options[3].trim().length > 0 &&
          r.correctIndex >= 0 &&
          r.correctIndex <= 3
      );
      if (validRows.length === 0) {
        setFeedbackBanner({
          type: 'error',
          text: 'Tidak ditemukan baris soal valid. Pastikan memiliki kolom Pertanyaan, Opsi_A, Opsi_B, Opsi_C, Opsi_D, dan Jawaban_Benar (A/B/C/D).',
        });
        return;
      }
      setPendingImport({
        target: 'exam',
        fileName: file.name,
        mode: examImportMode,
        rows: validRows,
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'File bank soal gagal dibaca. Gunakan format Excel (.xlsx) atau CSV sesuai template.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleSyncAllGrades() {
    setSyncingAllGrades(true);
    setFeedbackBanner(null);
    try {
      const apiRes = await tryJsonApiFetchWithRetry<{
        error?: string;
        removedCount?: number;
        updatedCount?: number;
        totalGrades?: number;
        grades?: GradeRecord[];
      }>(
        '/api/admin/grades/sync-all',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
        isCloudAdminToken(token)
      );

      let syncResPayload: {
        removedCount: number;
        updatedCount: number;
        totalGrades: number;
        grades: GradeRecord[];
      };

      if (apiRes.reachable) {
        if (!apiRes.ok) {
          setFeedbackBanner({
            type: 'error',
            text: apiRes.data.error || 'Gagal menyinkronkan data nilai.',
          });
          return;
        }
        syncResPayload = {
          removedCount: apiRes.data.removedCount ?? 0,
          updatedCount: apiRes.data.updatedCount ?? 0,
          totalGrades: apiRes.data.totalGrades ?? apiRes.data.grades?.length ?? 0,
          grades: apiRes.data.grades ?? [],
        };
      } else {
        syncResPayload = applySyncAllGradesCloudLocal(payload);
      }

      let cloudSynced = false;
      if (onApplyGradeMutations) {
        const syncRes = await onApplyGradeMutations({
          savedGrades: syncResPayload.grades,
          replaceAllGrades: true,
        });
        cloudSynced = syncRes.cloudSynced;
      } else {
        await onRefresh(cloudConnected ? 'full' : undefined);
        cloudSynced = Boolean(cloudConnected);
      }
      setFeedbackBanner({
        type: 'success',
        text: `Sinkronisasi penuh berhasil: ${syncResPayload.totalGrades} data nilai terverifikasi sama persis dengan nilai yang diinput (${syncResPayload.removedCount} entri lama dibersihkan, ${syncResPayload.updatedCount} entri diselaraskan${cloudSynced ? ' & disinkronkan ke Cloud Firestore' : ' — hubungkan Google Cloud untuk semua perangkat'}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyinkronkan seluruh nilai.',
      });
    } finally {
      setSyncingAllGrades(false);
    }
  }

  async function handleCloudHeaderAction() {
    setCloudActionBusy(true);
    setFeedbackBanner(null);
    try {
      if (!cloudConnected) {
        if (onConnectCloud) {
          await onConnectCloud();
          setFeedbackBanner({
            type: 'success',
            text: 'Akun Google Admin terhubung & seluruh nilai, kartu atlet, dan rekap kelas berhasil disinkronkan ke Cloud Firestore.',
          });
        }
      } else {
        await tryJsonApiFetchWithRetry(
          '/api/admin/grades/sync-all',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          },
          isCloudAdminToken(token),
          0
        );
        await onRefresh('sync');
        setFeedbackBanner({
          type: 'success',
          text: 'Sinkronisasi dua arah Cloud Firestore berhasil: seluruh nilai guru, rapor siswa, dan dashboard publik kini sama di semua perangkat.',
        });
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan atau menyinkronkan Cloud Firestore.',
      });
    } finally {
      setCloudActionBusy(false);
    }
  }

  const studentLookup = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const filteredDirectoryStudents = useMemo(() => {
    const q = studentDirSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (
          studentDirClassFilter !== 'Semua Kelas' &&
          s.className !== studentDirClassFilter
        ) {
          return false;
        }
        const isOnline = onlineStudentStats.onlineIds.has(s.id);
        if (studentDirOnlineFilter === 'ONLINE' && !isOnline) {
          return false;
        }
        if (studentDirOnlineFilter === 'OFFLINE' && isOnline) {
          return false;
        }
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => {
        const cls = a.className.localeCompare(b.className);
        return cls !== 0 ? cls : a.name.localeCompare(b.name);
      });
  }, [
    students,
    studentDirClassFilter,
    studentDirSearch,
    studentDirOnlineFilter,
    onlineStudentStats.onlineIds,
  ]);

  const attendanceByStudentOnDate = useMemo(() => {
    const map = new Map<string, (typeof attendance)[number]>();
    attendance.forEach((att) => {
      if (att.date !== attendanceDate) return;
      const existing = map.get(att.studentId);
      if (!existing || att.time.localeCompare(existing.time) > 0) {
        map.set(att.studentId, att);
      }
    });
    return map;
  }, [attendance, attendanceDate]);

  const manualAttStudents = useMemo(() => {
    const q = manualAttSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (
          manualAttClassFilter !== 'Semua Kelas' &&
          s.className !== manualAttClassFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => {
        const cls = a.className.localeCompare(b.className);
        return cls !== 0 ? cls : a.name.localeCompare(b.name);
      });
  }, [students, manualAttClassFilter, manualAttSearch]);

  const manualAttClasses = useMemo(() => {
    return Array.from(new Set(manualAttStudents.map((s) => s.className))).sort(
      (a, b) => a.localeCompare(b, 'id', { numeric: true })
    );
  }, [manualAttStudents]);

  const filteredManualAttStudents = useMemo(() => {
    return manualAttStudents.filter((stu) => {
      if (
        !matchesTextColumnFilter(
          `${stu.name} ${stu.nis}`,
          manualAttColFilters.student
        )
      ) {
        return false;
      }
      if (
        manualAttColFilters.className !== 'ALL' &&
        stu.className !== manualAttColFilters.className
      ) {
        return false;
      }
      const savedRecord = attendanceByStudentOnDate.get(stu.id);
      if (manualAttColFilters.savedStatus !== 'ALL') {
        if (manualAttColFilters.savedStatus === 'BELUM') {
          if (savedRecord) return false;
        } else if (savedRecord?.status !== manualAttColFilters.savedStatus) {
          return false;
        }
      }
      const activeStatus = manualAttDrafts[stu.id] ?? savedRecord?.status;
      if (manualAttColFilters.selectedStatus !== 'ALL') {
        if (manualAttColFilters.selectedStatus === 'BELUM') {
          if (activeStatus) return false;
        } else if (activeStatus !== manualAttColFilters.selectedStatus) {
          return false;
        }
      }
      return true;
    });
  }, [
    manualAttStudents,
    manualAttColFilters,
    attendanceByStudentOnDate,
    manualAttDrafts,
  ]);

  const filteredAttendanceLogs = useMemo(() => {
    const targetDate = attLogDateFilter.trim();
    return attendance
      .filter((att) => {
        const stu = studentLookup.get(att.studentId);
        if (!stu) return false;
        if (
          attLogClassFilter !== 'Semua Kelas' &&
          stu.className !== attLogClassFilter
        ) {
          return false;
        }
        if (targetDate && att.date !== targetDate) {
          return false;
        }
        if (
          !matchesTextColumnFilter(
            `${att.date} ${att.time}`,
            attLogColFilters.time
          )
        ) {
          return false;
        }
        if (
          !matchesTextColumnFilter(
            `${stu.name} ${stu.className} ${stu.parentName}`,
            attLogColFilters.student
          )
        ) {
          return false;
        }
        if (attLogColFilters.method !== 'ALL') {
          if (attLogColFilters.method === 'MANUAL') {
            if (
              att.method === 'RFID_TAP' ||
              att.method === 'QR_SCAN' ||
              att.method === 'FACE_SCAN'
            ) {
              return false;
            }
          } else if (att.method !== attLogColFilters.method) {
            return false;
          }
        }
        if (
          attLogColFilters.status !== 'ALL' &&
          att.status !== attLogColFilters.status
        ) {
          return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) =>
        `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
      );
  }, [
    attendance,
    studentLookup,
    attLogClassFilter,
    attLogDateFilter,
    attLogColFilters,
  ]);

  const attCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    attendance.forEach((att) => {
      map.set(att.studentId, (map.get(att.studentId) ?? 0) + 1);
    });
    return map;
  }, [attendance]);

  const attLogStudentOptions = useMemo(() => {
    return students
      .filter((s) =>
        attLogClassFilter === 'Semua Kelas'
          ? true
          : s.className === attLogClassFilter
      )
      .slice()
      .sort((a, b) => {
        const countDiff =
          (attCountByStudent.get(b.id) ?? 0) -
          (attCountByStudent.get(a.id) ?? 0);
        if (countDiff !== 0) return countDiff;
        const cls = a.className.localeCompare(b.className);
        return cls !== 0 ? cls : a.name.localeCompare(b.name);
      });
  }, [students, attLogClassFilter, attCountByStudent]);

  useEffect(() => {
    if (
      attLogStudentOptions.length > 0 &&
      !attLogStudentOptions.some((s) => s.id === resetAttStudentId)
    ) {
      setResetAttStudentId(attLogStudentOptions[0].id);
    } else if (attLogStudentOptions.length === 0 && resetAttStudentId) {
      setResetAttStudentId('');
    }
  }, [attLogStudentOptions, resetAttStudentId]);

  const gradeFormStudents = useMemo(() => {
    const q = gradeStudentSearch.trim().toLowerCase();
    return scopedStudents.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
      );
    });
  }, [scopedStudents, gradeStudentSearch]);

  useEffect(() => {
    if (
      gradeFormStudents.length > 0 &&
      !gradeFormStudents.some((s) => s.id === gradeStudentId)
    ) {
      setGradeStudentId(gradeFormStudents[0].id);
    }
  }, [gradeFormStudents, gradeStudentId]);

  const gradeLookupMap = useMemo(() => {
    const map = new Map<string, GradeRecord>();
    grades.forEach((g) => {
      map.set(`${g.studentId}::${g.semester}::${g.materialCode}`, g);
    });
    return map;
  }, [grades]);

  const quickGradeRows = useMemo(() => {
    const q = gradeListSearch.trim().toLowerCase();
    const matchesSearch = (stu: AdminStudentSummary) => {
      if (!q) return true;
      return (
        stu.name.toLowerCase().includes(q) ||
        stu.nis.toLowerCase().includes(q) ||
        stu.className.toLowerCase().includes(q)
      );
    };

    if (gradeListMaterialFilter !== 'ALL') {
      const matInfo = semesterActiveMaterials.find(
        (m) => m.code === gradeListMaterialFilter
      ) ?? {
        code: gradeListMaterialFilter,
        name: gradeListMaterialFilter,
      };
      return scopedStudents
        .filter(matchesSearch)
        .sort((a, b) => {
          const clsCmp = a.className.localeCompare(b.className, 'id', {
            numeric: true,
          });
          if (clsCmp !== 0) return clsCmp;
          return a.name.localeCompare(b.name, 'id');
        })
        .map((stu) => {
          const existing = gradeLookupMap.get(
            `${stu.id}::${semesterFilter}::${matInfo.code}`
          );
          return {
            key: `${stu.id}::${semesterFilter}::${matInfo.code}`,
            student: stu,
            materialCode: matInfo.code,
            materialName: existing?.materialName || matInfo.name,
            grade: existing ?? null,
          };
        });
    }

    const out: Array<{
      key: string;
      student: AdminStudentSummary;
      materialCode: string;
      materialName: string;
      grade: GradeRecord | null;
    }> = [];

    grades.forEach((g) => {
      if (g.semester !== semesterFilter) return;
      if (
        !semesterActiveCodeSet.has(g.materialCode) &&
        !semesterActiveCanonicalSet.has(resolveMaterialCodeAlias(g.materialCode))
      ) {
        return;
      }
      const stu = studentLookup.get(g.studentId);
      if (!stu) return;
      if (classFilter !== 'Semua Kelas' && stu.className !== classFilter) {
        return;
      }
      if (!matchesSearch(stu)) return;
      out.push({
        key: `${stu.id}::${semesterFilter}::${g.materialCode}`,
        student: stu,
        materialCode: g.materialCode,
        materialName: g.materialName,
        grade: g,
      });
    });

    return out;
  }, [
    gradeListMaterialFilter,
    gradeListSearch,
    semesterActiveMaterials,
    semesterActiveCodeSet,
    semesterActiveCanonicalSet,
    scopedStudents,
    gradeLookupMap,
    semesterFilter,
    grades,
    studentLookup,
    classFilter,
  ]);

  const filteredQuickGradeRows = useMemo(() => {
    return quickGradeRows.filter((row) => {
      const { key, student: stu, materialName, grade: g } = row;
      const draft = inlineEdits[key];
      const unifiedRowK =
        unifiedPengetahuanByStudentSem.get(`${stu.id}::${semesterFilter}`) ??
        null;
      const pStr = draft
        ? draft.praktik
        : g?.praktikScore !== null && g?.praktikScore !== undefined
          ? String(g.praktikScore)
          : '';
      const kStr = draft
        ? draft.pengetahuan
        : g?.pengetahuanScore !== null && g?.pengetahuanScore !== undefined
          ? String(g.pengetahuanScore)
          : unifiedRowK !== null
            ? String(unifiedRowK)
            : '';

      const p =
        pStr.trim() !== '' && !Number.isNaN(Number(pStr))
          ? Math.max(0, Math.min(100, Math.round(Number(pStr))))
          : null;
      const k =
        kStr.trim() !== '' && !Number.isNaN(Number(kStr))
          ? Math.max(0, Math.min(100, Math.round(Number(kStr))))
          : null;
      const avg =
        p !== null && k !== null ? Math.round((p + k) / 2) : (p ?? k);

      if (
        !matchesTextColumnFilter(
          `${stu.name} ${stu.className} ${stu.nis}`,
          gradeTableColFilters.student
        )
      ) {
        return false;
      }

      if (gradeTableColFilters.material.trim()) {
        const activeKkm = resolveEffectiveKkm({
          className: stu.className,
          semester: semesterFilter,
          semesterKkm,
          classKkm,
        });
        const isBelow =
          (p !== null && p < activeKkm) ||
          (k !== null && k < activeKkm) ||
          (avg !== null && avg < activeKkm);
        const hasEmpty = p === null || k === null;
        const unifiedK =
          unifiedPengetahuanByStudentSem.get(`${stu.id}::${semesterFilter}`) ??
          k;
        const matSearchable = [
          materialName,
          isBelow ? 'Di Bawah KKM' : '',
          hasEmpty ? 'Belum Lengkap' : '',
          p !== null ? getPraktikDescription(p, materialName) : '',
          getPengetahuanDescription(unifiedK),
          g?.remedialDetail || g?.teacherNote || '',
        ]
          .filter(Boolean)
          .join(' ');
        if (
          !matchesTextColumnFilter(matSearchable, gradeTableColFilters.material)
        ) {
          return false;
        }
      }

      if (!draft) {
        if (!matchesNumericColumnFilter(p, gradeTableColFilters.praktik)) {
          return false;
        }
        if (
          !matchesNumericColumnFilter(k, gradeTableColFilters.pengetahuan)
        ) {
          return false;
        }
        if (!matchesNumericColumnFilter(avg, gradeTableColFilters.avg)) {
          return false;
        }
      }

      return true;
    });
  }, [
    quickGradeRows,
    gradeTableColFilters,
    inlineEdits,
    unifiedPengetahuanByStudentSem,
    semesterFilter,
    semesterKkm,
    classKkm,
  ]);

  const studentAbsenNumberMap = useMemo(() => {
    const byClass = new Map<string, AdminStudentSummary[]>();
    students.forEach((stu) => {
      const cls = stu.className || 'Umum';
      const list = byClass.get(cls);
      if (list) {
        list.push(stu);
      } else {
        byClass.set(cls, [stu]);
      }
    });
    const map = new Map<string, number>();
    byClass.forEach((list) => {
      list
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
        .forEach((stu, idx) => {
          map.set(stu.id, idx + 1);
        });
    });
    return map;
  }, [students]);

  const dirtyInlineCount = Object.keys(inlineEdits).length;

  const followUpIssues = useMemo(() => {
    const targetStudents =
      classFilter === 'Semua Kelas'
        ? students
        : students.filter((s) => s.className === classFilter);
    const items: Array<{
      student: AdminStudentSummary;
      materialCode: string;
      materialName: string;
      praktikScore: number | null;
      pengetahuanScore: number | null;
      avg: number | null;
      threshold: number;
      kind: 'BELOW_KKM' | 'EMPTY';
      note: string;
      remedialDetail?: string;
    }> = [];

    targetStudents.forEach((stu) => {
      const activeKkm = resolveEffectiveKkm({
        className: stu.className,
        semester: semesterFilter,
        semesterKkm,
        classKkm,
      });
      semesterActiveMaterials.forEach((mat) => {
        const matKktp = resolveMaterialKktp(mat, activeKkm);
        const g = grades.find(
          (item) =>
            item.studentId === stu.id &&
            item.semester === semesterFilter &&
            item.materialCode === mat.code
        );
        const p = g?.praktikScore ?? null;
        const k = g?.pengetahuanScore ?? null;
        const avg = p !== null && k !== null ? Math.round((p + k) / 2) : (p ?? k);
        const isBelow =
          (p !== null && p < matKktp) ||
          (k !== null && k < matKktp) ||
          (avg !== null && avg < matKktp);
        const isEmpty = p === null || k === null;

        if (isBelow || isEmpty) {
          items.push({
            student: stu,
            materialCode: mat.code,
            materialName: g?.materialName || mat.name,
            praktikScore: p,
            pengetahuanScore: k,
            avg,
            threshold: matKktp,
            kind: isBelow ? 'BELOW_KKM' : 'EMPTY',
            note:
              g?.teacherNote ||
              (isEmpty
                ? 'Silakan minta nilai dengan praktik atau tugas.'
                : `Di bawah KKTP (${matKktp}) — perlu perbaikan.`),
            remedialDetail: g?.remedialDetail,
          });
        }
      });
    });
    return items;
  }, [students, semesterActiveMaterials, grades, classFilter, semesterFilter, semesterKkm, classKkm]);

  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 sm:pt-8 md:pb-8 lg:px-8">
      {/* Hidden mount node for QR file scanning */}
      <div id="qr-file-temp" className="hidden" />

      {/* Admin Header */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white sm:p-5 lg:flex-row lg:items-center lg:justify-between lg:p-6">
        <div className="min-w-0">
          <p className="text-xs font-medium text-emerald-400">
            Dashboard Guru Mapel PJOK · {settings.schoolName}
          </p>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">
            {settings.teacherName}
          </h1>
          <p className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums leading-relaxed">
            NIP {settings.teacherNip} · Semester {settings.activeSemester} ·{' '}
            {liveNow.toLocaleDateString('id-ID', {
              weekday: 'short',
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}{' '}
            {getLocalTimeStr(liveNow)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 lg:justify-end xl:flex-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('visitors')}
            title={`Buka statistik pengunjung & ${onlineStudentStats.onlineCount} siswa online`}
            aria-label={`${onlineStudentStats.onlineCount} Siswa Online`}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:gap-2 sm:px-3 ${
              onlineStudentStats.onlineCount > 0
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                onlineStudentStats.onlineCount > 0
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-slate-500'
              }`}
            />
            <Users className="h-4 w-4 sm:hidden" />
            <span className="font-mono tabular-nums sm:hidden">
              {onlineStudentStats.onlineCount}
            </span>
            <span className="hidden sm:inline">
              {onlineStudentStats.onlineCount} Siswa Online
            </span>
          </button>

          <button
            type="button"
            disabled={cloudActionBusy}
            onClick={handleCloudHeaderAction}
            title={
              cloudActionBusy
                ? 'Menyinkronkan...'
                : cloudConnected
                  ? cloudWarning
                    ? 'Sinkronkan Ulang Cloud'
                    : 'Cloud Tersinkron'
                  : 'Hubungkan Cloud Google'
            }
            aria-label={
              cloudActionBusy
                ? 'Menyinkronkan Cloud'
                : cloudConnected
                  ? cloudWarning
                    ? 'Sinkronkan Ulang Cloud'
                    : 'Cloud Tersinkron'
                  : 'Hubungkan Cloud Google'
            }
            className={`inline-flex items-center justify-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
              cloudConnected && !cloudWarning
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            {cloudActionBusy ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : cloudConnected ? (
              <Cloud className="h-4 w-4" />
            ) : (
              <CloudOff className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {cloudActionBusy
                ? 'Menyinkronkan...'
                : cloudConnected
                  ? cloudWarning
                    ? 'Sinkronkan Ulang Cloud'
                    : 'Cloud Tersinkron'
                  : 'Hubungkan Cloud Google'}
            </span>
          </button>

          <input
            type="month"
            value={pdfMonth}
            onChange={(e) => setPdfMonth(e.target.value)}
            aria-label="Pilih Bulan Laporan PDF"
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none sm:flex-initial sm:px-3"
          />
          <button
            type="button"
            onClick={() =>
              generateMonthlyPdfReport({
                settings,
                students,
                grades,
                attendance,
                monthLabel: pdfMonth,
                classFilter,
                semesterFilter,
                kkm: resolveEffectiveKkm({
                  className: classFilter,
                  semester: semesterFilter,
                  semesterKkm,
                  classKkm,
                }),
                semesterKkm,
                classKkm,
              })
            }
            title="Laporan Bulanan PDF"
            aria-label="Laporan Bulanan PDF"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-2.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 sm:px-4"
          >
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">Laporan Bulanan PDF</span>
          </button>
        </div>
      </section>

      {/* Workspace Navigation Tabs */}
      <div
        role="navigation"
        aria-label="Menu Utama Dashboard Admin"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end gap-1 border-t border-slate-200/90 bg-white/95 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.12)] backdrop-blur-md md:static md:z-auto md:mt-6 md:flex md:flex-wrap md:items-center md:justify-center md:gap-1.5 md:rounded-2xl md:border md:border-slate-200 md:bg-white md:p-2 md:shadow-xs md:backdrop-blur-none"
      >
        {/* Mobile Order: Analitik | Nilai | [ABSENSI CENTER] | Jadwal | Hamburger */}
        {(
          [
            {
              id: 'analytics',
              label: 'Analitik & Bakat',
              mobileLabel: 'Analitik',
              icon: BarChart3,
              mobilePrimary: true,
              mobileCenter: false,
              mobileOrderClass: 'order-1 md:order-none',
            },
            {
              id: 'grades',
              label: 'Nilai & Excel/CSV',
              mobileLabel: 'Nilai',
              icon: FileSpreadsheet,
              mobilePrimary: true,
              mobileCenter: false,
              mobileOrderClass: 'order-2 md:order-none',
            },
            {
              id: 'tkj',
              label: '(TKJ) - Tes Kebugaran Jasmani',
              mobileLabel: 'TKJ',
              icon: HeartPulse,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'schedule',
              label: 'Jadwal Pelajaran PJOK',
              mobileLabel: 'Jadwal',
              icon: CalendarDays,
              mobilePrimary: true,
              mobileCenter: false,
              mobileOrderClass: 'order-4 md:order-none',
            },
            {
              id: 'resources',
              label: 'Sumber & Modul Ajar',
              mobileLabel: 'Sumber',
              icon: Library,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'curriculum',
              label: 'Materi & Semester',
              mobileLabel: 'Materi',
              icon: BookOpen,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'attendance',
              label: 'Absensi QR & RFID',
              mobileLabel: 'Absensi',
              icon: QrCode,
              mobilePrimary: true,
              mobileCenter: true,
              mobileOrderClass: 'order-3 md:order-none',
            },
            {
              id: 'students',
              label: 'Data Siswa & Foto',
              mobileLabel: 'Siswa',
              icon: Users,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'visitors',
              label: 'Pengunjung & Online',
              mobileLabel: 'Pengunjung',
              icon: Activity,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'exam',
              label: 'Bank Soal Ujian',
              mobileLabel: 'Ujian',
              icon: ClipboardList,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'lms',
              label: 'LMS & LK Materi',
              mobileLabel: 'LMS',
              icon: GraduationCap,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'futsal',
              label: 'Ekskul Futsal',
              mobileLabel: 'Futsal',
              icon: Trophy,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'achievements',
              label: pendingAchievementsCount > 0 ? `Prestasi (${pendingAchievementsCount})` : 'Prestasi',
              mobileLabel: 'Prestasi',
              icon: Award,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'share',
              label: 'Share & Download',
              mobileLabel: 'Share',
              icon: Share2,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'history',
              label: 'Riwayat Perubahan',
              mobileLabel: 'Riwayat',
              icon: History,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
            {
              id: 'settings',
              label: 'Pengaturan & Logo',
              mobileLabel: 'Pengaturan',
              icon: Settings,
              mobilePrimary: false,
              mobileCenter: false,
              mobileOrderClass: '',
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;

          if (item.mobileCenter) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMoreMenuOpen(false);
                }}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`group flex flex-col items-center justify-end whitespace-nowrap shrink-0 transition-colors md:inline-flex md:h-10 md:w-10 md:flex-row md:items-center md:justify-center md:gap-0 md:rounded-xl md:p-0 lg:h-9 lg:w-auto lg:gap-1.5 lg:px-3.5 lg:py-0 lg:text-xs lg:font-semibold ${item.mobileOrderClass} ${
                  active
                    ? 'md:bg-slate-900 md:text-white md:shadow-xs'
                    : 'md:text-slate-600 md:hover:bg-slate-100 md:hover:text-slate-900'
                }`}
              >
                <span
                  className={`-mt-6 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white shadow-lg transition-transform active:scale-95 md:mt-0 md:h-auto md:w-auto md:rounded-none md:border-0 md:bg-transparent md:shadow-none ${
                    active
                      ? 'bg-emerald-600 text-white ring-2 ring-emerald-500/30 md:ring-0 md:bg-transparent md:text-white'
                      : 'bg-slate-900 text-white md:bg-transparent md:text-current'
                  }`}
                >
                  <Icon className="h-6 w-6 md:h-4 md:w-4 md:shrink-0 lg:h-3.5 lg:w-3.5" />
                </span>
                <span
                  className={`mt-1 text-[10px] font-bold leading-none md:mt-0 md:hidden lg:inline lg:text-xs lg:font-semibold ${
                    active ? 'text-emerald-700 md:text-white' : 'text-slate-700 md:text-current'
                  }`}
                >
                  <span className="md:hidden">{item.mobileLabel}</span>
                  <span className="hidden lg:inline">{item.label}</span>
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMoreMenuOpen(false);
              }}
              title={item.label}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`${
                item.mobilePrimary ? 'flex' : 'hidden'
              } h-12 w-full flex-col items-center justify-center gap-1 rounded-xl transition-colors whitespace-nowrap shrink-0 md:inline-flex md:h-10 md:w-10 md:flex-row md:items-center md:justify-center md:gap-0 md:rounded-xl md:p-0 lg:h-9 lg:w-auto lg:gap-1.5 lg:px-3.5 lg:py-0 lg:text-xs lg:font-semibold ${item.mobileOrderClass} ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:text-slate-600'
              }`}
            >
              <Icon className="h-4 w-4 md:shrink-0 lg:h-3.5 lg:w-3.5" />
              <span className="text-[10px] font-semibold leading-none md:hidden">
                {item.mobileLabel}
              </span>
              <span className="hidden lg:inline">{item.label}</span>
            </button>
          );
        })}

        {/* Mobile Hamburger Menu Button */}
        {(() => {
          const isMoreTabActive =
            activeTab === 'tkj' ||
            activeTab === 'visitors' ||
            activeTab === 'resources' ||
            activeTab === 'curriculum' ||
            activeTab === 'students' ||
            activeTab === 'exam' ||
            activeTab === 'lms' ||
            activeTab === 'futsal' ||
            activeTab === 'achievements' ||
            activeTab === 'share' ||
            activeTab === 'history' ||
            activeTab === 'settings';
          return (
            <button
              type="button"
              onClick={() => setMobileMoreMenuOpen((prev) => !prev)}
              aria-label="Menu Lainnya"
              aria-expanded={mobileMoreMenuOpen}
              className={`order-5 relative flex h-12 w-full flex-col items-center justify-center gap-1 rounded-xl transition-colors whitespace-nowrap shrink-0 md:hidden ${
                mobileMoreMenuOpen || isMoreTabActive
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {isMoreTabActive && !mobileMoreMenuOpen && (
                <span className="absolute top-1.5 right-2.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
              {mobileMoreMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
              <span className="text-[10px] font-semibold leading-none">
                Menu
              </span>
            </button>
          );
        })()}
      </div>

      {/* Mobile Hamburger Drawer for Hidden Admin Menus */}
      {mobileMoreMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] md:hidden"
            onClick={() => setMobileMoreMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Menu Admin Lainnya"
            className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl md:hidden"
          >
            <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-display text-xs font-bold text-slate-900">
                Menu Admin Lainnya
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreMenuOpen(false)}
                aria-label="Tutup menu lainnya"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'tkj', label: '(TKJ) - Tes Kebugaran Jasmani', icon: HeartPulse },
                  { id: 'visitors', label: 'Pengunjung & Online', icon: Activity },
                  { id: 'resources', label: 'Sumber & Modul Ajar', icon: Library },
                  { id: 'curriculum', label: 'Materi & Semester', icon: BookOpen },
                  { id: 'students', label: 'Data Siswa & Foto', icon: Users },
                  { id: 'exam', label: 'Bank Soal Ujian', icon: ClipboardList },
                  { id: 'lms', label: 'LMS & LK Materi', icon: GraduationCap },
                  { id: 'futsal', label: 'Ekskul Futsal', icon: Trophy },
                  {
                    id: 'achievements',
                    label:
                      pendingAchievementsCount > 0
                        ? `Prestasi (${pendingAchievementsCount})`
                        : 'Prestasi',
                    icon: Award,
                  },
                  { id: 'share', label: 'Share & Download', icon: Share2 },
                  { id: 'history', label: 'Riwayat Perubahan', icon: History },
                  { id: 'settings', label: 'Pengaturan & Logo', icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreMenuOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Cloud Fallback Notice */}
      {cloudWarning && (
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CloudOff className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{cloudWarning}</span>
          </div>
          {onDismissCloudWarning && (
            <button
              type="button"
              onClick={onDismissCloudWarning}
              aria-label="Tutup pemberitahuan cloud"
              className="self-end rounded p-1 hover:bg-black/5 sm:self-auto"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`mt-4 flex flex-col gap-3 rounded-xl border px-4 py-3 text-xs font-medium sm:flex-row sm:items-center sm:justify-between ${
            feedbackBanner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedbackBanner.type === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'warning' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {feedbackBanner.waUrl && (
              <a
                href={feedbackBanner.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Buka WhatsApp Orang Tua/Wali</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              aria-label="Tutup notifikasi"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Global Class & Semester Filter for Analytics & Grades */}
      {(activeTab === 'analytics' || activeTab === 'grades') && (
        <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-3.5">
          <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
            {['Semua Kelas', ...activeClasses].map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:min-h-0 sm:rounded-md sm:py-1.5 ${
                  classFilter === cls
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              aria-label="Filter Semester"
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 sm:min-h-0 sm:w-auto sm:py-1.5"
            >
              {availableSemesters.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* TAB 1: ANALYTICS & TALENT SCOUTING */}
      {activeTab === 'analytics' && (
        <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5">
              <p className="text-[11px] font-medium text-slate-500 sm:text-xs">
                Siswa Terpantau
              </p>
              <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">
                {scopedStudents.length}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500 sm:text-xs">
                {classFilter}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5">
              <p className="text-[11px] font-medium text-slate-500 sm:text-xs">
                Rata-Rata Gabungan
              </p>
              <p className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums sm:mt-2 sm:text-3xl">
                {summaryStats.avg}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500 sm:text-xs">
                {semesterFilter}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5">
              <p className="text-[11px] font-medium text-slate-500 sm:text-xs">
                Tertinggi / Terendah
              </p>
              <p className="mt-1.5 whitespace-nowrap font-mono text-xl font-bold text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">
                {summaryStats.highest} / {summaryStats.lowest}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500 sm:text-xs">
                Rentang performa kelas
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5">
              <p className="text-[11px] font-medium text-slate-500 sm:text-xs">
                Hadir ({attendanceDate})
              </p>
              <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums sm:mt-2 sm:text-3xl">
                {summaryStats.todayCount}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500 sm:text-xs">
                Tercatat QR/RFID/Manual
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Grafik Perkembangan Per Kelas
              </h2>
              <p className="text-xs text-slate-500">
                Perbandingan Nilai Praktik & Pengetahuan seluruh kelas.
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={classChartData}
                    margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="className" tick={{ fontSize: 11 }} />
                    <YAxis domain={[60, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Praktik" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pengetahuan" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                    <BarChart3 className="h-4 w-4" />
                    <span>
                      Pemetaan Rata-Rata Nilai Materi Inti · {semesterFilter}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                    5 Siswa Terbaik (Pengetahuan & Praktik/Keterampilan)
                  </h2>
                </div>
                <select
                  value={topMaterialFilter}
                  onChange={(e) => setTopMaterialFilter(e.target.value)}
                  aria-label="Filter Materi Inti"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">Semua Materi Inti</option>
                  {semesterActiveMaterials.map((mat) => (
                    <option key={mat.code} value={mat.code}>
                      {mat.name}
                    </option>
                  ))}
                </select>
              </div>

              {top5StudentsMapping.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Belum ada data nilai materi inti pada filter kelas dan semester ini.
                </div>
              ) : (
                <>
                  <div className="mt-4 h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={top5StudentsMapping}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="shortName" tick={{ fontSize: 11 }} />
                        <YAxis domain={[60, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          dataKey="Praktik"
                          name="Praktik / Keterampilan"
                          fill="#059669"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="Pengetahuan"
                          name="Pengetahuan"
                          fill="#0f172a"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {(() => {
                    const top5Classes = Array.from(
                      new Set(
                        top5StudentsMapping.map((item) => item.student.className)
                      )
                    ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
                    const hasTop5Filter = Boolean(
                      top5ColFilters.student.trim() ||
                        top5ColFilters.className !== 'ALL' ||
                        top5ColFilters.praktik.trim() ||
                        top5ColFilters.pengetahuan.trim() ||
                        top5ColFilters.avg.trim()
                    );
                    const filteredTop5Rows = top5StudentsMapping.filter(
                      (item) => {
                        if (
                          top5ColFilters.className !== 'ALL' &&
                          item.student.className !== top5ColFilters.className
                        ) {
                          return false;
                        }
                        if (
                          !matchesTextColumnFilter(
                            `${item.student.name} ${item.student.nis} ${item.bestMaterialName}`,
                            top5ColFilters.student
                          )
                        ) {
                          return false;
                        }
                        if (
                          !matchesNumericColumnFilter(
                            item.avgPraktik,
                            top5ColFilters.praktik
                          )
                        ) {
                          return false;
                        }
                        if (
                          !matchesNumericColumnFilter(
                            item.avgPengetahuan,
                            top5ColFilters.pengetahuan
                          )
                        ) {
                          return false;
                        }
                        if (
                          !matchesNumericColumnFilter(
                            item.avgCombined,
                            top5ColFilters.avg
                          )
                        ) {
                          return false;
                        }
                        return true;
                      }
                    );

                    return (
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 font-semibold text-slate-500">
                              <th className="py-2 pr-2">#</th>
                              <th className="py-2 pr-3">Siswa</th>
                              <th className="py-2 px-2">Kelas</th>
                              <th className="py-2 px-2 text-right">Praktik</th>
                              <th className="py-2 px-2 text-right">Pengetahuan</th>
                              <th className="py-2 px-2 text-right">Rata-Rata</th>
                              <th className="py-2 pl-2 text-right">Aksi</th>
                            </tr>
                            <tr className="border-b border-slate-200 bg-slate-50/90">
                              <th className="py-1.5 pr-2" />
                              <th className="py-1.5 pr-3">
                                <input
                                  type="text"
                                  value={top5ColFilters.student}
                                  onChange={(e) =>
                                    setTop5ColFilters((p) => ({
                                      ...p,
                                      student: e.target.value,
                                    }))
                                  }
                                  placeholder="Filter siswa..."
                                  aria-label="Filter kolom siswa 5 terbaik"
                                  className="w-full min-w-[100px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                />
                              </th>
                              <th className="py-1.5 px-2">
                                <select
                                  value={top5ColFilters.className}
                                  onChange={(e) =>
                                    setTop5ColFilters((p) => ({
                                      ...p,
                                      className: e.target.value,
                                    }))
                                  }
                                  aria-label="Filter kolom kelas 5 terbaik"
                                  className="w-full min-w-[74px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                                >
                                  <option value="ALL">Semua</option>
                                  {top5Classes.map((cls) => (
                                    <option key={cls} value={cls}>
                                      {cls}
                                    </option>
                                  ))}
                                </select>
                              </th>
                              <th className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={top5ColFilters.praktik}
                                  onChange={(e) =>
                                    setTop5ColFilters((p) => ({
                                      ...p,
                                      praktik: e.target.value,
                                    }))
                                  }
                                  placeholder=">=80"
                                  aria-label="Filter kolom nilai praktik 5 terbaik"
                                  className="w-full min-w-[58px] rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                />
                              </th>
                              <th className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={top5ColFilters.pengetahuan}
                                  onChange={(e) =>
                                    setTop5ColFilters((p) => ({
                                      ...p,
                                      pengetahuan: e.target.value,
                                    }))
                                  }
                                  placeholder=">=80"
                                  aria-label="Filter kolom nilai pengetahuan 5 terbaik"
                                  className="w-full min-w-[58px] rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                />
                              </th>
                              <th className="py-1.5 px-2">
                                <input
                                  type="text"
                                  value={top5ColFilters.avg}
                                  onChange={(e) =>
                                    setTop5ColFilters((p) => ({
                                      ...p,
                                      avg: e.target.value,
                                    }))
                                  }
                                  placeholder=">=80"
                                  aria-label="Filter kolom rata-rata 5 terbaik"
                                  className="w-full min-w-[58px] rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                />
                              </th>
                              <th className="py-1.5 pl-2 text-right">
                                {hasTop5Filter && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTop5ColFilters({
                                        student: '',
                                        className: 'ALL',
                                        praktik: '',
                                        pengetahuan: '',
                                        avg: '',
                                      })
                                    }
                                    className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                  >
                                    Reset
                                  </button>
                                )}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredTop5Rows.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={7}
                                  className="py-6 text-center text-xs text-slate-500"
                                >
                                  Tidak ada baris yang cocok dengan filter kolom.
                                </td>
                              </tr>
                            ) : (
                              filteredTop5Rows.map((item, idx) => {
                                const activeKkm = resolveEffectiveKkm({
                                  className: item.student.className,
                                  semester: semesterFilter,
                                  semesterKkm,
                                  classKkm,
                                });
                                const pBelow =
                                  item.avgPraktik !== null &&
                                  item.avgPraktik < activeKkm;
                                const kBelow =
                                  item.avgPengetahuan !== null &&
                                  item.avgPengetahuan < activeKkm;
                                const avgBelow = item.avgCombined < activeKkm;
                                return (
                                  <tr
                                    key={item.student.id}
                                    className="hover:bg-slate-50"
                                  >
                                    <td className="py-2 pr-2 font-mono font-bold text-slate-500 tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2 pr-3 font-semibold text-slate-900">
                                      {item.student.name}
                                      <div className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                                        {topMaterialFilter === 'ALL'
                                          ? `Unggul: ${item.bestMaterialName}`
                                          : `NISN ${item.student.nis}`}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-slate-700">
                                      {item.student.className}
                                    </td>
                                    <td
                                      className={`py-2 px-2 text-right font-mono font-semibold tabular-nums ${
                                        item.avgPraktik === null
                                          ? 'text-slate-400'
                                          : pBelow
                                            ? 'text-red-600'
                                            : 'text-emerald-700'
                                      }`}
                                    >
                                      {item.avgPraktik !== null
                                        ? item.avgPraktik
                                        : '-'}
                                    </td>
                                    <td
                                      className={`py-2 px-2 text-right font-mono font-semibold tabular-nums ${
                                        item.avgPengetahuan === null
                                          ? 'text-slate-400'
                                          : kBelow
                                            ? 'text-red-600'
                                            : 'text-slate-900'
                                      }`}
                                    >
                                      {item.avgPengetahuan !== null
                                        ? item.avgPengetahuan
                                        : '-'}
                                    </td>
                                    <td
                                      className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${
                                        avgBelow
                                          ? 'text-red-600'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {item.avgCombined}
                                    </td>
                                    <td className="py-2 pl-2 text-right">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDetailStudent(item.student);
                                            setDetailSemester(semesterFilter);
                                            setInlineMatEditor(null);
                                          }}
                                          className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                        >
                                          Detail
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPreviewStudent(item.student);
                                            setPreviewSemester(semesterFilter);
                                          }}
                                          className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                                        >
                                          FUT
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          {/* Rekap Nilai Pengetahuan & Keterampilan Keseluruhan Siswa */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  <span>
                    Rekapitulasi Nilai Keseluruhan · {classFilter} ·{' '}
                    {selectedRecapMaterial
                      ? selectedRecapMaterial.name
                      : 'Semua Materi Inti'}{' '}
                    · {semesterFilter}
                  </span>
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
                  Rekap Nilai Pengetahuan &amp; Keterampilan Keseluruhan Siswa
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Menampilkan {filteredStudentRecapRows.length} dari{' '}
                  {recapSummaryStats.total} siswa pada filter kelas{' '}
                  {selectedRecapMaterial
                    ? `& materi ${selectedRecapMaterial.name}`
                    : 'aktif'}
                  . Nilai di bawah KKM ditandai merah agar mudah ditindaklanjuti.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                {effectiveRecapMaterialFilter === 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setRecapShowMaterials((prev) => !prev)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:w-auto ${
                      recapShowMaterials
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>
                      {recapShowMaterials
                        ? 'Sembunyikan Rincian Materi'
                        : `Rincian ${semesterActiveMaterials.length} Materi Keterampilan`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={filteredStudentRecapRows.length === 0}
                  onClick={() =>
                    exportStudentRecapToFile({
                      rows: filteredStudentRecapRows,
                      materials: semesterActiveMaterials,
                      classFilter,
                      semesterFilter,
                      materialFilter: effectiveRecapMaterialFilter,
                      materialName: selectedRecapMaterial?.name,
                      format: 'xlsx',
                    })
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap sm:w-auto"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Rekap Excel</span>
                </button>
                <button
                  type="button"
                  disabled={
                    filteredStudentRecapRows.length === 0 || exportingRecapPdf
                  }
                  onClick={async () => {
                    setExportingRecapPdf(true);
                    try {
                      const filterParts: string[] = [];
                      if (recapStatusFilter !== 'ALL') {
                        filterParts.push(`Status: ${recapStatusFilter}`);
                      }
                      if (recapSearch.trim()) {
                        filterParts.push(`Pencarian: "${recapSearch.trim()}"`);
                      }
                      if (recapColFilters.className !== 'ALL') {
                        filterParts.push(
                          `Kolom Kelas: ${recapColFilters.className}`
                        );
                      }
                      if (recapColFilters.student.trim()) {
                        filterParts.push(
                          `Kolom Siswa: "${recapColFilters.student.trim()}"`
                        );
                      }
                      await exportStudentRecapToPdf({
                        settings,
                        rows: filteredStudentRecapRows,
                        materials: semesterActiveMaterials,
                        classFilter,
                        semesterFilter,
                        materialFilter: effectiveRecapMaterialFilter,
                        materialName: selectedRecapMaterial?.name,
                        scoreFocus: recapScoreFocus,
                        includeMaterialBreakdown: recapShowMaterials,
                        kkmLabel: formatKkmSummaryLabel({
                          classFilter,
                          semester: semesterFilter,
                          semesterKkm,
                          classKkm,
                        }),
                        activeFilterNote:
                          filterParts.length > 0
                            ? filterParts.join(' · ')
                            : undefined,
                      });
                      setFeedbackBanner({
                        type: 'success',
                        text: `PDF A4 Rekap Nilai (${filteredStudentRecapRows.length} siswa · ${classFilter}) berhasil dibuat dan diunduh.`,
                      });
                    } catch {
                      setFeedbackBanner({
                        type: 'error',
                        text: 'Gagal membuat file PDF A4 Rekap Nilai.',
                      });
                    } finally {
                      setExportingRecapPdf(false);
                    }
                  }}
                  title="Unduh laporan PDF ukuran A4 siap cetak dengan kop sekolah"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap sm:w-auto"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>
                    {exportingRecapPdf ? 'Membuat PDF...' : 'Export PDF A4'}
                  </span>
                </button>
              </div>
            </div>

            {/* Class Recap Summary Strip */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-4">
                <p className="text-[11px] font-medium text-slate-500">
                  Rata-Rata Pengetahuan
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                  {recapSummaryStats.avgPengetahuan}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-4">
                <p className="text-[11px] font-medium text-slate-500">
                  {selectedRecapMaterial
                    ? `Rata-Rata ${selectedRecapMaterial.name}`
                    : 'Rata-Rata Keterampilan'}
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
                  {recapSummaryStats.avgKeterampilan}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3 sm:px-4">
                <p className="text-[11px] font-medium text-emerald-700">
                  Tuntas KKM
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
                  {recapSummaryStats.tuntasCount}{' '}
                  <span className="text-xs font-medium text-emerald-600">
                    siswa
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-3 sm:px-4">
                <p className="text-[11px] font-medium text-rose-700">
                  Perlu Remedial / Belum Tuntas
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-rose-700 tabular-nums sm:text-2xl">
                  {recapSummaryStats.belumTuntasCount}{' '}
                  <span className="text-xs font-medium text-rose-600">
                    siswa
                  </span>
                </p>
              </div>
            </div>

            {/* Inline Filter Controls (Search, Class, Material, Focus Metric, Status, Sort) */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={recapSearch}
                  onChange={(e) => setRecapSearch(e.target.value)}
                  placeholder="Cari nama / NISN..."
                  aria-label="Cari siswa pada rekap nilai"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  aria-label="Filter Kelas Rekap Nilai"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="Semua Kelas">Kelas: Semua Kelas</option>
                  {activeClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={effectiveRecapMaterialFilter}
                  onChange={(e) => setRecapMaterialFilter(e.target.value)}
                  aria-label="Filter Materi Inti Rekap Nilai"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="ALL">Materi Inti: Semua Materi</option>
                  {semesterActiveMaterials.map((mat) => (
                    <option key={mat.code} value={mat.code}>
                      Materi: {mat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={recapScoreFocus}
                  onChange={(e) =>
                    setRecapScoreFocus(
                      e.target.value as 'ALL' | 'KETERAMPILAN' | 'PENGETAHUAN'
                    )
                  }
                  aria-label="Filter Rata-Rata Keterampilan atau Pengetahuan"
                  className="w-full rounded-lg border border-emerald-300 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="ALL">Dasar: Gabungan (P &amp; K)</option>
                  <option value="KETERAMPILAN">
                    Dasar: Rata2 Keterampilan
                  </option>
                  <option value="PENGETAHUAN">
                    Dasar: Rata2 Pengetahuan
                  </option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={recapStatusFilter}
                  onChange={(e) =>
                    setRecapStatusFilter(
                      e.target.value as
                        | 'ALL'
                        | 'TUNTAS'
                        | 'BELUM_TUNTAS'
                        | 'BELUM_DINILAI'
                    )
                  }
                  aria-label="Filter Status Ketuntasan"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="ALL">
                    Status (
                    {recapScoreFocus === 'KETERAMPILAN'
                      ? 'Keterampilan'
                      : recapScoreFocus === 'PENGETAHUAN'
                        ? 'Pengetahuan'
                        : 'Gabungan'}
                    ): Semua
                  </option>
                  <option value="TUNTAS">Tuntas KKM</option>
                  <option value="BELUM_TUNTAS">Belum Tuntas (&lt; KKM)</option>
                  <option value="BELUM_DINILAI">Belum Ada Nilai</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={recapSort}
                  onChange={(e) =>
                    setRecapSort(
                      e.target.value as
                        | 'name'
                        | 'highest'
                        | 'lowest'
                        | 'remedial'
                        | 'keterampilan_desc'
                        | 'keterampilan_asc'
                        | 'pengetahuan_desc'
                        | 'pengetahuan_asc'
                    )
                  }
                  aria-label="Urutkan Rekap Nilai"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="name">Urut: Kelas &amp; Nama</option>
                  <option value="highest">
                    Urut:{' '}
                    {recapScoreFocus === 'KETERAMPILAN'
                      ? 'Rata2 Keterampilan Tertinggi'
                      : recapScoreFocus === 'PENGETAHUAN'
                        ? 'Rata2 Pengetahuan Tertinggi'
                        : 'Nilai Akhir Tertinggi'}
                  </option>
                  <option value="lowest">
                    Urut:{' '}
                    {recapScoreFocus === 'KETERAMPILAN'
                      ? 'Rata2 Keterampilan Terendah'
                      : recapScoreFocus === 'PENGETAHUAN'
                        ? 'Rata2 Pengetahuan Terendah'
                        : 'Nilai Akhir Terendah'}
                  </option>
                  <option value="keterampilan_desc">
                    Rata2 Keterampilan Tertinggi
                  </option>
                  <option value="keterampilan_asc">
                    Rata2 Keterampilan Terendah
                  </option>
                  <option value="pengetahuan_desc">
                    Rata2 Pengetahuan Tertinggi
                  </option>
                  <option value="pengetahuan_asc">
                    Rata2 Pengetahuan Terendah
                  </option>
                  <option value="remedial">Urut: Prioritas Remedial</option>
                </select>
              </div>
            </div>

            {allStudentRecapRows.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                Belum ada data siswa pada filter kelas dan semester ini.
              </div>
            ) : (
              <>
                {/* Mobile Vertical Card Stack (HP Friendly) */}
                <div className="mt-4 space-y-3 md:hidden">
                  {filteredStudentRecapRows.map((row, idx) => {
                    const kBelow =
                      row.pengetahuanScore !== null &&
                      row.pengetahuanScore < row.activeKkm;
                    const pBelow =
                      row.avgKeterampilan !== null &&
                      row.avgKeterampilan < row.activeKkm;
                    const avgBelow =
                      row.avgCombined !== null &&
                      row.avgCombined < row.activeKkm;

                    return (
                      <div
                        key={row.student.id}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 tabular-nums">
                                #{idx + 1}
                              </span>
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                {row.className}
                              </span>
                              {(() => {
                                const pres = describeStudentPresence(
                                  mergedOnlineStudents[row.student.id],
                                  onlineStudentStats.nowMs
                                );
                                return pres.online ? (
                                  <span
                                    title={pres.detailText}
                                    className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                                  >
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>Online · {pres.activityLabel}</span>
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <p className="mt-1.5 text-sm font-bold leading-snug text-slate-900">
                              {row.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              NISN {row.nis}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {row.status === 'TUNTAS' ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Tuntas ({row.activeKkm})
                              </span>
                            ) : row.status === 'BELUM_TUNTAS' ? (
                              <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
                                Remedial (&lt; {row.activeKkm})
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500">
                                Belum Dinilai
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Stacked Vertical Score Rows */}
                        <div className="mt-3 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5">
                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <span className="text-xs font-medium text-slate-600">
                              Pengetahuan
                            </span>
                            <span
                              className={`font-mono text-sm font-bold tabular-nums ${
                                row.pengetahuanScore === null
                                  ? 'text-slate-400'
                                  : kBelow
                                    ? 'text-red-600'
                                    : 'text-slate-900'
                              }`}
                            >
                              {row.pengetahuanScore !== null
                                ? row.pengetahuanScore
                                : '-'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-600">
                                {selectedRecapMaterial
                                  ? `Keterampilan (${selectedRecapMaterial.name})`
                                  : 'Rata-Rata Keterampilan'}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {selectedRecapMaterial
                                  ? row.avgKeterampilan !== null
                                    ? selectedRecapMaterial.name
                                    : 'Belum dinilai'
                                  : `${row.filledPraktikCount}/${semesterActiveMaterials.length} materi terisi`}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                                row.avgKeterampilan === null
                                  ? 'text-slate-400'
                                  : pBelow
                                    ? 'text-red-600'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {row.avgKeterampilan !== null
                                ? row.avgKeterampilan
                                : '-'}
                            </span>
                          </div>

                          {effectiveRecapMaterialFilter === 'ALL' &&
                            recapShowMaterials && (
                              <div className="py-2.5">
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                                  Rincian Keterampilan Per Materi
                                </p>
                                <div className="space-y-1">
                                  {semesterActiveMaterials.map((mat) => {
                                    const matScore =
                                      row.perMaterialPraktik[mat.code] ?? null;
                                    const matBelow =
                                      matScore !== null &&
                                      matScore < row.activeKkm;
                                    return (
                                      <div
                                        key={mat.code}
                                        className="flex items-center justify-between rounded-md bg-white px-2.5 py-1.5 text-[11px] border border-slate-200/70"
                                      >
                                        <span className="text-slate-700">
                                          {mat.name}
                                        </span>
                                        <span
                                          className={`font-mono font-bold tabular-nums ${
                                            matScore === null
                                              ? 'text-slate-300'
                                              : matBelow
                                                ? 'text-red-600'
                                                : 'text-slate-900'
                                          }`}
                                        >
                                          {matScore !== null ? matScore : '-'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <span className="text-xs font-bold text-slate-800">
                              Nilai Akhir
                            </span>
                            <span
                              className={`font-mono text-base font-extrabold tabular-nums ${
                                row.avgCombined === null
                                  ? 'text-slate-400'
                                  : avgBelow
                                    ? 'text-red-600'
                                    : 'text-slate-900'
                              }`}
                            >
                              {row.avgCombined !== null ? row.avgCombined : '-'}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailStudent(row.student);
                              setDetailSemester(semesterFilter);
                              setInlineMatEditor(null);
                            }}
                            className="rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            disabled={
                              exportingReportCardStudentId === row.student.id
                            }
                            onClick={() =>
                              void handleExportStudentReportCard(
                                row.student,
                                semesterFilter
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-55"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {exportingReportCardStudentId === row.student.id
                                ? 'PDF...'
                                : 'Rapot'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewStudent(row.student);
                              setPreviewSemester(semesterFilter);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            FUT
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="mt-5 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                  {(() => {
                    const hasAnyRecapColFilter = Boolean(
                      recapColFilters.student.trim() ||
                        recapColFilters.className !== 'ALL' ||
                        recapColFilters.pengetahuan.trim() ||
                        recapColFilters.keterampilan.trim() ||
                        recapColFilters.akhir.trim() ||
                        recapColFilters.status !== 'ALL' ||
                        Object.values(recapColFilters.materials).some((v) =>
                          v.trim()
                        )
                    );
                    const totalRecapCols =
                      8 +
                      (effectiveRecapMaterialFilter === 'ALL' &&
                      recapShowMaterials
                        ? semesterActiveMaterials.length
                        : 0);
                    return (
                      <table className="w-full min-w-[760px] text-left text-xs">
                        <thead className="bg-slate-50">
                          <tr className="border-b border-slate-200 font-semibold text-slate-600">
                            <th className="sticky left-0 z-10 bg-slate-50 px-3 py-3 text-center w-11">
                              No
                            </th>
                            <th className="sticky left-11 z-10 bg-slate-50 px-3 py-3 min-w-[190px] border-r border-slate-200">
                              Nama Siswa &amp; NISN
                            </th>
                            <th className="px-3 py-3 whitespace-nowrap">
                              Kelas
                            </th>
                            <th
                              className={`px-3 py-3 text-right whitespace-nowrap ${
                                recapScoreFocus === 'PENGETAHUAN'
                                  ? 'text-emerald-800 underline decoration-emerald-500 underline-offset-4'
                                  : ''
                              }`}
                            >
                              Pengetahuan
                            </th>
                            <th
                              className={`px-3 py-3 text-right whitespace-nowrap ${
                                recapScoreFocus === 'KETERAMPILAN'
                                  ? 'text-emerald-800 underline decoration-emerald-500 underline-offset-4'
                                  : ''
                              }`}
                            >
                              {selectedRecapMaterial
                                ? `Keterampilan (${selectedRecapMaterial.name})`
                                : 'Rata-Rata Keterampilan'}
                            </th>
                            {effectiveRecapMaterialFilter === 'ALL' &&
                              recapShowMaterials &&
                              semesterActiveMaterials.map((mat) => (
                                <th
                                  key={mat.code}
                                  className="px-2.5 py-3 text-right whitespace-nowrap text-[11px] font-semibold text-emerald-800 bg-emerald-50/40"
                                  title={`Nilai Keterampilan / Praktik: ${mat.name}`}
                                >
                                  {mat.name}
                                </th>
                              ))}
                            <th className="px-3 py-3 text-right whitespace-nowrap">
                              Nilai Akhir
                            </th>
                            <th className="px-3 py-3 text-center whitespace-nowrap">
                              Status (KKM)
                            </th>
                            <th className="px-3 py-3 text-right whitespace-nowrap">
                              Aksi
                            </th>
                          </tr>

                          {/* Column Filter Row */}
                          <tr className="border-b border-slate-200 bg-slate-100/75">
                            <th className="sticky left-0 z-10 bg-slate-100 px-2 py-1.5" />
                            <th className="sticky left-11 z-10 bg-slate-100 px-2 py-1.5 border-r border-slate-200">
                              <input
                                type="text"
                                value={recapColFilters.student}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    student: e.target.value,
                                  }))
                                }
                                placeholder="Filter nama / NISN..."
                                aria-label="Filter kolom nama atau NISN rekap nilai"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="px-2 py-1.5">
                              <select
                                value={recapColFilters.className}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    className: e.target.value,
                                  }))
                                }
                                aria-label="Filter kolom kelas rekap nilai"
                                className="w-full min-w-[78px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua</option>
                                {activeClasses.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                            </th>
                            <th className="px-2 py-1.5">
                              <input
                                type="text"
                                value={recapColFilters.pengetahuan}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    pengetahuan: e.target.value,
                                  }))
                                }
                                placeholder=">=80 / <75"
                                aria-label="Filter kolom nilai pengetahuan"
                                className="w-full min-w-[76px] rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="px-2 py-1.5">
                              <input
                                type="text"
                                value={recapColFilters.keterampilan}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    keterampilan: e.target.value,
                                  }))
                                }
                                placeholder=">=80 / <75"
                                aria-label="Filter kolom rata-rata keterampilan"
                                className="w-full min-w-[76px] rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            {effectiveRecapMaterialFilter === 'ALL' &&
                              recapShowMaterials &&
                              semesterActiveMaterials.map((mat) => (
                                <th
                                  key={`flt-${mat.code}`}
                                  className="px-1.5 py-1.5 bg-emerald-50/40"
                                >
                                  <input
                                    type="text"
                                    value={
                                      recapColFilters.materials[mat.code] ?? ''
                                    }
                                    onChange={(e) =>
                                      setRecapColFilters((p) => ({
                                        ...p,
                                        materials: {
                                          ...p.materials,
                                          [mat.code]: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder=">=80"
                                    aria-label={`Filter kolom nilai ${mat.name}`}
                                    className="w-full min-w-[56px] rounded border border-emerald-200 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                  />
                                </th>
                              ))}
                            <th className="px-2 py-1.5">
                              <input
                                type="text"
                                value={recapColFilters.akhir}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    akhir: e.target.value,
                                  }))
                                }
                                placeholder=">=80 / <75"
                                aria-label="Filter kolom nilai akhir"
                                className="w-full min-w-[74px] rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="px-2 py-1.5">
                              <select
                                value={recapColFilters.status}
                                onChange={(e) =>
                                  setRecapColFilters((p) => ({
                                    ...p,
                                    status: e.target.value as
                                      | 'ALL'
                                      | 'TUNTAS'
                                      | 'BELUM_TUNTAS'
                                      | 'BELUM_DINILAI',
                                  }))
                                }
                                aria-label="Filter kolom status KKM"
                                className="w-full min-w-[92px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua</option>
                                <option value="TUNTAS">Tuntas</option>
                                <option value="BELUM_TUNTAS">Remedial</option>
                                <option value="BELUM_DINILAI">Belum Dinilai</option>
                              </select>
                            </th>
                            <th className="px-2 py-1.5 text-right">
                              {hasAnyRecapColFilter && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRecapColFilters({
                                      student: '',
                                      className: 'ALL',
                                      pengetahuan: '',
                                      keterampilan: '',
                                      akhir: '',
                                      status: 'ALL',
                                      materials: {},
                                    })
                                  }
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 whitespace-nowrap"
                                >
                                  Reset
                                </button>
                              )}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {filteredStudentRecapRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={totalRecapCols}
                                className="px-4 py-8 text-center text-xs text-slate-500"
                              >
                                Tidak ada data siswa yang cocok dengan filter kolom, fokus nilai, atau pencarian saat ini.
                              </td>
                            </tr>
                          ) : (
                            filteredStudentRecapRows.map((row, idx) => {
                        const kBelow =
                          row.pengetahuanScore !== null &&
                          row.pengetahuanScore < row.activeKkm;
                        const pBelow =
                          row.avgKeterampilan !== null &&
                          row.avgKeterampilan < row.activeKkm;
                        const avgBelow =
                          row.avgCombined !== null &&
                          row.avgCombined < row.activeKkm;

                        return (
                          <tr
                            key={row.student.id}
                            className="group hover:bg-slate-50/80"
                          >
                            <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 px-3 py-2.5 text-center font-mono font-semibold text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="sticky left-11 z-10 bg-white group-hover:bg-slate-50 px-3 py-2.5 border-r border-slate-100">
                              {(() => {
                                const pres = describeStudentPresence(
                                  mergedOnlineStudents[row.student.id],
                                  onlineStudentStats.nowMs
                                );
                                return (
                                  <>
                                    <div className="flex items-center gap-1.5">
                                      <p className="font-semibold text-slate-900">
                                        {row.name}
                                      </p>
                                      {pres.online && (
                                        <span
                                          title={pres.detailText}
                                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 whitespace-nowrap"
                                        >
                                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                          <span>Online</span>
                                        </span>
                                      )}
                                    </div>
                                    <p className="font-mono text-[10px] text-slate-400">
                                      NISN {row.nis}
                                      {pres.online
                                        ? ` · ${pres.activityLabel}`
                                        : pres.sinceText !== '-'
                                          ? ` · ${pres.sinceText}`
                                          : ''}
                                    </p>
                                  </>
                                );
                              })()}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                              {row.className}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                                row.pengetahuanScore === null
                                  ? 'text-slate-400'
                                  : kBelow
                                    ? 'text-red-600'
                                    : 'text-slate-900'
                              }`}
                            >
                              {row.pengetahuanScore !== null
                                ? row.pengetahuanScore
                                : '-'}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                                row.avgKeterampilan === null
                                  ? 'text-slate-400'
                                  : pBelow
                                    ? 'text-red-600'
                                    : 'text-emerald-700'
                              }`}
                            >
                              <div>
                                {row.avgKeterampilan !== null
                                  ? row.avgKeterampilan
                                  : '-'}
                              </div>
                              <div className="font-sans text-[10px] font-normal text-slate-400">
                                {selectedRecapMaterial
                                  ? row.avgKeterampilan !== null
                                    ? selectedRecapMaterial.name
                                    : 'Belum dinilai'
                                  : `${row.filledPraktikCount}/${semesterActiveMaterials.length} materi`}
                              </div>
                            </td>
                            {effectiveRecapMaterialFilter === 'ALL' &&
                              recapShowMaterials &&
                              semesterActiveMaterials.map((mat) => {
                                const matScore =
                                  row.perMaterialPraktik[mat.code] ?? null;
                                const matBelow =
                                  matScore !== null && matScore < row.activeKkm;
                                return (
                                  <td
                                    key={mat.code}
                                    className={`px-2.5 py-2.5 text-right font-mono tabular-nums bg-emerald-50/15 ${
                                      matScore === null
                                        ? 'text-slate-300'
                                        : matBelow
                                          ? 'font-semibold text-red-600'
                                          : 'font-semibold text-slate-800'
                                    }`}
                                  >
                                    {matScore !== null ? matScore : '-'}
                                  </td>
                                );
                              })}
                            <td
                              className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                                row.avgCombined === null
                                  ? 'text-slate-400'
                                  : avgBelow
                                    ? 'text-red-600'
                                    : 'text-slate-900'
                              }`}
                            >
                              {row.avgCombined !== null ? row.avgCombined : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              {row.status === 'TUNTAS' ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Tuntas ({row.activeKkm})
                                </span>
                              ) : row.status === 'BELUM_TUNTAS' ? (
                                <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                                  Remedial (&lt; {row.activeKkm})
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                  Belum Dinilai
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailStudent(row.student);
                                    setDetailSemester(semesterFilter);
                                    setInlineMatEditor(null);
                                  }}
                                  className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                >
                                  Detail
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    exportingReportCardStudentId ===
                                    row.student.id
                                  }
                                  onClick={() =>
                                    void handleExportStudentReportCard(
                                      row.student,
                                      semesterFilter
                                    )
                                  }
                                  title={`Unduh Rapot PDF ${row.name}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-55"
                                >
                                  <Download className="h-3 w-3 shrink-0" />
                                  <span>
                                    {exportingReportCardStudentId ===
                                    row.student.id
                                      ? '...'
                                      : 'Rapot'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewStudent(row.student);
                                    setPreviewSemester(semesterFilter);
                                  }}
                                  className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                                >
                                  FUT
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                    </tbody>
                  </table>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GRADE MANAGEMENT & EXCEL/CSV IMPORT/EXPORT */}
      {activeTab === 'grades' && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-12">
          {/* Input / Edit Nilai Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Input Nilai Siswa
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Otomatis mengirim notifikasi pembaruan nilai ke akun siswa & pesan progres ke WhatsApp orang tua/wali.
            </p>

            <form onSubmit={handleSaveGrade} className="mt-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pilih Siswa ({gradeFormStudents.length} tampil)
                  </label>
                  <span className="text-[10px] font-medium text-slate-400">
                    Filter Kelas: {classFilter}
                  </span>
                </div>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={gradeStudentSearch}
                    onChange={(e) => setGradeStudentSearch(e.target.value)}
                    placeholder="Ketik cepat nama / NISN siswa..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/70 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <select
                  value={gradeStudentId}
                  onChange={(e) => setGradeStudentId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  {gradeFormStudents.length > 0 ? (
                    gradeFormStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.className} · {s.name} ({s.nis})
                      </option>
                    ))
                  ) : (
                    <option value={gradeStudentId}>
                      Tidak ada siswa cocok dengan pencarian
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Materi Inti PJOK
                </label>
                <select
                  value={gradeMaterial}
                  onChange={(e) =>
                    setGradeMaterial(e.target.value as MaterialCode)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  {semesterActiveMaterials.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nilai Praktik (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={gradePraktik}
                    onChange={(e) => setGradePraktik(e.target.value)}
                    placeholder="Kosong"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nilai Pengetahuan (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={gradePengetahuan}
                    onChange={(e) => setGradePengetahuan(e.target.value)}
                    placeholder="Kosong"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
              </div>

              {(livePraktikDesc || livePengetahuanDesc) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                  <p className="text-[11px] font-bold text-emerald-800">
                    Deskripsi Otomatis ({selectedGradeMaterialName})
                  </p>
                  {livePraktikDesc && (
                    <p className="text-[11px] text-slate-700 leading-snug">
                      <span className="font-semibold text-emerald-800">Praktik:</span>{' '}
                      {livePraktikDesc}
                    </p>
                  )}
                  {livePengetahuanDesc && (
                    <p className="text-[11px] text-slate-700 leading-snug">
                      <span className="font-semibold text-slate-900">Pengetahuan:</span>{' '}
                      {livePengetahuanDesc}
                    </p>
                  )}
                </div>
              )}

              {/* Input Nilai Prilaku (A-D) — Terpisah dari Log Kehadiran */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Nilai Prilaku (A–D)
                  </label>
                  <span className="text-[10px] font-medium text-slate-500">
                    Terpisah dari Log Kehadiran
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {BEHAVIOR_GRADES.map((g) => {
                    const active = gradeBehavior === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGradeBehavior(g)}
                        className={`rounded-lg border px-2 py-1.5 text-center transition ${
                          active
                            ? `${BEHAVIOR_GRADE_META[g].badgeCls} ring-2 ring-offset-1 ring-slate-300 font-extrabold`
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-semibold'
                        }`}
                      >
                        <div className="text-sm leading-none">{g}</div>
                        <div className="mt-0.5 text-[9px] leading-tight truncate">
                          {BEHAVIOR_GRADE_META[g].predicate}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] leading-snug text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Auto catatan:
                  </span>{' '}
                  {liveGradeBehaviorDesc}
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Catatan Tambahan Prilaku (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={gradeBehaviorNote}
                    onChange={(e) => setGradeBehaviorNote(e.target.value)}
                    placeholder="Isi manual catatan tambahan perilaku siswa..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800">
                      Nilai Rata-rata Prilaku
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {gradeStudentBehaviorAvg.totalMeetings > 0
                        ? `Akumulasi ${gradeStudentBehaviorAvg.totalMeetings} materi semester ini (${Math.round(gradeStudentBehaviorAvg.averagePoints)} / 4)`
                        : 'Belum ada nilai materi (default B)'}
                    </p>
                  </div>
                  <div
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-center ${
                      BEHAVIOR_GRADE_META[gradeStudentBehaviorAvg.averageGrade]
                        .badgeCls
                    }`}
                  >
                    <span className="font-mono text-sm font-extrabold leading-none">
                      {gradeStudentBehaviorAvg.averageGrade}
                    </span>
                    <span className="ml-1.5 text-[10px] font-semibold">
                      {gradeStudentBehaviorAvg.predicate}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Catatan Evaluasi Guru
                  </label>
                  {liveAutoGradeDesc && gradeNoteManual && (
                    <button
                      type="button"
                      onClick={() => {
                        setGradeNoteManual(false);
                        setGradeNote(liveAutoGradeDesc);
                      }}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      Pakai Deskripsi Otomatis
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={gradeNote}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGradeNote(val);
                    setGradeNoteManual(val.trim().length > 0);
                  }}
                  placeholder="Otomatis terisi saat nilai diinput, atau ketik catatan khusus..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Detail Instruksi Materi Kosong / Perbaikan
                </label>
                <textarea
                  rows={2}
                  value={gradeRemedialDetail}
                  onChange={(e) => setGradeRemedialDetail(e.target.value)}
                  placeholder="Contoh: Susulan praktik lari 60m hari Kamis jam 07.00 atau kumpulkan ringkasan materi."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={savingGrade}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {savingGrade
                    ? 'Menyimpan...'
                    : 'Simpan Nilai / Detail & Notifikasi'}
                </span>
              </button>
            </form>

            {/* Excel / CSV Batch Tools */}
            <div className="mt-6 hidden border-t border-slate-200 pt-5 space-y-2.5 md:block">
              <h3 className="text-xs font-bold text-slate-800">
                Manajemen Massal Excel & CSV
              </h3>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Materi Inti untuk Export / Template
                </label>
                <select
                  value={exportMaterialFilter}
                  onChange={(e) => setExportMaterialFilter(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="ALL">
                    Semua Materi Inti ({semesterActiveMaterials.length} Materi)
                  </option>
                  {semesterActiveMaterials.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Semua {scopedStudents.length} nama siswa ({classFilter}) tetap dimunculkan meskipun nilai masih kosong agar siap diisi sesuai materi inti aktif semester ini.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportGradesToFile(
                      students,
                      grades,
                      'xlsx',
                      classFilter,
                      semesterFilter,
                      semesterActiveMaterials,
                      exportMaterialFilter,
                      availableSemesters
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export .XLSX</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGradesToFile(
                      students,
                      grades,
                      'csv',
                      classFilter,
                      semesterFilter,
                      semesterActiveMaterials,
                      exportMaterialFilter,
                      availableSemesters
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export .CSV</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadImportTemplate(
                    students,
                    classFilter,
                    semesterFilter,
                    semesterActiveMaterials,
                    exportMaterialFilter
                  )
                }
                className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:border-slate-500 hover:text-slate-900"
              >
                Unduh Template Kosong Semua Siswa (.xlsx)
              </button>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-700">
                  Mode Import Nilai
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGradeImportMode('merge')}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      gradeImportMode === 'merge'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Tambah / Yang Diedit
                  </button>
                  <button
                    type="button"
                    onClick={() => setGradeImportMode('replace')}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      gradeImportMode === 'replace'
                        ? 'bg-red-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Replace Semua Data
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {gradeImportMode === 'replace'
                    ? `Menghapus seluruh ${grades.length} entri nilai lama lalu menggantinya penuh dengan isi file.`
                    : 'Menambahkan nilai baru dan memperbarui baris nilai yang diedit saja tanpa menghapus data lain.'}
                </p>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-2 text-[11px] text-emerald-900">
                  <input
                    type="checkbox"
                    checked={setImportAsDefault}
                    onChange={(e) => setSetImportAsDefault(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="leading-snug">
                    <span className="font-semibold">
                      Jadikan Nilai Import sebagai Default
                    </span>
                    <span className="block text-[10px] text-emerald-700">
                      Menyimpan nilai hasil import sebagai acuan default cadangan server & Cloud.
                    </span>
                  </span>
                </label>
              </div>

              <label
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                  gradeImportMode === 'replace'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {gradeImportMode === 'replace'
                    ? 'Import & Replace Semua Nilai'
                    : 'Import Excel / CSV Nilai'}
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportSpreadsheet}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Grades Data Table + Inline Quick Entry */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Input Cepat & Daftar Nilai PJOK ({classFilter} · {semesterFilter})
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 tabular-nums">
                  Ketik nilai langsung di baris lalu tekan{' '}
                  <span className="font-semibold text-slate-700">Enter</span>{' '}
                  atau edit banyak siswa sekaligus lalu klik Simpan Semua ·{' '}
                  {formatKkmSummaryLabel({
                    classFilter,
                    semester: semesterFilter,
                    semesterKkm,
                    classKkm,
                  })}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGradeScannerModalOpen(true)}
                    disabled={students.length === 0 || savingBatchGrades}
                    title="Scan Lembar Nilai Manual PDF"
                    aria-label="Scan Lembar Nilai Manual PDF"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 p-0 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
                  >
                    <ScanLine className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">Scan Lembar PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncingAllGrades}
                    onClick={() => void handleSyncAllGrades()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:w-auto sm:flex-initial sm:py-1.5"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncingAllGrades ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {syncingAllGrades
                        ? 'Menyinkronkan...'
                        : 'Sinkronkan Semua Nilai'}
                    </span>
                  </button>
                </div>

                {dirtyInlineCount > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                    <button
                      type="button"
                      onClick={() => setInlineEdits({})}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:py-1.5"
                    >
                      Batal ({dirtyInlineCount})
                    </button>
                    <button
                      type="button"
                      disabled={savingBatchGrades}
                      onClick={() => {
                        const items = Object.entries(inlineEdits).map(
                          ([key, draft]) => {
                            const [studentId, semester, materialCode] =
                              key.split('::');
                            return {
                              studentId,
                              semester,
                              materialCode,
                              praktikScore:
                                draft.praktik.trim() === ''
                                  ? null
                                  : Number(draft.praktik),
                              pengetahuanScore:
                                draft.pengetahuan.trim() === ''
                                  ? null
                                  : Number(draft.pengetahuan),
                            };
                          }
                        );
                        void handleSaveBatchItems(
                          items,
                          Object.keys(inlineEdits)
                        );
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 sm:py-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingBatchGrades
                          ? 'Menyimpan...'
                          : `Simpan Semua (${dirtyInlineCount})`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Search & Materi Inti Filter Toolbar */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="relative sm:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={gradeListSearch}
                  onChange={(e) => setGradeListSearch(e.target.value)}
                  placeholder="Cari nama siswa, NISN, atau kelas..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50/60 py-2.5 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none sm:py-2"
                />
              </div>
              <div className="sm:col-span-6">
                <select
                  value={gradeListMaterialFilter}
                  onChange={(e) => setGradeListMaterialFilter(e.target.value)}
                  aria-label="Filter Materi Inti Input Cepat"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 sm:py-2"
                >
                  <option value="ALL">
                    Semua Materi Inti (Tampilan Rekap)
                  </option>
                  {semesterActiveMaterials.map((m) => (
                    <option key={m.code} value={m.code}>
                      Input Cepat: {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mobile Vertical Card Layout */}
            <div className="mt-4 space-y-3 md:hidden">
              {/* Navigator Kelas & Grid Nomor Absen (Khusus Tampilan HP) */}
              {students.length > 0 && (() => {
                const scrollToMobileRow = (targetIdx: number) => {
                  const targetRow = filteredQuickGradeRows[targetIdx];
                  if (!targetRow) return;
                  const targetAbsen =
                    studentAbsenNumberMap.get(targetRow.student.id) ??
                    targetIdx + 1;
                  setHighlightedMobileGradeKey(targetRow.key);
                  setJumpAbsenInput(String(targetAbsen));
                  setMobileJumpHint('');
                  const el = document.getElementById(
                    `mobile-grade-card-${targetIdx}`
                  );
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                };

                const handleJumpByNumber = () => {
                  const num = Number.parseInt(jumpAbsenInput.trim(), 10);
                  if (!Number.isFinite(num) || num <= 0) {
                    setMobileJumpHint('Isi no. absen valid');
                    return;
                  }
                  const curIdx = highlightedMobileGradeKey
                    ? filteredQuickGradeRows.findIndex(
                        (r) => r.key === highlightedMobileGradeKey
                      )
                    : -1;
                  const matchingIndices: number[] = [];
                  filteredQuickGradeRows.forEach((r, idx) => {
                    const absNo = studentAbsenNumberMap.get(r.student.id) ?? idx + 1;
                    if (absNo === num) matchingIndices.push(idx);
                  });
                  if (matchingIndices.length === 0) {
                    setMobileJumpHint(`No. ${num} tidak ada`);
                    return;
                  }
                  const nextMatch =
                    matchingIndices.find((idx) => idx > curIdx) ??
                    matchingIndices[0];
                  scrollToMobileRow(nextMatch);
                  setShowMobileAbsenGrid(false);
                };

                return (
                  <div className="sticky top-[68px] z-30 rounded-xl border border-slate-200 bg-white/95 p-2.5 shadow-md backdrop-blur-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-800">
                        {classFilter === 'Semua Kelas'
                          ? `Semua (${filteredQuickGradeRows.length})`
                          : `${classFilter} (${filteredQuickGradeRows.length})`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          value={jumpAbsenInput}
                          onChange={(e) => {
                            setJumpAbsenInput(e.target.value);
                            if (mobileJumpHint) setMobileJumpHint('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleJumpByNumber();
                            }
                          }}
                          placeholder="No."
                          aria-label="Masukkan nomor absen"
                          className="w-12 rounded-lg border border-slate-300 bg-slate-50 px-1.5 py-1 text-center font-mono text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleJumpByNumber}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          Loncat
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setShowMobileAbsenGrid((prev) => !prev)
                          }
                          aria-label={
                            showMobileAbsenGrid
                              ? 'Tutup grid nomor absen'
                              : 'Buka grid nomor absen'
                          }
                          title="Pilih nomor absen dari grid"
                          className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                            showMobileAbsenGrid
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>Grid</span>
                          {showMobileAbsenGrid ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {mobileJumpHint && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-600">
                        {mobileJumpHint}
                      </p>
                    )}

                    {/* Daftar Kelas yang Ada */}
                    <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {['Semua Kelas', ...activeClasses].map((cls) => {
                        const isSelected = classFilter === cls;
                        return (
                          <button
                            key={`mobile-cls-${cls}`}
                            type="button"
                            onClick={() => {
                              setClassFilter(cls);
                              setHighlightedMobileGradeKey(null);
                              setJumpAbsenInput('');
                              setMobileJumpHint('');
                            }}
                            className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {cls === 'Semua Kelas' ? 'Semua' : cls}
                          </button>
                        );
                      })}
                    </div>

                    {/* Grid Nomor Absen (Hanya Tampil Saat Grid Dibuka) */}
                    {showMobileAbsenGrid && filteredQuickGradeRows.length > 0 && (
                      <div className="mt-2 grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto border-t border-slate-100 pt-2">
                        {filteredQuickGradeRows.map((rowItem, idx) => {
                          const absNo =
                            studentAbsenNumberMap.get(rowItem.student.id) ??
                            idx + 1;
                          const isActiveJump =
                            highlightedMobileGradeKey === rowItem.key;
                          const rowDraft = inlineEdits[rowItem.key];
                          const hasPraktik = rowDraft
                            ? rowDraft.praktik.trim() !== ''
                            : rowItem.grade?.praktikScore !== null &&
                              rowItem.grade?.praktikScore !== undefined;
                          const hasBothScores =
                            hasPraktik &&
                            (rowDraft
                              ? rowDraft.pengetahuan.trim() !== ''
                              : rowItem.grade?.pengetahuanScore !== null &&
                                rowItem.grade?.pengetahuanScore !== undefined);

                          return (
                            <button
                              key={`nav-grid-${rowItem.key}`}
                              type="button"
                              onClick={() => {
                                scrollToMobileRow(idx);
                                setShowMobileAbsenGrid(false);
                              }}
                              title={`No. ${absNo} · ${rowItem.student.name} (${rowItem.student.className})`}
                              className={`w-full rounded-lg border px-1.5 py-1.5 text-center font-mono text-[11px] font-bold tabular-nums transition-colors ${
                                isActiveJump
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : hasBothScores
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {absNo}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {filteredQuickGradeRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                  Belum ada data siswa atau nilai untuk filter yang dipilih.
                </div>
              ) : (
                filteredQuickGradeRows.map((row, rowIdx) => {
                  const {
                    key,
                    student: stu,
                    materialCode,
                    materialName,
                    grade: g,
                  } = row;
                  const absenNo =
                    studentAbsenNumberMap.get(stu.id) ?? rowIdx + 1;
                  const isJumpHighlighted = highlightedMobileGradeKey === key;
                  const draft = inlineEdits[key];
                  const isDirty = Boolean(draft);
                  const unifiedRowK =
                    unifiedPengetahuanByStudentSem.get(
                      `${stu.id}::${semesterFilter}`
                    ) ?? null;
                  const pStr = draft
                    ? draft.praktik
                    : g?.praktikScore !== null && g?.praktikScore !== undefined
                      ? String(g.praktikScore)
                      : '';
                  const kStr = draft
                    ? draft.pengetahuan
                    : g?.pengetahuanScore !== null &&
                        g?.pengetahuanScore !== undefined
                      ? String(g.pengetahuanScore)
                      : unifiedRowK !== null
                        ? String(unifiedRowK)
                        : '';

                  const p =
                    pStr.trim() !== '' && !Number.isNaN(Number(pStr))
                      ? Math.max(0, Math.min(100, Math.round(Number(pStr))))
                      : null;
                  const k =
                    kStr.trim() !== '' && !Number.isNaN(Number(kStr))
                      ? Math.max(0, Math.min(100, Math.round(Number(kStr))))
                      : null;
                  const avg =
                    p !== null && k !== null
                      ? Math.round((p + k) / 2)
                      : (p ?? k);
                  const activeKkm = resolveEffectiveKkm({
                    className: stu.className,
                    semester: semesterFilter,
                    semesterKkm,
                    classKkm,
                  });
                  const pBelow = p !== null && p < activeKkm;
                  const kBelow = k !== null && k < activeKkm;
                  const avgBelow = avg !== null && avg < activeKkm;
                  const hasEmpty = p === null || k === null;

                  const unifiedK =
                    unifiedPengetahuanByStudentSem.get(
                      `${stu.id}::${semesterFilter}`
                    ) ?? k;
                  const unifiedKDesc = getPengetahuanDescription(unifiedK);

                  const updateCellDraft = (
                    field: 'praktik' | 'pengetahuan',
                    val: string
                  ) => {
                    setInlineEdits((prev) => {
                      const base = prev[key] ?? {
                        praktik:
                          g?.praktikScore !== null &&
                          g?.praktikScore !== undefined
                            ? String(g.praktikScore)
                            : '',
                        pengetahuan:
                          g?.pengetahuanScore !== null &&
                          g?.pengetahuanScore !== undefined
                            ? String(g.pengetahuanScore)
                            : unifiedRowK !== null
                              ? String(unifiedRowK)
                              : '',
                      };
                      return {
                        ...prev,
                        [key]: { ...base, [field]: val },
                      };
                    });
                  };

                  const saveCurrentRow = () => {
                    void handleSaveBatchItems(
                      [
                        {
                          studentId: stu.id,
                          semester: semesterFilter,
                          materialCode,
                          praktikScore: p,
                          pengetahuanScore: k,
                        },
                      ],
                      [key]
                    );
                  };

                  return (
                    <div
                      key={`mobile-${key}`}
                      id={`mobile-grade-card-${rowIdx}`}
                      className={`scroll-mt-44 rounded-2xl border p-4 shadow-xs transition-colors ${
                        isJumpHighlighted
                          ? 'ring-2 ring-emerald-500 ring-offset-1 '
                          : ''
                      }${
                        isDirty
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : pBelow || kBelow || avgBelow
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      {/* Identitas Siswa & Status */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                              No. {absenNo}
                            </span>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {stu.className}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {stu.nis}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm font-bold leading-snug text-slate-900">
                            {stu.name}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {isDirty && (
                            <span className="rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Perubahan Baru
                            </span>
                          )}
                          {(pBelow || kBelow || avgBelow) && (
                            <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Di Bawah KKM
                            </span>
                          )}
                          {hasEmpty && (
                            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Belum Lengkap
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Materi & Deskripsi Otomatis (Vertikal) */}
                      <div className="mt-3 rounded-xl border border-slate-200/80 bg-white/80 p-3">
                        <p className="text-xs font-bold text-slate-900">
                          {materialName}
                        </p>
                        {(p !== null ||
                          unifiedKDesc ||
                          g?.remedialDetail ||
                          (g?.teacherNote &&
                            !isAutoGeneratedGradeDescription(
                              g.teacherNote
                            ))) && (
                          <div className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-600">
                            {p !== null && (
                              <p className="text-emerald-800">
                                <span className="font-semibold">Praktik:</span>{' '}
                                {getPraktikDescription(p, materialName)}
                              </p>
                            )}
                            {unifiedKDesc && (
                              <p className="text-slate-700">
                                <span className="font-semibold">
                                  Pengetahuan:
                                </span>{' '}
                                {unifiedKDesc}
                              </p>
                            )}
                            {(g?.remedialDetail ||
                              (g?.teacherNote &&
                                !isAutoGeneratedGradeDescription(
                                  g.teacherNote
                                ))) && (
                              <p className="text-slate-500">
                                <span className="font-semibold">Catatan:</span>{' '}
                                {g.remedialDetail || g.teacherNote}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Input Nilai & Rata-Rata (Tata Letak Vertikal) */}
                      <div className="mt-3 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5">
                        <label className="flex items-center justify-between gap-3 py-2.5">
                          <div>
                            <span className="block text-xs font-semibold text-slate-700">
                              Nilai Praktik
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Skala 0–100
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={pStr}
                            placeholder="-"
                            aria-label={`Nilai praktik mobile ${stu.name}`}
                            onChange={(e) =>
                              updateCellDraft('praktik', e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveCurrentRow();
                              }
                            }}
                            className={`w-24 rounded-lg border px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-emerald-500 focus:outline-none ${
                              pBelow
                                ? 'border-red-300 bg-white font-bold text-red-600'
                                : 'border-slate-300 bg-white font-semibold text-emerald-700'
                            }`}
                          />
                        </label>

                        <label className="flex items-center justify-between gap-3 py-2.5">
                          <div>
                            <span className="block text-xs font-semibold text-slate-700">
                              Nilai Pengetahuan
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Skala 0–100
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={kStr}
                            placeholder="-"
                            aria-label={`Nilai pengetahuan mobile ${stu.name}`}
                            onChange={(e) =>
                              updateCellDraft('pengetahuan', e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveCurrentRow();
                              }
                            }}
                            className={`w-24 rounded-lg border px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-emerald-500 focus:outline-none ${
                              kBelow
                                ? 'border-red-300 bg-white font-bold text-red-600'
                                : 'border-slate-300 bg-white font-semibold text-slate-900'
                            }`}
                          />
                        </label>

                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <span className="text-xs font-bold text-slate-800">
                            Rata-Rata (KKM {activeKkm})
                          </span>
                          <span
                            className={`font-mono text-base font-extrabold tabular-nums ${
                              avg === null
                                ? 'italic text-slate-400'
                                : avgBelow
                                  ? 'text-red-600'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {avg !== null ? avg : '-'}
                          </span>
                        </div>
                      </div>

                      {/* Aksi Baris */}
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            savingBatchGrades ||
                            (!isDirty && p === null && k === null)
                          }
                          onClick={saveCurrentRow}
                          title={
                            savingBatchGrades
                              ? 'Menyimpan...'
                              : isDirty
                                ? 'Simpan nilai yang diubah'
                                : 'Simpan nilai siswa ini'
                          }
                          aria-label={`Simpan nilai ${stu.name}`}
                          className={`inline-flex flex-1 items-center justify-center rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            isDirty
                              ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                              : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {savingBatchGrades ? (
                            <RefreshCw className="h-4 w-4 shrink-0 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4 shrink-0" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGradeStudentId(stu.id);
                            setGradeMaterial(materialCode);
                          }}
                          title="Edit catatan atau detail nilai"
                          aria-label={`Edit detail nilai ${stu.name}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <Pencil className="h-4 w-4 shrink-0" />
                          <span>Detail</span>
                        </button>
                        {g && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGrade(g.id)}
                            title="Hapus nilai"
                            aria-label={`Hapus nilai ${stu.name}`}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-4 w-4 shrink-0" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table Layout */}
            <div className="mt-3 hidden max-h-[75vh] overflow-y-auto md:block">
              {(() => {
                const hasGradeTableColFilter =
                  gradeTableColFilters.student.trim() !== '' ||
                  gradeTableColFilters.material.trim() !== '' ||
                  gradeTableColFilters.praktik.trim() !== '' ||
                  gradeTableColFilters.pengetahuan.trim() !== '' ||
                  gradeTableColFilters.avg.trim() !== '';

                return (
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-white">
                      <tr className="border-b border-slate-200 font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">
                          Siswa ({filteredQuickGradeRows.length})
                        </th>
                        <th className="py-2.5 px-2">
                          Materi & Deskripsi Otomatis
                        </th>
                        <th className="py-2.5 px-2 text-right">Praktik</th>
                        <th className="py-2.5 px-2 text-right">Pengetahuan</th>
                        <th className="py-2.5 px-2 text-right">Rata2</th>
                        <th className="py-2.5 pl-2 text-right">Aksi</th>
                      </tr>
                      <tr className="border-b border-slate-200 bg-slate-50/90">
                        <th className="py-1.5 pr-3">
                          <input
                            type="text"
                            value={gradeTableColFilters.student}
                            onChange={(e) =>
                              setGradeTableColFilters((p) => ({
                                ...p,
                                student: e.target.value,
                              }))
                            }
                            placeholder="Nama / kelas / NISN..."
                            aria-label="Filter kolom siswa input nilai"
                            className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </th>
                        <th className="py-1.5 px-2">
                          <input
                            type="text"
                            value={gradeTableColFilters.material}
                            onChange={(e) =>
                              setGradeTableColFilters((p) => ({
                                ...p,
                                material: e.target.value,
                              }))
                            }
                            placeholder="Materi / status KKM..."
                            aria-label="Filter kolom materi & deskripsi"
                            className="w-full min-w-[150px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </th>
                        <th className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={gradeTableColFilters.praktik}
                            onChange={(e) =>
                              setGradeTableColFilters((p) => ({
                                ...p,
                                praktik: e.target.value,
                              }))
                            }
                            placeholder="<75 / kosong"
                            aria-label="Filter kolom nilai praktik"
                            className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </th>
                        <th className="py-1.5 px-1.5">
                          <input
                            type="text"
                            value={gradeTableColFilters.pengetahuan}
                            onChange={(e) =>
                              setGradeTableColFilters((p) => ({
                                ...p,
                                pengetahuan: e.target.value,
                              }))
                            }
                            placeholder="<75 / kosong"
                            aria-label="Filter kolom nilai pengetahuan"
                            className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </th>
                        <th className="py-1.5 px-2">
                          <input
                            type="text"
                            value={gradeTableColFilters.avg}
                            onChange={(e) =>
                              setGradeTableColFilters((p) => ({
                                ...p,
                                avg: e.target.value,
                              }))
                            }
                            placeholder=">=80"
                            aria-label="Filter kolom rata-rata nilai"
                            className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                          />
                        </th>
                        <th className="py-1.5 pl-2 text-right">
                          {hasGradeTableColFilter && (
                            <button
                              type="button"
                              onClick={() =>
                                setGradeTableColFilters({
                                  student: '',
                                  material: '',
                                  praktik: '',
                                  pengetahuan: '',
                                  avg: '',
                                })
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              Reset
                            </button>
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredQuickGradeRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 text-center text-xs text-slate-500"
                          >
                            Tidak ada baris nilai yang sesuai dengan filter kolom saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredQuickGradeRows.map((row) => {
                          const {
                            key,
                            student: stu,
                            materialCode,
                            materialName,
                            grade: g,
                          } = row;
                    const draft = inlineEdits[key];
                    const isDirty = Boolean(draft);
                    const unifiedRowK =
                      unifiedPengetahuanByStudentSem.get(
                        `${stu.id}::${semesterFilter}`
                      ) ?? null;
                    const pStr = draft
                      ? draft.praktik
                      : g?.praktikScore !== null && g?.praktikScore !== undefined
                        ? String(g.praktikScore)
                        : '';
                    const kStr = draft
                      ? draft.pengetahuan
                      : g?.pengetahuanScore !== null &&
                          g?.pengetahuanScore !== undefined
                        ? String(g.pengetahuanScore)
                        : unifiedRowK !== null
                          ? String(unifiedRowK)
                          : '';

                    const p =
                      pStr.trim() !== '' && !Number.isNaN(Number(pStr))
                        ? Math.max(0, Math.min(100, Math.round(Number(pStr))))
                        : null;
                    const k =
                      kStr.trim() !== '' && !Number.isNaN(Number(kStr))
                        ? Math.max(0, Math.min(100, Math.round(Number(kStr))))
                        : null;
                    const avg =
                      p !== null && k !== null
                        ? Math.round((p + k) / 2)
                        : (p ?? k);
                    const activeKkm = resolveEffectiveKkm({
                      className: stu.className,
                      semester: semesterFilter,
                      semesterKkm,
                      classKkm,
                    });
                    const pBelow = p !== null && p < activeKkm;
                    const kBelow = k !== null && k < activeKkm;
                    const avgBelow = avg !== null && avg < activeKkm;
                    const hasEmpty = p === null || k === null;

                    const updateCellDraft = (
                      field: 'praktik' | 'pengetahuan',
                      val: string
                    ) => {
                      setInlineEdits((prev) => {
                        const base = prev[key] ?? {
                          praktik:
                            g?.praktikScore !== null &&
                            g?.praktikScore !== undefined
                              ? String(g.praktikScore)
                              : '',
                          pengetahuan:
                            g?.pengetahuanScore !== null &&
                            g?.pengetahuanScore !== undefined
                              ? String(g.pengetahuanScore)
                              : unifiedRowK !== null
                                ? String(unifiedRowK)
                                : '',
                        };
                        return {
                          ...prev,
                          [key]: { ...base, [field]: val },
                        };
                      });
                    };

                    const saveCurrentRow = () => {
                      void handleSaveBatchItems(
                        [
                          {
                            studentId: stu.id,
                            semester: semesterFilter,
                            materialCode,
                            praktikScore: p,
                            pengetahuanScore: k,
                          },
                        ],
                        [key]
                      );
                    };

                    return (
                      <tr
                        key={key}
                        className={
                          isDirty
                            ? 'bg-emerald-50/60 hover:bg-emerald-50'
                            : pBelow || kBelow || avgBelow
                              ? 'bg-red-50/45 hover:bg-red-50/75'
                              : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-2 pr-3 font-semibold text-slate-900">
                          {stu.name}
                          <div className="font-mono text-[10px] font-normal text-slate-500">
                            {stu.className} · {stu.nis}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-slate-700">
                          <div className="font-semibold text-slate-900">
                            {materialName}
                            {(pBelow || kBelow || avgBelow) && (
                              <span className="ml-2 text-[10px] font-bold text-red-600">
                                · Di Bawah KKM
                              </span>
                            )}
                            {hasEmpty && (
                              <span className="ml-2 text-[10px] font-semibold text-amber-700">
                                · Belum Lengkap
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5 text-[11px] text-slate-600">
                            {p !== null && (
                              <p className="text-emerald-800">
                                <span className="font-semibold">Praktik:</span>{' '}
                                {getPraktikDescription(p, materialName)}
                              </p>
                            )}
                            {(() => {
                              const unifiedK =
                                unifiedPengetahuanByStudentSem.get(
                                  `${stu.id}::${semesterFilter}`
                                ) ?? k;
                              const unifiedKDesc =
                                getPengetahuanDescription(unifiedK);
                              if (!unifiedKDesc) return null;
                              return (
                                <p className="text-slate-700">
                                  <span className="font-semibold">
                                    Pengetahuan:
                                  </span>{' '}
                                  {unifiedKDesc}
                                </p>
                              );
                            })()}
                            {(g?.remedialDetail ||
                              (g?.teacherNote &&
                                !isAutoGeneratedGradeDescription(
                                  g.teacherNote
                                ))) && (
                              <p className="text-slate-500 line-clamp-1">
                                {g.remedialDetail || g.teacherNote}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={pStr}
                            placeholder="-"
                            aria-label={`Nilai praktik ${stu.name}`}
                            onChange={(e) =>
                              updateCellDraft('praktik', e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveCurrentRow();
                              }
                            }}
                            className={`w-16 rounded-md border px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-emerald-500 focus:outline-none ${
                              pBelow
                                ? 'border-red-300 bg-white font-bold text-red-600'
                                : 'border-slate-300 bg-white font-semibold text-emerald-700'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={kStr}
                            placeholder="-"
                            aria-label={`Nilai pengetahuan ${stu.name}`}
                            onChange={(e) =>
                              updateCellDraft('pengetahuan', e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveCurrentRow();
                              }
                            }}
                            className={`w-16 rounded-md border px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-emerald-500 focus:outline-none ${
                              kBelow
                                ? 'border-red-300 bg-white font-bold text-red-600'
                                : 'border-slate-300 bg-white font-semibold text-slate-900'
                            }`}
                          />
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${
                            avg === null
                              ? 'italic text-slate-400'
                              : avgBelow
                                ? 'text-red-600'
                                : 'text-emerald-700'
                          }`}
                        >
                          {avg !== null ? avg : '-'}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isDirty && (
                              <button
                                type="button"
                                onClick={saveCurrentRow}
                                title="Simpan baris ini"
                                className="rounded bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700"
                              >
                                Simpan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setGradeStudentId(stu.id);
                                setGradeMaterial(materialCode);
                              }}
                              aria-label="Edit catatan atau detail"
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {g && (
                              <button
                                type="button"
                                onClick={() => handleDeleteGrade(g.id)}
                                aria-label="Hapus nilai"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
                );
              })()}
            </div>

            {/* Perlu Tindak Lanjut: Materi Kosong & Di Bawah KKM */}
            <div className="mt-6 hidden flex-1 flex-col border-t border-slate-200 pt-5 min-h-0 md:flex">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Materi Kosong & Perlu Perbaikan ({followUpIssues.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Daftar otomatis materi siswa yang nilainya masih kosong atau di bawah{' '}
                    <span className="font-semibold text-slate-700">KKTP masing-masing materi</span>{' '}
                    (bawaan:{' '}
                    {formatKkmSummaryLabel({
                      classFilter,
                      semester: semesterFilter,
                      semesterKkm,
                      classKkm,
                    })}
                    ). Klik untuk tambah detail/perbaikan.
                  </p>
                </div>
              </div>

              {followUpIssues.length === 0 ? (
                <p className="mt-3 text-xs text-emerald-700 font-medium">
                  Seluruh siswa pada cakupan ini sudah tuntas di atas KKTP pada semua materi inti.
                </p>
              ) : (
                <div className="mt-3 max-h-96 flex-1 overflow-y-auto divide-y divide-slate-100 lg:h-0 lg:min-h-[280px] lg:max-h-none">
                  {followUpIssues.slice(0, 40).map((item) => (
                    <div
                      key={`${item.student.id}-${item.materialCode}`}
                      className="flex flex-col items-stretch justify-between gap-2.5 py-3 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900 leading-snug">
                          {item.student.name}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-500">
                            ({item.student.className})
                          </span>
                          {' · '}
                          <span>{item.materialName}</span>
                          {' · '}
                          <span
                            className={
                              item.kind === 'BELOW_KKM'
                                ? 'font-bold text-red-600'
                                : 'font-semibold text-amber-700'
                            }
                          >
                            {item.kind === 'BELOW_KKM'
                              ? `Di Bawah KKTP ${item.threshold} (${item.avg ?? '-'})`
                              : 'Nilai Kosong'}
                          </span>
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600 line-clamp-2 sm:mt-0.5 sm:truncate">
                          {item.remedialDetail || item.note}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailStudent(item.student);
                          setDetailSemester(semesterFilter);
                          setInlineMatEditor({
                            materialCode: item.materialCode,
                            materialName: item.materialName,
                            praktikScore:
                              item.praktikScore !== null
                                ? String(item.praktikScore)
                                : '',
                            pengetahuanScore:
                              item.pengetahuanScore !== null
                                ? String(item.pengetahuanScore)
                                : '',
                            teacherNote: item.note,
                            remedialDetail: item.remedialDetail || '',
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center text-[11px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 sm:w-auto sm:px-2.5 sm:py-1"
                      >
                        Tambah Detail / Nilai
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: MANAGE MATERI INTI PJOK & PERIODE / SEMESTER */}
      {activeTab === 'curriculum' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Materi Inti PJOK */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Materi Inti PJOK ({availableMaterials.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Kelola materi inti, deskripsi capaian, dan{' '}
                  <span className="font-semibold text-slate-700">KKTP</span>{' '}
                  (batas nilai ketuntasan minimum per setiap materi inti).
                </p>
              </div>
              <button
                type="button"
                disabled={resettingDefaultCurriculum}
                onClick={handleResetDefaultCurriculum}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${resettingDefaultCurriculum ? 'animate-spin' : ''}`}
                />
                <span>
                  {resettingDefaultCurriculum ? 'Menerapkan...' : 'Reset Default'}
                </span>
              </button>
            </div>

            <form
              onSubmit={handleSaveMaterial}
              className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  {editingMaterial.originalCode
                    ? `Edit Materi (${editingMaterial.originalCode})`
                    : 'Tambah Materi Inti Baru'}
                </p>
                {editingMaterial.originalCode && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingMaterial({
                        code: '',
                        name: '',
                        kktp: '',
                        description: '',
                        codeTouched: false,
                      })
                    }
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Nama Materi PJOK
                  </label>
                  <input
                    type="text"
                    required
                    value={editingMaterial.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setEditingMaterial((prev) => ({
                        ...prev,
                        name: nextName,
                        code:
                          !prev.originalCode && !prev.codeTouched
                            ? nextName
                                .trim()
                                .toUpperCase()
                                .replace(/[^A-Z0-9]+/g, '_')
                                .replace(/^_+|_+$/g, '')
                                .slice(0, 24)
                            : prev.code,
                      }));
                    }}
                    placeholder="Contoh: Bela Diri Pencak Silat"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Kode Materi
                  </label>
                  <input
                    type="text"
                    required
                    value={editingMaterial.code}
                    onChange={(e) =>
                      setEditingMaterial((prev) => ({
                        ...prev,
                        code: e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9_]/g, '_'),
                        codeTouched: true,
                      }))
                    }
                    placeholder="PENCAK_SILAT"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="material-kktp-input"
                    className="block text-[11px] font-semibold text-slate-700"
                    title="Kriteria Ketuntasan Tujuan Pembelajaran (batas minimum nilai per materi inti)"
                  >
                    KKTP
                  </label>
                  <input
                    id="material-kktp-input"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={editingMaterial.kktp}
                    onChange={(e) =>
                      setEditingMaterial((prev) => ({
                        ...prev,
                        kktp: e.target.value,
                      }))
                    }
                    placeholder={String(semesterKkm[settings.activeSemester] ?? 78)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="material-description-input"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Deskripsi Materi Inti
                  </label>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {editingMaterial.description.length}/{MAX_MATERIAL_DESCRIPTION_LENGTH}
                  </span>
                </div>
                <textarea
                  id="material-description-input"
                  rows={2}
                  maxLength={MAX_MATERIAL_DESCRIPTION_LENGTH}
                  value={editingMaterial.description}
                  onChange={(e) =>
                    setEditingMaterial((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Ringkasan ruang lingkup, teknik dasar, atau tujuan pembelajaran materi inti ini..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-700">KKTP</span> adalah batas ketuntasan minimum khusus materi ini (kosongkan jika mengikuti KKM).{' '}
                  <span className="font-semibold text-slate-700">KKM</span> adalah batas minimum rata-rata keseluruhan nilai akhir.
                </p>
              </div>

              <button
                type="submit"
                disabled={savingMaterial}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {editingMaterial.originalCode ? (
                  <Save className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {savingMaterial
                    ? 'Menyimpan...'
                    : editingMaterial.originalCode
                      ? 'Simpan Perubahan Materi'
                      : 'Tambah Materi Inti'}
                </span>
              </button>
            </form>

            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Aktivasi Materi per Periode / Semester
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    <span className="font-semibold text-emerald-800">
                      {curriculumActiveMaterials.length}/{availableMaterials.length} materi aktif
                    </span>{' '}
                    pada periode{' '}
                    <span className="font-semibold text-slate-800">
                      {curriculumMaterialSemester}
                    </span>
                    . Data nilai lama materi yang dinonaktifkan tetap aman tersimpan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={curriculumMaterialSemester}
                    onChange={(e) =>
                      setCurriculumMaterialSemester(e.target.value)
                    }
                    aria-label="Pilih periode semester pengaturan materi"
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {availableSemesters.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                        {sem === settings.activeSemester ? ' (Aktif)' : ''}
                      </option>
                    ))}
                  </select>
                  {curriculumActiveMaterials.length < availableMaterials.length && (
                    <button
                      type="button"
                      disabled={savingSemesterMaterials}
                      onClick={handleActivateAllMaterialsForSemester}
                      className="min-h-[36px] rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      Aktifkan Semua
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {availableMaterials.map((mat) => {
                const usageCount = grades.filter(
                  (g) => g.materialCode === mat.code
                ).length;
                const isActiveInSem = curriculumActiveCodeSet.has(mat.code);
                const isLastActive =
                  isActiveInSem && curriculumActiveMaterials.length <= 1;
                const activeSemCount = availableSemesters.filter((sem) =>
                  resolveActiveMaterialsForSemester(
                    availableMaterials,
                    semesterMaterials,
                    sem
                  ).some((m) => m.code === mat.code)
                ).length;
                return (
                  <div
                    key={mat.code}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 text-xs transition-colors ${
                      isActiveInSem ? 'bg-white' : 'bg-slate-50/80 opacity-75'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`font-semibold ${
                            isActiveInSem
                              ? 'text-slate-900'
                              : 'text-slate-500 line-through decoration-slate-300'
                          }`}
                        >
                          {mat.name}
                        </p>
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            typeof mat.kktp === 'number'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                          title={
                            typeof mat.kktp === 'number'
                              ? `KKTP khusus materi ini: ${mat.kktp}`
                              : `Belum diatur khusus — mengikuti KKM aktif (${semesterKkm[curriculumMaterialSemester] ?? 78})`
                          }
                        >
                          KKTP {resolveMaterialKktp(mat, semesterKkm[curriculumMaterialSemester] ?? 78)}
                          {typeof mat.kktp !== 'number' ? ' (ikut KKM)' : ''}
                        </span>
                      </div>
                      {mat.description && (
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 line-clamp-2">
                          {mat.description}
                        </p>
                      )}
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {mat.code} · {usageCount} data nilai · Aktif di{' '}
                        {activeSemCount}/{availableSemesters.length} semester
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActiveInSem}
                        aria-label={`${isActiveInSem ? 'Nonaktifkan' : 'Aktifkan'} materi ${mat.name} untuk periode ${curriculumMaterialSemester}`}
                        title={
                          isLastActive
                            ? 'Minimal 1 materi inti harus tetap aktif per periode'
                            : isActiveInSem
                              ? `Nonaktifkan untuk ${curriculumMaterialSemester}`
                              : `Aktifkan untuk ${curriculumMaterialSemester}`
                        }
                        disabled={savingSemesterMaterials || isLastActive}
                        onClick={() =>
                          handleToggleMaterialForSemester(mat.code, mat.name)
                        }
                        className={`inline-flex min-h-[34px] items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          isActiveInSem
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                            isActiveInSem ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                              isActiveInSem ? 'translate-x-3.5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                        <span>{isActiveInSem ? 'Aktif' : 'Nonaktif'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingMaterial({
                            originalCode: mat.code,
                            code: mat.code,
                            name: mat.name,
                            kktp: typeof mat.kktp === 'number' ? String(mat.kktp) : '',
                            description: mat.description ?? '',
                            codeTouched: true,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(mat.code, mat.name)}
                        aria-label={`Hapus materi ${mat.name}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Periode, Semester & KKM per Tingkat Kelas */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Periode, Semester & KKM ({availableSemesters.length})
                </h2>
                <p className="text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">KKM</span> adalah batas nilai minimum pada{' '}
                  <span className="font-semibold text-slate-700">nilai rata-rata keseluruhan nilai akhir</span>{' '}
                  (Kelas 7: {classKkm['7'] ?? 78}). Untuk batas minimum per materi inti, atur KKTP di samping kiri.
                </p>
              </div>
              <Calendar className="h-5 w-5 shrink-0 text-emerald-600" />
            </div>

            <form
              onSubmit={handleSaveClassKkm}
              className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  KKM per Tingkat Kelas
                </p>
                <span className="font-mono text-[11px] font-semibold text-emerald-800">
                  Kelas 7 = {draftClassKkm['7']}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { key: '7', label: 'KKM Kelas 7' },
                    { key: '8', label: 'KKM Kelas 8' },
                    { key: '9', label: 'KKM Kelas 9' },
                  ] as const
                ).map((item) => (
                  <div key={item.key}>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      {item.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={draftClassKkm[item.key]}
                      onChange={(e) =>
                        setDraftClassKkm((prev) => ({
                          ...prev,
                          [item.key]: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={savingClassKkm}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {savingClassKkm ? 'Menyimpan...' : 'Simpan KKM Tingkat Kelas'}
                </span>
              </button>
            </form>

            <form
              onSubmit={handleSaveSemester}
              className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  {editingSemester.originalName
                    ? `Edit Periode (${editingSemester.originalName})`
                    : 'Tambah Periode / Semester Baru'}
                </p>
                {editingSemester.originalName && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSemester({
                        name: '',
                        kkm: '78',
                        setActive: false,
                      })
                    }
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Nama Periode / Semester
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSemester.name}
                    onChange={(e) =>
                      setEditingSemester((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Genap 2026/2027"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    KKM Semester (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={editingSemester.kkm}
                    onChange={(e) =>
                      setEditingSemester((prev) => ({
                        ...prev,
                        kkm: e.target.value,
                      }))
                    }
                    placeholder="78"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editingSemester.setActive}
                  onChange={(e) =>
                    setEditingSemester((prev) => ({
                      ...prev,
                      setActive: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Langsung jadikan sebagai Semester Aktif portal</span>
              </label>

              <button
                type="submit"
                disabled={savingSemester}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {editingSemester.originalName ? (
                  <Save className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {savingSemester
                    ? 'Menyimpan...'
                    : editingSemester.originalName
                      ? 'Simpan Perubahan Semester'
                      : 'Tambah Periode Semester'}
                </span>
              </button>
            </form>

            <div className="mt-4 divide-y divide-slate-100">
              {availableSemesters.map((sem) => {
                const isActive = sem === settings.activeSemester;
                const isSelectedForMaterials = sem === curriculumMaterialSemester;
                const usageCount = grades.filter(
                  (g) => g.semester === sem
                ).length;
                const semKkm = semesterKkm?.[sem] ?? 75;
                const semActiveMatCount = resolveActiveMaterialsForSemester(
                  availableMaterials,
                  semesterMaterials,
                  sem
                ).length;
                return (
                  <div
                    key={sem}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {sem}
                        {isActive && (
                          <span className="ml-2 text-[11px] font-bold text-emerald-600">
                            · Aktif
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        KKM {semKkm} · {semActiveMatCount}/{availableMaterials.length} materi aktif · {usageCount} entri nilai tersimpan
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCurriculumMaterialSemester(sem)}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          isSelectedForMaterials
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {isSelectedForMaterials ? 'Sedang Diatur' : 'Atur Materi'}
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleActivateSemester(sem)}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Jadikan Aktif
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingSemester({
                            originalName: sem,
                            name: sem,
                            kkm: String(semKkm),
                            setActive: isActive,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSemester(sem)}
                        aria-label={`Hapus semester ${sem}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REAL-TIME QR SCAN & RFID/NFC TAP ATTENDANCE + MANUAL + WHATSAPP ALERT */}
      {activeTab === 'attendance' && (
        <div className="mt-6 space-y-6">
          {/* Manual Attendance Panel with Class Filter & Status Checkboxes */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-emerald-600 shrink-0" />
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    Absensi Manual Per Kelas
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pilih kelas dan tanggal, lalu centang keterangan Hadir, Ijin/Dispen, Sakit, atau Alpa. Data langsung masuk ke Log Kehadiran dan sinkron ke akun siswa.
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:flex-wrap sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAttendanceAudio();
                    setVoiceNotifEnabled((prev) => !prev);
                  }}
                  title={voiceNotifEnabled ? 'Suara Aktif' : 'Suara Mati'}
                  aria-label={voiceNotifEnabled ? 'Suara Aktif' : 'Suara Mati'}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0 ${
                    voiceNotifEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {voiceNotifEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handlePrintManualAttendancePdf()}
                  disabled={manualAttStudents.length === 0 || exportingManualAttPdf}
                  title={exportingManualAttPdf ? 'Mencetak...' : 'Cetak Absen PDF'}
                  aria-label={exportingManualAttPdf ? 'Mencetak...' : 'Cetak Absen PDF'}
                  className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white p-0 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto sm:px-3"
                >
                  <Printer className="h-4 w-4 shrink-0 text-emerald-700 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">
                    {exportingManualAttPdf ? 'Mencetak...' : 'Cetak Absen PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScannerModalOpen(true)}
                  disabled={students.length === 0 || savingManualAtt}
                  title="Scan Lembar PDF"
                  aria-label="Scan Lembar PDF"
                  className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 p-0 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto sm:px-3"
                >
                  <ScanLine className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Scan Lembar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleCheckAllManualHadir}
                  disabled={manualAttStudents.length === 0 || savingManualAtt}
                  title="Centang Semua Hadir"
                  aria-label="Centang Semua Hadir"
                  className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 p-0 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto sm:px-3"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Centang Semua Hadir</span>
                </button>
                {(() => {
                  const manualDraftCount = new Set([
                    ...Object.keys(manualAttDrafts),
                    ...Object.keys(manualAttBehaviorDrafts),
                    ...Object.keys(manualAttNoteDrafts),
                  ]).size;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={handleSaveManualAttendance}
                        disabled={savingManualAtt || manualDraftCount === 0}
                        title={
                          savingManualAtt
                            ? 'Menyimpan...'
                            : manualDraftCount > 0
                              ? `Simpan Absensi (${manualDraftCount})`
                              : 'Simpan Absensi'
                        }
                        aria-label={
                          savingManualAtt
                            ? 'Menyimpan...'
                            : manualDraftCount > 0
                              ? `Simpan Absensi (${manualDraftCount})`
                              : 'Simpan Absensi'
                        }
                        className="relative inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg bg-slate-900 p-0 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto sm:px-4"
                      >
                        <Save className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                        {manualDraftCount > 0 && (
                          <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-bold text-white sm:hidden">
                            {manualDraftCount}
                          </span>
                        )}
                        <span className="hidden sm:inline">
                          {savingManualAtt
                            ? 'Menyimpan...'
                            : manualDraftCount > 0
                              ? `Simpan Absensi (${manualDraftCount})`
                              : 'Simpan Absensi'}
                        </span>
                      </button>
                      {manualDraftCount > 0 && (
                        <button
                          type="button"
                          onClick={handleClearManualAttDrafts}
                          disabled={savingManualAtt}
                          title="Batal Pilihan"
                          aria-label="Batal Pilihan"
                          className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white p-0 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto sm:px-3"
                        >
                          <RotateCcw className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                          <span className="hidden sm:inline">Batal Pilihan</span>
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Filters: Date, Class, Search */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Tanggal Absensi
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBlankAttPdfDate(false);
                      setAttendanceDate(getLocalDateStr(new Date()));
                    }}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Hari Ini
                  </button>
                </div>
                <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 select-none">
                  <input
                    type="checkbox"
                    checked={blankAttPdfDate}
                    onChange={(e) => setBlankAttPdfDate(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Kosongkan tanggal saat cetak PDF (tulis tangan)</span>
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Filter Kelas
                </label>
                <select
                  value={manualAttClassFilter}
                  onChange={(e) => setManualAttClassFilter(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value="Semua Kelas">Semua Kelas ({students.length} siswa)</option>
                  {activeClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Cari Siswa (Nama / NISN)
                </label>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={manualAttSearch}
                    onChange={(e) => setManualAttSearch(e.target.value)}
                    placeholder="Ketik nama atau NISN..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Materi Pembelajaran Pertemuan & Bulk Nilai Prilaku */}
            <div className="mt-3 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:p-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="hidden min-w-0 flex-1 sm:block">
                <label className="block text-[11px] font-semibold text-slate-700">
                  Materi Pembelajaran Pertemuan (Otomatis untuk Deskripsi Nilai Prilaku &amp; PDF)
                </label>
                <input
                  type="text"
                  list="manual-att-material-presets"
                  value={manualAttMaterialTopic}
                  onChange={(e) => setManualAttMaterialTopic(e.target.value)}
                  placeholder="Contoh: Atletik, Kebugaran Jasmani (TKJ), Bola Voli..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                <datalist id="manual-att-material-presets">
                  {availableMaterials.map((m) => (
                    <option key={m.code} value={m.name} />
                  ))}
                </datalist>
                <p className="mt-1 text-[10px] text-slate-500">
                  Auto catatan:{' '}
                  <span className="font-semibold text-emerald-700">A</span> Sangat Baik ·{' '}
                  <span className="font-semibold text-sky-700">B</span> Baik (Default) ·{' '}
                  <span className="font-semibold text-amber-700">C</span> Cukup ·{' '}
                  <span className="font-semibold text-red-700">D</span> Kurang Baik
                </p>
              </div>
              <div className="w-full shrink-0 sm:w-auto">
                <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:block">
                  Set Semua Prilaku
                </span>
                <div className="grid grid-cols-4 gap-2 sm:mt-1 sm:flex sm:items-center sm:gap-1">
                  {BEHAVIOR_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      disabled={manualAttStudents.length === 0 || savingManualAtt}
                      onClick={() => handleSetAllManualBehavior(g)}
                      title={`Terapkan nilai prilaku ${g} (${BEHAVIOR_GRADE_META[g].predicate}) ke semua siswa di filter`}
                      className={`h-9 w-full rounded-lg border px-2 text-xs font-bold transition hover:opacity-90 disabled:opacity-45 sm:h-8 sm:w-auto sm:min-w-[34px] ${BEHAVIOR_GRADE_META[g].badgeCls}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rekap Absensi Harian (PDF / JPEG) & Share WA Wali Kelas */}
            {(() => {
              const dailySummary = buildDailyAttendanceRecapSummary({
                students,
                attendance,
                className: manualAttClassFilter,
                date: attendanceDate,
                draftStatusByStudentId: manualAttDrafts,
                draftBehaviorByStudentId: manualAttBehaviorDrafts,
                draftNoteByStudentId: manualAttNoteDrafts,
              });
              const portalUrl =
                typeof window !== 'undefined' ? window.location.origin : '';
              const waText = buildDailyAttendanceWaMessage({
                settings,
                summary: dailySummary,
                materialTopic: manualAttMaterialTopic,
                portalUrl,
              });
              const openClassWa = (clsName: string) => {
                const clsSummary =
                  clsName === manualAttClassFilter
                    ? dailySummary
                    : buildDailyAttendanceRecapSummary({
                        students,
                        attendance,
                        className: clsName,
                        date: attendanceDate,
                        draftStatusByStudentId: manualAttDrafts,
                        draftBehaviorByStudentId: manualAttBehaviorDrafts,
                        draftNoteByStudentId: manualAttNoteDrafts,
                      });
                const text =
                  clsName === manualAttClassFilter
                    ? waText
                    : buildDailyAttendanceWaMessage({
                        settings,
                        summary: clsSummary,
                        materialTopic: manualAttMaterialTopic,
                        portalUrl,
                      });
                const url = buildWhatsappShareUrl({
                  phone: clsSummary.homeroomWhatsapp,
                  text,
                });
                const a = document.createElement('a');
                a.href = url;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.click();
              };

              return (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        <span>
                          Rekap Absensi Harian ({dailySummary.dateLabel})
                        </span>
                        <span className="rounded-md border border-emerald-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          {dailySummary.className === 'Semua Kelas'
                            ? 'Semua Kelas'
                            : `Kelas ${dailySummary.className}`}
                        </span>
                        {dailySummary.hasDraftChanges && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Memuat draft
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-700">
                        <span>
                          Wali Kelas:{' '}
                          <strong className="text-slate-900">
                            {dailySummary.homeroomName || '-'}
                          </strong>
                          {dailySummary.homeroomWhatsapp
                            ? ` (${dailySummary.homeroomWhatsapp})`
                            : ''}
                        </span>
                        <span className="hidden text-slate-300 sm:inline">•</span>
                        <span className="font-mono text-[10px] font-bold text-emerald-800">
                          H:{dailySummary.hadir}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-amber-700">
                          T:{dailySummary.terlambat}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-blue-700">
                          I:{dailySummary.izin}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-violet-700">
                          S:{dailySummary.sakit}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-rose-700">
                          A:{dailySummary.alpa}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-slate-500">
                          Belum:{dailySummary.belum}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={dailySummary.total === 0}
                        onClick={() =>
                          downloadDailyAttendanceRecapPdf({
                            settings,
                            summary: dailySummary,
                            materialTopic: manualAttMaterialTopic,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-45 whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Rekap PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={dailySummary.total === 0}
                        onClick={() =>
                          downloadDailyAttendanceRecapJpg({
                            settings,
                            summary: dailySummary,
                            materialTopic: manualAttMaterialTopic,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-sky-700 transition hover:bg-sky-50 disabled:opacity-45 whitespace-nowrap"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>Rekap JPEG</span>
                      </button>
                      {dailySummary.className !== 'Semua Kelas' && (
                        <button
                          type="button"
                          disabled={!dailySummary.homeroomWhatsapp}
                          onClick={() => openClassWa(dailySummary.className)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-45 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WA Wali Kelas {dailySummary.className}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {dailySummary.className === 'Semua Kelas' &&
                    activeClasses.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-emerald-200/80 pt-2">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                          Kirim WA Wali Kelas:
                        </span>
                        {activeClasses.map((cls) => (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => openClassWa(cls)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>{cls}</span>
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            })()}

            {/* Student Checklist Table (Desktop) & Cards (Mobile) */}
            <div className="mt-4 max-h-[420px] overflow-y-auto rounded-xl border border-slate-200">
              {manualAttStudents.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada siswa ditemukan untuk filter kelas atau pencarian saat ini.
                </div>
              ) : (
                <>
                  {/* Mobile Checklist View */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {filteredManualAttStudents.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Tidak ada siswa yang sesuai dengan filter kolom saat ini.
                      </div>
                    ) : (
                      filteredManualAttStudents.map((stu, idx) => {
                      const savedRecord = attendanceByStudentOnDate.get(stu.id);
                      const draftStatus = manualAttDrafts[stu.id];
                      const activeStatus = draftStatus ?? savedRecord?.status;
                      const draftBehavior = manualAttBehaviorDrafts[stu.id];
                      const activeBehavior = resolveBehaviorGrade(
                        draftBehavior ?? savedRecord?.behaviorGrade
                      );
                      const hasExplicitBehavior = Boolean(
                        draftBehavior || savedRecord?.behaviorGrade
                      );
                      const activeMaterial =
                        manualAttMaterialTopic.trim() ||
                        savedRecord?.materialTopic ||
                        '';
                      const activeNote =
                        manualAttNoteDrafts[stu.id] !== undefined
                          ? manualAttNoteDrafts[stu.id]
                          : (savedRecord?.behaviorNote ?? '');
                      const options: Array<{
                        value: AttendanceStatus;
                        label: string;
                        activeCls: string;
                        boxCls: string;
                      }> = [
                        {
                          value: 'Hadir',
                          label: 'Hadir',
                          activeCls:
                            'border-emerald-600 bg-emerald-50 text-emerald-800',
                          boxCls: 'border-emerald-600 bg-emerald-600 text-white',
                        },
                        {
                          value: 'Izin',
                          label: 'Ijin/Dispen',
                          activeCls: 'border-sky-600 bg-sky-50 text-sky-800',
                          boxCls: 'border-sky-600 bg-sky-600 text-white',
                        },
                        {
                          value: 'Sakit',
                          label: 'Sakit',
                          activeCls:
                            'border-amber-500 bg-amber-50 text-amber-800',
                          boxCls: 'border-amber-500 bg-amber-500 text-white',
                        },
                        {
                          value: 'Alpa',
                          label: 'Alpa',
                          activeCls: 'border-red-600 bg-red-50 text-red-800',
                          boxCls: 'border-red-600 bg-red-600 text-white',
                        },
                      ];
                      return (
                        <div key={stu.id} className="p-3 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                {idx + 1}. {stu.name}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {stu.className} · NISN {stu.nis}
                              </p>
                            </div>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                draftStatus ||
                                draftBehavior ||
                                manualAttNoteDrafts[stu.id] !== undefined
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : savedRecord
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-slate-50 text-slate-400'
                              }`}
                            >
                              {draftStatus ||
                              draftBehavior ||
                              manualAttNoteDrafts[stu.id] !== undefined
                                ? 'Siap Simpan'
                                : savedRecord
                                  ? `Tercatat: ${savedRecord.status === 'Izin' ? 'Ijin/Dispen' : savedRecord.status}`
                                  : 'Belum Absen'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {options.map((opt) => {
                              const checked = activeStatus === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="checkbox"
                                  aria-checked={checked}
                                  onClick={() =>
                                    handleToggleManualStatus(stu.id, opt.value)
                                  }
                                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                                    checked
                                      ? opt.activeCls
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  <span
                                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                                      checked
                                        ? opt.boxCls
                                        : 'border-slate-300 bg-white text-transparent'
                                    }`}
                                  >
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  </span>
                                  <span>{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                Nilai Prilaku{' '}
                                {!hasExplicitBehavior && (
                                  <span className="font-normal normal-case text-sky-700">
                                    (Default B)
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1">
                                {BEHAVIOR_GRADES.map((g) => (
                                  <button
                                    key={g}
                                    type="button"
                                    onClick={() =>
                                      handleSetManualBehavior(stu.id, g)
                                    }
                                    className={`h-7 min-w-[30px] rounded-md border text-[11px] font-bold transition ${
                                      activeBehavior === g
                                        ? BEHAVIOR_GRADE_META[g].activeBtnCls
                                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    {g}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <p className="text-[10px] leading-snug text-slate-600">
                              {getAutoBehaviorDescription(
                                activeBehavior,
                                activeMaterial
                              )}
                            </p>
                            <input
                              type="text"
                              value={activeNote}
                              maxLength={400}
                              onChange={(e) =>
                                handleSetManualBehaviorNote(
                                  stu.id,
                                  e.target.value
                                )
                              }
                              placeholder="Catatan tambahan manual (opsional)..."
                              className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })
                    )}
                  </div>

                  {/* Desktop Checklist Table */}
                  {(() => {
                    const hasManualAttColFilter =
                      manualAttColFilters.student.trim() !== '' ||
                      manualAttColFilters.className !== 'ALL' ||
                      manualAttColFilters.savedStatus !== 'ALL' ||
                      manualAttColFilters.selectedStatus !== 'ALL';

                    return (
                      <table className="hidden w-full text-left text-xs md:table">
                        <thead className="sticky top-0 z-10 bg-slate-50">
                          <tr className="border-b border-slate-200 font-semibold text-slate-600">
                            <th className="py-2.5 pl-4 pr-2 w-10">No</th>
                            <th className="py-2.5 px-2">Siswa</th>
                            <th className="py-2.5 px-2">Kelas</th>
                            <th className="py-2.5 px-2">Status Tanggal Ini</th>
                            <th className="py-2.5 px-3 text-center">
                              Centang Keterangan Kehadiran
                            </th>
                            <th className="py-2.5 px-3 min-w-[260px]">
                              Nilai Prilaku (A–D) &amp; Catatan
                            </th>
                          </tr>
                          <tr className="border-b border-slate-200 bg-slate-100/80">
                            <th className="py-1.5 pl-4 pr-2" />
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={manualAttColFilters.student}
                                onChange={(e) =>
                                  setManualAttColFilters((p) => ({
                                    ...p,
                                    student: e.target.value,
                                  }))
                                }
                                placeholder="Nama / NISN..."
                                aria-label="Filter kolom siswa absensi manual"
                                className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <select
                                value={manualAttColFilters.className}
                                onChange={(e) =>
                                  setManualAttColFilters((p) => ({
                                    ...p,
                                    className: e.target.value,
                                  }))
                                }
                                aria-label="Filter kolom kelas absensi manual"
                                className="w-full min-w-[80px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua</option>
                                {manualAttClasses.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                            </th>
                            <th className="py-1.5 px-2">
                              <select
                                value={manualAttColFilters.savedStatus}
                                onChange={(e) =>
                                  setManualAttColFilters((p) => ({
                                    ...p,
                                    savedStatus: e.target.value as
                                      | 'ALL'
                                      | 'Hadir'
                                      | 'Izin'
                                      | 'Sakit'
                                      | 'Alpa'
                                      | 'BELUM',
                                  }))
                                }
                                aria-label="Filter kolom status tercatat absensi manual"
                                className="w-full min-w-[110px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua Status</option>
                                <option value="Hadir">Hadir</option>
                                <option value="Izin">Ijin/Dispen</option>
                                <option value="Sakit">Sakit</option>
                                <option value="Alpa">Alpa</option>
                                <option value="BELUM">Belum Tercatat</option>
                              </select>
                            </th>
                            <th className="py-1.5 px-4">
                              <div className="flex items-center justify-center gap-2">
                                <select
                                  value={manualAttColFilters.selectedStatus}
                                  onChange={(e) =>
                                    setManualAttColFilters((p) => ({
                                      ...p,
                                      selectedStatus: e.target.value as
                                        | 'ALL'
                                        | 'Hadir'
                                        | 'Izin'
                                        | 'Sakit'
                                        | 'Alpa'
                                        | 'BELUM',
                                    }))
                                  }
                                  aria-label="Filter kolom centang keterangan kehadiran"
                                  className="min-w-[130px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                                >
                                  <option value="ALL">Semua Pilihan</option>
                                  <option value="Hadir">Centang: Hadir</option>
                                  <option value="Izin">
                                    Centang: Ijin/Dispen
                                  </option>
                                  <option value="Sakit">Centang: Sakit</option>
                                  <option value="Alpa">Centang: Alpa</option>
                                  <option value="BELUM">Belum Dipilih</option>
                                </select>
                                {hasManualAttColFilter && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setManualAttColFilters({
                                        student: '',
                                        className: 'ALL',
                                        savedStatus: 'ALL',
                                        selectedStatus: 'ALL',
                                      })
                                    }
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </th>
                            <th className="py-1.5 px-3 text-[10px] font-medium text-slate-500">
                              Default B bila kosong · catatan otomatis sesuai materi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {filteredManualAttStudents.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-8 text-center text-xs text-slate-500"
                              >
                                Tidak ada siswa yang sesuai dengan filter kolom saat ini.
                              </td>
                            </tr>
                          ) : (
                            filteredManualAttStudents.map((stu, idx) => {
                        const savedRecord = attendanceByStudentOnDate.get(stu.id);
                        const draftStatus = manualAttDrafts[stu.id];
                        const activeStatus = draftStatus ?? savedRecord?.status;
                        const draftBehavior = manualAttBehaviorDrafts[stu.id];
                        const activeBehavior = resolveBehaviorGrade(
                          draftBehavior ?? savedRecord?.behaviorGrade
                        );
                        const hasExplicitBehavior = Boolean(
                          draftBehavior || savedRecord?.behaviorGrade
                        );
                        const activeMaterial =
                          manualAttMaterialTopic.trim() ||
                          savedRecord?.materialTopic ||
                          '';
                        const activeNote =
                          manualAttNoteDrafts[stu.id] !== undefined
                            ? manualAttNoteDrafts[stu.id]
                            : (savedRecord?.behaviorNote ?? '');
                        const isRowChanged = Boolean(
                          draftStatus ||
                            draftBehavior ||
                            manualAttNoteDrafts[stu.id] !== undefined
                        );
                        const options: Array<{
                          value: AttendanceStatus;
                          label: string;
                          activeCls: string;
                          boxCls: string;
                        }> = [
                          {
                            value: 'Hadir',
                            label: 'Hadir',
                            activeCls:
                              'border-emerald-600 bg-emerald-50 text-emerald-800',
                            boxCls:
                              'border-emerald-600 bg-emerald-600 text-white',
                          },
                          {
                            value: 'Izin',
                            label: 'Ijin/Dispen',
                            activeCls: 'border-sky-600 bg-sky-50 text-sky-800',
                            boxCls: 'border-sky-600 bg-sky-600 text-white',
                          },
                          {
                            value: 'Sakit',
                            label: 'Sakit',
                            activeCls:
                              'border-amber-500 bg-amber-50 text-amber-800',
                            boxCls: 'border-amber-500 bg-amber-500 text-white',
                          },
                          {
                            value: 'Alpa',
                            label: 'Alpa',
                            activeCls: 'border-red-600 bg-red-50 text-red-800',
                            boxCls: 'border-red-600 bg-red-600 text-white',
                          },
                        ];
                        return (
                          <tr
                            key={stu.id}
                            className={
                              isRowChanged
                                ? 'bg-emerald-50/35'
                                : 'hover:bg-slate-50'
                            }
                          >
                            <td className="py-2.5 pl-4 pr-2 font-mono text-[11px] text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="font-semibold text-slate-900">
                                {stu.name}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500">
                                NISN {stu.nis}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-700">
                              {stu.className}
                            </td>
                            <td className="py-2.5 px-2">
                              {draftStatus ? (
                                <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                  Ubah →{' '}
                                  {draftStatus === 'Izin'
                                    ? 'Ijin/Dispen'
                                    : draftStatus}
                                </span>
                              ) : isRowChanged && savedRecord ? (
                                <span className="inline-flex rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                                  Update Prilaku
                                </span>
                              ) : savedRecord ? (
                                <span
                                  className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                    savedRecord.status === 'Hadir'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : savedRecord.status === 'Alpa'
                                        ? 'bg-red-50 text-red-700'
                                        : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {savedRecord.status === 'Izin'
                                    ? 'Ijin/Dispen'
                                    : savedRecord.status}{' '}
                                  · {savedRecord.time}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Belum tercatat
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                {options.map((opt) => {
                                  const checked = activeStatus === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      role="checkbox"
                                      aria-checked={checked}
                                      onClick={() =>
                                        handleToggleManualStatus(
                                          stu.id,
                                          opt.value
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                        checked
                                          ? opt.activeCls
                                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                      }`}
                                    >
                                      <span
                                        className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                                          checked
                                            ? opt.boxCls
                                            : 'border-slate-300 bg-white text-transparent'
                                        }`}
                                      >
                                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                                      </span>
                                      <span>{opt.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-2 px-3 align-top">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <div className="flex items-center gap-1">
                                    {BEHAVIOR_GRADES.map((g) => (
                                      <button
                                        key={g}
                                        type="button"
                                        title={`${g}: ${BEHAVIOR_GRADE_META[g].predicate}`}
                                        onClick={() =>
                                          handleSetManualBehavior(stu.id, g)
                                        }
                                        className={`h-6 min-w-[26px] rounded border text-[11px] font-bold transition ${
                                          activeBehavior === g
                                            ? BEHAVIOR_GRADE_META[g].activeBtnCls
                                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {g}
                                      </button>
                                    ))}
                                  </div>
                                  {!hasExplicitBehavior && (
                                    <span className="text-[10px] font-medium text-sky-700">
                                      Default B
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] leading-snug text-slate-600">
                                  {getAutoBehaviorDescription(
                                    activeBehavior,
                                    activeMaterial
                                  )}
                                </p>
                                <input
                                  type="text"
                                  value={activeNote}
                                  maxLength={400}
                                  onChange={(e) =>
                                    handleSetManualBehaviorNote(
                                      stu.id,
                                      e.target.value
                                    )
                                  }
                                  placeholder="Catatan tambahan manual (opsional)..."
                                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })
                          )}
                        </tbody>
                      </table>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Scanner & USB RFID Panel */}
            <div className="space-y-6 lg:col-span-5">
              {/* Face Scan Camera Attendance Panel */}
              <AdminFaceScanPanel
                students={students}
                classes={activeClasses}
                defaultClassFilter={
                  classFilter && classFilter !== 'Semua Kelas'
                    ? classFilter
                    : 'ALL'
                }
                attendanceDate={attendanceDate}
                attendanceStatus={attendanceStatus}
                existingAttendance={attendance}
                voiceNotifEnabled={voiceNotifEnabled}
                onToggleVoice={() => {
                  unlockAttendanceAudio();
                  setVoiceNotifEnabled((prev) => !prev);
                }}
                onMatchStudent={async (stu) => {
                  return await submitAttendanceScan(stu.nis, 'FACE_SCAN');
                }}
              />

              {/* USB RFID / NFC Reader Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-emerald-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Tap Kartu RFID / NFC (USB Reader)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUsbModeActive(true);
                      rfidInputRef.current?.focus();
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      usbModeActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {usbModeActive ? 'USB Siaga' : 'Fokuskan Reader'}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Tempelkan kartu RFID/NFC pada USB Reader (otomatis terbaca) atau ketik UID/NISN lalu tekan Enter.
                </p>

                <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Waktu Perangkat (Real-Time):</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono font-semibold text-slate-900 tabular-nums">
                    <span>
                      {getLocalDateStr(liveNow)} · {getLocalTimeStr(liveNow)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttendanceDate(getLocalDateStr(new Date()))}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Hari Ini
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Tanggal Presensi
                    </label>
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Status Tercatat
                    </label>
                    <select
                      value={attendanceStatus}
                      onChange={(e) =>
                        setAttendanceStatus(e.target.value as AttendanceStatus)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="Hadir">Hadir</option>
                      <option value="Terlambat">Terlambat</option>
                      <option value="Izin">Ijin/Dispen</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Alpa">Alpa (Kirim WA)</option>
                    </select>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAttendanceScan(rfidInput, 'RFID_TAP');
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    ref={rfidInputRef}
                    type="text"
                    autoFocus
                    value={rfidInput}
                    onChange={(e) => setRfidInput(e.target.value)}
                    placeholder="Tap kartu RFID / masukkan UID (RF-2425-001)"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Catat Tap
                  </button>
                </form>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleWebNfcTap}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      nfcListening
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Nfc className="h-3.5 w-3.5" />
                    <span>{nfcListening ? 'Web NFC Aktif' : 'Aktifkan Web NFC'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectUsbSerialReader}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      usbSerialConnected
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>
                      {usbSerialConnected ? 'USB Serial Terhubung' : 'Hubungkan USB Serial'}
                    </span>
                  </button>
                </div>

                {unregisteredUid && (
                  <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5">
                    <p className="text-xs font-bold text-amber-900">
                      Kartu Baru Terdeteksi: <span className="font-mono">{unregisteredUid}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      Pilih siswa di bawah ini untuk menautkan UID kartu fisik tersebut dan langsung mencatat kehadiran:
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <select
                        value={linkStudentId}
                        onChange={(e) => setLinkStudentId(e.target.value)}
                        className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                      >
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.className} · {st.name} ({st.nis})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleLinkUnregisteredCard}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        Tautkan & Catat Hadir
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* QR Code Camera Scanner Panel */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-5 w-5 text-emerald-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      QR Code Scanner Real-Time
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAttendanceAudio();
                      setVoiceNotifEnabled((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      voiceNotifEnabled
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {voiceNotifEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    <span>{voiceNotifEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Pindai kartu QR siswa secara beruntun tanpa mematikan kamera, atau unggah gambar QR.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startQrCamera}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Mulai Kamera QR</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopQrCamera}
                      className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                    >
                      <span>Matikan Kamera</span>
                    </button>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Scan dari File QR</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {cameraActive && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                      <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse shrink-0" />
                      <span>
                        Kamera QR cepat aktif (deteksi instan · jeda anti-ganda 3 detik per kartu). Arahkan QR peserta berikutnya; tekan &quot;Matikan Kamera&quot; jika selesai.
                      </span>
                    </div>
                    <div
                      id="qr-reader-viewport"
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
                    />
                  </div>
                )}

                {/* Quick QR Simulation & Mass Absent Detection */}
                <div className="mt-5 border-t border-slate-100 pt-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Deteksi Absen & Notif WhatsApp Otomatis
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={classFilter}
                      onChange={(e) => setClassFilter(e.target.value)}
                      aria-label="Kelas untuk deteksi absen"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="Semua Kelas">Semua Kelas</option>
                      {activeClasses.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleMarkAbsentClass}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Tandai Belum Scan = Alpa & Kirim WA</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Attendance Log & Parent WhatsApp Dispatch Log */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7">
              <div className="flex flex-col gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold leading-snug text-slate-900">
                    Log Kehadiran Real-Time & Notifikasi WhatsApp
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Simpan rekap kehadiran terakhir sebagai default agar tersimpan permanen. Siswa Alpa/Ijin-Dispen/Sakit otomatis memicu notifikasi WhatsApp orang tua/wali.
                  </p>
                  {attendanceDefaultSavedInfo && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 sm:inline-flex sm:justify-start">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>Default Tersimpan</span>
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                        {attendanceDefaultSavedInfo.count} log ·{' '}
                        {new Date(
                          attendanceDefaultSavedInfo.savedAt
                        ).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                      <button
                        type="button"
                        disabled={
                          savingAttendanceDefault || restoringAttendanceDefault
                        }
                        onClick={() => void handleSaveAttendanceAsDefault()}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5 ${
                          attendanceDefaultSavedInfo
                            ? ''
                            : 'col-span-2 sm:col-span-1'
                        }`}
                      >
                        <Save className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {savingAttendanceDefault
                            ? 'Menyimpan...'
                            : 'Simpan Default'}
                        </span>
                      </button>

                      {attendanceDefaultSavedInfo &&
                        (confirmRestoreAttDefault ? (
                          <div className="grid grid-cols-2 gap-1.5 sm:inline-flex sm:items-center">
                            <button
                              type="button"
                              disabled={restoringAttendanceDefault}
                              onClick={() =>
                                void handleRestoreAttendanceDefault()
                              }
                              className="w-full rounded-lg bg-red-600 px-2 py-2 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:px-2.5 sm:py-1.5"
                            >
                              {restoringAttendanceDefault
                                ? 'Memulihkan...'
                                : 'Ya, Pulihkan'}
                            </button>
                            <button
                              type="button"
                              disabled={restoringAttendanceDefault}
                              onClick={() => setConfirmRestoreAttDefault(false)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap sm:w-auto sm:px-2.5 sm:py-1.5"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              savingAttendanceDefault ||
                              restoringAttendanceDefault
                            }
                            onClick={() => setConfirmRestoreAttDefault(true)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-white" />
                            <span>Pulihkan Default</span>
                          </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                      <button
                        type="button"
                        disabled={refreshingAttLogs}
                        onClick={() => void handleRefreshAttendanceLogs()}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 shrink-0 ${
                            refreshingAttLogs ? 'animate-spin' : ''
                          }`}
                        />
                        <span>
                          {refreshingAttLogs ? 'Menyegarkan...' : 'Refresh Log'}
                        </span>
                      </button>

                      <select
                        value={attLogClassFilter}
                        onChange={(e) => {
                          setAttLogClassFilter(e.target.value);
                          setConfirmResetAttTarget(null);
                        }}
                        aria-label="Filter kelas pada log kehadiran"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 sm:w-auto sm:min-w-[144px] sm:py-1.5"
                      >
                        <option value="Semua Kelas">Semua Kelas</option>
                        {activeClasses.map((c) => (
                          <option key={c} value={c}>
                            Kelas {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Filter Log Absensi Sesuai Tanggal */}
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="att-log-date-filter"
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 shrink-0"
                      >
                        <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Tanggal Log:</span>
                      </label>
                      <input
                        id="att-log-date-filter"
                        type="date"
                        value={attLogDateFilter}
                        onChange={(e) => setAttLogDateFilter(e.target.value)}
                        aria-label="Filter tanggal pada log kehadiran"
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-800 sm:flex-initial"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAttLogDateFilter(getLocalDateStr())}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            attLogDateFilter === getLocalDateStr()
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Hari Ini
                        </button>
                        {attLogDateFilter && (
                          <button
                            type="button"
                            onClick={() => setAttLogDateFilter('')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <X className="h-3 w-3" />
                            <span>Semua Tanggal</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                      {filteredAttendanceLogs.length} log ditampilkan
                    </span>
                  </div>
                </div>
              </div>

              {/* Reset Attendance Log Controls (All or Per Student) */}
              <div className="mt-3 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-2.5">
                <select
                  value={resetAttStudentId}
                  onChange={(e) => {
                    setResetAttStudentId(e.target.value);
                    setConfirmResetAttTarget(null);
                  }}
                  aria-label="Pilih siswa untuk reset log kehadiran"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 sm:min-w-[180px] sm:flex-1 sm:py-1.5"
                >
                  {attLogStudentOptions.length === 0 ? (
                    <option value="">Tidak ada siswa</option>
                  ) : (
                    attLogStudentOptions.map((stu) => (
                      <option key={stu.id} value={stu.id}>
                        {stu.name} · {stu.className} (
                        {attCountByStudent.get(stu.id) ?? 0} log)
                      </option>
                    ))
                  )}
                </select>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                  {confirmResetAttTarget &&
                  confirmResetAttTarget !== 'ALL' &&
                  confirmResetAttTarget === resetAttStudentId ? (
                    <div className="col-span-2 grid grid-cols-2 gap-1.5 sm:col-span-1 sm:inline-flex sm:items-center">
                      <button
                        type="button"
                        disabled={resettingAttendance}
                        onClick={() =>
                          void handleResetAttendance(resetAttStudentId)
                        }
                        className="w-full rounded-lg bg-red-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5"
                      >
                        {resettingAttendance ? 'Mereset...' : 'Ya, Reset Siswa'}
                      </button>
                      <button
                        type="button"
                        disabled={resettingAttendance}
                        onClick={() => setConfirmResetAttTarget(null)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap sm:w-auto sm:py-1.5"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        resettingAttendance ||
                        !resetAttStudentId ||
                        (attCountByStudent.get(resetAttStudentId) ?? 0) === 0
                      }
                      onClick={() =>
                        setConfirmResetAttTarget(resetAttStudentId)
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      <span>Reset Siswa</span>
                    </button>
                  )}

                  {confirmResetAttTarget === 'ALL' ? (
                    <div className="col-span-2 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 sm:col-span-1 sm:inline-flex sm:border-0 sm:bg-transparent sm:p-0">
                      <span className="text-[11px] font-semibold text-red-700">
                        Hapus {attendance.length} log?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={resettingAttendance}
                          onClick={() => void handleResetAttendance('ALL')}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                        >
                          {resettingAttendance
                            ? 'Mereset...'
                            : 'Ya, Reset Semua'}
                        </button>
                        <button
                          type="button"
                          disabled={resettingAttendance}
                          onClick={() => setConfirmResetAttTarget(null)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={resettingAttendance || attendance.length === 0}
                      onClick={() => setConfirmResetAttTarget('ALL')}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 whitespace-nowrap sm:w-auto sm:py-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Reset Semua ({attendance.length})</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 max-h-[600px] overflow-y-auto">
                {(() => {
                  const hasAttLogColFilter =
                    attLogColFilters.time.trim() !== '' ||
                    attLogColFilters.student.trim() !== '' ||
                    attLogColFilters.method !== 'ALL' ||
                    attLogColFilters.status !== 'ALL';

                  if (attendance.length === 0) {
                    return (
                      <p className="py-10 text-center text-xs text-slate-500">
                        Belum ada log kehadiran yang tercatat.
                      </p>
                    );
                  }

                  return (
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-white">
                        <tr className="border-b border-slate-200 font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">Waktu</th>
                          <th className="py-2.5 px-2">Siswa</th>
                          <th className="py-2.5 px-2">Metode</th>
                          <th className="py-2.5 px-2">Status</th>
                          <th className="py-2.5 pl-2 text-right">Aksi</th>
                        </tr>
                        <tr className="border-b border-slate-200 bg-slate-50/90">
                          <th className="py-1.5 pr-3">
                            <input
                              type="text"
                              value={attLogColFilters.time}
                              onChange={(e) =>
                                setAttLogColFilters((p) => ({
                                  ...p,
                                  time: e.target.value,
                                }))
                              }
                              placeholder="Tgl / jam..."
                              aria-label="Filter kolom waktu absensi"
                              className="w-full min-w-[90px] rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                            />
                          </th>
                          <th className="py-1.5 px-2">
                            <input
                              type="text"
                              value={attLogColFilters.student}
                              onChange={(e) =>
                                setAttLogColFilters((p) => ({
                                  ...p,
                                  student: e.target.value,
                                }))
                              }
                              placeholder="Nama / kelas / ortu..."
                              aria-label="Filter kolom siswa log absensi"
                              className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                            />
                          </th>
                          <th className="py-1.5 px-2">
                            <select
                              value={attLogColFilters.method}
                              onChange={(e) =>
                                setAttLogColFilters((p) => ({
                                  ...p,
                                  method: e.target.value as
                                    | 'ALL'
                                    | 'RFID_TAP'
                                    | 'QR_SCAN'
                                    | 'FACE_SCAN'
                                    | 'MANUAL',
                                }))
                              }
                              aria-label="Filter kolom metode absensi"
                              className="w-full min-w-[88px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                            >
                              <option value="ALL">Semua</option>
                              <option value="RFID_TAP">RFID/NFC</option>
                              <option value="QR_SCAN">QR Code</option>
                              <option value="FACE_SCAN">Face Scan</option>
                              <option value="MANUAL">Manual</option>
                            </select>
                          </th>
                          <th className="py-1.5 px-2">
                            <select
                              value={attLogColFilters.status}
                              onChange={(e) =>
                                setAttLogColFilters((p) => ({
                                  ...p,
                                  status: e.target.value as
                                    | 'ALL'
                                    | 'Hadir'
                                    | 'Izin'
                                    | 'Sakit'
                                    | 'Alpa',
                                }))
                              }
                              aria-label="Filter kolom status log absensi"
                              className="w-full min-w-[88px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                            >
                              <option value="ALL">Semua</option>
                              <option value="Hadir">Hadir</option>
                              <option value="Izin">Ijin/Dispen</option>
                              <option value="Sakit">Sakit</option>
                              <option value="Alpa">Alpa</option>
                            </select>
                          </th>
                          <th className="py-1.5 pl-2 text-right">
                            {hasAttLogColFilter && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAttLogColFilters({
                                    time: '',
                                    student: '',
                                    method: 'ALL',
                                    status: 'ALL',
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                              >
                                Reset
                              </button>
                            )}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAttendanceLogs.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-8 text-center text-xs text-slate-500"
                            >
                              Belum ada log kehadiran yang sesuai dengan filter
                              {attLogDateFilter
                                ? ` pada tanggal ${attLogDateFilter}`
                                : ''}
                              .
                            </td>
                          </tr>
                        ) : (
                          filteredAttendanceLogs.slice(0, 150).map((att) => {
                            const stu = studentLookup.get(att.studentId);
                            if (!stu) return null;
                        const isConfirmingRow =
                          confirmResetAttTarget === `row:${att.id}`;
                        return (
                          <tr key={att.id} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 tabular-nums">
                              {att.date}
                              <div>{att.time}</div>
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-900">
                              {stu.name}
                              <div className="text-[10px] font-normal text-slate-500">
                                {stu.className} · {stu.parentName}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600">
                              {att.method === 'RFID_TAP'
                                ? 'RFID/NFC'
                                : att.method === 'QR_SCAN'
                                  ? 'QR Code'
                                  : att.method === 'FACE_SCAN'
                                    ? 'Face Scan'
                                    : 'Manual'}
                            </td>
                            <td className="py-2.5 px-2 font-semibold">
                              {(() => {
                                const bhv = resolveBehaviorGrade(
                                  att.behaviorGrade
                                );
                                return (
                                  <div className="space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={
                                          att.status === 'Hadir'
                                            ? 'text-emerald-700'
                                            : att.status === 'Alpa'
                                              ? 'text-red-600'
                                              : att.status === 'Izin'
                                                ? 'text-sky-700'
                                                : 'text-amber-700'
                                        }
                                      >
                                        {att.status === 'Izin'
                                          ? 'Ijin/Dispen'
                                          : att.status}
                                      </span>
                                      <span
                                        title={getAutoBehaviorDescription(
                                          bhv,
                                          att.materialTopic
                                        )}
                                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-bold leading-none ${BEHAVIOR_GRADE_META[bhv].badgeCls}`}
                                      >
                                        Prilaku {bhv}
                                      </span>
                                    </div>
                                    {(att.materialTopic || att.behaviorNote) && (
                                      <p className="max-w-[190px] truncate text-[10px] font-normal text-slate-500">
                                        {att.materialTopic
                                          ? `${att.materialTopic}`
                                          : ''}
                                        {att.materialTopic && att.behaviorNote
                                          ? ' · '
                                          : ''}
                                        {att.behaviorNote || ''}
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {att.whatsappUrl && (
                                  <a
                                    href={att.whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                                      att.status === 'Alpa'
                                        ? 'bg-red-600 text-white hover:bg-red-700'
                                        : 'border border-slate-300 text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span>Kirim WA</span>
                                  </a>
                                )}
                                {isConfirmingRow ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={resettingAttendance}
                                      onClick={() =>
                                        void handleResetAttendance(stu.id)
                                      }
                                      className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                    >
                                      Ya, Reset
                                    </button>
                                    <button
                                      type="button"
                                      disabled={resettingAttendance}
                                      onClick={() =>
                                        setConfirmResetAttTarget(null)
                                      }
                                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                                    >
                                      Batal
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={resettingAttendance}
                                    onClick={() =>
                                      setConfirmResetAttTarget(`row:${att.id}`)
                                    }
                                    title={`Reset seluruh log kehadiran ${stu.name}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Reset</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                        )}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT MANAGEMENT & PHOTO UPLOAD PER STUDENT */}
      {activeTab === 'students' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {editingStudent.id ? 'Edit Data & Foto Siswa' : 'Tambah Siswa Baru'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Unggah foto per siswa untuk ditampilkan pada Kartu Profil Siswa (FUT) dan kartu presensi.
            </p>

            <form onSubmit={handleSaveStudent} className="mt-4 space-y-3">
              {/* Photo & QR Upload Previews */}
              <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-slate-200">
                  {editingStudent.photoUrl ? (
                    <CloudImage
                      src={editingStudent.photoUrl}
                      alt="Preview foto siswa"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-500">
                      <ImagePlus className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Foto Siswa</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleStudentPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Ditampilkan di Kartu Profil Siswa (FUT).
                  </p>
                </div>
              </div>

              {/* QR Code Upload per Siswa for Attendance Scan */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white p-1">
                    {editingStudent.qrImageUrl ? (
                      <CloudImage
                        src={editingStudent.qrImageUrl}
                        alt="Preview QR siswa"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <QrCode className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload QR Siswa</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleStudentQrUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateStudentQr}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Buat QR Otomatis
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Gambar QR dibaca otomatis untuk scan absensi kamera/file.
                    </p>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Isi Kode QR Terbaca (Scan Absen)
                  </label>
                  <input
                    type="text"
                    value={editingStudent.qrCodeValue}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        qrCodeValue: e.target.value,
                      }))
                    }
                    placeholder="Otomatis dari upload QR atau SMPN2PJOK:NISN"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    NISN (Nomor Induk Siswa Nasional)
                  </label>
                  <input
                    type="text"
                    required
                    value={editingStudent.nis}
                    onChange={(e) =>
                      setEditingStudent((p) => ({ ...p, nis: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas
                  </label>
                  <input
                    type="text"
                    required
                    list="student-class-options"
                    value={editingStudent.className}
                    onChange={(e) => {
                      const nextClass = e.target.value;
                      const nextTeacher = getDefaultHomeroomTeacher(nextClass);
                      setEditingStudent((p) => {
                        const shouldFillName =
                          !p.primarySportInterest.trim() ||
                          isLegacySportPlaceholder(p.primarySportInterest) ||
                          isDefaultHomeroomName(p.primarySportInterest);
                        const shouldFillWa =
                          !p.nonAcademicActivity.trim() ||
                          isLegacyActivityPlaceholder(p.nonAcademicActivity) ||
                          isDefaultHomeroomWhatsapp(p.nonAcademicActivity);
                        return {
                          ...p,
                          className: nextClass,
                          primarySportInterest:
                            shouldFillName && nextTeacher
                              ? nextTeacher.name
                              : p.primarySportInterest,
                          nonAcademicActivity:
                            shouldFillWa && nextTeacher
                              ? nextTeacher.whatsapp
                              : p.nonAcademicActivity,
                        };
                      });
                    }}
                    placeholder="Contoh: VII A"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  />
                  <datalist id="student-class-options">
                    {activeClasses.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Lengkap Siswa
                </label>
                <input
                  type="text"
                  required
                  value={editingStudent.name}
                  onChange={(e) =>
                    setEditingStudent((p) => ({ ...p, name: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    UID Kartu RFID/NFC
                  </label>
                  <input
                    type="text"
                    value={editingStudent.rfidUid}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        rfidUid: e.target.value,
                      }))
                    }
                    placeholder="RF-2425-001"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Jenis Kelamin
                  </label>
                  <select
                    value={editingStudent.gender}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        gender: e.target.value as 'L' | 'P',
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Orang Tua / Wali
                  </label>
                  <input
                    type="text"
                    value={editingStudent.parentName}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        parentName: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    No. WhatsApp Orang Tua/Wali
                  </label>
                  <input
                    type="text"
                    value={editingStudent.parentWhatsapp}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        parentWhatsapp: e.target.value,
                      }))
                    }
                    placeholder="62812... (WA Orang Tua/Wali)"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Wali Kelas
                  </label>
                  <input
                    type="text"
                    value={editingStudent.primarySportInterest}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        primarySportInterest: e.target.value,
                      }))
                    }
                    maxLength={80}
                    placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    No. WhatsApp Wali Kelas
                  </label>
                  <input
                    type="text"
                    value={editingStudent.nonAcademicActivity}
                    onChange={(e) =>
                      setEditingStudent((p) => ({
                        ...p,
                        nonAcademicActivity: e.target.value,
                      }))
                    }
                    maxLength={120}
                    placeholder="62812... (WA Wali Kelas)"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {savingStudent ? 'Menyimpan...' : 'Simpan Data Siswa'}
                  </span>
                </button>
                {editingStudent.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const defaultClass = activeClasses[0] || 'VII A';
                      const defaultTeacher = getDefaultHomeroomTeacher(defaultClass);
                      setEditingStudent({
                        nis: '',
                        name: '',
                        className: defaultClass,
                        gender: 'L',
                        rfidUid: '',
                        parentName: '',
                        parentWhatsapp: '',
                        photoUrl: '',
                        qrCodeValue: '',
                        qrImageUrl: '',
                        primarySportInterest: defaultTeacher?.name ?? '',
                        nonAcademicActivity: defaultTeacher?.whatsapp ?? '',
                        pin: '123456',
                      });
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7 flex flex-col gap-4">
            {/* Header Title & Count */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Direktori Siswa SMPN 2 Ciamis
                  </h2>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {filteredDirectoryStudents.length === students.length
                      ? `${students.length} Siswa`
                      : `${filteredDirectoryStudents.length} / ${students.length} Siswa`}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      onlineStudentStats.onlineCount > 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        onlineStudentStats.onlineCount > 0
                          ? 'bg-emerald-500 animate-pulse'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span>{onlineStudentStats.onlineCount} Online</span>
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Kelola siswa per individu, pantau status login/online real-time, atau Export/Import massal Excel &amp; CSV.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshOnlineStudentsNow()}
                disabled={refreshingOnlineStatus}
                title="Perbarui status siswa online sekarang"
                className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap sm:self-auto"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingOnlineStatus ? 'animate-spin' : ''}`}
                />
                <span>Cek Status Online</span>
              </button>
            </div>

            {/* Clean Export & Import Action Toolbar */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportStudentsToFile(students, 'xlsx', studentDirClassFilter)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export .XLSX</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportStudentsToFile(students, 'csv', studentDirClassFilter)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export .CSV</span>
                </button>
                <button
                  type="button"
                  onClick={downloadStudentImportTemplate}
                  className="rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-slate-500 hover:text-slate-900"
                >
                  Template
                </button>
                <button
                  type="button"
                  disabled={students.length === 0}
                  onClick={() => {
                    const target =
                      filteredDirectoryStudents[0] ?? students[0] ?? null;
                    if (target) setIdCardStudent(target);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Generate ID Card</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setStudentImportMode('merge')}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      studentImportMode === 'merge'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tambah / Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentImportMode('replace')}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      studentImportMode === 'replace'
                        ? 'bg-red-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Replace Semua
                  </button>
                </div>
                <label
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white transition-colors ${
                    studentImportMode === 'replace'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {studentImportMode === 'replace'
                      ? 'Import & Replace'
                      : 'Import Excel/CSV'}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportStudentsSpreadsheet}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  disabled={syncingHomeroom || students.length === 0}
                  onClick={async () => {
                    setSyncingHomeroom(true);
                    setFeedbackBanner(null);
                    try {
                      let updatedCount = 0;
                      const nextStudents = payload.students.map((stu) => {
                        const teacher = getDefaultHomeroomTeacher(stu.className);
                        if (!teacher) return stu;
                        const nextName = resolveHomeroomName(
                          stu.className,
                          stu.primarySportInterest
                        );
                        const nextWa = resolveHomeroomWhatsapp(
                          stu.className,
                          stu.nonAcademicActivity
                        );
                        const targetName =
                          isLegacySportPlaceholder(stu.primarySportInterest) ||
                          isDefaultHomeroomName(stu.primarySportInterest)
                            ? teacher.name
                            : nextName;
                        const targetWa =
                          isLegacyActivityPlaceholder(stu.nonAcademicActivity) ||
                          isDefaultHomeroomWhatsapp(stu.nonAcademicActivity)
                            ? teacher.whatsapp
                            : nextWa;
                        if (
                          targetName !== stu.primarySportInterest ||
                          targetWa !== stu.nonAcademicActivity
                        ) {
                          updatedCount += 1;
                          return {
                            ...stu,
                            primarySportInterest: targetName,
                            nonAcademicActivity: targetWa,
                          };
                        }
                        return stu;
                      });
                      if (onCommitCloudPayload) {
                        await onCommitCloudPayload(
                          { ...payload, students: nextStudents },
                          'students'
                        );
                      }
                      setFeedbackBanner({
                        type: 'success',
                        text:
                          updatedCount > 0
                            ? `Berhasil menyinkronkan Wali Kelas & No. WA default (VII A–VII G) pada ${updatedCount} data siswa.`
                            : 'Seluruh data siswa kelas VII A–VII G sudah sinkron dengan Wali Kelas default.',
                      });
                    } catch (err) {
                      setFeedbackBanner({
                        type: 'error',
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Gagal menyinkronkan Wali Kelas default.',
                      });
                    } finally {
                      setSyncingHomeroom(false);
                    }
                  }}
                  title="Terapkan & simpan nama Wali Kelas serta No. WA default kelas VII A–VII G ke seluruh siswa"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingHomeroom ? 'animate-spin' : ''}`} />
                  <span>{syncingHomeroom ? 'Menyinkronkan...' : 'Sync Wali Kelas VII A–G'}</span>
                </button>
              </div>
            </div>

            {/* Filter Per Kelas & Pencarian Nama / NISN */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <select
                  value={studentDirClassFilter}
                  onChange={(e) => setStudentDirClassFilter(e.target.value)}
                  aria-label="Filter kelas direktori siswa"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="Semua Kelas">
                    Semua Kelas ({students.length} siswa)
                  </option>
                  {activeClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative sm:col-span-7">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={studentDirSearch}
                  onChange={(e) => setStudentDirSearch(e.target.value)}
                  placeholder="Cari nama siswa atau NISN..."
                  aria-label="Cari nama atau NISN siswa"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                {studentDirSearch && (
                  <button
                    type="button"
                    onClick={() => setStudentDirSearch('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Status Login / Online */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                Status Login:
              </span>
              <button
                type="button"
                onClick={() => setStudentDirOnlineFilter('ALL')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  studentDirOnlineFilter === 'ALL'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Semua ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setStudentDirOnlineFilter('ONLINE')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  studentDirOnlineFilter === 'ONLINE'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    studentDirOnlineFilter === 'ONLINE'
                      ? 'bg-white'
                      : 'bg-emerald-500 animate-pulse'
                  }`}
                />
                <span>Sedang Online ({onlineStudentStats.onlineCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setStudentDirOnlineFilter('OFFLINE')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  studentDirOnlineFilter === 'OFFLINE'
                    ? 'border-slate-700 bg-slate-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Offline ({onlineStudentStats.offlineCount})
              </button>
            </div>

            {/* Student Directory List */}
            <div className="max-h-[600px] overflow-y-auto space-y-2.5 pr-1">
              {filteredDirectoryStudents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
                  <p className="text-xs font-medium text-slate-600">
                    {studentDirOnlineFilter === 'ONLINE' &&
                    !studentDirSearch.trim() &&
                    studentDirClassFilter === 'Semua Kelas'
                      ? 'Saat ini belum ada siswa yang sedang login / online di portal.'
                      : `Tidak ada siswa yang sesuai dengan filter kelas, status online, atau pencarian "${studentDirSearch}".`}
                  </p>
                  {(studentDirClassFilter !== 'Semua Kelas' ||
                    studentDirSearch.trim() !== '' ||
                    studentDirOnlineFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentDirClassFilter('Semua Kelas');
                        setStudentDirSearch('');
                        setStudentDirOnlineFilter('ALL');
                      }}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredDirectoryStudents.map((stu) => {
                  const presenceInfo = describeStudentPresence(
                    mergedOnlineStudents[stu.id],
                    onlineStudentStats.nowMs
                  );
                  return (
                  <div
                    key={stu.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      presenceInfo.online
                        ? 'border-emerald-200 bg-emerald-50/25 hover:border-emerald-300'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative h-11 w-11 shrink-0 rounded-xl border border-slate-200 bg-slate-100">
                          <div className="h-full w-full overflow-hidden rounded-xl">
                            {stu.photoUrl ? (
                              <CloudImage
                                src={stu.photoUrl}
                                alt={stu.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-display text-xs font-bold text-slate-500">
                                {stu.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <span
                            title={presenceInfo.detailText}
                            className={`absolute -right-1 -bottom-1 h-3.5 w-3.5 rounded-full border-2 border-white ${
                              presenceInfo.online
                                ? 'bg-emerald-500 animate-pulse'
                                : 'bg-slate-300'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {stu.name}
                            </p>
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                              {stu.className}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border ${
                                presenceInfo.online
                                  ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  presenceInfo.online
                                    ? 'bg-emerald-600 animate-pulse'
                                    : 'bg-slate-400'
                                }`}
                              />
                              <span>{presenceInfo.label}</span>
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 break-all sm:break-normal">
                            NISN {stu.nis} · RFID {stu.rfidUid || '-'}
                            {stu.qrImageUrl ? ' · QR Tersedia' : ''}
                          </p>
                          <p
                            className={`mt-0.5 text-[11px] font-medium ${
                              presenceInfo.online
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {presenceInfo.detailText}
                          </p>
                          {(() => {
                            const wkName = resolveHomeroomName(
                              stu.className,
                              stu.primarySportInterest
                            );
                            const wkWa = resolveHomeroomWhatsapp(
                              stu.className,
                              stu.nonAcademicActivity
                            );
                            if (!wkName && !wkWa) return null;
                            return (
                              <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                                Wali Kelas: <span className="font-semibold text-slate-800">{wkName || '-'}</span>
                                {wkWa ? ` · WA ${wkWa}` : ''}
                              </p>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {stu.qrImageUrl && (
                          <CloudQrDownloadLink
                            qrImageUrl={stu.qrImageUrl}
                            nis={stu.nis}
                            name={stu.name}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDetailStudent(stu);
                            setDetailSemester(semesterFilter);
                            setInlineMatEditor(null);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          Detail Akun
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewStudent(stu);
                            setPreviewSemester(semesterFilter);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          FUT Card
                        </button>
                        <button
                          type="button"
                          onClick={() => setIdCardStudent(stu)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <CreditCard className="h-3 w-3" />
                          <span>ID Card</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingReportCardStudentId === stu.id}
                          onClick={() =>
                            void handleExportStudentReportCard(
                              stu,
                              semesterFilter
                            )
                          }
                          title={`Unduh Rapot PDF ${stu.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-55"
                        >
                          <Download className="h-3 w-3 shrink-0" />
                          <span>
                            {exportingReportCardStudentId === stu.id
                              ? 'Membuat...'
                              : 'Rapot PDF'}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingStudent({
                              id: stu.id,
                              nis: stu.nis,
                              name: stu.name,
                              className: stu.className,
                              gender: stu.gender,
                              rfidUid: stu.rfidUid,
                              parentName: stu.parentName,
                              parentWhatsapp: stu.parentWhatsapp,
                              photoUrl: stu.photoUrl,
                              qrCodeValue: stu.qrCodeValue || '',
                              qrImageUrl: stu.qrImageUrl || '',
                              primarySportInterest: resolveHomeroomName(
                                stu.className,
                                stu.primarySportInterest
                              ),
                              nonAcademicActivity: resolveHomeroomWhatsapp(
                                stu.className,
                                stu.nonAcademicActivity
                              ),
                              pin: '',
                            })
                          }
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          Edit / Foto / QR
                        </button>
                        {confirmDeleteStudentId === stu.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(stu)}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
                            >
                              Yakin Hapus?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudentId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudentId(stu.id)}
                            aria-label={`Hapus siswa ${stu.name}`}
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: VISITOR ANALYTICS & LIVE STUDENT ONLINE MONITORING */}
      {activeTab === 'visitors' && (
        <AdminVisitorStatsTab
          students={students}
          onlineStudents={mergedOnlineStudents}
          visitorStats={mergedVisitorStats}
          availableClasses={activeClasses}
          liveNow={liveNow}
          refreshing={refreshingOnlineStatus}
          schoolName={settings.schoolName}
          onRefresh={handleRefreshOnlineStudentsNow}
          onOpenStudentDetail={(stu) => {
            setDetailStudent(stu);
            setDetailSemester(semesterFilter);
            setInlineMatEditor(null);
          }}
          onPreviewStudentFut={(stu) => {
            setPreviewStudent(stu);
            setPreviewSemester(semesterFilter);
          }}
        />
      )}

      {/* TAB 5: SCHOOL SETTINGS & WELCOME SITE LOGO CUSTOMIZATION */}
      {activeTab === 'settings' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Pengaturan Portal & Logo Welcome Site
              </h2>
              <p className="text-xs text-slate-500">
                Ubah logo sekolah pada animasi welcome site, header, dan kartu atlet siswa.
              </p>
            </div>

            <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-300 bg-slate-900">
                <CloudImage
                  src={draftSettings.logoUrl}
                  alt="Logo Sekolah Saat Ini"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                    <ImagePlus className="h-4 w-4" />
                    <span>Unggah Logo Baru</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSettings((p) => ({
                        ...p,
                        logoUrl:
                          '/src/assets/images/school_crest_logo_1794923887594.jpg',
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Reset Logo Default
                  </button>
                </div>
                <input
                  type="text"
                  value={draftSettings.logoUrl}
                  onChange={(e) =>
                    setDraftSettings((p) => ({ ...p, logoUrl: e.target.value }))
                  }
                  placeholder="Atau tempel URL logo gambar..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Foto Banner Beranda (Ringkasan Publik)
                </p>
                <p className="text-[11px] text-slate-500">
                  Ditampilkan di bagian utama halaman publik Portal Informasi Nilai &amp; Evaluasi Performa PJOK.
                </p>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
                  <CloudImage
                    src={
                      draftSettings.heroImageUrl?.trim() ||
                      DEFAULT_HERO_IMAGE_URL
                    }
                    alt="Foto Banner Beranda Saat Ini"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                      <ImagePlus className="h-4 w-4" />
                      <span>Unggah Foto Banner</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleHeroImageUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((p) => ({
                          ...p,
                          heroImageUrl: DEFAULT_HERO_IMAGE_URL,
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Reset Foto Default
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draftSettings.heroImageUrl ?? ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        heroImageUrl: e.target.value,
                      }))
                    }
                    placeholder="Atau tempel URL foto banner beranda..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Sekolah
                </label>
                <input
                  type="text"
                  value={draftSettings.schoolName}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      schoolName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Semester Aktif
                </label>
                <select
                  value={draftSettings.activeSemester}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      activeSemester: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  {Array.from(
                    new Set([
                      ...availableSemesters,
                      draftSettings.activeSemester,
                    ])
                  )
                    .filter(Boolean)
                    .map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Guru Mapel PJOK
                </label>
                <input
                  type="text"
                  value={draftSettings.teacherName}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      teacherName: e.target.value,
                    }))
                  }
                  placeholder="Nama lengkap beserta gelar..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  NIP Guru PJOK
                </label>
                <input
                  type="text"
                  value={draftSettings.teacherNip}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      teacherNip: e.target.value,
                    }))
                  }
                  placeholder="Contoh: 19890526 202221 1 006"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Kepala Sekolah (Tanda Tangan Semua Dokumen)
                </label>
                <input
                  type="text"
                  value={draftSettings.principalName ?? ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      principalName: e.target.value,
                    }))
                  }
                  maxLength={120}
                  placeholder="Contoh: H. Ahmad Suryadi, S.Pd., M.Pd."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Otomatis tampil di semua cetak PDF (Nilai, Agenda, Sumber Ajar, Referensi AI, RPP) &amp; Word (.docx).
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  NIP Kepala Sekolah
                </label>
                <input
                  type="text"
                  value={draftSettings.principalNip ?? ''}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      principalNip: e.target.value,
                    }))
                  }
                  maxLength={64}
                  placeholder="Contoh: 19690101 199512 1 001"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Alamat Sekolah (Ditampilkan di Footer & Kop PDF)
              </label>
              <textarea
                rows={2}
                value={draftSettings.schoolAddress}
                onChange={(e) =>
                  setDraftSettings((p) => ({
                    ...p,
                    schoolAddress: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-slate-800">
                  Link Sosial Media Resmi (Ditampilkan di Footer Portal)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Masukkan URL profil media sosial resmi sekolah atau kanal PJOK.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Instagram
                  </label>
                  <input
                    type="url"
                    value={draftSettings.socialLinks?.instagram ?? ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        socialLinks: {
                          ...p.socialLinks,
                          instagram: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://instagram.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    YouTube
                  </label>
                  <input
                    type="url"
                    value={draftSettings.socialLinks?.youtube ?? ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        socialLinks: {
                          ...p.socialLinks,
                          youtube: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://youtube.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Facebook
                  </label>
                  <input
                    type="url"
                    value={draftSettings.socialLinks?.facebook ?? ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        socialLinks: {
                          ...p.socialLinks,
                          facebook: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://facebook.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    TikTok
                  </label>
                  <input
                    type="url"
                    value={draftSettings.socialLinks?.tiktok ?? ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        socialLinks: {
                          ...p.socialLinks,
                          tiktok: e.target.value,
                        },
                      }))
                    }
                    placeholder="https://tiktok.com/@..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-800">
                Integrasi Gateway WhatsApp Otomatis (Opsional: Fonnte / Wablas)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={draftSettings.whatsappGatewayUrl}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      whatsappGatewayUrl: e.target.value,
                    }))
                  }
                  placeholder="https://api.fonnte.com/send"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
                <input
                  type="password"
                  value={draftSettings.whatsappGatewayToken}
                  onChange={(e) =>
                    setDraftSettings((p) => ({
                      ...p,
                      whatsappGatewayToken: e.target.value,
                    }))
                  }
                  placeholder="Token API Gateway WhatsApp"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Portal'}
              </span>
            </button>
          </form>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-900">
                Riwayat Notifikasi Terkirim ({notifications.length})
              </h2>
              <p className="text-xs text-slate-500">
                Log otomatis pembaruan nilai & peringatan ketidakhadiran orang tua/wali.
              </p>
              <div className="mt-4 max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                {notifications.slice(0, 15).map((n) => (
                  <div key={n.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {n.title}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {new Date(n.createdAt).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Data Default Portal & Cadangan Pemulihan
                </h3>
                {defaultSnapshotInfo?.exists && (
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                    Default Aktif ({defaultSnapshotInfo.gradesCount} nilai)
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {defaultSnapshotInfo?.exists ? (
                  <>
                    Portal menggunakan <strong>Data Default Hasil {defaultSnapshotInfo.source === 'manual' ? 'Simpan Manual' : 'Import Nilai'}</strong>{' '}
                    ({defaultSnapshotInfo.studentsCount} siswa,{' '}
                    {defaultSnapshotInfo.gradesCount} entri nilai · disimpan{' '}
                    {new Date(defaultSnapshotInfo.updatedAt).toLocaleString('id-ID')}).
                    Setiap pemulihan otomatis atau reset default akan kembali ke data ini.
                  </>
                ) : (
                  <>
                    Belum ada snapshot default hasil import. Saat Anda mengimpor
                    nilai atau menekan tombol Simpan sebagai Default di bawah,
                    data tersebut otomatis menjadi data default portal.
                  </>
                )}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingDefaultSnapshot}
                  onClick={handleSaveCurrentAsDefault}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {savingDefaultSnapshot
                      ? 'Menyimpan Default...'
                      : 'Jadikan Data Saat Ini sebagai Default'}
                  </span>
                </button>
                {confirmResetAll ? (
                  <>
                    <button
                      type="button"
                      disabled={resettingDefaultAll}
                      onClick={() => void handleResetDefaultAll(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${resettingDefaultAll ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {resettingDefaultAll
                          ? 'Memulihkan Data...'
                          : defaultSnapshotInfo?.exists
                            ? 'Yakin Pulihkan ke Default Import?'
                            : 'Yakin Reset ke Default Awal?'}
                      </span>
                    </button>
                    {defaultSnapshotInfo?.exists && (
                      <button
                        type="button"
                        disabled={resettingDefaultAll}
                        onClick={() => void handleResetDefaultAll(true)}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Reset Pabrik (Nilai 75)
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={resettingDefaultAll}
                      onClick={() => setConfirmResetAll(false)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {defaultSnapshotInfo?.exists
                        ? 'Pulihkan ke Default Hasil Import'
                        : 'Reset Seluruh Data ke Default'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: EXAM PRACTICE SETTINGS & EXCEL QUESTION BANK */}
      {activeTab === 'exam' && (
        <div className="mt-6 space-y-6">
          {/* Quick Visibility Bar: Show or Hide Menu Latihan Soal on Dashboard */}
          <div
            className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center ${
              examSettings.isPublished
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-amber-300 bg-amber-50/80'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  examSettings.isPublished
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {examSettings.isPublished ? (
                  <Eye className="h-5 w-5" />
                ) : (
                  <EyeOff className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    {examSettings.isPublished
                      ? 'Menu Ujian Siswa Sedang TAMPIL (Wajib Login Akun Siswa)'
                      : 'Menu Ujian Siswa Sedang DISEMBUNYIKAN (Hide)'}
                  </h2>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      examSettings.isPublished
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    {examSettings.isPublished ? 'Aktif (Login Siswa)' : 'Mode Hide'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {examSettings.isPublished
                    ? 'Soal tidak ditampilkan di publik. Siswa wajib masuk dengan akun NISN untuk mengerjakan sesuai jadwal & kelas target.'
                    : 'Tombol, kartu beranda, dan tab Ujian PJOK di portal siswa saat ini disembunyikan.'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {examSettings.isPublished ? (
                <button
                  type="button"
                  disabled={savingExamSettings}
                  onClick={() => handleToggleExamVisibility(false)}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-xs font-bold text-amber-800 shadow-xs transition-colors hover:bg-amber-100 disabled:opacity-60"
                >
                  <EyeOff className="h-4 w-4" />
                  <span>
                    {savingExamSettings
                      ? 'Menyimpan...'
                      : 'Sembunyikan (Hide) Ujian'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingExamSettings}
                  onClick={() => handleToggleExamVisibility(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Eye className="h-4 w-4" />
                  <span>
                    {savingExamSettings
                      ? 'Menyimpan...'
                      : 'Tampilkan Ujian'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Sub-tab Switcher: Pengaturan & Bank Soal vs Analitik & Hasil Ujian (Live) */}
          <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => setExamSubTab('settings')}
              title={`Pengaturan & Bank Soal (${examQuestions.length})`}
              aria-label={`Pengaturan & Bank Soal (${examQuestions.length})`}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 sm:py-2 ${
                examSubTab === 'settings'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Pengaturan &amp; Bank Soal</span>
              <span
                className={`hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold sm:inline ${
                  examSubTab === 'settings'
                    ? 'bg-slate-700 text-emerald-300'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {examQuestions.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setExamSubTab('offline')}
              title="Ujian Offline (PDF A–D & Scan LJK)"
              aria-label="Ujian Offline (PDF A–D & Scan LJK)"
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 sm:py-2 ${
                examSubTab === 'offline'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-700 hover:bg-sky-50 hover:text-sky-800'
              }`}
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">
                Ujian Offline (PDF A–D &amp; Scan LJK)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setExamSubTab('analytics')}
              title="Analitik & Hasil Ujian (Live)"
              aria-label="Analitik & Hasil Ujian (Live)"
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:px-4 sm:py-2 ${
                examSubTab === 'analytics'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">
                Analitik &amp; Hasil Ujian (Live)
              </span>
              <span
                className={`hidden h-2 w-2 rounded-full sm:inline-flex ${
                  examSubTab === 'analytics'
                    ? 'animate-pulse bg-emerald-200'
                    : 'animate-pulse bg-emerald-500'
                }`}
              />
            </button>
          </div>

          {examSubTab === 'offline' ? (
            <AdminOfflineExamPanel
              token={token}
              payload={payload}
              settings={settings}
              examSettings={examSettings}
              examQuestions={examQuestions}
              students={students}
              activeClasses={activeClasses}
              availableMaterials={availableMaterials}
              semesterMaterials={semesterMaterials}
              onApplyGradeMutations={
                onApplyGradeMutations ??
                (async () => ({ cloudSynced: false }))
              }
              onRefresh={async () => {
                await onRefresh('exam');
              }}
            />
          ) : examSubTab === 'analytics' ? (
            <AdminExamAnalyticsPanel
              token={token}
              payload={payload}
              examSettings={examSettings}
              examQuestions={examQuestions}
              students={students}
              grades={grades}
              activeClasses={activeClasses}
              availableSemesters={availableSemesters}
              availableMaterials={availableMaterials}
              semesterMaterials={semesterMaterials}
              semesterKkm={semesterKkm}
              classKkm={classKkm}
              initialAttempts={payload.examAttempts ?? []}
              onApplyGradeMutations={
                onApplyGradeMutations ??
                (async () => ({ cloudSynced: false }))
              }
              onRefresh={async () => {
                await onRefresh('exam');
              }}
              onExamSettingsUpdated={(next) => {
                setDraftExamSettings(next);
              }}
            />
          ) : (
            <>
          {/* Top Row: Exam Settings + Excel Import/Export */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveExamSettings}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Pengaturan Ujian Khusus Akun Siswa
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hanya bisa dikerjakan setelah login akun siswa. Atur jadwal,
                    target kelas, jumlah soal acak, durasi, & sinkronisasi ke Nilai
                    Pengetahuan.
                  </p>
                </div>
                <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800 tabular-nums">
                  Bank Soal: {examQuestions.length} Soal
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Judul Latihan Soal Ujian
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={draftExamSettings.title}
                  onChange={(e) =>
                    setDraftExamSettings((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Deskripsi / Petunjuk Singkat Peserta
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={draftExamSettings.description}
                  onChange={(e) =>
                    setDraftExamSettings((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Jumlah Soal Muncul per Peserta
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={draftExamSettings.questionCount}
                    onChange={(e) =>
                      setDraftExamSettings((prev) => ({
                        ...prev,
                        questionCount: Math.max(
                          1,
                          Math.min(500, Math.round(Number(e.target.value) || 20))
                        ),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-semibold text-slate-900"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Peserta menerima acak{' '}
                    <strong className="font-mono text-slate-800">
                      {Math.min(
                        draftExamSettings.questionCount,
                        Math.max(1, examQuestions.length)
                      )}
                    </strong>{' '}
                    dari {examQuestions.length} soal tersedia.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Durasi Waktu Ujian (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    required
                    value={draftExamSettings.durationMinutes}
                    onChange={(e) =>
                      setDraftExamSettings((prev) => ({
                        ...prev,
                        durationMinutes: Math.max(
                          1,
                          Math.min(300, Math.round(Number(e.target.value) || 20))
                        ),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-semibold text-slate-900"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Timer hitung mundur otomatis mengumpulkan saat 00:00.
                  </p>
                </div>
              </div>

              {/* Jadwal Tanggal, Jam & Target Kelas */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Jadwal Pelaksanaan & Target Kelas (Opsional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Kosongkan tanggal/jam jika ujian boleh dibuka kapan saja. Kosongkan
                    target kelas untuk membuka bagi semua kelas.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Tanggal Ujian
                    </label>
                    <input
                      type="date"
                      value={draftExamSettings.scheduledDate || ''}
                      onChange={(e) =>
                        setDraftExamSettings((prev) => ({
                          ...prev,
                          scheduledDate: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Jam Mulai
                    </label>
                    <input
                      type="time"
                      value={draftExamSettings.startTime || ''}
                      onChange={(e) =>
                        setDraftExamSettings((prev) => ({
                          ...prev,
                          startTime: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Jam Selesai
                    </label>
                    <input
                      type="time"
                      value={draftExamSettings.endTime || ''}
                      onChange={(e) =>
                        setDraftExamSettings((prev) => ({
                          ...prev,
                          endTime: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Target Kelas ({(draftExamSettings.targetClasses ?? []).length === 0 ? 'Semua Kelas' : `${(draftExamSettings.targetClasses ?? []).length} Kelas Dipilih`})
                    </span>
                    {(draftExamSettings.targetClasses ?? []).length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftExamSettings((prev) => ({
                            ...prev,
                            targetClasses: [],
                          }))
                        }
                        className="text-[10px] font-semibold text-emerald-700 hover:underline"
                      >
                        Reset Semua Kelas
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeClasses.map((cls) => {
                      const selected = (draftExamSettings.targetClasses ?? []).includes(cls);
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() =>
                            setDraftExamSettings((prev) => {
                              const current = prev.targetClasses ?? [];
                              return {
                                ...prev,
                                targetClasses: current.includes(cls)
                                  ? current.filter((c) => c !== cls)
                                  : [...current, cls],
                              };
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sinkronisasi Nilai Pengetahuan & Kunci Ujian */}
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={draftExamSettings.syncToPengetahuan !== false}
                    onChange={(e) =>
                      setDraftExamSettings((prev) => ({
                        ...prev,
                        syncToPengetahuan: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    <strong>Otomatis Masukkan Nilai Ujian ke Nilai Pengetahuan</strong>
                    <br />
                    <span className="text-[11px] text-slate-600">
                      Saat siswa menekan Kumpulkan / waktu habis, skor otomatis
                      tersimpan ke kolom Nilai Pengetahuan rapor.
                    </span>
                  </span>
                </label>

                {draftExamSettings.syncToPengetahuan !== false && (
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Semester Tujuan
                      </label>
                      <select
                        value={draftExamSettings.targetSemester || ''}
                        onChange={(e) =>
                          setDraftExamSettings((prev) => ({
                            ...prev,
                            targetSemester: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">
                          Otomatis (Semester Aktif: {settings.activeSemester})
                        </option>
                        {availableSemesters.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Materi Tujuan
                      </label>
                      <select
                        value={draftExamSettings.targetMaterialCode || ''}
                        onChange={(e) =>
                          setDraftExamSettings((prev) => ({
                            ...prev,
                            targetMaterialCode: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">Semua Materi Aktif Semester</option>
                        {availableMaterials.map((mat) => (
                          <option key={mat.code} value={mat.code}>
                            {mat.name} ({mat.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-emerald-200/70 pt-3 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={Boolean(draftExamSettings.allowRetake)}
                    onChange={(e) =>
                      setDraftExamSettings((prev) => ({
                        ...prev,
                        allowRetake: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    <strong>Izinkan Siswa Mengerjakan Ulang Mandiri (Retake)</strong>
                    <br />
                    <span className="text-[11px] text-slate-600">
                      Jika tidak dicentang, siswa hanya dapat mengerjakan 1 kali dan
                      terkunci setelah submit sampai Guru menekan <strong>Restart</strong>{' '}
                      di tab Analitik.
                    </span>
                  </span>
                </label>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={draftExamSettings.isPublished}
                    onChange={(e) =>
                      setDraftExamSettings((prev) => ({
                        ...prev,
                        isPublished: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    <strong>Tampilkan Menu Ujian di Dashboard & Portal Siswa</strong>{' '}
                    (Hilangkan centang untuk menyembunyikan / Hide)
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                    draftExamSettings.isPublished
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {draftExamSettings.isPublished ? 'TAMPIL' : 'HIDE'}
                </span>
              </label>

              <button
                type="submit"
                disabled={savingExamSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {savingExamSettings
                    ? 'Menyimpan...'
                    : 'Simpan Pengaturan Ujian'}
                </span>
              </button>
            </form>

            {/* Export & Import Excel/CSV Question Bank */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <div className="space-y-3">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Export & Import Excel Bank Soal
                </h2>
                <p className="text-xs leading-relaxed text-slate-600">
                  Anda dapat mengunggah lebih dari 20 soal (hingga 500 soal). Sistem
                  otomatis mengacak dan menampilkan sejumlah{' '}
                  <strong className="font-mono text-slate-900">
                    {examSettings.questionCount} soal
                  </strong>{' '}
                  beserta posisi jawaban acak untuk setiap peserta.
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      exportExamQuestionsToFile(examQuestions, 'xlsx')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Export Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportExamQuestionsToFile(examQuestions, 'csv')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-600" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadExamImportTemplate()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Unduh Template (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-800">
                  Import Soal dari File Excel (.xlsx) / CSV
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setExamImportMode('merge')}
                    className={`rounded-lg border px-3 py-2 text-left text-[11px] font-semibold transition-colors ${
                      examImportMode === 'merge'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Tambah & Update
                  </button>
                  <button
                    type="button"
                    onClick={() => setExamImportMode('replace')}
                    className={`rounded-lg border px-3 py-2 text-left text-[11px] font-semibold transition-colors ${
                      examImportMode === 'replace'
                        ? 'border-red-600 bg-red-50 text-red-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Replace Semua Soal
                  </button>
                </div>

                <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/60 px-4 py-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100">
                  <Upload className="h-4 w-4" />
                  <span>Pilih & Upload File Excel/CSV Soal</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportExamSpreadsheet}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Bottom Row: Manual Question Editor + Bank Question List */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveExamQuestion}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 lg:self-start"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  {editingExamQuestion.id
                    ? 'Edit Soal Ujian'
                    : 'Tambah Soal Ujian Manual'}
                </h2>
                {editingExamQuestion.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingExamQuestion({
                        topic: 'Sepak Bola',
                        question: '',
                        optionA: '',
                        optionB: '',
                        optionC: '',
                        optionD: '',
                        correctIndex: 0,
                        explanation: '',
                      })
                    }
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Materi / Topik Soal
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editingExamQuestion.topic}
                  onChange={(e) =>
                    setEditingExamQuestion((p) => ({
                      ...p,
                      topic: e.target.value,
                    }))
                  }
                  placeholder="Contoh: Sepak Bola / Kebugaran Jasmani"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Teks Pertanyaan
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={800}
                  value={editingExamQuestion.question}
                  onChange={(e) =>
                    setEditingExamQuestion((p) => ({
                      ...p,
                      question: e.target.value,
                    }))
                  }
                  placeholder="Tuliskan soal ujian PJOK..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Pilihan A
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={320}
                    value={editingExamQuestion.optionA}
                    onChange={(e) =>
                      setEditingExamQuestion((p) => ({
                        ...p,
                        optionA: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Pilihan B
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={320}
                    value={editingExamQuestion.optionB}
                    onChange={(e) =>
                      setEditingExamQuestion((p) => ({
                        ...p,
                        optionB: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Pilihan C
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={320}
                    value={editingExamQuestion.optionC}
                    onChange={(e) =>
                      setEditingExamQuestion((p) => ({
                        ...p,
                        optionC: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Pilihan D
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={320}
                    value={editingExamQuestion.optionD}
                    onChange={(e) =>
                      setEditingExamQuestion((p) => ({
                        ...p,
                        optionD: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Kunci Jawaban Benar (Saat Tampil Acak Otomatis Mengikuti Teks
                  Jawaban)
                </label>
                <select
                  value={editingExamQuestion.correctIndex}
                  onChange={(e) =>
                    setEditingExamQuestion((p) => ({
                      ...p,
                      correctIndex: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value={0}>A (Pilihan A)</option>
                  <option value={1}>B (Pilihan B)</option>
                  <option value={2}>C (Pilihan C)</option>
                  <option value={3}>D (Pilihan D)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pembahasan Singkat (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={editingExamQuestion.explanation}
                  onChange={(e) =>
                    setEditingExamQuestion((p) => ({
                      ...p,
                      explanation: e.target.value,
                    }))
                  }
                  placeholder="Catatan/pembahasan guru..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={savingExamQuestion}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {savingExamQuestion
                    ? 'Menyimpan...'
                    : editingExamQuestion.id
                      ? 'Simpan Perubahan Soal'
                      : 'Tambah ke Bank Soal'}
                </span>
              </button>
            </form>

            {/* Question Bank Directory */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Daftar Bank Soal Ujian ({examQuestions.length} Soal)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Peserta menerima{' '}
                    <strong className="font-mono text-slate-800">
                      {Math.min(
                        examSettings.questionCount,
                        examQuestions.length
                      )}
                    </strong>{' '}
                    soal acak dari daftar ini.
                  </p>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={examSearch}
                    onChange={(e) => setExamSearch(e.target.value)}
                    placeholder="Cari pertanyaan / materi..."
                    className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs sm:w-64"
                  />
                </div>
              </div>

              <div className="mt-4 max-h-[640px] space-y-3 overflow-y-auto pr-1">
                {examQuestions
                  .filter((q) => {
                    const query = examSearch.trim().toLowerCase();
                    if (!query) return true;
                    return (
                      q.question.toLowerCase().includes(query) ||
                      (q.topic || '').toLowerCase().includes(query) ||
                      q.options.some((o) => o.toLowerCase().includes(query))
                    );
                  })
                  .map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {q.topic || 'Umum PJOK'}
                            </span>
                          </div>
                          <p className="text-xs font-bold leading-relaxed text-slate-900">
                            {q.question}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingExamQuestion({
                                id: q.id,
                                topic: q.topic || 'Umum PJOK',
                                question: q.question,
                                optionA: q.options[0] || '',
                                optionB: q.options[1] || '',
                                optionC: q.options[2] || '',
                                optionD: q.options[3] || '',
                                correctIndex: q.correctIndex,
                                explanation: q.explanation || '',
                              })
                            }
                            aria-label="Edit soal"
                            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          {confirmDeleteExamId === q.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteExamQuestion(q.id)}
                                className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-red-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExamId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExamId(q.id)}
                              aria-label="Hapus soal"
                              className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctIndex;
                          const label = ['A', 'B', 'C', 'D'][optIdx];
                          return (
                            <div
                              key={`${q.id}-opt-${optIdx}`}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                isCorrect
                                  ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {label}.
                              </span>
                              <span className="truncate">{opt}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* TAB 8: LMS & LK MATERI AJAR + POIN PESERTA DIDIK */}
      {activeTab === 'lms' && (
        <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
              <div>
                <p className="text-[11px] font-semibold text-emerald-400 sm:text-xs">
                  Manajemen LMS Peserta Didik · LK 1 Materi & LK 2 Latihan
                </p>
                <h2 className="mt-1 font-display text-base font-bold leading-snug text-white sm:text-xl">
                  Atur Materi Ajar Terkunci (LK 1), Soal Pembahasan (LK 2), & Poin LMS
                </h2>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300 sm:text-xs">
                  Siswa wajib membaca materi LK 1 dalam mode Full Screen anti-capture sampai tuntas sebelum LK 2 (min. {MIN_LMS_LK2_QUESTIONS} soal acak + pembahasan otomatis dari Bank Soal) terbuka.
                </p>
              </div>
              <div className="grid w-full grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-center sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:px-4 sm:py-3">
                <div>
                  <p className="text-[10px] text-slate-400">Modul Aktif</p>
                  <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums sm:text-xl">
                    {lmsModules.filter((m) => m.isPublished).length}
                  </p>
                </div>
                <div className="border-l border-slate-800 pl-3">
                  <p className="text-[10px] text-slate-400">Total Soal Bank</p>
                  <p className="font-mono text-lg font-bold text-white tabular-nums sm:text-xl">
                    {examQuestions.length}
                  </p>
                </div>
              </div>
            </div>

            {(() => {
              const isLmsStudentMenuEnabled =
                payload.settings.lmsMenuEnabled !== false;
              return (
                <div
                  className={`mt-3.5 flex flex-col justify-between gap-3 rounded-xl border p-3 sm:mt-4 sm:flex-row sm:items-center sm:p-3.5 ${
                    isLmsStudentMenuEnabled
                      ? 'border-emerald-500/30 bg-emerald-950/40'
                      : 'border-amber-400/40 bg-amber-950/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isLmsStudentMenuEnabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {isLmsStudentMenuEnabled ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-white">
                          {isLmsStudentMenuEnabled
                            ? 'Menu LMS Sedang TAMPIL di Akun Siswa'
                            : 'Menu LMS Sedang DISEMBUNYIKAN (Hide) dari Akun Siswa'}
                        </p>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            isLmsStudentMenuEnabled
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {isLmsStudentMenuEnabled ? 'Aktif' : 'Mode Hide'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                        {isLmsStudentMenuEnabled
                          ? 'Tab Menu LMS, tombol pintasan, dan ringkasan poin LMS terlihat saat siswa login ke Portal Siswa.'
                          : 'Tab Menu LMS, tombol pintasan, dan ringkasan poin LMS disembunyikan sementara dari seluruh akun siswa.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center">
                    {isLmsStudentMenuEnabled ? (
                      <button
                        type="button"
                        disabled={savingLmsVisibility}
                        onClick={() =>
                          void handleToggleLmsStudentMenuVisibility(false)
                        }
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-center text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-60 sm:min-h-0 sm:w-auto sm:whitespace-nowrap"
                      >
                        <EyeOff className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {savingLmsVisibility
                            ? 'Menyimpan...'
                            : 'Sembunyikan (Hide) untuk Siswa'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={savingLmsVisibility}
                        onClick={() =>
                          void handleToggleLmsStudentMenuVisibility(true)
                        }
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-center text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60 sm:min-h-0 sm:w-auto sm:whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {savingLmsVisibility
                            ? 'Menyimpan...'
                            : 'Tampilkan di Akun Siswa'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Create / Edit LMS Module + Inline Question Editor */}
            <div className="contents lg:block lg:space-y-6 lg:col-span-5 lg:self-start">
              <form
                ref={lmsEditorRef}
                onSubmit={handleSaveLmsModule}
                className="order-2 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:order-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {editingLmsModule.id
                      ? 'Edit Modul LMS'
                      : 'Tambah Modul LMS Baru'}
                  </h3>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        lmsQuestionsSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        })
                      }
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Edit Soal LK 2
                    </button>
                    {editingLmsModule.id && (
                      <button
                        type="button"
                        onClick={handleResetLmsDraft}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>
                </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Judul Modul Pembelajaran
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={editingLmsModule.title}
                    onChange={(e) =>
                      setEditingLmsModule((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="Contoh: Permainan Bola Basket"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Urutan Modul
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={editingLmsModule.order}
                    onChange={(e) =>
                      setEditingLmsModule((p) => ({
                        ...p,
                        order: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Topik Bank Soal untuk LK 2 & Pembahasan
                </label>
                <input
                  type="text"
                  required
                  list="lms-exam-topic-suggestions"
                  maxLength={100}
                  value={editingLmsModule.topic}
                  onChange={(e) =>
                    setEditingLmsModule((p) => ({ ...p, topic: e.target.value }))
                  }
                  placeholder="Contoh: Bola Basket / Sepak Bola"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <datalist id="lms-exam-topic-suggestions">
                  {Array.from(
                    new Set(
                      examQuestions
                        .map((q) => (q.topic || '').trim())
                        .filter(Boolean)
                    )
                  ).map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                {(() => {
                  const matchInfo = getExamQuestionsForLmsTopic(
                    examQuestions,
                    editingLmsModule.topic || editingLmsModule.title,
                    MIN_LMS_LK2_QUESTIONS
                  );
                  return (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        matchInfo.topicMatchCount >= MIN_LMS_LK2_QUESTIONS
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      Cocok langsung di Bank Soal:{' '}
                      <strong className="font-mono">
                        {matchInfo.topicMatchCount} soal
                      </strong>
                      {matchInfo.topicMatchCount >= MIN_LMS_LK2_QUESTIONS
                        ? ' (Memenuhi minimal 10 soal topik)'
                        : ' (Jika < 10 soal topik, kekurangan dilengkapi soal PJOK terkait hingga min. 10 soal)'}
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Ringkasan Singkat Modul
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editingLmsModule.summary}
                  onChange={(e) =>
                    setEditingLmsModule((p) => ({ ...p, summary: e.target.value }))
                  }
                  placeholder="Tujuan dan cakupan kompetensi materi..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* LK 1 Configuration */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Lock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Pengaturan LK 1 (Materi Ajar Full Screen Anti-Capture)</span>
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Judul LK 1
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={editingLmsModule.lk1Title}
                    onChange={(e) =>
                      setEditingLmsModule((p) => ({
                        ...p,
                        lk1Title: e.target.value,
                      }))
                    }
                    placeholder="Otomatis jika dikosongkan"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Poin LMS LK 1
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      required
                      value={editingLmsModule.lk1Points}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk1Points: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Min. Durasi Baca (Detik)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={600}
                      required
                      value={editingLmsModule.lk1MinReadSeconds}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk1MinReadSeconds: Math.max(
                            3,
                            Number(e.target.value) || 15
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Isi Materi Ajar LK 1 (Wajib Dibaca Penuh Siswa)
                  </label>
                  <textarea
                    rows={7}
                    required
                    maxLength={15000}
                    value={editingLmsModule.lk1Content}
                    onChange={(e) =>
                      setEditingLmsModule((p) => ({
                        ...p,
                        lk1Content: e.target.value,
                      }))
                    }
                    placeholder="Tuliskan materi ajar PJOK secara lengkap (pisahkan sub-bab dengan baris kosong)..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* LK 2 Configuration */}
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                  <ClipboardList className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Pengaturan LK 2 (Latihan Soal min. 10 Soal & Poin)</span>
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Judul LK 2
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={editingLmsModule.lk2Title}
                    onChange={(e) =>
                      setEditingLmsModule((p) => ({
                        ...p,
                        lk2Title: e.target.value,
                      }))
                    }
                    placeholder="Otomatis jika dikosongkan"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Poin Maks LK 2
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      required
                      value={editingLmsModule.lk2Points}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk2Points: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Jml Soal (≥10)
                    </label>
                    <input
                      type="number"
                      min={MIN_LMS_LK2_QUESTIONS}
                      max={100}
                      required
                      value={editingLmsModule.lk2QuestionCount}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk2QuestionCount: Math.max(
                            MIN_LMS_LK2_QUESTIONS,
                            Number(e.target.value) || MIN_LMS_LK2_QUESTIONS
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Durasi (Mnt)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      required
                      value={editingLmsModule.lk2DurationMinutes}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk2DurationMinutes: Math.max(
                            1,
                            Number(e.target.value) || 15
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Target Skor %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={editingLmsModule.lk2MinPassScore}
                      onChange={(e) =>
                        setEditingLmsModule((p) => ({
                          ...p,
                          lk2MinPassScore: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 70)
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800">
                <input
                  type="checkbox"
                  checked={editingLmsModule.isPublished}
                  onChange={(e) =>
                    setEditingLmsModule((p) => ({
                      ...p,
                      isPublished: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
                />
                <span>
                  <strong>Tampilkan modul di Menu LMS akun siswa</strong>
                </span>
              </label>

              <button
                type="submit"
                disabled={savingLmsModule}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {savingLmsModule
                    ? 'Menyimpan...'
                    : editingLmsModule.id
                      ? 'Simpan Perubahan Modul LMS'
                      : 'Simpan & Publikasikan Modul LMS'}
                </span>
              </button>
            </form>

            {/* Inline Question Editor & Topic Question List Inside Edit Modul LMS */}
            {(() => {
              const targetTopic =
                editingLmsModule.topic.trim() ||
                editingLmsModule.title.trim() ||
                'Bola Basket';
              const { matchedFromBank } = getExamQuestionsForLmsTopic(
                examQuestions,
                targetTopic,
                MIN_LMS_LK2_QUESTIONS
              );

              return (
                <div
                  ref={lmsQuestionsSectionRef}
                  className="order-3 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:order-none"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Edit Soal LK 2 · {editingLmsModule.title || targetTopic}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Soal & pembahasan di bawah ini otomatis digunakan untuk LK 2 topik{' '}
                        <strong className="text-slate-800">{targetTopic}</strong> dan tersinkron dengan Bank Soal Ujian.
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 font-mono text-[11px] font-bold tabular-nums ${
                        matchedFromBank.length >= MIN_LMS_LK2_QUESTIONS
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {matchedFromBank.length} Soal Tersedia
                    </span>
                  </div>

                  {/* Sibling Question Editor Form */}
                  <form
                    onSubmit={handleSaveLmsQuestion}
                    className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {editingLmsQuestion.id
                          ? 'Sedang Mengedit Soal LK 2'
                          : `Tambah Soal Baru (${targetTopic})`}
                      </p>
                      {editingLmsQuestion.id && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingLmsQuestion({
                              id: undefined,
                              topic: targetTopic,
                              question: '',
                              optionA: '',
                              optionB: '',
                              optionC: '',
                              optionD: '',
                              correctIndex: 0,
                              explanation: '',
                            })
                          }
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                        >
                          Batal Edit Soal
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Topik Soal
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={editingLmsQuestion.topic}
                        onChange={(e) =>
                          setEditingLmsQuestion((p) => ({
                            ...p,
                            topic: e.target.value,
                          }))
                        }
                        placeholder={targetTopic}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Pertanyaan
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={800}
                        value={editingLmsQuestion.question}
                        onChange={(e) =>
                          setEditingLmsQuestion((p) => ({
                            ...p,
                            question: e.target.value,
                          }))
                        }
                        placeholder="Tuliskan pertanyaan soal latihan LK 2..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pilihan A
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={320}
                          value={editingLmsQuestion.optionA}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              optionA: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pilihan B
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={320}
                          value={editingLmsQuestion.optionB}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              optionB: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pilihan C
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={320}
                          value={editingLmsQuestion.optionC}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              optionC: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pilihan D
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={320}
                          value={editingLmsQuestion.optionD}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              optionD: e.target.value,
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Kunci Jawaban Benar
                        </label>
                        <select
                          value={editingLmsQuestion.correctIndex}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              correctIndex: Number(e.target.value),
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value={0}>A (Pilihan A)</option>
                          <option value={1}>B (Pilihan B)</option>
                          <option value={2}>C (Pilihan C)</option>
                          <option value={3}>D (Pilihan D)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Pembahasan Jawaban
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={editingLmsQuestion.explanation}
                          onChange={(e) =>
                            setEditingLmsQuestion((p) => ({
                              ...p,
                              explanation: e.target.value,
                            }))
                          }
                          placeholder="Alasan / pembahasan jawaban benar..."
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingLmsQuestion}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingLmsQuestion
                          ? 'Menyimpan Soal...'
                          : editingLmsQuestion.id
                            ? 'Simpan Perubahan Soal'
                            : 'Tambah Soal ke Modul Ini'}
                      </span>
                    </button>
                  </form>

                  {/* Question List Matching Active Module Topic */}
                  <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
                    {matchedFromBank.length === 0 ? (
                      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-xs text-amber-800">
                        Belum ada soal dengan topik &ldquo;{targetTopic}&rdquo;.
                        Tambahkan minimal {MIN_LMS_LK2_QUESTIONS} soal di form
                        atas.
                      </p>
                    ) : (
                      matchedFromBank.map((q, qIdx) => (
                        <div
                          key={q.id}
                          className={`rounded-xl border p-3.5 ${
                            editingLmsQuestion.id === q.id
                              ? 'border-emerald-500 bg-emerald-50/40'
                              : 'border-slate-200 bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="inline-block rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                                Soal #{qIdx + 1}
                              </span>
                              <p className="mt-1 text-xs font-semibold leading-snug text-slate-900">
                                {q.question}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingLmsQuestion({
                                    id: q.id,
                                    topic: q.topic || targetTopic,
                                    question: q.question,
                                    optionA: q.options[0] || '',
                                    optionB: q.options[1] || '',
                                    optionC: q.options[2] || '',
                                    optionD: q.options[3] || '',
                                    correctIndex: q.correctIndex,
                                    explanation: q.explanation || '',
                                  })
                                }
                                aria-label="Edit soal modul LMS"
                                className="rounded-lg border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>

                              {confirmDeleteLmsQuestionId === q.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteLmsQuestion(q.id)
                                    }
                                    className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteLmsQuestionId(null)
                                    }
                                    className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteLmsQuestionId(q.id)
                                  }
                                  aria-label="Hapus soal modul LMS"
                                  className="rounded-lg border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {q.options.map((opt, oIdx) => {
                              const isTrue = oIdx === q.correctIndex;
                              const label = ['A', 'B', 'C', 'D'][oIdx];
                              return (
                                <div
                                  key={`${q.id}-lms-opt-${oIdx}`}
                                  className={`truncate rounded border px-2 py-1 text-[11px] ${
                                    isTrue
                                      ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                                      : 'border-slate-200 bg-white text-slate-600'
                                  }`}
                                >
                                  <span className="font-mono font-bold">
                                    {label}.
                                  </span>{' '}
                                  {opt}
                                </div>
                              );
                            })}
                          </div>

                          {q.explanation && (
                            <p className="mt-1.5 text-[11px] text-slate-600">
                              <strong className="text-slate-800">
                                Pembahasan:
                              </strong>{' '}
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}
            </div>

            {/* Right Panel: Module Directory & Student LMS Points Recap */}
            <div className="contents lg:block lg:space-y-6 lg:col-span-7">
              <div className="order-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:order-none">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 sm:border-b-0 sm:pb-0">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Daftar Modul LMS ({lmsModules.length} Modul)
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      Klik ikon pensil untuk mengedit materi LK 1, jumlah soal LK 2, atau poin masing-masing LK.
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 space-y-3 sm:mt-4">
                  {lmsModules.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      Belum ada modul LMS yang dibuat. Tambahkan modul pertama melalui formulir di samping.
                    </div>
                  ) : (
                    lmsModules.map((mod) => {
                      const topicStats = getExamQuestionsForLmsTopic(
                        examQuestions,
                        mod.topic,
                        MIN_LMS_LK2_QUESTIONS
                      );
                      return (
                        <div
                          key={mod.id}
                          className={`rounded-xl border p-3.5 transition-colors sm:p-4 ${
                            mod.isPublished
                              ? 'border-slate-200 bg-slate-50/70'
                              : 'border-amber-200 bg-amber-50/50'
                          }`}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                                  #{mod.order}
                                </span>
                                <span className="max-w-full truncate rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                  Topik: {mod.topic}
                                </span>
                                <span
                                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                                    topicStats.topicMatchCount >= MIN_LMS_LK2_QUESTIONS
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {topicStats.topicMatchCount} Soal Cocok
                                </span>
                                {!mod.isPublished && (
                                  <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                    Disembunyikan
                                  </span>
                                )}
                              </div>

                              <h4 className="mt-2 font-display text-sm font-bold leading-snug text-slate-900">
                                {mod.title}
                              </h4>
                              {mod.summary && (
                                <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                                  {mod.summary}
                                </p>
                              )}

                              <div className="mt-2.5 grid grid-cols-1 gap-1.5 font-mono text-[11px] text-slate-700 tabular-nums sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                                <span className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1 sm:justify-start">
                                  <span className="font-semibold text-slate-800">
                                    LK 1: +{mod.lk1Points} Poin
                                  </span>
                                  <span className="ml-2 text-slate-500">
                                    ≥{mod.lk1MinReadSeconds}s
                                  </span>
                                </span>
                                <span className="inline-flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-900 sm:justify-start">
                                  <span className="font-semibold">
                                    LK 2: +{mod.lk2Points} Poin
                                  </span>
                                  <span className="ml-2 text-emerald-700">
                                    {mod.lk2QuestionCount} Soal ({mod.lk2DurationMinutes}m)
                                  </span>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0 sm:gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSelectLmsModuleForEdit(mod, true)}
                                className="inline-flex flex-1 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 sm:flex-initial sm:px-2.5 sm:py-1.5 sm:text-[11px]"
                              >
                                Edit Soal ({topicStats.topicMatchCount})
                              </button>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleLmsModulePublish(mod)}
                                  title={mod.isPublished ? 'Sembunyikan' : 'Tampilkan'}
                                  aria-label={mod.isPublished ? 'Sembunyikan modul' : 'Tampilkan modul'}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 sm:h-auto sm:w-auto sm:p-1.5"
                                >
                                  {mod.isPublished ? (
                                    <Eye className="h-3.5 w-3.5 text-emerald-600" />
                                  ) : (
                                    <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleSelectLmsModuleForEdit(mod)}
                                  aria-label="Edit modul LMS"
                                  title="Edit modul LMS"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:h-auto sm:w-auto sm:p-1.5"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>

                                {confirmDeleteLmsId === mod.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteLmsModule(mod.id)}
                                      className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 sm:px-2 sm:py-1 sm:text-[10px]"
                                    >
                                      Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteLmsId(null)}
                                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 sm:px-2 sm:py-1 sm:text-[10px]"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteLmsId(mod.id)}
                                    aria-label="Hapus modul LMS"
                                    title="Hapus modul LMS"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 sm:h-auto sm:w-auto sm:p-1.5"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Student LMS Points Progress Table (Real-Time + Per-Class Filter + Per-Module Reset) */}
              {(() => {
                const baseLmsStudents = students
                  .filter((s) => {
                    if (
                      lmsClassFilter !== 'Semua Kelas' &&
                      s.className !== lmsClassFilter
                    ) {
                      return false;
                    }
                    const q = lmsStudentSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.name.toLowerCase().includes(q) ||
                      s.className.toLowerCase().includes(q) ||
                      s.nis.toLowerCase().includes(q)
                    );
                  })
                  .map((s) => ({
                    student: s,
                    summary: computeStudentLmsSummary(
                      lmsModules,
                      studentLmsProgress[s.id]
                    ),
                    progressByMod: studentLmsProgress[s.id] ?? {},
                  }));

                const isLmsCompleted = (item: (typeof baseLmsStudents)[number]) =>
                  item.summary.totalPoints > 0 ||
                  item.summary.completedLk1Count > 0 ||
                  item.summary.completedLk2Count > 0;

                const completedLmsCount =
                  baseLmsStudents.filter(isLmsCompleted).length;
                const zeroPointsLmsCount = baseLmsStudents.filter(
                  (item) => item.summary.totalPoints === 0
                ).length;

                const lmsColClasses = Array.from(
                  new Set(baseLmsStudents.map((item) => item.student.className))
                ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

                const hasLmsColFilter =
                  lmsColFilters.student.trim() !== '' ||
                  lmsColFilters.className !== 'ALL' ||
                  lmsColFilters.lk1.trim() !== '' ||
                  lmsColFilters.lk2.trim() !== '' ||
                  lmsColFilters.points.trim() !== '';

                const filteredLmsStudents = baseLmsStudents.filter((item) => {
                  if (lmsPointsStatusFilter === 'COMPLETED') {
                    if (!isLmsCompleted(item)) return false;
                  } else if (lmsPointsStatusFilter === 'ZERO') {
                    if (item.summary.totalPoints !== 0) return false;
                  }

                  if (
                    !matchesTextColumnFilter(
                      `${item.student.name} ${item.student.nis}`,
                      lmsColFilters.student
                    )
                  ) {
                    return false;
                  }
                  if (
                    lmsColFilters.className !== 'ALL' &&
                    item.student.className !== lmsColFilters.className
                  ) {
                    return false;
                  }
                  if (
                    !matchesFractionColumnFilter(
                      item.summary.completedLk1Count,
                      item.summary.totalModules,
                      lmsColFilters.lk1
                    )
                  ) {
                    return false;
                  }
                  if (
                    !matchesFractionColumnFilter(
                      item.summary.completedLk2Count,
                      item.summary.totalModules,
                      lmsColFilters.lk2
                    )
                  ) {
                    return false;
                  }
                  if (
                    !matchesNumericColumnFilter(
                      item.summary.totalPoints,
                      lmsColFilters.points
                    )
                  ) {
                    return false;
                  }
                  return true;
                });

                const avgFilteredPoints =
                  filteredLmsStudents.length > 0
                    ? Math.round(
                        filteredLmsStudents.reduce(
                          (acc, item) => acc + item.summary.totalPoints,
                          0
                        ) / filteredLmsStudents.length
                      )
                    : 0;
                const fullyCompletedCount = filteredLmsStudents.filter(
                  (item) =>
                    item.summary.totalModules > 0 &&
                    item.summary.completedLk2Count >= item.summary.totalModules
                ).length;

                const renderExpandedStudentModules = (
                  s: (typeof baseLmsStudents)[number]['student'],
                  progressByMod: (typeof baseLmsStudents)[number]['progressByMod'],
                  hasAnyProgress: boolean,
                  allResetConfirmKey: string
                ) => (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5">
                    <div className="flex flex-col gap-2 border-b border-slate-100 pb-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Rincian Modul LMS · {s.name} ({s.className})
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                          Reset per modul mengembalikan LK 1 & LK 2 modul tersebut ke kondisi belum dikerjakan dan mengurangi poin siswa.
                        </p>
                      </div>

                      {hasAnyProgress &&
                        (confirmResetLmsKey === allResetConfirmKey ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={resettingLmsKey === allResetConfirmKey}
                              onClick={() =>
                                void handleResetStudentLmsModule(s.id, 'ALL')
                              }
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                            >
                              {resettingLmsKey === allResetConfirmKey
                                ? 'Mereset...'
                                : 'Ya, Reset Semua Modul'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetLmsKey(null)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmResetLmsKey(allResetConfirmKey)
                            }
                            className="inline-flex self-start items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0 sm:self-auto"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset Semua Modul</span>
                          </button>
                        ))}
                    </div>

                    <div className="mt-2.5 space-y-2">
                      {lmsModules.map((mod) => {
                        const prog = progressByMod[mod.id];
                        const lk1Done = Boolean(prog?.lk1Completed);
                        const lk2Done = Boolean(prog?.lk2Completed);
                        const modHasProgress = lk1Done || lk2Done;
                        const modPoints =
                          (lk1Done ? prog?.lk1PointsEarned || 0 : 0) +
                          (lk2Done ? prog?.lk2PointsEarned || 0 : 0);
                        const modKey = `${s.id}::${mod.id}`;
                        const isConfirming = confirmResetLmsKey === modKey;
                        const isResetting = resettingLmsKey === modKey;

                        return (
                          <div
                            key={mod.id}
                            className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                  #{mod.order}
                                </span>
                                <span className="text-xs font-semibold text-slate-900">
                                  {mod.title}
                                </span>
                                {!mod.isPublished && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Tersembunyi
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                                <span
                                  className={
                                    lk1Done
                                      ? 'font-semibold text-emerald-700'
                                      : 'text-slate-400'
                                  }
                                >
                                  LK 1:{' '}
                                  {lk1Done
                                    ? `Selesai (+${prog?.lk1PointsEarned || 0})`
                                    : 'Belum'}
                                </span>
                                <span className="hidden text-slate-300 sm:inline">
                                  ·
                                </span>
                                <span
                                  className={
                                    lk2Done
                                      ? 'font-semibold text-emerald-700'
                                      : 'text-slate-400'
                                  }
                                >
                                  LK 2:{' '}
                                  {lk2Done
                                    ? `Skor ${prog?.lk2Score ?? 0} (${prog?.lk2CorrectCount ?? 0}/${prog?.lk2TotalQuestions ?? 0}) · +${prog?.lk2PointsEarned || 0}`
                                    : lk1Done
                                      ? 'Belum dikerjakan'
                                      : 'Terkunci'}
                                </span>
                                <span className="hidden text-slate-300 sm:inline">
                                  ·
                                </span>
                                <span className="font-bold text-amber-700">
                                  Total: {modPoints} Poin
                                </span>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {!modHasProgress ? (
                                <span className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-400">
                                  Belum Ada Hasil
                                </span>
                              ) : isConfirming ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isResetting}
                                    onClick={() =>
                                      void handleResetStudentLmsModule(
                                        s.id,
                                        mod.id
                                      )
                                    }
                                    className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                                  >
                                    {isResetting
                                      ? 'Mereset...'
                                      : 'Konfirmasi Reset'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmResetLmsKey(null)}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmResetLmsKey(modKey)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Reset Modul</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );

                return (
                  <div className="order-1 flex flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 lg:order-none lg:min-h-[960px]">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Rekap Perolehan Poin LMS Siswa
                          </h3>
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                            Real-Time{lmsRecapLastSyncedAt ? ` · ${getLocalTimeStr(lmsRecapLastSyncedAt)}` : ''}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                          Pantau perolehan poin LK 1 & LK 2 secara real-time, filter per kelas, status pengerjaan poin LMS, dan reset hasil per modul.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                        <select
                          value={lmsClassFilter}
                          onChange={(e) => setLmsClassFilter(e.target.value)}
                          aria-label="Filter kelas rekap poin LMS"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none sm:w-auto sm:py-1.5"
                        >
                          <option value="Semua Kelas">Semua Kelas</option>
                          {activeClasses.map((cls) => (
                            <option key={cls} value={cls}>
                              Kelas {cls}
                            </option>
                          ))}
                        </select>

                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400 sm:top-2" />
                          <input
                            type="text"
                            value={lmsStudentSearch}
                            onChange={(e) => setLmsStudentSearch(e.target.value)}
                            placeholder="Cari nama / NISN..."
                            className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs sm:w-44 sm:py-1.5"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRefreshLmsRecapNow()}
                          disabled={lmsRecapRefreshing}
                          title="Sinkronkan ulang rekap poin LMS sekarang"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${lmsRecapRefreshing ? 'animate-spin' : ''}`}
                          />
                          <span>Segarkan</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            exportLmsResultsToExcel({
                              students: filteredLmsStudents.map(
                                (item) => item.student
                              ),
                              lmsModules,
                              studentLmsProgress,
                              classFilter: lmsClassFilter,
                              format: 'xlsx',
                            });
                            const pointsFilterLabel =
                              lmsPointsStatusFilter === 'COMPLETED'
                                ? ' · Sudah Mengerjakan'
                                : lmsPointsStatusFilter === 'ZERO'
                                  ? ' · Poin Masih 0'
                                  : '';
                            setFeedbackBanner({
                              type: 'success',
                              text: `Hasil LMS (${filteredLmsStudents.length} siswa · ${lmsClassFilter}${pointsFilterLabel}) berhasil diexport ke Excel (.xlsx).`,
                            });
                          }}
                          title="Export hasil perolehan poin & rincian LK LMS ke file Excel (.xlsx)"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          <span>Export .XLSX</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            exportLmsResultsToExcel({
                              students: filteredLmsStudents.map(
                                (item) => item.student
                              ),
                              lmsModules,
                              studentLmsProgress,
                              classFilter: lmsClassFilter,
                              format: 'csv',
                            });
                            setFeedbackBanner({
                              type: 'success',
                              text: `Rincian nilai LMS (${filteredLmsStudents.length} siswa · ${lmsClassFilter}) berhasil diexport ke .CSV.`,
                            });
                          }}
                          title="Export rincian nilai LK LMS ke file CSV (.csv)"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Export .CSV</span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            filteredLmsStudents.length === 0 || exportingLmsPdf
                          }
                          onClick={async () => {
                            setExportingLmsPdf(true);
                            try {
                              const filterParts: string[] = [];
                              if (lmsStudentSearch.trim()) {
                                filterParts.push(
                                  `Pencarian: "${lmsStudentSearch.trim()}"`
                                );
                              }
                              if (lmsColFilters.className !== 'ALL') {
                                filterParts.push(
                                  `Kolom Kelas: ${lmsColFilters.className}`
                                );
                              }
                              if (lmsColFilters.student.trim()) {
                                filterParts.push(
                                  `Kolom Siswa: "${lmsColFilters.student.trim()}"`
                                );
                              }
                              if (lmsColFilters.points.trim()) {
                                filterParts.push(
                                  `Poin: ${lmsColFilters.points.trim()}`
                                );
                              }
                              await exportLmsResultsToPdf({
                                settings,
                                rows: filteredLmsStudents,
                                lmsModules,
                                classFilter: lmsClassFilter,
                                pointsStatusFilter: lmsPointsStatusFilter,
                                activeFilterNote:
                                  filterParts.length > 0
                                    ? filterParts.join(' · ')
                                    : undefined,
                              });
                              setFeedbackBanner({
                                type: 'success',
                                text: `PDF A4 Rekap Poin LMS (${filteredLmsStudents.length} siswa · ${lmsClassFilter}) berhasil dibuat dan diunduh.`,
                              });
                            } catch {
                              setFeedbackBanner({
                                type: 'error',
                                text: 'Gagal membuat file PDF A4 Rekap Poin LMS.',
                              });
                            } finally {
                              setExportingLmsPdf(false);
                            }
                          }}
                          title="Export Rekap Perolehan Poin LMS Siswa ke format PDF A4 siap cetak"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>
                            {exportingLmsPdf ? 'Membuat PDF...' : 'Export PDF A4'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            downloadLmsImportTemplate({
                              students,
                              lmsModules,
                              classFilter: lmsClassFilter,
                            });
                            setFeedbackBanner({
                              type: 'success',
                              text: `Template import nilai LMS (${lmsClassFilter}) berhasil diunduh.`,
                            });
                          }}
                          title="Unduh template Excel kosong siap isi untuk import nilai LMS"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-100 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Template</span>
                        </button>

                        <label
                          title="Import nilai LMS dari file Export Excel (.xlsx) atau Template (.xlsx / .csv)"
                          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 sm:py-1.5"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Import Nilai</span>
                          <input
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            onChange={(e) => void handleImportLmsSpreadsheet(e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Filter Status Poin LMS (Sudah Mengerjakan / Poin Masih 0) */}
                    <div className="mt-3 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Filter Poin LMS:
                      </span>
                      <div className="flex flex-wrap gap-1.5 sm:items-center sm:gap-2">
                        <button
                          type="button"
                          onClick={() => setLmsPointsStatusFilter('ALL')}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                            lmsPointsStatusFilter === 'ALL'
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Semua ({baseLmsStudents.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setLmsPointsStatusFilter('COMPLETED')}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                            lmsPointsStatusFilter === 'COMPLETED'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          Sudah Mengerjakan ({completedLmsCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setLmsPointsStatusFilter('ZERO')}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                            lmsPointsStatusFilter === 'ZERO'
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          Poin Masih 0 ({zeroPointsLmsCount})
                        </button>
                      </div>
                    </div>

                    {/* Summary Strip for Current Class Filter */}
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs sm:gap-3 sm:p-3">
                      <div className="min-w-0 rounded-lg border border-slate-200/70 bg-white p-2 sm:border-0 sm:bg-transparent sm:p-0">
                        <p className="text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                          Siswa Ditampilkan
                        </p>
                        <p className="mt-1 font-mono text-xs font-bold text-slate-900 tabular-nums sm:mt-0.5 sm:text-sm">
                          {filteredLmsStudents.length} Siswa
                        </p>
                      </div>
                      <div className="min-w-0 rounded-lg border border-slate-200/70 bg-white p-2 sm:border-0 sm:bg-transparent sm:p-0">
                        <p className="text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                          Rata-Rata Poin
                        </p>
                        <p className="mt-1 font-mono text-xs font-bold text-amber-700 tabular-nums sm:mt-0.5 sm:text-sm">
                          {avgFilteredPoints} Poin
                        </p>
                      </div>
                      <div className="min-w-0 rounded-lg border border-slate-200/70 bg-white p-2 sm:border-0 sm:bg-transparent sm:p-0">
                        <p className="text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                          Tuntas LK 2
                        </p>
                        <p className="mt-1 font-mono text-xs font-bold text-emerald-700 tabular-nums sm:mt-0.5 sm:text-sm">
                          {fullyCompletedCount} / {filteredLmsStudents.length}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex-1 max-h-[680px] overflow-y-auto md:min-h-[740px] md:max-h-[1100px] md:overflow-x-auto">
                      {/* Mobile Card List (HP Friendly, no horizontal scroll) */}
                      <div className="space-y-2.5 md:hidden">
                        {filteredLmsStudents.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                            Tidak ada siswa yang sesuai dengan filter kelas, status poin LMS, atau pencarian.
                          </div>
                        ) : (
                          filteredLmsStudents.map(
                            ({ student: s, summary, progressByMod }) => {
                              const isExpanded = expandedLmsStudentId === s.id;
                              const hasAnyProgress = lmsModules.some((mod) => {
                                const p = progressByMod[mod.id];
                                return Boolean(
                                  p?.lk1Completed || p?.lk2Completed
                                );
                              });
                              const allResetConfirmKey = `${s.id}::ALL`;

                              return (
                                <div
                                  key={s.id}
                                  className={`rounded-xl border p-3.5 transition-colors ${
                                    isExpanded
                                      ? 'border-emerald-300 bg-emerald-50/35'
                                      : 'border-slate-200 bg-white'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2.5">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="text-sm font-bold leading-snug text-slate-900">
                                          {s.name}
                                        </p>
                                        {(() => {
                                          const pres = describeStudentPresence(
                                            mergedOnlineStudents[s.id],
                                            onlineStudentStats.nowMs
                                          );
                                          return pres.online ? (
                                            <span
                                              title={pres.detailText}
                                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                                            >
                                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                              <span>Online · {pres.activityLabel}</span>
                                            </span>
                                          ) : null;
                                        })()}
                                      </div>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                                          {s.className}
                                        </span>
                                        <span className="font-mono">
                                          NISN {s.nis}
                                        </span>
                                      </div>
                                    </div>

                                    <div
                                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-right ${
                                        summary.totalPoints > 0
                                          ? 'border-amber-200 bg-amber-50'
                                          : 'border-slate-200 bg-slate-50'
                                      }`}
                                    >
                                      <p
                                        className={`font-mono text-xs font-bold tabular-nums ${
                                          summary.totalPoints > 0
                                            ? 'text-amber-700'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        {summary.totalPoints} / {summary.maxPoints}
                                      </p>
                                      <p className="text-[10px] font-medium text-slate-500">
                                        Poin LMS
                                      </p>
                                    </div>
                                  </div>

                                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-700">
                                      <span>
                                        LK 1:{' '}
                                        <strong className="text-slate-900">
                                          {summary.completedLk1Count}/
                                          {summary.totalModules}
                                        </strong>
                                      </span>
                                      <span>
                                        LK 2:{' '}
                                        <strong className="text-slate-900">
                                          {summary.completedLk2Count}/
                                          {summary.totalModules}
                                        </strong>
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setExpandedLmsStudentId((prev) =>
                                          prev === s.id ? null : s.id
                                        );
                                        setConfirmResetLmsKey(null);
                                      }}
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                        isExpanded
                                          ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      <span>Detail & Reset</span>
                                      {isExpanded ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>

                                  {isExpanded && (
                                    <div className="mt-3 border-t border-slate-200/80 pt-3">
                                      {renderExpandedStudentModules(
                                        s,
                                        progressByMod,
                                        hasAnyProgress,
                                        allResetConfirmKey
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }
                          )
                        )}
                      </div>

                      {/* Desktop Table */}
                      <table className="hidden w-full text-left text-xs md:table">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3">Nama Siswa</th>
                            <th className="py-2 px-2">Kelas</th>
                            <th className="py-2 px-2 text-center">LK 1</th>
                            <th className="py-2 px-2 text-center">LK 2</th>
                            <th className="py-2 px-2 text-right">Poin LMS</th>
                            <th className="py-2 pl-2 text-right">Rincian / Reset</th>
                          </tr>
                          <tr className="border-b border-slate-200 bg-slate-50/90">
                            <th className="py-1.5 pr-3">
                              <input
                                type="text"
                                value={lmsColFilters.student}
                                onChange={(e) =>
                                  setLmsColFilters((p) => ({
                                    ...p,
                                    student: e.target.value,
                                  }))
                                }
                                placeholder="Nama / NISN..."
                                aria-label="Filter kolom nama siswa LMS"
                                className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <select
                                value={lmsColFilters.className}
                                onChange={(e) =>
                                  setLmsColFilters((p) => ({
                                    ...p,
                                    className: e.target.value,
                                  }))
                                }
                                aria-label="Filter kolom kelas LMS"
                                className="w-full min-w-[76px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua</option>
                                {lmsColClasses.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={lmsColFilters.lk1}
                                onChange={(e) =>
                                  setLmsColFilters((p) => ({
                                    ...p,
                                    lk1: e.target.value,
                                  }))
                                }
                                placeholder=">=1 / 2/3"
                                aria-label="Filter kolom LK 1"
                                className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={lmsColFilters.lk2}
                                onChange={(e) =>
                                  setLmsColFilters((p) => ({
                                    ...p,
                                    lk2: e.target.value,
                                  }))
                                }
                                placeholder=">=1 / 2/3"
                                aria-label="Filter kolom LK 2"
                                className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2 text-right">
                              <input
                                type="text"
                                value={lmsColFilters.points}
                                onChange={(e) =>
                                  setLmsColFilters((p) => ({
                                    ...p,
                                    points: e.target.value,
                                  }))
                                }
                                placeholder=">=50 / 0"
                                aria-label="Filter kolom poin LMS"
                                className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 pl-2 text-right">
                              {hasLmsColFilter && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLmsColFilters({
                                      student: '',
                                      className: 'ALL',
                                      lk1: '',
                                      lk2: '',
                                      points: '',
                                    })
                                  }
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                  Reset
                                </button>
                              )}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredLmsStudents.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-6 text-center text-xs text-slate-500"
                              >
                                Tidak ada siswa yang sesuai dengan filter kelas, status poin LMS, atau pencarian.
                              </td>
                            </tr>
                          ) : (
                            filteredLmsStudents.map(
                              ({ student: s, summary, progressByMod }) => {
                                const isExpanded = expandedLmsStudentId === s.id;
                                const hasAnyProgress = lmsModules.some((mod) => {
                                  const p = progressByMod[mod.id];
                                  return Boolean(p?.lk1Completed || p?.lk2Completed);
                                });
                                const allResetConfirmKey = `${s.id}::ALL`;

                                return (
                                  <Fragment key={s.id}>
                                    <tr
                                      className={`transition-colors ${
                                        isExpanded
                                          ? 'bg-emerald-50/40'
                                          : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                                        {(() => {
                                          const pres = describeStudentPresence(
                                            mergedOnlineStudents[s.id],
                                            onlineStudentStats.nowMs
                                          );
                                          return (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <span>{s.name}</span>
                                              <span className="font-mono text-[10px] font-normal text-slate-400">
                                                {s.nis}
                                              </span>
                                              {pres.online && (
                                                <span
                                                  title={pres.detailText}
                                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700"
                                                >
                                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                  <span>Online · {pres.activityLabel}</span>
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })()}
                                      </td>
                                      <td className="py-2.5 px-2 font-medium text-slate-600">
                                        {s.className}
                                      </td>
                                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                                        {summary.completedLk1Count}/{summary.totalModules}
                                      </td>
                                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                                        {summary.completedLk2Count}/{summary.totalModules}
                                      </td>
                                      <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-700 tabular-nums">
                                        {summary.totalPoints} / {summary.maxPoints}
                                      </td>
                                      <td className="py-2.5 pl-2 text-right">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExpandedLmsStudentId((prev) =>
                                              prev === s.id ? null : s.id
                                            );
                                            setConfirmResetLmsKey(null);
                                          }}
                                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                            isExpanded
                                              ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          <span>Detail & Reset</span>
                                          {isExpanded ? (
                                            <ChevronUp className="h-3 w-3" />
                                          ) : (
                                            <ChevronDown className="h-3 w-3" />
                                          )}
                                        </button>
                                      </td>
                                    </tr>

                                    {isExpanded && (
                                      <tr>
                                        <td
                                          colSpan={6}
                                          className="bg-slate-50/90 px-3 py-3"
                                        >
                                          {renderExpandedStudentModules(
                                            s,
                                            progressByMod,
                                            hasAnyProgress,
                                            allResetConfirmKey
                                          )}
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              }
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Tab 8: Database Pendataan Ekstrakurikuler Futsal */}
      {activeTab === 'futsal' && (
        <AdminFutsalTab
          registrations={futsalRegistrations}
          availableClasses={activeClasses}
          refreshing={refreshingFutsal}
          saving={savingFutsal}
          futsalMenuEnabled={payload.settings.futsalMenuEnabled !== false}
          savingVisibility={savingFutsalVisibility}
          onToggleVisibility={handleToggleFutsalVisibility}
          onRefresh={handleRefreshFutsalRegistrations}
          onSaveRegistration={handleSaveFutsalRegistration}
          onDeleteRegistration={handleDeleteFutsalRegistration}
        />
      )}

      {/* Tab: Prestasi & Kejuaraan Siswa */}
      {activeTab === 'achievements' && (
        <AdminAchievementsPanel
          achievements={achievements}
          grades={payload.grades}
          availableClasses={activeClasses}
          availableSemesters={availableSemesters}
          activeSemester={settings.activeSemester}
          schoolName={settings.schoolName}
          getMaterialsForSemester={(sem) =>
            resolveActiveMaterialsForSemester(
              availableMaterials,
              semesterMaterials,
              sem
            )
          }
          onApprove={handleApproveAchievement}
          onReject={handleRejectAchievement}
          onDelete={handleDeleteAchievement}
        />
      )}

      {/* Tab: Share & Download */}
      {activeTab === 'share' && (
        <AdminShareDownloadTab
          settings={settings}
          students={students}
          grades={payload.grades}
          attendance={payload.attendance}
          availableClasses={activeClasses}
          availableSemesters={availableSemesters}
          semesterKkm={semesterKkm}
          classKkm={classKkm}
          availableMaterials={availableMaterials}
          semesterMaterials={semesterMaterials}
          lmsModules={lmsModules}
          studentLmsProgress={studentLmsProgress}
          examSettings={examSettings}
          examQuestions={examQuestions}
          tkjConfig={tkjConfig}
          tkjRecords={tkjRecords}
          pjokAgendas={pjokAgendas}
          teachingResources={teachingResources}
          lessonPlans={lessonPlans}
          getMaterialsForSemester={(sem) =>
            resolveActiveMaterialsForSemester(
              availableMaterials,
              semesterMaterials,
              sem
            )
          }
        />
      )}

      {/* Tab: (TKJ) - Tes Kebugaran Jasmani */}
      {activeTab === 'tkj' && (
        <AdminTkjTab
          settings={settings}
          students={students}
          availableClasses={activeClasses}
          availableSemesters={availableSemesters}
          activeSemester={settings.activeSemester}
          tkjConfig={tkjConfig}
          tkjRecords={tkjRecords}
          savingRecords={savingTkjRecords}
          savingConfig={savingTkjConfig}
          onSaveConfig={handleSaveTkjConfig}
          onSaveRecordsBatch={handleSaveTkjRecordsBatch}
          onDeleteRecord={handleDeleteTkjRecord}
          onSyncTkjToPraktikGrade={handleSyncTkjToPraktikGrade}
        />
      )}

      {/* Tab: Jadwal Jam Pelajaran & Agenda Pembelajaran PJOK */}
      {activeTab === 'schedule' && (
        <AdminScheduleTab
          settings={settings}
          schedules={pjokSchedules}
          agendas={pjokAgendas}
          students={payload.students}
          attendance={payload.attendance}
          availableClasses={activeClasses}
          availableMaterials={availableMaterials}
          semesterMaterials={semesterMaterials}
          semesterKkm={payload.semesterKkm}
          classKkm={payload.classKkm}
          availableSemesters={payload.availableSemesters}
          scheduleMenuEnabled={payload.settings.pjokScheduleMenuEnabled !== false}
          savingSchedule={savingSchedule}
          savingAgenda={savingAgenda}
          savingVisibility={savingScheduleVisibility}
          refreshing={refreshingSchedule}
          onToggleVisibility={handleToggleScheduleVisibility}
          onRefresh={handleRefreshSchedules}
          onSaveEntry={handleSaveScheduleEntry}
          onDeleteEntry={handleDeleteScheduleEntry}
          onImportEntries={handleImportScheduleEntries}
          onSaveAgenda={handleSaveAgendaEntry}
          onDeleteAgenda={handleDeleteAgendaEntry}
        />
      )}

      {/* Tab: Sumber Ajar (Buku Kurikulum Merdeka, Link & Tanya AI PDF) */}
      {activeTab === 'resources' && (
        <AdminResourcesTab
          settings={settings}
          resources={teachingResources}
          aiReferences={aiReferences}
          availableMaterials={availableMaterials}
          savingResource={savingResource}
          lessonPlans={lessonPlans}
          savingLessonPlan={savingLessonPlan}
          fallbackKkm={payload.semesterKkm?.[settings.activeSemester] ?? 78}
          onSaveResource={handleSaveTeachingResource}
          onDeleteResource={handleDeleteTeachingResource}
          onResetDefaults={handleResetTeachingResources}
          onAskAiReference={handleAskAiReference}
          onDeleteAiReference={handleDeleteAiReference}
          onSaveLessonPlan={handleSaveLessonPlan}
          onDeleteLessonPlan={handleDeleteLessonPlan}
          onGenerateAiLessonPlan={handleGenerateAiLessonPlan}
        />
      )}

      {/* Tab: Riwayat Perubahan & Pemulihan (Rollback) */}
      {activeTab === 'history' && (
        <AdminHistoryTab
          history={changeHistory}
          restoringId={restoringHistoryId}
          onRestore={handleRestoreHistory}
          onDeleteEntry={handleDeleteHistoryEntry}
        />
      )}

      {/* FUT Card Preview Modal */}
      {previewStudent && previewFutData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold">
                  Kartu Profil Siswa (FUT)
                </h3>
                <p className="truncate text-xs text-slate-400">
                  {previewFutData.talent.primaryTrack} · {previewFutData.talent.recommendedBranch}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <select
                  value={previewSemester}
                  onChange={(e) => setPreviewSemester(e.target.value)}
                  aria-label="Pilih semester kartu FUT"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {availableSemesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setPreviewStudent(null)}
                  aria-label="Tutup pratinjau"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <FutAthleteCard
              student={previewStudent}
              futStats={previewFutData.futStats}
              logoUrl={settings.logoUrl}
            />

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                OVR {previewFutData.futStats.ovr} · {previewSemester}
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = previewStudent;
                  setPreviewStudent(null);
                  setDetailStudent(target);
                  setDetailSemester(previewSemester);
                  setInlineMatEditor(null);
                }}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Detail &amp; Edit Nilai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student ID Card Generator Modal */}
      {idCardStudent && (
        <StudentIdCardModal
          student={idCardStudent}
          studentsList={
            filteredDirectoryStudents.length > 0
              ? filteredDirectoryStudents
              : students
          }
          allStudents={students}
          settings={settings}
          onSelectStudent={(next) => {
            const match = students.find((s) => s.id === next.id);
            if (match) setIdCardStudent(match);
          }}
          onClose={() => setIdCardStudent(null)}
        />
      )}

      {/* Participant Full Account Detail & Material Follow-up Modal */}
      {detailStudent && detailFutData && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:p-6">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-start sm:justify-between sm:pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-14 sm:w-14">
                    {detailStudent.photoUrl ? (
                      <CloudImage
                        src={detailStudent.photoUrl}
                        alt={detailStudent.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-sm font-bold text-slate-500">
                        {detailStudent.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-semibold text-emerald-700 sm:text-xs">
                        Detail Akun Peserta &amp; Kelengkapan Materi PJOK
                      </p>
                      {(() => {
                        const pres = describeStudentPresence(
                          mergedOnlineStudents[detailStudent.id],
                          onlineStudentStats.nowMs
                        );
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                              pres.online
                                ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                pres.online
                                  ? 'bg-emerald-600 animate-pulse'
                                  : 'bg-slate-400'
                              }`}
                            />
                            <span>{pres.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <h3 className="truncate font-display text-base font-bold text-slate-900 sm:text-xl">
                      {detailStudent.name}
                    </h3>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums sm:text-xs">
                      NISN {detailStudent.nis} · {detailStudent.className} · OVR{' '}
                      {detailFutData.futStats.ovr} ·{' '}
                      {detailFutData.talent.primaryTrack}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] font-medium ${
                        describeStudentPresence(
                          mergedOnlineStudents[detailStudent.id],
                          onlineStudentStats.nowMs
                        ).online
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                      }`}
                    >
                      Status Login:{' '}
                      {
                        describeStudentPresence(
                          mergedOnlineStudents[detailStudent.id],
                          onlineStudentStats.nowMs
                        ).detailText
                      }
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDetailStudent(null);
                    setInlineMatEditor(null);
                  }}
                  aria-label="Tutup detail akun peserta"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:hidden"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={detailSemester}
                  onChange={(e) => {
                    setDetailSemester(e.target.value);
                    setInlineMatEditor(null);
                  }}
                  aria-label="Pilih semester detail peserta"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 sm:min-h-0 sm:w-auto sm:py-1.5"
                >
                  {availableSemesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={exportingReportCardStudentId === detailStudent.id}
                  onClick={() =>
                    void handleExportStudentReportCard(
                      detailStudent,
                      detailSemester
                    )
                  }
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-55 sm:min-h-0 sm:py-1.5"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">
                    {exportingReportCardStudentId === detailStudent.id
                      ? 'PDF...'
                      : 'Rapot PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailStudent(null);
                    setInlineMatEditor(null);
                  }}
                  aria-label="Tutup detail akun peserta"
                  className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 sm:inline-flex"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Detail Identitas Peserta */}
            <div className="mt-3.5 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:mt-4 sm:grid-cols-4 sm:gap-4 sm:p-4">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">Orang Tua / Wali</p>
                <p className="mt-0.5 truncate font-semibold text-slate-900">
                  {detailStudent.parentName}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {detailStudent.parentWhatsapp || '-'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">Wali Kelas</p>
                <p className="mt-0.5 truncate font-semibold text-slate-900">
                  {resolveHomeroomName(
                    detailStudent.className,
                    detailStudent.primarySportInterest
                  ) || '-'}
                </p>
                {(() => {
                  const wa = resolveHomeroomWhatsapp(
                    detailStudent.className,
                    detailStudent.nonAcademicActivity
                  );
                  const waUrl = buildHomeroomWhatsappUrl(
                    detailStudent.className,
                    detailStudent.nonAcademicActivity
                  );
                  return wa && waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate font-mono text-[11px] text-emerald-700 hover:underline"
                    >
                      WA: {wa}
                    </a>
                  ) : (
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      WA: {wa || '-'}
                    </p>
                  );
                })()}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">RFID &amp; Kode QR</p>
                <p className="mt-0.5 truncate font-mono font-semibold text-slate-900">
                  {detailStudent.rfidUid}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {detailStudent.qrCodeValue || `SMPN2PJOK:${detailStudent.nis}`}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">Kehadiran &amp; KKM</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  Hadir {detailFutData.futStats.attendanceRate}% · KKM{' '}
                  {resolveEffectiveKkm({
                    className: detailStudent.className,
                    semester: detailSemester,
                    semesterKkm,
                    classKkm,
                  })}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {detailFutData.talent.recommendedBranch}
                </p>
              </div>
            </div>

            {/* Inline Editor for Empty / Below-KKM Material */}
            {inlineMatEditor && (
              <form
                ref={inlineMatEditorRef}
                onSubmit={handleSaveInlineMaterialDetail}
                className="mt-3.5 space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/60 p-3.5 sm:mt-4 sm:border-emerald-200 sm:bg-emerald-50/50 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold leading-snug text-slate-900">
                    Edit Nilai: {inlineMatEditor.materialName}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setInlineMatEditor(null);
                      setInlineEditorError(null);
                    }}
                    className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:min-h-0 sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    Tutup Form
                  </button>
                </div>

                {inlineEditorError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {inlineEditorError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Nilai Praktik
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={inlineMatEditor.praktikScore}
                      onChange={(e) => {
                        const nextP = e.target.value;
                        setInlineMatEditor((prev) => {
                          if (!prev) return null;
                          const shouldAuto =
                            !prev.teacherNote.trim() ||
                            isAutoGeneratedGradeDescription(prev.teacherNote);
                          return {
                            ...prev,
                            praktikScore: nextP,
                            teacherNote: shouldAuto
                              ? buildAutoGradeDescription(
                                  nextP,
                                  prev.pengetahuanScore,
                                  prev.materialName
                                )
                              : prev.teacherNote,
                          };
                        });
                      }}
                      placeholder="Kosong"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Nilai Pengetahuan
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={inlineMatEditor.pengetahuanScore}
                      onChange={(e) => {
                        const nextK = e.target.value;
                        setInlineMatEditor((prev) => {
                          if (!prev) return null;
                          const shouldAuto =
                            !prev.teacherNote.trim() ||
                            isAutoGeneratedGradeDescription(prev.teacherNote);
                          return {
                            ...prev,
                            pengetahuanScore: nextK,
                            teacherNote: shouldAuto
                              ? buildAutoGradeDescription(
                                  prev.praktikScore,
                                  nextK,
                                  prev.materialName
                                )
                              : prev.teacherNote,
                          };
                        });
                      }}
                      placeholder="Kosong"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-xs"
                    />
                  </div>
                </div>

                {(getPraktikDescription(
                  inlineMatEditor.praktikScore,
                  inlineMatEditor.materialName
                ) ||
                  getPengetahuanDescription(inlineMatEditor.pengetahuanScore)) && (
                  <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-[11px] space-y-0.5">
                    {getPraktikDescription(
                      inlineMatEditor.praktikScore,
                      inlineMatEditor.materialName
                    ) && (
                      <p className="text-emerald-800">
                        <span className="font-semibold">Praktik:</span>{' '}
                        {getPraktikDescription(
                          inlineMatEditor.praktikScore,
                          inlineMatEditor.materialName
                        )}
                      </p>
                    )}
                    {getPengetahuanDescription(inlineMatEditor.pengetahuanScore) && (
                      <p className="text-slate-700">
                        <span className="font-semibold">Pengetahuan:</span>{' '}
                        {getPengetahuanDescription(inlineMatEditor.pengetahuanScore)}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Catatan Guru
                    </label>
                    {(inlineMatEditor.praktikScore.trim() !== '' ||
                      inlineMatEditor.pengetahuanScore.trim() !== '') && (
                      <button
                        type="button"
                        onClick={() =>
                          setInlineMatEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  teacherNote: buildAutoGradeDescription(
                                    prev.praktikScore,
                                    prev.pengetahuanScore,
                                    prev.materialName
                                  ),
                                }
                              : null
                          )
                        }
                        className="text-[11px] font-semibold text-emerald-700 hover:underline"
                      >
                        Pakai Deskripsi Otomatis
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={inlineMatEditor.teacherNote}
                    onChange={(e) =>
                      setInlineMatEditor((prev) =>
                        prev ? { ...prev, teacherNote: e.target.value } : null
                      )
                    }
                    placeholder="Otomatis terisi saat nilai diinput atau ketik catatan..."
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none sm:min-h-0 sm:py-1.5 sm:text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Detail Perbaikan / Instruksi Praktik atau Tugas
                  </label>
                  <textarea
                    rows={2}
                    value={inlineMatEditor.remedialDetail}
                    onChange={(e) =>
                      setInlineMatEditor((prev) =>
                        prev ? { ...prev, remedialDetail: e.target.value } : null
                      )
                    }
                    placeholder="Contoh: Lakukan tes praktik ulang atau kumpulkan tugas portofolio paling lambat Jumat."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none sm:py-1.5 sm:text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingInlineDetail}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 sm:min-h-0 sm:w-auto sm:py-2"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {savingInlineDetail
                      ? 'Menyimpan...'
                      : 'Simpan Detail & Kirim Notifikasi'}
                  </span>
                </button>
              </form>
            )}

            {/* Complete Material Matrix for This Student */}
            <div className="mt-4 sm:mt-5">
              {(() => {
                const detailRows = detailMaterialList.map((mat) => {
                  const g = grades.find(
                    (item) =>
                      item.studentId === detailStudent.id &&
                      item.semester === detailSemester &&
                      item.materialCode === mat.code
                  );
                  const kkmVal = resolveEffectiveKkm({
                    className: detailStudent.className,
                    semester: detailSemester,
                    semesterKkm,
                    classKkm,
                  });
                  const materialKktp = resolveMaterialKktp(mat, kkmVal);
                  const p = g?.praktikScore ?? null;
                  const k = g?.pengetahuanScore ?? null;
                  const avg =
                    p !== null && k !== null
                      ? Math.round((p + k) / 2)
                      : (p ?? k);
                  const isEmpty = p === null && k === null;
                  const isPartial = (p === null) !== (k === null);
                  const pBelow = p !== null && p < materialKktp;
                  const kBelow = k !== null && k < materialKktp;
                  const avgBelow = avg !== null && avg < materialKktp;
                  const isBelow = pBelow || kBelow || avgBelow;
                  const statusKey: 'BELOW_KKM' | 'EMPTY' | 'PARTIAL' | 'TUNTAS' =
                    isBelow
                      ? 'BELOW_KKM'
                      : isEmpty
                        ? 'EMPTY'
                        : isPartial
                          ? 'PARTIAL'
                          : 'TUNTAS';

                  const displayNote =
                    g?.teacherNote ||
                    (isEmpty || isPartial
                      ? 'Silakan minta nilai dengan praktik atau tugas.'
                      : isBelow
                        ? `Nilai di bawah KKTP (${materialKktp}) — perlu perbaikan.`
                        : '-');

                  const unifiedK =
                    unifiedPengetahuanByStudentSem.get(
                      `${detailStudent.id}::${detailSemester}`
                    ) ?? k;
                  const unifiedKDesc = getPengetahuanDescription(unifiedK);
                  const praktikDesc =
                    p !== null ? getPraktikDescription(p, mat.name) : '';
                  const noteSearchable = [
                    praktikDesc,
                    unifiedKDesc,
                    displayNote,
                    g?.remedialDetail || '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return {
                    mat,
                    materialKktp,
                    g,
                    p,
                    k,
                    avg,
                    isEmpty,
                    isPartial,
                    pBelow,
                    kBelow,
                    avgBelow,
                    isBelow,
                    statusKey,
                    displayNote,
                    unifiedKDesc,
                    praktikDesc,
                    noteSearchable,
                  };
                });

                const filteredDetailRows = detailRows.filter((row) => {
                  if (
                    !matchesTextColumnFilter(
                      row.mat.name,
                      detailMatColFilters.material
                    )
                  ) {
                    return false;
                  }
                  if (
                    !matchesNumericColumnFilter(
                      row.p,
                      detailMatColFilters.praktik
                    )
                  ) {
                    return false;
                  }
                  if (
                    !matchesNumericColumnFilter(
                      row.k,
                      detailMatColFilters.pengetahuan
                    )
                  ) {
                    return false;
                  }
                  if (
                    !matchesNumericColumnFilter(
                      row.avg,
                      detailMatColFilters.avg
                    )
                  ) {
                    return false;
                  }
                  if (
                    detailMatColFilters.status !== 'ALL' &&
                    row.statusKey !== detailMatColFilters.status
                  ) {
                    return false;
                  }
                  if (
                    !matchesTextColumnFilter(
                      row.noteSearchable,
                      detailMatColFilters.note
                    )
                  ) {
                    return false;
                  }
                  return true;
                });

                const hasDetailColFilter =
                  detailMatColFilters.material.trim() !== '' ||
                  detailMatColFilters.praktik.trim() !== '' ||
                  detailMatColFilters.pengetahuan.trim() !== '' ||
                  detailMatColFilters.avg.trim() !== '' ||
                  detailMatColFilters.status !== 'ALL' ||
                  detailMatColFilters.note.trim() !== '';

                const openInlineEditor = (row: (typeof detailRows)[number]) => {
                  const effectiveK =
                    row.k ??
                    unifiedPengetahuanByStudentSem.get(
                      `${detailStudent.id}::${detailSemester}`
                    ) ??
                    null;
                  setInlineEditorError(null);
                  setInlineMatEditor({
                    materialCode: row.mat.code,
                    materialName: row.mat.name,
                    praktikScore: row.p !== null ? String(row.p) : '',
                    pengetahuanScore:
                      effectiveK !== null ? String(effectiveK) : '',
                    teacherNote:
                      row.g?.teacherNote ||
                      (row.isEmpty || row.isPartial
                        ? 'Silakan minta nilai dengan praktik atau tugas.'
                        : ''),
                    remedialDetail: row.g?.remedialDetail || '',
                  });
                  window.requestAnimationFrame(() => {
                    inlineMatEditorRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'nearest',
                    });
                  });
                };

                return (
                  <>
                    {/* Mobile Compact Filter & Card Stack (< md) */}
                    <div className="space-y-3 md:hidden">
                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <input
                          type="text"
                          value={detailMatColFilters.material}
                          onChange={(e) =>
                            setDetailMatColFilters((p) => ({
                              ...p,
                              material: e.target.value,
                            }))
                          }
                          placeholder="Cari materi inti PJOK..."
                          aria-label="Cari materi pada detail akun HP"
                          className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={detailMatColFilters.status}
                            onChange={(e) =>
                              setDetailMatColFilters((p) => ({
                                ...p,
                                status: e.target.value as
                                  | 'ALL'
                                  | 'BELOW_KKM'
                                  | 'EMPTY'
                                  | 'PARTIAL'
                                  | 'TUNTAS',
                              }))
                            }
                            aria-label="Filter status materi pada detail akun HP"
                            className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
                          >
                            <option value="ALL">Status: Semua Materi</option>
                            <option value="TUNTAS">Tuntas</option>
                            <option value="BELOW_KKM">Di Bawah KKTP</option>
                            <option value="PARTIAL">Belum Lengkap</option>
                            <option value="EMPTY">Nilai Kosong</option>
                          </select>
                          {hasDetailColFilter && (
                            <button
                              type="button"
                              onClick={() =>
                                setDetailMatColFilters({
                                  material: '',
                                  praktik: '',
                                  pengetahuan: '',
                                  avg: '',
                                  status: 'ALL',
                                  note: '',
                                })
                              }
                              className="min-h-[40px] shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      {filteredDetailRows.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                          Tidak ada materi yang sesuai dengan filter saat ini.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {filteredDetailRows.map((row) => {
                            const {
                              mat,
                              g,
                              p,
                              k,
                              avg,
                              isEmpty,
                              isPartial,
                              pBelow,
                              kBelow,
                              avgBelow,
                              isBelow,
                              displayNote,
                              unifiedKDesc,
                              praktikDesc,
                            } = row;
                            const isEditingThis =
                              inlineMatEditor?.materialCode === mat.code;

                            return (
                              <div
                                key={mat.code}
                                className={`rounded-xl border p-3.5 transition-colors ${
                                  isEditingThis
                                    ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500'
                                    : isBelow
                                      ? 'border-red-200 bg-red-50/45'
                                      : isEmpty || isPartial
                                        ? 'border-amber-200 bg-amber-50/35'
                                        : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold leading-snug text-slate-900">
                                      {mat.name}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                                        KKTP {row.materialKktp}
                                      </span>
                                    </div>
                                    {mat.description && (
                                      <p className="mt-1 text-[11px] leading-snug text-slate-500 line-clamp-2">
                                        {mat.description}
                                      </p>
                                    )}
                                  </div>
                                  <span className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold">
                                    {isBelow ? (
                                      <span className="font-bold text-red-600">
                                        Di Bawah KKTP
                                      </span>
                                    ) : isEmpty ? (
                                      <span className="text-amber-700">
                                        Nilai Kosong
                                      </span>
                                    ) : isPartial ? (
                                      <span className="text-amber-700">
                                        Belum Lengkap
                                      </span>
                                    ) : (
                                      <span className="text-emerald-700">
                                        Tuntas
                                      </span>
                                    )}
                                  </span>
                                </div>

                                <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 text-center">
                                  <div>
                                    <p className="text-[10px] font-medium text-slate-500">
                                      Praktik
                                    </p>
                                    <p
                                      className={`mt-0.5 font-mono text-sm tabular-nums ${
                                        p === null
                                          ? 'text-xs italic text-slate-400'
                                          : pBelow
                                            ? 'font-bold text-red-600'
                                            : 'font-bold text-emerald-700'
                                      }`}
                                    >
                                      {p !== null ? p : 'Kosong'}
                                    </p>
                                  </div>
                                  <div className="border-x border-slate-200">
                                    <p className="text-[10px] font-medium text-slate-500">
                                      Pengetahuan
                                    </p>
                                    <p
                                      className={`mt-0.5 font-mono text-sm tabular-nums ${
                                        k === null
                                          ? 'text-xs italic text-slate-400'
                                          : kBelow
                                            ? 'font-bold text-red-600'
                                            : 'font-bold text-slate-900'
                                      }`}
                                    >
                                      {k !== null ? k : 'Kosong'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-medium text-slate-500">
                                      Rata2
                                    </p>
                                    <p
                                      className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                                        avg === null
                                          ? 'text-xs italic text-slate-400'
                                          : avgBelow
                                            ? 'text-red-600'
                                            : 'text-emerald-700'
                                      }`}
                                    >
                                      {avg !== null ? avg : '-'}
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-2.5 space-y-1 text-[11px] leading-relaxed text-slate-600">
                                  {p !== null && (
                                    <p className="text-emerald-800">
                                      <span className="font-semibold">
                                        Praktik:
                                      </span>{' '}
                                      {praktikDesc}
                                    </p>
                                  )}
                                  {unifiedKDesc && (
                                    <p className="text-slate-700">
                                      <span className="font-semibold">
                                        Pengetahuan:
                                      </span>{' '}
                                      {unifiedKDesc}
                                    </p>
                                  )}
                                  {(!isAutoGeneratedGradeDescription(
                                    displayNote
                                  ) ||
                                    (p === null && k === null)) && (
                                    <p
                                      className={
                                        isBelow
                                          ? 'font-medium text-red-700'
                                          : ''
                                      }
                                    >
                                      {displayNote}
                                    </p>
                                  )}
                                  {g?.remedialDetail && (
                                    <p className="font-semibold text-slate-800">
                                      Detail: {g.remedialDetail}
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => openInlineEditor(row)}
                                  className={`mt-3 flex min-h-[42px] w-full items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                                    isEditingThis
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                  }`}
                                >
                                  {isEditingThis
                                    ? 'Sedang Diedit (Lihat Form Di Atas)'
                                    : 'Edit / Detail Nilai'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Desktop & Tablet Table View (md+) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 font-semibold text-slate-500">
                            <th className="py-2.5 pr-3">Materi Inti PJOK</th>
                            <th className="py-2.5 px-2 text-right">Praktik</th>
                            <th className="py-2.5 px-2 text-right">Pengetahuan</th>
                            <th className="py-2.5 px-2 text-right">Rata2</th>
                            <th className="py-2.5 px-2">Status</th>
                            <th className="py-2.5 px-2">
                              Keterangan / Detail Guru
                            </th>
                            <th className="py-2.5 pl-2 text-right">Aksi</th>
                          </tr>
                          <tr className="border-b border-slate-200 bg-slate-50/90">
                            <th className="py-1.5 pr-3">
                              <input
                                type="text"
                                value={detailMatColFilters.material}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    material: e.target.value,
                                  }))
                                }
                                placeholder="Cari materi..."
                                aria-label="Filter kolom materi detail siswa"
                                className="w-full min-w-[110px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={detailMatColFilters.praktik}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    praktik: e.target.value,
                                  }))
                                }
                                placeholder="<75 / kosong"
                                aria-label="Filter kolom praktik detail siswa"
                                className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={detailMatColFilters.pengetahuan}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    pengetahuan: e.target.value,
                                  }))
                                }
                                placeholder="<75 / kosong"
                                aria-label="Filter kolom pengetahuan detail siswa"
                                className="w-20 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={detailMatColFilters.avg}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    avg: e.target.value,
                                  }))
                                }
                                placeholder=">=80"
                                aria-label="Filter kolom rata-rata detail siswa"
                                className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 px-2">
                              <select
                                value={detailMatColFilters.status}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    status: e.target.value as
                                      | 'ALL'
                                      | 'BELOW_KKM'
                                      | 'EMPTY'
                                      | 'PARTIAL'
                                      | 'TUNTAS',
                                  }))
                                }
                                aria-label="Filter kolom status detail siswa"
                                className="w-full min-w-[96px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                              >
                                <option value="ALL">Semua</option>
                                <option value="TUNTAS">Tuntas</option>
                                <option value="BELOW_KKM">Di Bawah KKTP</option>
                                <option value="PARTIAL">Belum Lengkap</option>
                                <option value="EMPTY">Nilai Kosong</option>
                              </select>
                            </th>
                            <th className="py-1.5 px-2">
                              <input
                                type="text"
                                value={detailMatColFilters.note}
                                onChange={(e) =>
                                  setDetailMatColFilters((p) => ({
                                    ...p,
                                    note: e.target.value,
                                  }))
                                }
                                placeholder="Cari keterangan..."
                                aria-label="Filter kolom keterangan detail siswa"
                                className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                              />
                            </th>
                            <th className="py-1.5 pl-2 text-right">
                              {hasDetailColFilter && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailMatColFilters({
                                      material: '',
                                      praktik: '',
                                      pengetahuan: '',
                                      avg: '',
                                      status: 'ALL',
                                      note: '',
                                    })
                                  }
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                  Reset
                                </button>
                              )}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredDetailRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="py-8 text-center text-xs text-slate-500"
                              >
                                Tidak ada materi yang sesuai dengan filter kolom saat ini.
                              </td>
                            </tr>
                          ) : (
                            filteredDetailRows.map((row) => {
                              const {
                                mat,
                                g,
                                p,
                                k,
                                avg,
                                isEmpty,
                                isPartial,
                                pBelow,
                                kBelow,
                                avgBelow,
                                isBelow,
                                displayNote,
                                unifiedKDesc,
                                praktikDesc,
                              } = row;

                              return (
                                <tr
                                  key={mat.code}
                                  className={
                                    isBelow
                                      ? 'bg-red-50/45'
                                      : isEmpty || isPartial
                                        ? 'bg-amber-50/35'
                                        : ''
                                  }
                                >
                                  <td className="py-2.5 pr-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-semibold text-slate-900">
                                        {mat.name}
                                      </span>
                                      <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                                        KKTP {row.materialKktp}
                                      </span>
                                    </div>
                                    {mat.description && (
                                      <p className="mt-0.5 max-w-[260px] text-[10px] leading-snug text-slate-500 line-clamp-2">
                                        {mat.description}
                                      </p>
                                    )}
                                  </td>
                                  <td
                                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                                      p === null
                                        ? 'italic text-slate-400'
                                        : pBelow
                                          ? 'font-bold text-red-600'
                                          : 'font-semibold text-emerald-700'
                                    }`}
                                  >
                                    {p !== null ? p : 'Kosong'}
                                  </td>
                                  <td
                                    className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                                      k === null
                                        ? 'italic text-slate-400'
                                        : kBelow
                                          ? 'font-bold text-red-600'
                                          : 'font-semibold text-slate-900'
                                    }`}
                                  >
                                    {k !== null ? k : 'Kosong'}
                                  </td>
                                  <td
                                    className={`py-2.5 px-2 text-right font-mono font-bold tabular-nums ${
                                      avg === null
                                        ? 'italic text-slate-400'
                                        : avgBelow
                                          ? 'text-red-600'
                                          : 'text-emerald-700'
                                    }`}
                                  >
                                    {avg !== null ? avg : '-'}
                                  </td>
                                  <td className="py-2.5 px-2 font-semibold">
                                    {isBelow ? (
                                      <span className="font-bold text-red-600">
                                        Di Bawah KKTP
                                      </span>
                                    ) : isEmpty ? (
                                      <span className="text-amber-700">
                                        Nilai Kosong
                                      </span>
                                    ) : isPartial ? (
                                      <span className="text-amber-700">
                                        Belum Lengkap
                                      </span>
                                    ) : (
                                      <span className="text-emerald-700">
                                        Tuntas
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2 text-slate-600 space-y-0.5">
                                    {p !== null && (
                                      <p className="text-[11px] text-emerald-800">
                                        <span className="font-semibold">
                                          Praktik:
                                        </span>{' '}
                                        {praktikDesc}
                                      </p>
                                    )}
                                    {unifiedKDesc && (
                                      <p className="text-[11px] text-slate-700">
                                        <span className="font-semibold">
                                          Pengetahuan:
                                        </span>{' '}
                                        {unifiedKDesc}
                                      </p>
                                    )}
                                    {(!isAutoGeneratedGradeDescription(
                                      displayNote
                                    ) ||
                                      (p === null && k === null)) && (
                                      <p
                                        className={
                                          isBelow ? 'text-red-700 font-medium' : ''
                                        }
                                      >
                                        {displayNote}
                                      </p>
                                    )}
                                    {g?.remedialDetail && (
                                      <p className="mt-0.5 text-[11px] font-semibold text-slate-800">
                                        Detail: {g.remedialDetail}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 pl-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => openInlineEditor(row)}
                                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                                    >
                                      Edit / Detail
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Import Mode & Preview Confirmation Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  Konfirmasi Import{' '}
                  {pendingImport.target === 'grades'
                    ? 'Data Nilai PJOK'
                    : pendingImport.target === 'exam'
                      ? 'Bank Soal Ujian'
                      : pendingImport.target === 'lms_progress'
                        ? 'Nilai & Poin LMS Siswa'
                        : 'Data Siswa'}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {pendingImport.fileName}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {pendingImport.rows.length} baris valid terbaca dari spreadsheet
                </p>
              </div>
              <button
                type="button"
                disabled={executingImport}
                onClick={() => setPendingImport(null)}
                aria-label="Tutup konfirmasi import"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Pilih Metode Import Data:
                </p>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPendingImport((prev) =>
                        prev ? { ...prev, mode: 'merge' } : null
                      )
                    }
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      pendingImport.mode === 'merge'
                        ? 'border-emerald-600 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">
                      Tambah / Update Data yang Diedit
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {pendingImport.target === 'lms_progress'
                        ? 'Nilai LMS siswa lain tetap aman. Hanya memperbarui baris yang memiliki status Selesai, Skor LK 2, atau Poin > 0.'
                        : 'Data lama tetap aman. Hanya menambah entri baru dan memperbarui baris yang cocok dengan file ini.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPendingImport((prev) =>
                        prev ? { ...prev, mode: 'replace' } : null
                      )
                    }
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      pendingImport.mode === 'replace'
                        ? 'border-red-600 bg-red-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-bold text-red-700">
                      Replace Semua Data
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      Menghapus seluruh{' '}
                      {pendingImport.target === 'grades'
                        ? `${grades.length} data nilai lama`
                        : pendingImport.target === 'exam'
                          ? `${examQuestions.length} soal ujian lama`
                          : pendingImport.target === 'lms_progress'
                            ? 'riwayat nilai & poin LMS lama'
                            : `${students.length} data siswa lama`}{' '}
                      dan menggantinya penuh dengan isi file ini.
                    </p>
                  </button>
                </div>
              </div>

              {pendingImport.mode === 'replace' && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <strong>Peringatan Replace Semua:</strong>{' '}
                  {pendingImport.target === 'grades'
                    ? `Seluruh ${grades.length} data nilai yang ada saat ini akan dihapus dan diganti oleh ${pendingImport.rows.length} baris dari file.`
                    : pendingImport.target === 'exam'
                      ? `Seluruh ${examQuestions.length} soal ujian lama akan dihapus dan diganti penuh oleh ${pendingImport.rows.length} soal baru dari file ini.`
                      : pendingImport.target === 'lms_progress'
                        ? `Seluruh riwayat poin & skor LK 1 / LK 2 LMS siswa saat ini akan direset dan diganti penuh oleh ${pendingImport.rows.length} baris dari file ini.`
                        : `Siswa yang tidak tercantum di file ini akan dihapus beserta nilai & riwayat absensinya. Foto/QR siswa dengan NISN yang sama tetap dipertahankan.`}
                </div>
              )}

              {pendingImport.target === 'grades' && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                  <input
                    type="checkbox"
                    checked={pendingImport.setAsDefault}
                    onChange={(e) =>
                      setPendingImport((prev) =>
                        prev && prev.target === 'grades'
                          ? { ...prev, setAsDefault: e.target.checked }
                          : prev
                      )
                    }
                    className="mt-0.5 h-4 w-4 rounded border-emerald-500 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    <span className="font-bold">
                      Jadikan Data Nilai Import ini sebagai Default Portal
                    </span>
                    <span className="mt-0.5 block text-[11px] text-emerald-800">
                      Seluruh nilai hasil import akan disimpan otomatis sebagai data default cadangan di server & disinkronkan ke Cloud agar selalu aman.
                    </span>
                  </span>
                </label>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-700">
                  {pendingImport.target === 'grades'
                    ? (() => {
                        const filled = pendingImport.rows.filter(
                          (r) =>
                            r.praktikScore !== null ||
                            r.pengetahuanScore !== null ||
                            r.teacherNote.trim().length > 0
                        );
                        return `Pratinjau Baris Siap Import (${filled.length} baris berisi nilai/catatan dari ${pendingImport.rows.length} total baris):`;
                      })()
                    : pendingImport.target === 'lms_progress'
                      ? (() => {
                          const filled = pendingImport.rows.filter(
                            (r) =>
                              r.lk1Status === 'selesai' ||
                              (r.lk1Points !== null && r.lk1Points > 0) ||
                              r.lk2Status === 'selesai' ||
                              (r.lk2Score !== null && r.lk2Score > 0) ||
                              (r.lk2Points !== null && r.lk2Points > 0)
                          );
                          return `Pratinjau Nilai LMS Siap Import (${filled.length} baris terisi dari ${pendingImport.rows.length} total baris):`;
                        })()
                      : 'Pratinjau Data (5 baris pertama):'}
                </p>
                <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                      {pendingImport.target === 'grades' ? (
                        <tr>
                          <th className="px-3 py-2">NISN / Nama</th>
                          <th className="px-3 py-2">Semester</th>
                          <th className="px-3 py-2">Materi</th>
                          <th className="px-3 py-2 text-right">Praktik</th>
                          <th className="px-3 py-2 text-right">Pengetahuan</th>
                        </tr>
                      ) : pendingImport.target === 'exam' ? (
                        <tr>
                          <th className="px-3 py-2">Materi</th>
                          <th className="px-3 py-2">Pertanyaan</th>
                          <th className="px-3 py-2">Kunci</th>
                          <th className="px-3 py-2">Opsi A</th>
                        </tr>
                      ) : pendingImport.target === 'lms_progress' ? (
                        <tr>
                          <th className="px-3 py-2">NISN / Nama</th>
                          <th className="px-3 py-2">Modul</th>
                          <th className="px-3 py-2">LK 1</th>
                          <th className="px-3 py-2">LK 2</th>
                        </tr>
                      ) : (
                        <tr>
                          <th className="px-3 py-2">NISN</th>
                          <th className="px-3 py-2">Nama Siswa</th>
                          <th className="px-3 py-2">Kelas</th>
                          <th className="px-3 py-2">JK</th>
                          <th className="px-3 py-2">Wali Kelas</th>
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingImport.target === 'grades'
                        ? (() => {
                            const filled = pendingImport.rows.filter(
                              (r) =>
                                r.praktikScore !== null ||
                                r.pengetahuanScore !== null ||
                                r.teacherNote.trim().length > 0
                            );
                            const previewRows = (
                              filled.length > 0 ? filled : pendingImport.rows
                            ).slice(0, 5);
                            return previewRows.map((r, i) => (
                              <tr key={`${r.nis}-${r.name}-${i}`}>
                                <td className="px-3 py-2">
                                  <span className="font-mono">{r.nis || '-'}</span>
                                  {r.name && (
                                    <span className="ml-1.5 font-semibold text-slate-700">
                                      · {r.name}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2">{r.semester}</td>
                                <td className="px-3 py-2">{r.materialCode}</td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {r.praktikScore ?? 'Kosong'}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {r.pengetahuanScore ?? 'Kosong'}
                                </td>
                              </tr>
                            ));
                          })()
                        : pendingImport.target === 'exam'
                          ? pendingImport.rows.slice(0, 5).map((r, i) => (
                              <tr key={`ex-prev-${i}`}>
                                <td className="px-3 py-2 font-semibold text-slate-700">
                                  {r.topic}
                                </td>
                                <td className="px-3 py-2 max-w-[260px] truncate">
                                  {r.question}
                                </td>
                                <td className="px-3 py-2 font-mono font-bold text-emerald-700">
                                  {['A', 'B', 'C', 'D'][r.correctIndex] || 'A'}
                                </td>
                                <td className="px-3 py-2 max-w-[160px] truncate text-slate-600">
                                  {r.options[0]}
                                </td>
                              </tr>
                            ))
                          : pendingImport.target === 'lms_progress'
                            ? (() => {
                                const filled = pendingImport.rows.filter(
                                  (r) =>
                                    r.lk1Status === 'selesai' ||
                                    (r.lk1Points !== null && r.lk1Points > 0) ||
                                    r.lk2Status === 'selesai' ||
                                    (r.lk2Score !== null && r.lk2Score > 0) ||
                                    (r.lk2Points !== null && r.lk2Points > 0)
                                );
                                const previewRows = (
                                  filled.length > 0 ? filled : pendingImport.rows
                                ).slice(0, 5);
                                return previewRows.map((r, i) => {
                                  const lk1Done =
                                    r.lk1Status === 'selesai' ||
                                    (r.lk1Points !== null && r.lk1Points > 0);
                                  const lk2Done =
                                    r.lk2Status === 'selesai' ||
                                    (r.lk2Score !== null && r.lk2Score > 0) ||
                                    (r.lk2Points !== null && r.lk2Points > 0);
                                  return (
                                    <tr key={`lms-prev-${r.nis}-${i}`}>
                                      <td className="px-3 py-2">
                                        <span className="font-mono">
                                          {r.nis || '-'}
                                        </span>
                                        {r.name && (
                                          <span className="ml-1.5 font-semibold text-slate-700">
                                            · {r.name}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2 max-w-[180px] truncate">
                                        {r.moduleRef || r.topic || '-'}
                                      </td>
                                      <td className="px-3 py-2 font-mono text-[11px]">
                                        {lk1Done
                                          ? `Selesai (${r.lk1Points ?? 'Auto'} pts)`
                                          : 'Belum'}
                                      </td>
                                      <td className="px-3 py-2 font-mono text-[11px]">
                                        {lk2Done
                                          ? `Skor ${r.lk2Score ?? '-'} · ${r.lk2Points ?? 'Auto'} pts`
                                          : 'Belum'}
                                      </td>
                                    </tr>
                                  );
                                });
                              })()
                            : pendingImport.rows.slice(0, 5).map((r, i) => (
                              <tr key={`${r.nis}-${i}`}>
                                <td className="px-3 py-2 font-mono">{r.nis}</td>
                                <td className="px-3 py-2 font-semibold">{r.name}</td>
                                <td className="px-3 py-2">{r.className}</td>
                                <td className="px-3 py-2 font-mono">{r.gender}</td>
                                <td className="px-3 py-2">
                                  {resolveHomeroomName(
                                    r.className,
                                    r.primarySportInterest
                                  ) || '-'}
                                </td>
                              </tr>
                            ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={executingImport}
                  onClick={() => setPendingImport(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={executingImport}
                  onClick={executePendingImport}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
                    pendingImport.mode === 'replace'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {executingImport
                      ? 'Memproses...'
                      : pendingImport.mode === 'replace'
                        ? 'Ya, Replace Semua Data'
                        : 'Terapkan Tambah & Update'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AttendanceSheetScannerModal
        open={scannerModalOpen}
        onClose={() => setScannerModalOpen(false)}
        token={token}
        activeClasses={activeClasses}
        students={students}
        defaultClassFilter={manualAttClassFilter}
        defaultDate={attendanceDate}
        onApply={handleApplyScannedAttendance}
      />

      <GradeSheetScannerModal
        open={gradeScannerModalOpen}
        onClose={() => setGradeScannerModalOpen(false)}
        token={token}
        activeClasses={activeClasses}
        availableSemesters={availableSemesters}
        materials={semesterActiveMaterials}
        students={students}
        defaultClassFilter={classFilter}
        defaultSemester={semesterFilter}
        defaultMaterialCode={
          gradeListMaterialFilter !== 'ALL'
            ? gradeListMaterialFilter
            : gradeMaterial
        }
        onApply={handleApplyScannedGrades}
      />
    </main>
  );
}
