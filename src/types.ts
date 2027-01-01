export type Gender = 'L' | 'P';

export type AttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Alpa';

export type AttendanceMethod =
  | 'QR_SCAN'
  | 'RFID_TAP'
  | 'NFC_TAP'
  | 'FACE_SCAN'
  | 'MANUAL';

export type MaterialCode = string;

export interface MaterialDefinition {
  code: string;
  name: string;
  /** Batas nilai ketuntasan minimum (0–100) untuk materi inti ini (KKTP). Jika kosong, mengikuti KKM. */
  kktp?: number;
  /** Deskripsi singkat ruang lingkup atau capaian pembelajaran materi inti. */
  description?: string;
}

export interface SchoolSettings {
  schoolName: string;
  teacherName: string;
  teacherNip: string;
  principalName?: string;
  principalNip?: string;
  schoolAddress: string;
  activeSemester: string;
  logoUrl: string;
  heroImageUrl?: string;
  whatsappGatewayUrl: string;
  whatsappGatewayToken: string;
  socialLinks: {
    instagram: string;
    youtube: string;
    facebook: string;
    tiktok: string;
  };
  lmsMenuEnabled?: boolean;
  futsalMenuEnabled?: boolean;
  pjokScheduleMenuEnabled?: boolean;
}

export interface StudentRecord {
  id: string;
  nis: string;
  name: string;
  className: string;
  gender: Gender;
  rfidUid: string;
  parentName: string;
  parentWhatsapp: string;
  photoUrl: string;
  qrCodeValue?: string;
  qrImageUrl?: string;
  primarySportInterest: string;
  nonAcademicActivity: string;
  pin?: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  semester: string;
  materialCode: MaterialCode;
  materialName: string;
  praktikScore: number | null;
  pengetahuanScore: number | null;
  teacherNote: string;
  remedialDetail?: string;
  /** Optional A–D behavior grade recorded on the grade entry; defaults to 'B' when omitted. */
  behaviorGrade?: BehaviorGrade;
  /** Optional manual teacher note supplementing the auto-generated behavior description. */
  behaviorNote?: string;
  updatedAt: string;
}

export type BehaviorGrade = 'A' | 'B' | 'C' | 'D';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string;
  time: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  whatsappNotified: boolean;
  whatsappMessage: string;
  whatsappUrl?: string;
  notifiedAt?: string;
  /** Optional A–D behavior grade per meeting; defaults to 'B' when omitted. */
  behaviorGrade?: BehaviorGrade;
  /** Optional manual teacher note supplementing the auto-generated description. */
  behaviorNote?: string;
  /** Optional meeting material/topic used for auto behavior description. */
  materialTopic?: string;
}

export interface NotificationRecord {
  id: string;
  studentId: string;
  targetRole: 'student' | 'parent' | 'all';
  type: 'GRADE_UPDATE' | 'PARENT_PROGRESS' | 'ATTENDANCE_ALERT';
  title: string;
  message: string;
  isRead: boolean;
  whatsappSent: boolean;
  whatsappUrl?: string;
  createdAt: string;
}

export interface FutMaterialScoreItem {
  code: string;
  abbr: string;
  name: string;
  score: number | null;
  praktikScore?: number | null;
  pengetahuanScore?: number | null;
  avgScore?: number | null;
  scoreSource?: 'praktik' | 'pengetahuan' | null;
}

export type TkjAttributeKey = 'EDC' | 'STG' | 'SPD' | 'AGT' | 'FLX' | 'EXP';

export type TkjCategoryId =
  | 'cardio'
  | 'strength'
  | 'speed'
  | 'agility'
  | 'flexibility'
  | 'explosive';

export interface TkjNormBand {
  score100: number;
  score90: number;
  score80: number;
  score70: number;
  score60: number;
  scoreMin: number;
}

export interface TkjCategoryGuide {
  id: TkjCategoryId;
  abbr: TkjAttributeKey;
  attributeName: string;
  title: string;
  testMethodsLabel: string;
  ageRangeNote: string;
  purpose: string;
  equipment: string[];
  steps: string[];
  notes: string;
}

