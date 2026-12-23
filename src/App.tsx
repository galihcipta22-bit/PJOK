import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminDashboard,
  type AdminRefreshScope,
  type GradeMutationUpdate,
} from './components/AdminDashboard.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  ExamPracticeView,
  exitExamFullscreen,
} from './components/ExamPracticeView.tsx';
import { Footer } from './components/Footer.tsx';
import { FutsalRegistrationView } from './components/FutsalRegistrationView.tsx';
import { LoginModal } from './components/LoginModal.tsx';
import { Navbar } from './components/Navbar.tsx';
import { PublicDashboard } from './components/PublicDashboard.tsx';
import { StudentPortal } from './components/StudentPortal.tsx';
import { WelcomeSplash } from './components/WelcomeSplash.tsx';
import { tryJsonApiFetch } from './lib/cloudAdminOperations.ts';
import {
  AUTHORIZED_ADMIN_EMAIL,
  CLOUD_ADMIN_TOKEN,
  formatCloudSyncWarning,
  getPublicExamFromCloud,
  getPublicOverviewFromCloud,
  getPublicScheduleFromCloud,
  getStudentReportFromCloudByNis,
  isCloudAdminToken,
  isFirebaseAdminReady,
  loadAdminDashboardFromCloud,
  recordVisitorStatsInCloud,
  signInAdminWithGoogle,
  signOutFirebase,
  subscribePublicExamFromCloud,
  subscribePublicOverviewFromCloud,
  subscribePublicScheduleFromCloud,
  subscribeStudentReportFromCloudByNis,
  syncAdminCloudBidirectional,
  syncAttendanceDeltaToCloud,
  syncConfigAndOverviewToCloud,
  syncExamBankToCloud,
  syncFullDatabaseToCloud,
  syncFutsalRegistrationsToCloud,
  syncGradeDeltaToCloud,
  syncLmsModulesToCloud,
  syncPjokAgendasDeltaToCloud,
  syncPjokScheduleToCloud,
  syncStudentLmsProgressDeltaToCloud,
  syncStudentsDeltaToCloud,
  syncTkjRecordsDeltaToCloud,
  updateStudentPresenceInCloud,
  upsertTkjConfigToCloud,
} from './lib/cloudStore.ts';
import {
  syncChangeHistoryEntryToCloud,
  syncTeachingResourcesToCloud,
} from './lib/cloudExtras.ts';
import { auth } from './lib/firebase.ts';
import {
  MAX_CHANGE_HISTORY_ENTRIES,
  capturePayloadDiffEntry,
  saveLocalChangeHistory,
} from './utils/changeHistory.ts';
import type {
  AdminDashboardPayload,
  LmsModuleProgress,
  PublicExamPayload,
  PublicOverviewResponse,
  PublicSchedulePayload,
  SchoolSettings,
  StudentPortalPayload,
  VisitorPageKey,
} from './types.ts';
import {
  DEFAULT_LMS_MODULES,
  computeStudentLmsSummary,
  mergeStudentLmsProgressMaps,
  normalizeLmsModuleList,
} from './utils/lmsDefaults.ts';
import {
  analyzeTalent,
  computeFutStats,
  pickFresherStudentPayload,
  resolveActiveMaterialsForSemester,
} from './utils/athleteAnalytics.ts';
import {
  DEFAULT_EXAM_SETTINGS,
  formatExamScheduleSummary,
  normalizeExamSettings,
} from './utils/examBank.ts';
import {
  createDefaultPjokSchedules,
  normalizePjokScheduleList,
  readLocalPublicSchedule,
  saveLocalPublicSchedule,
} from './utils/pjokSchedule.ts';
import { detectClientDeviceType } from './utils/presence.ts';

const PENDING_CLOUD_SYNC_KEY = 'pjok_pending_cloud_sync';