export interface TkjNormsConfig {
  run1200Putra: TkjNormBand;
  run1200Putri: TkjNormBand;
  beepPutra: TkjNormBand;
  beepPutri: TkjNormBand;
  pushUpPutra: TkjNormBand;
  pushUpPutri: TkjNormBand;
  sitUpPutra: TkjNormBand;
  sitUpPutri: TkjNormBand;
  sprint60Putra: TkjNormBand;
  sprint60Putri: TkjNormBand;
  shuttlePutra: TkjNormBand;
  shuttlePutri: TkjNormBand;
  vsitPutra: TkjNormBand;
  vsitPutri: TkjNormBand;
  jumpPutra: TkjNormBand;
  jumpPutri: TkjNormBand;
}

export interface TkjConfig {
  ageGroupLabel: string;
  guides: Record<TkjCategoryId, TkjCategoryGuide>;
  norms: TkjNormsConfig;
  updatedAt?: string;
}

export type TkjCardioMethod = 'run_1200m' | 'beep_test';

export interface TkjAssessmentRecord {
  id: string;
  studentId: string;
  semester: string;
  edcMethod: TkjCardioMethod;
  edcRunSeconds: number | null;
  edcBeepLevel: number | null;
  edcScore: number | null;
  stgPushUpReps: number | null;
  stgSitUpReps: number | null;
  stgPushUpScore?: number | null;
  stgSitUpScore?: number | null;
  stgScore: number | null;
  spdSprintSeconds: number | null;
  spdScore: number | null;
  agtShuttleReps: number | null;
  agtScore: number | null;
  flxVsitCm: number | null;
  flxScore: number | null;
  expJumpCm: number | null;
  expScore: number | null;
  notes?: string;
  testedAt?: string;
  updatedAt: string;
}

export interface FutTkjAttributeItem {
  abbr: TkjAttributeKey;
  name: string;
  categoryTitle: string;
  score: number | null;
  rawSummary: string;
  methodLabel: string;
}

export interface FutCardStats {
  ovr: number;
  tier: 'GOLD' | 'SILVER' | 'BRONZE';
  tierLabel: string;
  positionCode: string;
  positionLabel: string;
  kec: number; // Kecepatan (Atletik & Sprint)
  ket: number; // Ketahanan (Kebugaran & Konsistensi)
  tek: number; // Teknik (Nilai Praktik)
  tak: number; // Taktik (Nilai Pengetahuan)
  dis: number; // Disiplin (Kedisiplinan Kehadiran)
  spo: number; // Sportivitas (Sikap & Olahraga Tim)
  edc: number | null; // Daya tahan (EDC)
  stg: number | null; // Kekuatan (STG)
  spd: number | null; // Kecepatan (SPD)
  agt: number | null; // Kelincahan (AGT)
  flx: number | null; // Fleksibilitas (FLX)
  exp: number | null; // Daya Ledak (EXP)
  tkjAttributes?: FutTkjAttributeItem[];
  tkjOverallScore?: number | null;
  tkjPredicate?: string;
  attendanceRate: number;
  avgPraktik: number;
  avgPengetahuan: number;
  avgTotal: number;
  bestMaterialName?: string;
  bestMaterialScore?: number | null;
  materialScores?: FutMaterialScoreItem[];
}

export interface TalentRecommendation {
  primaryTrack: 'Bidang Olahraga' | 'Bidang Akademik Olahraga' | 'Bidang Non-Akademik & Kepemimpinan';
  sportScore: number;
  academicScore: number;
  nonAcademicScore: number;
  recommendedBranch: string;
  summary: string;
  actionPlan: string[];
}

export interface PublicOverviewResponse {
  settings: SchoolSettings;
  availableClasses: string[];
  availableSemesters: string[];
  semesterKkm: Record<string, number>;
  classKkm?: Record<string, number>;
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  selectedClass: string;
  selectedSemester: string;
  summary: {
    totalStudents: number;
    highestScore: number;
    lowestScore: number;
    averageScore: number;
    averagePraktik: number;
    averagePengetahuan: number;
    attendanceRate: number;
  };
  semesterHistory: {
    semester: string;
    avgPraktik: number;
    avgPengetahuan: number;
    avgTotal: number;
  }[];
  classComparison: {
    className: string;
    avgPraktik: number;
    avgPengetahuan: number;
    highest: number;
    lowest: number;
    studentCount: number;
  }[];
  materialBreakdown: {
    materialCode: string;
    materialName: string;
    avgPraktik: number;
    avgPengetahuan: number;
  }[];
  top5ByMaterial: Record<string, TopStudentOverviewItem[]>;
}

export type PjokScheduleDay =
  | 'Senin'
  | 'Selasa'
  | 'Rabu'
  | 'Kamis'
  | 'Jumat'
  | 'Sabtu';

export interface PjokScheduleEntry {
  id: string;
  className: string;
  day: PjokScheduleDay;
  /** Optional YYYY-MM-DD. Blank/undefined means weekly recurring by day. */
  date?: string;
  periodLabel: string;
  startTime: string;
  endTime: string;
  materialTopic?: string;
  venue?: string;
  teacherName?: string;
  notes?: string;
  updatedAt?: string;
}

export interface PublicSchedulePayload {
  entries: PjokScheduleEntry[];
  publicEnabled: boolean;
  updatedAt?: string;
}

export interface PjokAgendaEntry {
  id: string;
  date: string; // YYYY-MM-DD
  semester: string;
  className: string;
  scheduleId?: string;
  scheduleSlotLabel?: string;
  materialTaught: string;
  presentCount: number;
  totalStudentsCount?: number;
  attendanceSummaryText?: string;
  teachingNotes: string;
  teacherName?: string;
  updatedAt?: string;
}

export interface TopStudentOverviewItem {
  name: string;
  shortName: string;
  className: string;
  avgPraktik: number | null;
  avgPengetahuan: number | null;
  avgCombined: number;
  bestMaterialName: string;
}


export interface DefaultSnapshotInfo {
  exists: boolean;
  updatedAt: string;
  gradesCount: number;
  studentsCount: number;
  attendanceCount?: number;
  source?: 'import' | 'manual' | 'cloud';
}

export interface ExamQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  topic?: string;
  explanation?: string;
  updatedAt?: string;
}

export interface ExamSettings {
  title: string;
  description: string;
  questionCount: number;
  durationMinutes: number;
  isPublished: boolean;
  /** Optional schedule fields (local school time, YYYY-MM-DD & HH:mm) */
  scheduledDate?: string;
  startTime?: string;
  endTime?: string;
  /** Empty or undefined means all classes can access the exam */
  targetClasses?: string[];
  /** Sync exam score automatically into Nilai Pengetahuan */
  syncToPengetahuan?: boolean;
  /** Target semester for synced Nilai Pengetahuan (empty = activeSemester) */
  targetSemester?: string;
  /** Target material code for synced Nilai Pengetahuan (empty = all active materials in semester) */
  targetMaterialCode?: string;
  /** Allow students to retake independently after submitting (default false; admin can always restart) */
  allowRetake?: boolean;
  /** Incremented by admin when resetting/clearing exam session */
  examVersion?: number;
}

export type ExamAttemptStatus = 'in_progress' | 'submitted';

export interface ExamQuestionStat {
  questionId: string;
  correct: boolean;
  selectedOriginalIndex: number | null;
}

export interface ExamAttemptRecord {
  reportId: string;
  studentId: string;
  className: string;
  status: ExamAttemptStatus;
  startedAt: string;
  updatedAt: string;
  submittedAt?: string;
  submitReason?: 'manual' | 'timeout';
  answeredCount: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  elapsedSeconds: number;
  shieldCount: number;
  examTitle?: string;
  examVersion?: number;
  syncedToPengetahuan?: boolean;
  syncedAt?: string;
  syncedSemester?: string;
  syncedMaterialCode?: string;
  questionStats?: ExamQuestionStat[];
}

export interface PublicExamPayload {
  settings: ExamSettings;
  questions: ExamQuestion[];
  questionBankCount?: number;
  updatedAt?: string;
}

export interface LmsModule {
  id: string;
  order: number;
  topic: string;
  title: string;
  summary: string;
  lk1Title: string;
  lk1Content: string;
  lk1MinReadSeconds: number;
  lk1Points: number;
  lk2Title: string;
  lk2QuestionCount: number;
  lk2DurationMinutes: number;
  lk2Points: number;
  lk2MinPassScore: number;
  isPublished: boolean;
  updatedAt?: string;
}