function hasPendingCloudSync(): boolean {
  try {
    return localStorage.getItem(PENDING_CLOUD_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

function markPendingCloudSync(): void {
  try {
    localStorage.setItem(PENDING_CLOUD_SYNC_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function clearPendingCloudSync(): void {
  try {
    localStorage.removeItem(PENDING_CLOUD_SYNC_KEY);
  } catch {
    // ignore storage errors
  }
}

function getOrCreateVisitorSessionId(): string {
  try {
    const existing = sessionStorage.getItem('pjok_visit_session_id');
    if (existing) return existing;
    const generated = `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('pjok_visit_session_id', generated);
    return generated;
  } catch {
    return `vis_${Date.now()}`;
  }
}

function getClientLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FALLBACK_SETTINGS: SchoolSettings = {
  schoolName: 'SMPN 2 Ciamis',
  teacherName: 'Galih Cipta Setia, S.Pd.',
  teacherNip: '19890526 202221 1 006',
  principalName: '',
  principalNip: '',
  schoolAddress:
    'Jl. Jend. Sudirman No. 241, Sindangrasa, Kec. Ciamis, Kabupaten Ciamis, Jawa Barat 46215',
  activeSemester: 'Ganjil 2026/2027',
  logoUrl: '/src/assets/images/school_crest_logo_1794923887594.jpg',
  heroImageUrl: '/src/assets/images/hero_sports_arena_1794923888842.jpg',
  whatsappGatewayUrl: '',
  whatsappGatewayToken: '',
  socialLinks: {
    instagram: 'https://instagram.com/smpn2ciamis.official',
    youtube: 'https://youtube.com/@smpn2ciamis',
    facebook: 'https://facebook.com/smpn2ciamis',
    tiktok: 'https://tiktok.com/@smpn2ciamis',
  },
  lmsMenuEnabled: true,
  futsalMenuEnabled: true,
  pjokScheduleMenuEnabled: true,
};

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [role, setRole] = useState<'public' | 'student' | 'admin'>(() => {
    const savedRole = sessionStorage.getItem('pjok_role');
    if (savedRole === 'student' || savedRole === 'admin') return savedRole;
    return 'public';
  });
  const [token, setToken] = useState<string>(
    () => sessionStorage.getItem('pjok_token') || ''
  );
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [cloudAdminConnected, setCloudAdminConnected] = useState(() =>
    isFirebaseAdminReady()
  );

  const [loginOpen, setLoginOpen] = useState(false);
  const [loginTab, setLoginTab] = useState<'student' | 'admin'>('student');

  const [publicView, setPublicView] = useState<'dashboard' | 'exam' | 'futsal'>(
    'dashboard'
  );
  const [pendingOpenStudentExam, setPendingOpenStudentExam] = useState(false);
  const [examLocked, setExamLocked] = useState(false);
  const [selectedClass, setSelectedClass] = useState('Semua Kelas');
  const [selectedSemester, setSelectedSemester] = useState('Ganjil 2026/2027');
  const [publicData, setPublicData] = useState<PublicOverviewResponse | null>(
    null
  );
  const [publicLoading, setPublicLoading] = useState(true);
  const [publicExam, setPublicExam] = useState<PublicExamPayload>({
    settings: DEFAULT_EXAM_SETTINGS,
    questions: [],
    questionBankCount: 0,
  });
  const [publicExamLoading, setPublicExamLoading] = useState(true);
  const [publicSchedule, setPublicSchedule] =
    useState<PublicSchedulePayload | null>(() => readLocalPublicSchedule());

  const [studentData, setStudentData] = useState<StudentPortalPayload | null>(
    null
  );
  const [adminData, setAdminData] = useState<AdminDashboardPayload | null>(
    null
  );
  const adminDataRef = useRef<AdminDashboardPayload | null>(null);
  adminDataRef.current = adminData;
  const [authLoading, setAuthLoading] = useState(false);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);
  const [adminCloudWarning, setAdminCloudWarning] = useState<string | null>(
    null
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, () => {
      setCloudAdminConnected(isFirebaseAdminReady());
      setFirebaseReady(true);
    });
    return () => unsub();
  }, []);

  const hydrateServerFromCloud = useCallback(
    async (
      authToken: string,
      payload: AdminDashboardPayload,
      forceOverwrite = false
    ) => {
      try {
        await fetch('/api/admin/hydrate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ ...payload, forceOverwrite }),
        });
      } catch (err) {
        console.warn('Server hydrate skipped:', err);
      }
    },
    []
  );

  const fetchPublicOverview = useCallback(
    async (cls: string, sem: string) => {
      setPublicLoading(true);
      try {
        const cloudOverview = await getPublicOverviewFromCloud(cls, sem);
        if (cloudOverview) {
          setPublicData(cloudOverview);
          if (cloudOverview.selectedClass && cloudOverview.selectedClass !== cls) {
            setSelectedClass(cloudOverview.selectedClass);
          }
          if (
            cloudOverview.selectedSemester &&
            cloudOverview.selectedSemester !== sem
          ) {
            setSelectedSemester(cloudOverview.selectedSemester);
          }
          return;
        }

        const params = new URLSearchParams({
          className: cls,
          semester: sem,
        });
        const apiRes = await tryJsonApiFetch<PublicOverviewResponse>(
          `/api/public/overview?${params.toString()}`
        );
        if (apiRes.reachable && apiRes.ok) {
          const json = apiRes.data;
          setPublicData(json);
          if (json.selectedClass && json.selectedClass !== cls) {
            setSelectedClass(json.selectedClass);
          }
          if (json.selectedSemester && json.selectedSemester !== sem) {
            setSelectedSemester(json.selectedSemester);
          }
        }
      } catch (err) {
        console.warn('Public overview fetch failed:', err);
      } finally {
        setPublicLoading(false);
      }
    },
    []
  );

  const fetchPublicExam = useCallback(async () => {
    setPublicExamLoading(true);
    try {
      const cloudExam = await getPublicExamFromCloud();
      if (cloudExam) {
        setPublicExam({
          settings: normalizeExamSettings(cloudExam.settings),
          questions: [],
          questionBankCount:
            cloudExam.questionBankCount ?? cloudExam.questions.length,
        });
        return;
      }
      const apiRes =
        await tryJsonApiFetch<PublicExamPayload>('/api/public/exam');
      if (apiRes.reachable && apiRes.ok) {
        setPublicExam({
          settings: normalizeExamSettings(apiRes.data.settings),
          questions: [],
          questionBankCount:
            apiRes.data.questionBankCount ??
            (Array.isArray(apiRes.data.questions)
              ? apiRes.data.questions.length
              : 0),
        });
      }
    } catch (err) {
      console.warn('Public exam fetch failed:', err);
    } finally {
      setPublicExamLoading(false);
    }
  }, []);

  const fetchPublicSchedule = useCallback(async () => {
    try {
      const cloudSchedule = await getPublicScheduleFromCloud();
      if (cloudSchedule) {
        setPublicSchedule(cloudSchedule);
        return;
      }
      const apiRes = await tryJsonApiFetch<PublicSchedulePayload>(
        '/api/public/schedule'
      );
      if (apiRes.reachable && apiRes.ok) {
        const normalized: PublicSchedulePayload = {
          entries: normalizePjokScheduleList(apiRes.data.entries),
          publicEnabled: apiRes.data.publicEnabled !== false,
          updatedAt: apiRes.data.updatedAt || new Date().toISOString(),
        };
        setPublicSchedule(normalized);
        saveLocalPublicSchedule(normalized);
      }
    } catch (err) {
      console.warn('Public schedule fetch failed:', err);
    }
  }, []);

  const fetchStudentPortal = useCallback(async (authToken: string) => {
    setAuthLoading(true);
    try {
      const savedNis = sessionStorage.getItem('pjok_student_nis') || '';
      const isCloudOnlyToken = authToken.startsWith('cloud-student:');

      const cloudPromise = savedNis
        ? getStudentReportFromCloudByNis(savedNis)
        : Promise.resolve(null);

      if (isCloudOnlyToken) {
        const cloudReport = await cloudPromise;
        if (cloudReport) {
          setStudentData(cloudReport);
          return;
        }
        sessionStorage.removeItem('pjok_role');
        sessionStorage.removeItem('pjok_token');
        sessionStorage.removeItem('pjok_student_nis');
        setRole('public');
        setToken('');
        return;
      }

      const [serverRes, cloudReport] = await Promise.all([
        fetch('/api/student/me', {
          headers: { Authorization: `Bearer ${authToken}` },
        }).catch(() => null),
        cloudPromise,
      ]);

      if (serverRes && serverRes.ok) {
        const serverReport = (await serverRes.json()) as StudentPortalPayload;
        const chosen = pickFresherStudentPayload(serverReport, cloudReport);
        setStudentData(chosen ?? serverReport);
        return;
      }

      if (cloudReport) {
        setStudentData(cloudReport);
        return;
      }

      sessionStorage.removeItem('pjok_role');
      sessionStorage.removeItem('pjok_token');
      sessionStorage.removeItem('pjok_student_nis');
      setRole('public');
      setToken('');
    } catch (err) {
      console.warn('Student portal fetch failed:', err);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const fetchAdminDashboard = useCallback(
    async (
      authToken: string,
      syncScope: false | AdminRefreshScope = false
    ) => {
      setAuthLoading(true);
      setAdminLoadError(null);
      setAdminCloudWarning(null);
      try {
        const cloudOnlyToken = isCloudAdminToken(authToken);
        const apiRes = await tryJsonApiFetch<AdminDashboardPayload>(
          '/api/admin/dashboard',
          { headers: { Authorization: `Bearer ${authToken}` } },
          cloudOnlyToken
        );

        if (apiRes.reachable) {
          if (!apiRes.ok) {
            if (apiRes.status === 401) {
              sessionStorage.removeItem('pjok_role');
              sessionStorage.removeItem('pjok_token');
              setRole('public');
              setToken('');
              setLoginTab('admin');
              setLoginOpen(true);
              return;
            }
            setAdminLoadError(
              'Gagal memuat data dashboard dari server. Silakan coba muat ulang.'
            );
            return;
          }

          const serverPayload = apiRes.data;
          // Immediately show local server data so admin never sees a blank dashboard
          setAdminData(serverPayload);

          const effectiveSyncScope =
            !syncScope && hasPendingCloudSync() ? 'sync' : syncScope;

          if (
            effectiveSyncScope === 'exam' &&
            serverPayload.examSettings &&
            serverPayload.examQuestions
          ) {
            setPublicExam({
              settings: normalizeExamSettings(serverPayload.examSettings),
              questions: [],
              questionBankCount: serverPayload.examQuestions.length,
            });
          }

          if (isFirebaseAdminReady()) {
            try {
              if (effectiveSyncScope === 'sync') {
                const synced = await syncAdminCloudBidirectional(serverPayload);
                clearPendingCloudSync();
                if (synced && synced.students.length > 0) {
                  const syncedWithDefault: AdminDashboardPayload = {
                    ...synced,
                    defaultSnapshotInfo:
                      synced.defaultSnapshotInfo ??
                      serverPayload.defaultSnapshotInfo,
                  };
                  await hydrateServerFromCloud(
                    authToken,
                    syncedWithDefault,
                    true
                  );
                  setAdminData(syncedWithDefault);
                  void fetchPublicOverview(selectedClass, selectedSemester);
                }
              } else if (effectiveSyncScope && effectiveSyncScope !== 'pull') {
                let synced: AdminDashboardPayload;
                if (effectiveSyncScope === 'config') {
                  synced = await syncConfigAndOverviewToCloud(serverPayload);
                } else if (effectiveSyncScope === 'attendance') {
                  synced = await syncAttendanceDeltaToCloud(serverPayload);
                } else if (effectiveSyncScope === 'students') {
                  synced = await syncStudentsDeltaToCloud(serverPayload);
                } else if (effectiveSyncScope === 'exam') {
                  synced = await syncExamBankToCloud(serverPayload);
                } else if (effectiveSyncScope === 'lms') {
                  synced = await syncLmsModulesToCloud(serverPayload);
                } else if (effectiveSyncScope === 'lms_progress') {
                  synced =
                    await syncStudentLmsProgressDeltaToCloud(serverPayload);
                } else if (effectiveSyncScope === 'futsal') {
                  synced = await syncFutsalRegistrationsToCloud(serverPayload);
                } else if (effectiveSyncScope === 'schedule') {
                  synced = await syncPjokScheduleToCloud(serverPayload);
                } else if (effectiveSyncScope === 'agendas') {
                  synced = await syncPjokAgendasDeltaToCloud(serverPayload);
                } else {
                  synced = await syncFullDatabaseToCloud(serverPayload);
                }
                clearPendingCloudSync();
                if (synced && synced.students.length > 0) {
                  const syncedWithDefault: AdminDashboardPayload = {
                    ...synced,
                    defaultSnapshotInfo:
                      synced.defaultSnapshotInfo ??
                      serverPayload.defaultSnapshotInfo,
                  };
                  await hydrateServerFromCloud(
                    authToken,
                    syncedWithDefault,
                    effectiveSyncScope === 'full'
                  );
                  setAdminData(syncedWithDefault);
                  void fetchPublicOverview(selectedClass, selectedSemester);
                  void fetchPublicExam();
                  void fetchPublicSchedule();
                }
              } else {
                const cloudPayload =
                  await loadAdminDashboardFromCloud(serverPayload);
                if (cloudPayload && cloudPayload.students.length > 0) {
                  const safePayload: AdminDashboardPayload = {
                    ...(cloudPayload.grades.length === 0 &&
                    serverPayload.grades.length > 0
                      ? { ...cloudPayload, grades: serverPayload.grades }
                      : cloudPayload),
                    defaultSnapshotInfo:
                      cloudPayload.defaultSnapshotInfo ??
                      serverPayload.defaultSnapshotInfo,
                  };
                  await hydrateServerFromCloud(authToken, safePayload, false);
                  clearPendingCloudSync();
                  setAdminData(safePayload);
                  void fetchPublicOverview(selectedClass, selectedSemester);
                }
              }
            } catch (cloudErr) {
              if (effectiveSyncScope && effectiveSyncScope !== 'pull') {
                markPendingCloudSync();
              }
              const rawMsg =
                cloudErr instanceof Error ? cloudErr.message : String(cloudErr);
              console.warn('Cloud Firestore admin sync fallback:', rawMsg);
              setAdminCloudWarning(formatCloudSyncWarning(rawMsg, 'load'));
            }
          } else {
            if (
              effectiveSyncScope === 'config' ||
              effectiveSyncScope === 'attendance' ||
              effectiveSyncScope === 'schedule' ||
              effectiveSyncScope === 'full'
            ) {
              void fetchPublicOverview(selectedClass, selectedSemester);
              void fetchPublicSchedule();
            }
            if (hasPendingCloudSync()) {
              setAdminCloudWarning(
                'Perubahan data nilai tersimpan di server lokal namun belum tersinkron ke Cloud Firestore karena akun Google Admin belum terhubung. Klik "Hubungkan Cloud Google" agar nilai muncul di semua perangkat.'
              );
            }
          }
          return;
        }

        // Cross-device Cloud-only mode when /api/admin/dashboard is unreachable or token is cloud-admin
        if (!isFirebaseAdminReady()) {
          setAdminLoadError(
            `Sesi Google Admin (${AUTHORIZED_ADMIN_EMAIL}) belum terhubung di perangkat ini. Klik "Hubungkan Google Admin" di bawah untuk memuat Dashboard Guru dari Cloud Firestore.`
          );
          return;
        }

        const existingPayload = adminDataRef.current;
        try {
          let loadedCloud: AdminDashboardPayload | null = null;
          if (syncScope === 'sync') {
            loadedCloud = await syncAdminCloudBidirectional(existingPayload);
          } else if (
            existingPayload &&
            syncScope &&
            syncScope !== 'pull'
          ) {
            if (syncScope === 'config') {
              loadedCloud = await syncConfigAndOverviewToCloud(existingPayload);
            } else if (syncScope === 'attendance') {
              loadedCloud = await syncAttendanceDeltaToCloud(existingPayload);
            } else if (syncScope === 'students') {
              loadedCloud = await syncStudentsDeltaToCloud(existingPayload);
            } else if (syncScope === 'exam') {
              loadedCloud = await syncExamBankToCloud(existingPayload);
            } else if (syncScope === 'lms') {
              loadedCloud = await syncLmsModulesToCloud(existingPayload);
            } else if (syncScope === 'lms_progress') {
              loadedCloud =
                await syncStudentLmsProgressDeltaToCloud(existingPayload);
            } else if (syncScope === 'futsal') {
              loadedCloud =
                await syncFutsalRegistrationsToCloud(existingPayload);
            } else if (syncScope === 'schedule') {
              loadedCloud = await syncPjokScheduleToCloud(existingPayload);
            } else if (syncScope === 'agendas') {
              loadedCloud = await syncPjokAgendasDeltaToCloud(existingPayload);
            } else {
              loadedCloud = await syncFullDatabaseToCloud(existingPayload);
            }
          } else {
            loadedCloud = await loadAdminDashboardFromCloud(existingPayload);
          }

          if (loadedCloud) {
            clearPendingCloudSync();
            setAdminData(loadedCloud);
            void fetchPublicOverview(selectedClass, selectedSemester);
            void fetchPublicExam();
            void fetchPublicSchedule();
          } else {
            setAdminLoadError(
              'Database Cloud Firestore belum memiliki data portal. Pastikan sudah melakukan sinkronisasi dari portal utama atau klik Muat Ulang.'
            );
          }
        } catch (cloudErr) {
          const rawMsg =
            cloudErr instanceof Error ? cloudErr.message : String(cloudErr);
          setAdminLoadError(formatCloudSyncWarning(rawMsg, 'load'));
        }
      } catch (err) {
        console.warn('Admin dashboard fetch failed:', err);
        setAdminLoadError(
          'Tidak dapat memuat data dashboard. Periksa koneksi internet lalu coba muat ulang.'
        );
      } finally {
        setAuthLoading(false);
      }
    },
    [
      hydrateServerFromCloud,
      fetchPublicOverview,
      fetchPublicSchedule,
      selectedClass,
      selectedSemester,
    ]
  );

  useEffect(() => {
    void fetchPublicOverview(selectedClass, selectedSemester);
  }, [fetchPublicOverview, selectedClass, selectedSemester]);

  useEffect(() => {
    void fetchPublicExam();
  }, [fetchPublicExam]);

  useEffect(() => {
    void fetchPublicSchedule();
  }, [fetchPublicSchedule]);

  useEffect(() => {
    if (role !== 'public') return;
    const unsubOverview = subscribePublicOverviewFromCloud(
      selectedClass,
      selectedSemester,
      (overview) => {
        setPublicData(overview);
        setPublicLoading(false);
      }
    );
    const unsubExam = subscribePublicExamFromCloud((exam) => {
      setPublicExam({
        settings: normalizeExamSettings(exam.settings),
        questions: [],
        questionBankCount: exam.questionBankCount ?? exam.questions.length,
      });
      setPublicExamLoading(false);
    });
    const unsubSchedule = subscribePublicScheduleFromCloud((schedule) => {
      setPublicSchedule(schedule);
    });
    return () => {
      unsubOverview();
      unsubExam();
      unsubSchedule();
    };
  }, [role, selectedClass, selectedSemester]);

  useEffect(() => {
    if (!firebaseReady) return;
    if (role === 'student' && token) {
      void fetchStudentPortal(token);
      const savedNis = sessionStorage.getItem('pjok_student_nis') || '';
      if (savedNis) {
        return subscribeStudentReportFromCloudByNis(savedNis, (report) => {
          setStudentData((prev) => {
            if (!prev || token.startsWith('cloud-student:')) return report;
            return pickFresherStudentPayload(report, prev) ?? report;
          });
          setAuthLoading(false);
        });
      }
    } else if (role === 'admin' && token) {
      void fetchAdminDashboard(token, false);
    }
  }, [
    firebaseReady,
    role,
    token,
    fetchStudentPortal,
    fetchAdminDashboard,
  ]);

  // Record public visitor telemetry & keep active browser session alive
  useEffect(() => {
    if (role !== 'public') return;
    const sessionId = getOrCreateVisitorSessionId();
    const deviceType = detectClientDeviceType();
    const pageKey: VisitorPageKey = publicView;

    let alreadyVisitedView = false;
    let isNewSession = false;
    let isNewDayVisitor = false;
    try {
      const rawViews = sessionStorage.getItem('pjok_visit_recorded_views');
      const recordedViews: string[] = rawViews ? JSON.parse(rawViews) : [];
      alreadyVisitedView = recordedViews.includes(pageKey);
      if (!alreadyVisitedView) {
        sessionStorage.setItem(
          'pjok_visit_recorded_views',
          JSON.stringify([...recordedViews, pageKey])
        );
      }
      isNewSession = !sessionStorage.getItem('pjok_visit_counted_session');
      if (isNewSession) {
        sessionStorage.setItem('pjok_visit_counted_session', '1');
      }
      const todayKey = getClientLocalDateKey();
      isNewDayVisitor =
        localStorage.getItem('pjok_visitor_last_day') !== todayKey;
      if (isNewDayVisitor) {
        localStorage.setItem('pjok_visitor_last_day', todayKey);
      }
    } catch {
      alreadyVisitedView = false;
      isNewSession = true;
    }

    if (!alreadyVisitedView) {
      const eventId = `pub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      void fetch('/api/public/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          page: pageKey,
          deviceType,
          isNewSession,
          isNewDayVisitor,
          eventId,
        }),
      }).catch(() => {
        // ignore transient errors
      });

      void recordVisitorStatsInCloud({
        sessionId,
        kind: 'public_visit',
        page: pageKey,
        deviceType,
        isNewSession,
        isNewDayVisitor,
        eventId,
      });
    } else {
      void fetch('/api/public/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          page: pageKey,
          deviceType,
          pingOnly: true,
        }),
      }).catch(() => {
        // ignore transient errors
      });
    }

    const pingInterval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetch('/api/public/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          page: publicView,
          deviceType: detectClientDeviceType(),
          pingOnly: true,
        }),
      }).catch(() => {
        // ignore transient errors
      });
    }, 45_000);

    return () => window.clearInterval(pingInterval);
  }, [role, publicView]);

  function handleStudentLoginSuccess(
    newToken: string,
    nis: string,
    eventId?: string
  ) {
    const deviceType = detectClientDeviceType();
    sessionStorage.setItem('pjok_role', 'student');
    sessionStorage.setItem('pjok_token', newToken);
    sessionStorage.setItem('pjok_student_nis', nis);
    setToken(newToken);
    setRole('student');
    void updateStudentPresenceInCloud({
      nis,
      isOnline: true,
      activity: 'Portal',
      deviceType,
      markLogin: true,
    });
    void recordVisitorStatsInCloud({
      sessionId: getOrCreateVisitorSessionId(),
      kind: 'student_login',
      page: 'student_portal',
      deviceType,
      studentNis: nis,
      eventId,
    });
  }

  const handleApplyGradeMutations = useCallback(
    async (
      mutation: GradeMutationUpdate
    ): Promise<{ cloudSynced: boolean; warning?: string }> => {
      const prev = adminDataRef.current;
      if (!prev) {
        return { cloudSynced: false };
      }

      const {
        savedGrades,
        createdStudents = [],
        createdNotifications = [],
        availableSemesters,
        replaceAllGrades = false,
        removedGradeIds = [],
        defaultSnapshotInfo,
      } = mutation;

      let nextGrades;
      if (replaceAllGrades) {
        nextGrades = [...savedGrades];
      } else {
        const removedSet = new Set(removedGradeIds);
        const mergedMap = new Map<string, (typeof savedGrades)[number]>();
        prev.grades.forEach((g) => {
          if (!removedSet.has(g.id)) {
            mergedMap.set(
              `${g.studentId}::${g.semester}::${g.materialCode}`,
              g
            );
          }
        });
        savedGrades.forEach((g) => {
          mergedMap.set(
            `${g.studentId}::${g.semester}::${g.materialCode}`,
            g
          );
        });
        nextGrades = Array.from(mergedMap.values());
      }

      const existingStudentIds = new Set(prev.students.map((s) => s.id));
      const mergedStudentsBase = [
        ...prev.students,
        ...createdStudents.filter((s) => !existingStudentIds.has(s.id)),
      ];

      const affectedStudentIds = new Set<string>([
        ...savedGrades.map((g) => g.studentId),
        ...createdStudents.map((s) => s.id),
      ]);
      if (removedGradeIds.length > 0) {
        prev.grades.forEach((g) => {
          if (removedGradeIds.includes(g.id)) {
            affectedStudentIds.add(g.studentId);
          }
        });
      }

      const nextStudents = mergedStudentsBase.map((stu) => {
        if (!replaceAllGrades && !affectedStudentIds.has(stu.id)) {
          return stu;
        }
        const sGrades = nextGrades.filter((g) => g.studentId === stu.id);
        const sAtt = prev.attendance.filter((a) => a.studentId === stu.id);
        const activeSemMats = resolveActiveMaterialsForSemester(
          prev.availableMaterials,
          prev.semesterMaterials,
          prev.settings.activeSemester
        );
        const futStats = computeFutStats(
          stu,
          sGrades,
          sAtt,
          prev.settings.activeSemester,
          activeSemMats,
          prev.tkjRecords,
          prev.tkjConfig
        );
        const talent = analyzeTalent(stu, sGrades, sAtt, futStats);
        return { ...stu, futStats, talent };
      });

      const nextSemesters =
        availableSemesters && availableSemesters.length > 0
          ? availableSemesters
          : prev.availableSemesters;
      const semestersChanged =
        nextSemesters.length !== prev.availableSemesters.length ||
        nextSemesters.some((s, i) => s !== prev.availableSemesters[i]);

      const existingNotifIds = new Set(prev.notifications.map((n) => n.id));
      const nextNotifications = [
        ...createdNotifications.filter((n) => !existingNotifIds.has(n.id)),
        ...prev.notifications,
      ];

      const nextSnapshotBase: AdminDashboardPayload = {
        ...prev,
        students: nextStudents,
        grades: nextGrades,
        notifications: nextNotifications,
        availableSemesters: nextSemesters,
        defaultSnapshotInfo: defaultSnapshotInfo ?? prev.defaultSnapshotInfo,
      };
      const gradeHistoryEntry = capturePayloadDiffEntry({
        before: prev,
        after: nextSnapshotBase,
        scope: 'grades',
        action: mutation.replaceAllGrades
          ? 'Impor / Ganti Nilai'
          : mutation.savedGrades.length > 1
            ? `Ubah ${mutation.savedGrades.length} Nilai PJOK`
            : 'Edit Nilai PJOK',
      });
      const nextHistory = gradeHistoryEntry
        ? [gradeHistoryEntry, ...(prev.changeHistory ?? [])].slice(
            0,
            MAX_CHANGE_HISTORY_ENTRIES
          )
        : prev.changeHistory ?? [];
      if (gradeHistoryEntry) saveLocalChangeHistory(nextHistory);

      const nextSnapshot: AdminDashboardPayload = {
        ...nextSnapshotBase,
        changeHistory: nextHistory,
      };
      adminDataRef.current = nextSnapshot;
      setAdminData(nextSnapshot);
      if (gradeHistoryEntry && isFirebaseAdminReady()) {
        void syncChangeHistoryEntryToCloud(gradeHistoryEntry, nextHistory).catch(
          () => undefined
        );
      }

      if (isFirebaseAdminReady()) {
        try {
          if (
            mutation.replaceAllGrades ||
            (mutation.removedGradeIds?.length ?? 0) > 0 ||
            mutation.savedGrades.length > 45
          ) {
            await syncFullDatabaseToCloud(nextSnapshot);
          } else {
            await syncGradeDeltaToCloud({
              payload: nextSnapshot,
              savedGrades: mutation.savedGrades,
              createdStudents: mutation.createdStudents,
              createdNotifications: mutation.createdNotifications,
              semestersChanged,
            });
          }
          clearPendingCloudSync();
          setAdminCloudWarning(null);
          void fetchPublicOverview(selectedClass, selectedSemester);
          return { cloudSynced: true };
        } catch (err) {
          markPendingCloudSync();
          const rawMsg = err instanceof Error ? err.message : String(err);
          console.warn('Cloud grade sync error:', rawMsg);
          const warning = formatCloudSyncWarning(rawMsg, 'grade');
          setAdminCloudWarning(warning);
          return { cloudSynced: false, warning };
        }
      }

      markPendingCloudSync();
      const offlineWarn =
        'Nilai tersimpan di server lokal, namun belum tersinkron ke Cloud Firestore karena akun Google Admin belum terhubung. Klik "Hubungkan Cloud Google" agar muncul di perangkat lain.';
      setAdminCloudWarning(offlineWarn);
      return { cloudSynced: false, warning: offlineWarn };
    },
    [fetchPublicOverview, selectedClass, selectedSemester]
  );

  const handleCommitCloudPayload = useCallback(
    async (
      nextPayload: AdminDashboardPayload,
      scope:
        | 'config'
        | 'attendance'
        | 'students'
        | 'exam'
        | 'lms'
        | 'lms_progress'
        | 'lms_progress_overwrite'
        | 'futsal'
        | 'tkj_config'
        | 'tkj_records'
        | 'schedule'
        | 'agendas'
        | 'resources'
        | 'ai_refs'
        | 'lesson_plans'
        | 'history'
        | 'restore'
        | 'full' = 'full',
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
    ): Promise<{ cloudSynced: boolean; warning?: string }> => {
      const prevPayload = adminDataRef.current;
      let payloadToCommit = nextPayload;
      let recordedEntry = null as ReturnType<typeof capturePayloadDiffEntry>;

      const mappedHistoryScope =
        scope === 'config'
          ? 'settings'
          : scope === 'tkj_config' || scope === 'tkj_records'
            ? 'tkj'
            : scope === 'ai_refs' ||
                scope === 'lesson_plans' ||
                scope === 'history' ||
                scope === 'lms_progress' ||
                scope === 'lms_progress_overwrite'
              ? null
              : scope;

      if (prevPayload && mappedHistoryScope) {
        recordedEntry = capturePayloadDiffEntry({
          before: prevPayload,
          after: nextPayload,
          scope: mappedHistoryScope,
          action: extraMeta?.historyAction,
          summary: extraMeta?.historySummary,
        });
        if (recordedEntry) {
          const nextHistory = [
            recordedEntry,
            ...(nextPayload.changeHistory ?? prevPayload.changeHistory ?? []),
          ].slice(0, MAX_CHANGE_HISTORY_ENTRIES);
          saveLocalChangeHistory(nextHistory);
          payloadToCommit = {
            ...nextPayload,
            changeHistory: nextHistory,
          };
        }
      }

      adminDataRef.current = payloadToCommit;
      setAdminData(payloadToCommit);
      if (
        (scope === 'exam' || scope === 'restore') &&
        payloadToCommit.examSettings
      ) {
        setPublicExam({
          settings: normalizeExamSettings(payloadToCommit.examSettings),
          questions: [],
          questionBankCount: payloadToCommit.examQuestions?.length ?? 0,
        });
      }
      if (scope === 'schedule' || scope === 'restore') {
        const localSched: PublicSchedulePayload = {
          entries: normalizePjokScheduleList(payloadToCommit.pjokSchedules ?? []),
          publicEnabled: payloadToCommit.settings.pjokScheduleMenuEnabled !== false,
          updatedAt: new Date().toISOString(),
        };
        setPublicSchedule(localSched);
        saveLocalPublicSchedule(localSched);
      }

      if (isFirebaseAdminReady()) {
        try {
          if (recordedEntry) {
            void syncChangeHistoryEntryToCloud(
              recordedEntry,
              payloadToCommit.changeHistory ?? []
            ).catch(() => undefined);
          }

          if (scope === 'config') {
            await syncConfigAndOverviewToCloud(payloadToCommit);
          } else if (scope === 'attendance') {
            await syncAttendanceDeltaToCloud(payloadToCommit);
          } else if (scope === 'students') {
            await syncStudentsDeltaToCloud(payloadToCommit);
          } else if (scope === 'exam') {
            await syncExamBankToCloud(payloadToCommit);
          } else if (scope === 'lms') {
            await syncLmsModulesToCloud(payloadToCommit);
          } else if (
            scope === 'lms_progress' ||
            scope === 'lms_progress_overwrite'
          ) {
            await syncStudentLmsProgressDeltaToCloud(
              payloadToCommit,
              targetStudentIds,
              scope === 'lms_progress_overwrite'
            );
          } else if (scope === 'futsal') {
            await syncFutsalRegistrationsToCloud(payloadToCommit);
          } else if (scope === 'tkj_config') {
            await upsertTkjConfigToCloud(payloadToCommit);
          } else if (scope === 'tkj_records') {
            await syncTkjRecordsDeltaToCloud(payloadToCommit, {
              affectedRecordIds: extraMeta?.affectedTkjRecordIds,
              deletedRecordIds: extraMeta?.deletedTkjRecordIds,
              affectedStudentIds: targetStudentIds,
            });
          } else if (scope === 'schedule') {
            await syncPjokScheduleToCloud(payloadToCommit);
          } else if (scope === 'agendas') {
            await syncPjokAgendasDeltaToCloud(payloadToCommit, {
              affectedAgendaIds: extraMeta?.affectedAgendaIds,
              deletedAgendaIds: extraMeta?.deletedAgendaIds,
            });
          } else if (scope === 'resources') {
            await syncTeachingResourcesToCloud(
              payloadToCommit.teachingResources ?? [],
              extraMeta?.deletedResourceIds
            );
          } else if (scope === 'ai_refs' || scope === 'lesson_plans' || scope === 'history') {
            // already handled individually by caller via cloudExtras
          } else if (scope === 'restore') {
            await syncFullDatabaseToCloud(payloadToCommit);
            await syncTeachingResourcesToCloud(
              payloadToCommit.teachingResources ?? []
            );
          } else {
            await syncFullDatabaseToCloud(payloadToCommit);
          }
          clearPendingCloudSync();
          setAdminCloudWarning(null);
          if (
            scope !== 'lms_progress' &&
            scope !== 'lms_progress_overwrite' &&
            scope !== 'futsal' &&
            scope !== 'tkj_config' &&
            scope !== 'tkj_records' &&
            scope !== 'agendas' &&
            scope !== 'resources' &&
            scope !== 'ai_refs' &&
            scope !== 'lesson_plans' &&
            scope !== 'history'
          ) {
            void fetchPublicOverview(selectedClass, selectedSemester);
            void fetchPublicExam();
            if (
              scope === 'schedule' ||
              scope === 'config' ||
              scope === 'restore' ||
              scope === 'full'
            ) {
              void fetchPublicSchedule();
            }
          }
          return { cloudSynced: true };
        } catch (err) {
          markPendingCloudSync();
          const rawMsg = err instanceof Error ? err.message : String(err);
          const warning = formatCloudSyncWarning(rawMsg, 'load');
          setAdminCloudWarning(warning);
          return { cloudSynced: false, warning };
        }
      }

      markPendingCloudSync();
      const offlineWarn =
        'Perubahan tersimpan sementara, namun belum tersinkron ke Cloud Firestore karena akun Google Admin belum terhubung.';
      setAdminCloudWarning(offlineWarn);
      return { cloudSynced: false, warning: offlineWarn };
    },
    [
      fetchPublicOverview,
      fetchPublicExam,
      fetchPublicSchedule,
      selectedClass,
      selectedSemester,
    ]
  );

  const handleLiveLmsProgressSync = useCallback(
    (
      incomingProgress: Record<string, Record<string, LmsModuleProgress>>,
      mode: 'merge' | 'authoritative' = 'merge'
    ) => {
      setAdminData((prev) => {
        if (!prev) return prev;
        const modules = normalizeLmsModuleList(
          prev.lmsModules ?? DEFAULT_LMS_MODULES
        );
        const currentAll = prev.studentLmsProgress ?? {};
        const nextAll: Record<string, Record<string, LmsModuleProgress>> = {};
        const allStudentIds = new Set([
          ...Object.keys(currentAll),
          ...Object.keys(incomingProgress),
        ]);
        allStudentIds.forEach((stuId) => {
          nextAll[stuId] =
            mode === 'authoritative'
              ? { ...(incomingProgress[stuId] ?? {}) }
              : mergeStudentLmsProgressMaps(
                  incomingProgress[stuId],
                  currentAll[stuId]
                );
        });

        const nextStudents = prev.students.map((stu) => {
          const summary = computeStudentLmsSummary(modules, nextAll[stu.id]);
          if (
            stu.lmsPoints === summary.totalPoints &&
            stu.lmsCompletedLk1 === summary.completedLk1Count &&
            stu.lmsCompletedLk2 === summary.completedLk2Count
          ) {
            return stu;
          }
          return {
            ...stu,
            lmsPoints: summary.totalPoints,
            lmsCompletedLk1: summary.completedLk1Count,
            lmsCompletedLk2: summary.completedLk2Count,
          };
        });

        const nextState: AdminDashboardPayload = {
          ...prev,
          students: nextStudents,
          studentLmsProgress: nextAll,
        };
        adminDataRef.current = nextState;
        return nextState;
      });
    },
    []
  );

  function handleAdminLoginSuccess(newToken: string) {
    sessionStorage.setItem('pjok_role', 'admin');
    sessionStorage.setItem('pjok_token', newToken);
    setCloudAdminConnected(isFirebaseAdminReady());
    setToken(newToken);
    setRole('admin');
  }

  function handleLogout() {
    const prevRole = role;
    const prevToken = token;
    const prevNis = sessionStorage.getItem('pjok_student_nis') || '';
    if (prevRole === 'student') {
      const deviceType = detectClientDeviceType();
      const logoutEventId = `logout_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (prevToken && !prevToken.startsWith('cloud-student:')) {
        void fetch('/api/student/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${prevToken}`,
          },
          body: JSON.stringify({
            token: prevToken,
            deviceType,
            eventId: logoutEventId,
          }),
          keepalive: true,
        }).catch(() => {
          // ignore network errors on logout
        });
      }
      if (prevNis) {
        void updateStudentPresenceInCloud({
          nis: prevNis,
          isOnline: false,
          deviceType,
          markLogout: true,
        });
        void recordVisitorStatsInCloud({
          sessionId: getOrCreateVisitorSessionId(),
          kind: 'student_logout',
          page: 'student_portal',
          deviceType,
          studentNis: prevNis,
          eventId: logoutEventId,
        });
      }
    }
    sessionStorage.removeItem('pjok_role');
    sessionStorage.removeItem('pjok_token');
    sessionStorage.removeItem('pjok_student_nis');
    setRole('public');
    setPublicView('dashboard');
    setToken('');
    setStudentData(null);
    setAdminData(null);
    void signOutFirebase();
    void fetchPublicOverview(selectedClass, selectedSemester);
    void fetchPublicExam();
    void fetchPublicSchedule();
  }

  async function handleConnectCloud(): Promise<void> {
    await signInAdminWithGoogle('Galih Cipta Setia, S.Pd.');
    setCloudAdminConnected(isFirebaseAdminReady());
    const activeToken = token || CLOUD_ADMIN_TOKEN;
    if (!token) {
      handleAdminLoginSuccess(activeToken);
    }
    await fetchAdminDashboard(activeToken, 'sync');
    await fetchPublicOverview(selectedClass, selectedSemester);
    await fetchPublicExam();
    await fetchPublicSchedule();
  }

  const activeSettings =
    (role === 'admin' && adminData?.settings) ||
    (role === 'student' && studentData?.settings) ||
    publicData?.settings ||
    FALLBACK_SETTINGS;

  const showFutsalMenu = activeSettings.futsalMenuEnabled !== false;
  const showScheduleMenu =
    (publicSchedule ? publicSchedule.publicEnabled : true) &&
    activeSettings.pjokScheduleMenuEnabled !== false;
  const effectivePublicSchedules =
    publicSchedule?.entries ??
    createDefaultPjokSchedules(
      activeSettings.teacherName,
      publicData?.availableClasses
    );

  useEffect(() => {
    if (role === 'public' && publicView === 'futsal' && !showFutsalMenu) {
      setPublicView('dashboard');
    }
  }, [role, publicView, showFutsalMenu]);

  function handleSelectPublicView(nextView: 'dashboard' | 'exam' | 'futsal') {
    if (examLocked && nextView !== 'exam') return;
    if (nextView === 'futsal' && !showFutsalMenu) return;
    void exitExamFullscreen();
    setPublicView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNavigateSection(sectionId: string) {
    if (examLocked) return;
    const scrollTarget = () => {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    if (role === 'public' && publicView !== 'dashboard') {
      void exitExamFullscreen();
      setPublicView('dashboard');
      window.setTimeout(scrollTarget, 60);
      return;
    }
    scrollTarget();
  }

  const activeUserName =
    role === 'admin'
      ? activeSettings.teacherName
      : role === 'student'
        ? studentData?.student.name
        : undefined;

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <WelcomeSplash
          visible={showSplash}
          logoUrl={activeSettings.logoUrl}
          schoolName={activeSettings.schoolName}
          teacherName={activeSettings.teacherName}
          onComplete={() => setShowSplash(false)}
        />

        {!examLocked && (
          <Navbar
            logoUrl={activeSettings.logoUrl}
            schoolName={activeSettings.schoolName}
            role={role}
            userName={activeUserName}
            publicView={publicView}
            showExamMenu={!publicExamLoading && publicExam.settings.isPublished}
            showFutsalMenu={showFutsalMenu}
            showScheduleMenu={showScheduleMenu}
            onSelectPublicView={handleSelectPublicView}
            onOpenLogin={() => {
              setLoginTab('student');
              setLoginOpen(true);
            }}
            onLogout={handleLogout}
            onNavigateSection={handleNavigateSection}
          />
        )}

        <div className="flex-1">
          {role === 'public' &&
            (publicView === 'exam' ? (
              <ExamPracticeView
                examData={{
                  settings: publicExam.settings,
                  questions: [],
                  questionBankCount: publicExam.questionBankCount ?? 0,
                }}
                loading={publicExamLoading}
                schoolName={activeSettings.schoolName}
                teacherName={activeSettings.teacherName}
                student={null}
                onRequireLogin={() => {
                  setPendingOpenStudentExam(true);
                  setLoginTab('student');
                  setLoginOpen(true);
                }}
                onExamLockChange={setExamLocked}
                onBackToDashboard={() => {
                  setExamLocked(false);
                  void exitExamFullscreen();
                  setPublicView('dashboard');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : publicView === 'futsal' && showFutsalMenu ? (
              <FutsalRegistrationView
                schoolName={activeSettings.schoolName}
                teacherName={activeSettings.teacherName}
                availableClasses={publicData?.availableClasses ?? []}
                onBackToDashboard={() => handleSelectPublicView('dashboard')}
              />
            ) : (
              <PublicDashboard
                data={publicData}
                loading={publicLoading}
                selectedClass={selectedClass}
                selectedSemester={selectedSemester}
                onChangeClass={setSelectedClass}
                onChangeSemester={setSelectedSemester}
                onOpenLogin={(tab = 'student') => {
                  setLoginTab(tab);
                  setLoginOpen(true);
                }}
                onOpenExam={() => {
                  setPendingOpenStudentExam(true);
                  setLoginTab('student');
                  setLoginOpen(true);
                }}
                onOpenFutsal={() => handleSelectPublicView('futsal')}
                showFutsalMenu={showFutsalMenu}
                showScheduleMenu={showScheduleMenu}
                pjokSchedules={effectivePublicSchedules}
                examSummary={{
                  title: publicExam.settings.title,
                  questionCount: publicExam.settings.questionCount,
                  durationMinutes: publicExam.settings.durationMinutes,
                  totalBank:
                    publicExam.questionBankCount ?? publicExam.questions.length,
                  isPublished:
                    !publicExamLoading && publicExam.settings.isPublished,
                  scheduleSummary: formatExamScheduleSummary(
                    publicExam.settings
                  ),
                }}
              />
            ))}

          {role === 'student' && (
            <>
              {authLoading && !studentData ? (
                <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
                  Memuat data rapor siswa...
                </div>
              ) : (
                studentData && (
                  <StudentPortal
                    token={token}
                    payload={studentData}
                    schedules={effectivePublicSchedules}
                    initialTab={pendingOpenStudentExam ? 'exam' : undefined}
                    onInitialTabConsumed={() => setPendingOpenStudentExam(false)}
                    onRefresh={() => fetchStudentPortal(token)}
                    onLockChange={setExamLocked}
                  />
                )
              )}
            </>
          )}

          {role === 'admin' && (
            <>
              {adminData ? (
                <AdminDashboard
                  token={token}
                  payload={adminData}
                  cloudConnected={cloudAdminConnected}
                  cloudWarning={adminCloudWarning}
                  onDismissCloudWarning={() => setAdminCloudWarning(null)}
                  onConnectCloud={handleConnectCloud}
                  onApplyGradeMutations={handleApplyGradeMutations}
                  onCommitCloudPayload={handleCommitCloudPayload}
                  onLmsProgressSync={handleLiveLmsProgressSync}
                  onRefresh={async (scope = 'full') => {
                    await fetchAdminDashboard(token, scope);
                    await fetchPublicOverview(
                      selectedClass,
                      selectedSemester
                    );
                  }}
                />
              ) : authLoading ? (
                <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
                  Memuat dashboard guru PJOK...
                </div>
              ) : (
                <div className="mx-auto max-w-md px-4 py-16 text-center">
                  <div className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
                    <p className="text-sm font-semibold text-slate-900">
                      Data Dashboard Belum Termuat
                    </p>
                    <p className="mt-2 text-xs text-slate-600">
                      {adminLoadError ||
                        'Terjadi kendala saat mengambil data dashboard guru.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {!cloudAdminConnected && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleConnectCloud().catch((err) => {
                              setAdminLoadError(
                                err instanceof Error
                                  ? err.message
                                  : 'Gagal menghubungkan akun Google Admin.'
                              );
                            });
                          }}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Hubungkan Google Admin
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void fetchAdminDashboard(token, false)}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Muat Ulang Data Dashboard
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {!examLocked && <Footer settings={activeSettings} />}

        {!examLocked && (
          <LoginModal
            key={loginTab}
            open={loginOpen}
            initialTab={loginTab}
            onClose={() => setLoginOpen(false)}
            onStudentSuccess={handleStudentLoginSuccess}
            onAdminSuccess={handleAdminLoginSuccess}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}