export interface LmsModuleProgress {
  moduleId: string;
  lk1Completed: boolean;
  lk1CompletedAt?: string;
  lk1PointsEarned: number;
  lk2Completed: boolean;
  lk2Score: number;
  lk2CorrectCount: number;
  lk2TotalQuestions: number;
  lk2PointsEarned: number;
  lk2CompletedAt?: string;
  resetAt?: string;
  updatedAt?: string;
}

export interface StudentLmsSummary {
  totalPoints: number;
  maxPoints: number;
  completedLk1Count: number;
  completedLk2Count: number;
  totalModules: number;
}

export interface PublicLmsPayload {
  modules: LmsModule[];
  studentMenuEnabled?: boolean;
  updatedAt?: string;
}

export interface StudentPortalPayload {
  student: StudentRecord;
  settings: SchoolSettings;
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  notifications: NotificationRecord[];
  availableSemesters: string[];
  semesterKkm: Record<string, number>;
  classKkm?: Record<string, number>;
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  futStats: FutCardStats;
  talent: TalentRecommendation;
  lmsModules?: LmsModule[];
  lmsProgress?: Record<string, LmsModuleProgress>;
  lmsQuestions?: ExamQuestion[];
  attendanceUpdatedAt?: string;
  tkjConfig?: TkjConfig;
  tkjRecords?: TkjAssessmentRecord[];
}

export interface AdminStudentSummary extends StudentRecord {
  futStats: FutCardStats;
  talent: TalentRecommendation;
  latestAttendance?: AttendanceRecord;
  gradesCount: number;
  lmsPoints?: number;
  lmsCompletedLk1?: number;
  lmsCompletedLk2?: number;
}

export type FutsalGenderCategory = 'Putra' | 'Putri';

export interface FutsalRegistrationRecord {
  id: string;
  fullName: string;
  className: string;
  category: FutsalGenderCategory;
  source?: 'public_form' | 'admin';
  createdAt: string;
  updatedAt: string;
}

export type StudentOnlineActivity = 'Rapor' | 'LMS' | 'Ekskul Futsal' | 'Portal';

export type DeviceCategory = 'Mobile' | 'Desktop';

export type VisitorPageKey = 'dashboard' | 'exam' | 'futsal' | 'student_portal';

export interface StudentPresenceRecord {
  studentId: string;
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

export interface VisitorDailyStats {
  date: string;
  visits: number;
  pageViews: number;
  uniqueVisitors: number;
  studentLogins: number;
  mobileVisits: number;
  desktopVisits: number;
  byPage: Record<VisitorPageKey, number>;
  byHour: Record<string, number>;
}

export interface VisitorLogEvent {
  id: string;
  timestamp: string;
  kind: 'public_visit' | 'student_login' | 'student_logout' | 'student_activity';
  page: string;
  deviceType: DeviceCategory;
  studentId?: string;
  studentRef?: string;
}

export interface VisitorStatsSummary {
  totalVisits: number;
  totalPageViews: number;
  totalStudentLogins: number;
  deviceBreakdown: {
    mobile: number;
    desktop: number;
  };
  pageBreakdown: Record<VisitorPageKey, number>;
  dailyStats: Record<string, VisitorDailyStats>;
  recentEvents: VisitorLogEvent[];
  activePublicVisitors: number;
  updatedAt: string;
}

export type TeachingResourceType =
  | 'BUKU_GURU'
  | 'BUKU_SISWA'
  | 'MODUL_AJAR'
  | 'PANDUAN'
  | 'VIDEO'
  | 'ARTIKEL';

export type TeachingResourceGrade = 'VII' | 'VIII' | 'IX' | 'SEMUA';

export interface TeachingResourceItem {
  id: string;
  title: string;
  bookType: TeachingResourceType;
  gradeLevel: TeachingResourceGrade;
  curriculum: string;
  publisher: string;
  author?: string;
  year: string;
  materialCodes: string[];
  description: string;
  url: string;
  isDefault?: boolean;
  updatedAt: string;
}

export interface AiReferenceRecord {
  id: string;
  prompt: string;
  answer: string;
  topic: string;
  gradeLevel: TeachingResourceGrade;
  materialName?: string;
  createdAt: string;
}

export interface LessonPlanRecord {
  id: string;
  title: string;
  curriculum: string;
  schoolName: string;
  teacherName: string;
  teacherNip: string;
  principalName?: string;
  principalNip?: string;
  academicYear: string;
  gradeLevel: TeachingResourceGrade;
  materialCode?: string;
  materialName: string;
  duration: string;
  meetingCount: string;
  kktp?: number;
  learningModel: string;
  profilPelajarPancasila: string;
  facilities: string;
  learningObjectives: string;
  meaningfulUnderstanding: string;
  openingActivity: string;
  coreActivity: string;
  closingActivity: string;
  assessment: string;
  enrichmentRemedial: string;
  references: string;
  source: 'manual' | 'ai';
  createdAt: string;
  updatedAt: string;
}

export type ChangeHistoryScope =
  | 'settings'
  | 'curriculum'
  | 'grades'
  | 'students'
  | 'attendance'
  | 'tkj'
  | 'schedule'
  | 'agendas'
  | 'resources'
  | 'lms'
  | 'exam'
  | 'futsal'
  | 'achievements'
  | 'full'
  | 'restore';

export interface ChangeHistoryEntry {
  id: string;
  timestamp: string;
  actor: string;
  scope: ChangeHistoryScope;
  action: string;
  summary: string;
  entityCount?: number;
  restorable: boolean;
  note?: string;
  /** JSON-serialized ChangeHistorySnapshot (size-bounded for Firestore safety) */
  snapshotJson?: string;
}

export interface AdminDashboardPayload {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  notifications: NotificationRecord[];
  availableClasses: string[];
  availableSemesters: string[];
  semesterKkm: Record<string, number>;
  classKkm?: Record<string, number>;
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  defaultSnapshotInfo?: DefaultSnapshotInfo;
  examSettings?: ExamSettings;
  examQuestions?: ExamQuestion[];
  examAttempts?: ExamAttemptRecord[];
  lmsModules?: LmsModule[];
  studentLmsProgress?: Record<string, Record<string, LmsModuleProgress>>;
  attendanceUpdatedAtByStudent?: Record<string, string>;
  futsalRegistrations?: FutsalRegistrationRecord[];
  onlineStudents?: Record<string, StudentPresenceRecord>;
  visitorStats?: VisitorStatsSummary;
  tkjConfig?: TkjConfig;
  tkjRecords?: TkjAssessmentRecord[];
  pjokSchedules?: PjokScheduleEntry[];
  pjokAgendas?: PjokAgendaEntry[];
  teachingResources?: TeachingResourceItem[];
  aiReferenceHistory?: AiReferenceRecord[];
  lessonPlans?: LessonPlanRecord[];
  changeHistory?: ChangeHistoryEntry[];
}

export interface StudentFaceProfileRecord {
  reportId: string;
  studentId: string;
  descriptor: number[];
  sampleCount: number;
  modelVersion: string;
  enrolledBy: 'student' | 'admin';
  enrolledAt: string;
}

export type AchievementTierId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type AchievementStatus = 'pending' | 'approved' | 'rejected';

export interface AchievementRecord {
  /** Composite key within shard: `${reportId}_${semesterSlug}` */
  id: string;
  reportId: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  className: string;
  semester: string;
  semesterSlug: string;
  title: string;
  organizer: string;
  eventDate: string;
  /** Free-text sport/category label, e.g., "Atletik - Lari 100m" or "Silat" */
  categoryLabel: string;
  /** Core PJOK material code that matches this achievement, or '' when outside core materials */
  matchedMaterialCode: string;
  matchedMaterialName: string;
  tierId: AchievementTierId;
  tierLabel: string;
  points: number;
  /** Opaque doc ID in /achievement_media */
  certificateAssetId: string;
  /** Opaque doc ID in /achievement_media */
  photoAssetId: string;
  status: AchievementStatus;
  adminNote: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  /** Exact bonus points currently applied to each materialCode's praktikScore for safe rollback/upgrade */
  appliedBonuses?: Record<string, number>;
}

