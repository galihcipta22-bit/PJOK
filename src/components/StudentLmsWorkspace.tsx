import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  HelpCircle,
  Lock,
  LockOpen,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  exitAppFullscreen,
  useContentLockdown,
} from '../hooks/useExamLockdown.ts';
import { saveStudentLmsProgressToCloud } from '../lib/cloudStore.ts';
import type {
  ExamQuestion,
  LmsModule,
  LmsModuleProgress,
  StudentLmsSummary,
  StudentRecord,
} from '../types.ts';
import {
  scoreExamSession,
  type ExamScoreResult,
  type RandomizedExamQuestion,
} from '../utils/examBank.ts';
import {
  MIN_LMS_LK2_QUESTIONS,
  buildLmsLk2Session,
  calculateLk2PointsEarned,
  getExamQuestionsForLmsTopic,
} from '../utils/lmsDefaults.ts';
import { LockdownPrivacyCurtain } from './LockdownPrivacyCurtain.tsx';

interface StudentLmsWorkspaceProps {
  token: string;
  student: StudentRecord;
  modules: LmsModule[];
  examQuestions: ExamQuestion[];
  progressMap: Record<string, LmsModuleProgress>;
  lmsSummary: StudentLmsSummary;
  onProgressUpdated: (nextProgress: Record<string, LmsModuleProgress>) => void;
  onLockChange?: (locked: boolean) => void;
}

type LmsViewMode = 'overview' | 'lk1_reading' | 'lk2_running' | 'lk2_result';

interface LastLk2ResultState {
  module: LmsModule;
  questions: RandomizedExamQuestion[];
  answers: Record<string, number>;
  scoreResult: ExamScoreResult;
  pointsEarned: number;
  elapsedSeconds: number;
  submitReason: 'manual' | 'timeout';
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StudentLmsWorkspace({
  token,
  student,
  modules,
  examQuestions,
  progressMap,
  lmsSummary,
  onProgressUpdated,
  onLockChange,
}: StudentLmsWorkspaceProps) {
  const publishedModules = useMemo(
    () =>
      [...modules]
        .filter((m) => m.isPublished)
        .sort((a, b) => a.order - b.order),
    [modules]
  );

  const [viewMode, setViewMode] = useState<LmsViewMode>('overview');
  const [activeModule, setActiveModule] = useState<LmsModule | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    unlockModuleId?: string;
  } | null>(null);

  // LK 1 Full-Read Gate State
  const lk1ScrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [readElapsedSeconds, setReadElapsedSeconds] = useState(0);
  const [savingLk1, setSavingLk1] = useState(false);
  const [confirmExitLk1, setConfirmExitLk1] = useState(false);

  // LK 2 Quiz State
  const [lk2Questions, setLk2Questions] = useState<RandomizedExamQuestion[]>(
    []
  );
  const [lk2TopicMatchCount, setLk2TopicMatchCount] = useState(0);
  const [lk2CurrentIdx, setLk2CurrentIdx] = useState(0);
  const [lk2Answers, setLk2Answers] = useState<Record<string, number>>({});
  const [lk2SecondsLeft, setLk2SecondsLeft] = useState(15 * 60);
  const [lk2StartedAtMs, setLk2StartedAtMs] = useState(0);
  const [savingLk2, setSavingLk2] = useState(false);
  const [confirmSubmitLk2, setConfirmSubmitLk2] = useState(false);

  const attemptsStorageKey = `pjok_lms_attempts_${student.nis}`;
  const [attemptsByModule, setAttemptsByModule] = useState<
    Record<string, LastLk2ResultState>
  >(() => {
    try {
      const raw = localStorage.getItem(attemptsStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, LastLk2ResultState>) : {};
    } catch {
      return {};
    }
  });
  const [lastLk2Result, setLastLk2Result] = useState<LastLk2ResultState | null>(
    null
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(attemptsStorageKey);
      setAttemptsByModule(
        raw ? (JSON.parse(raw) as Record<string, LastLk2ResultState>) : {}
      );
    } catch {
      setAttemptsByModule({});
    }
  }, [attemptsStorageKey]);

  useEffect(() => {
    setAttemptsByModule((prev) => {
      const keysToRemove = Object.keys(prev).filter((modId) => {
        const prog = progressMap[modId];
        return prog && prog.resetAt && !prog.lk2Completed;
      });
      if (keysToRemove.length === 0) return prev;
      const next = { ...prev };
      keysToRemove.forEach((k) => {
        delete next[k];
      });
      try {
        localStorage.setItem(attemptsStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });

    if (
      viewMode === 'lk2_result' &&
      lastLk2Result &&
      progressMap[lastLk2Result.module.id]?.resetAt &&
      !progressMap[lastLk2Result.module.id]?.lk2Completed
    ) {
      setBanner({
        type: 'info',
        text: `Hasil "${lastLk2Result.module.title}" telah di-reset oleh Guru PJOK. Silakan kerjakan ulang mulai dari LK 1.`,
      });
      setLastLk2Result(null);
      setViewMode('overview');
    }
  }, [progressMap, attemptsStorageKey, viewMode, lastLk2Result]);

  const isLockdownActive =
    viewMode === 'lk1_reading' || viewMode === 'lk2_running';

  const {
    shieldActive,
    shieldReason,
    shieldCount,
    securityBanner,
    fullscreenActive,
    enterFullscreen,
    handleResumeFromShield,
    resetShieldState,
    blockClipboardEvent,
    blockContextEvent,
    blockDragEvent,
  } = useContentLockdown({
    active: isLockdownActive,
    contextLabel:
      viewMode === 'lk1_reading' ? 'materi ajar LK 1' : 'latihan soal LK 2',
    onLockStateChange: onLockChange,
  });

  // Measure LK 1 scroll bottom state
  const updateLk1ScrollMetrics = useCallback(() => {
    const el = lk1ScrollRef.current;
    if (!el) return;
    const scrollHeight = Math.max(1, el.scrollHeight);
    const clientHeight = el.clientHeight;
    const reachedBottom =
      scrollHeight <= clientHeight + 24 ||
      el.scrollTop + clientHeight >= scrollHeight - 28;
    const pct = reachedBottom
      ? 100
      : Math.min(
          99,
          Math.max(
            0,
            Math.round(((el.scrollTop + clientHeight) / scrollHeight) * 100)
          )
        );
    setScrollPercent((prev) => Math.max(prev, pct));
    if (reachedBottom) {
      setHasScrolledToBottom(true);
    }
  }, []);

  // Re-check LK 1 bottom threshold on mount/resize
  useEffect(() => {
    if (viewMode !== 'lk1_reading') return;
    const t = window.setTimeout(updateLk1ScrollMetrics, 250);
    window.addEventListener('resize', updateLk1ScrollMetrics);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', updateLk1ScrollMetrics);
    };
  }, [viewMode, activeModule?.id, updateLk1ScrollMetrics]);

  // LK 1 dwell seconds counter (pauses if privacy curtain is active!)
  useEffect(() => {
    if (viewMode !== 'lk1_reading' || shieldActive) return;
    const timer = window.setInterval(() => {
      setReadElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [viewMode, shieldActive]);

  // LK 2 countdown timer
  useEffect(() => {
    if (viewMode !== 'lk2_running') return;
    const timer = window.setInterval(() => {
      setLk2SecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [viewMode]);

  const finishLk2 = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (!activeModule || savingLk2) return;
      setConfirmSubmitLk2(false);
      setSavingLk2(true);
      resetShieldState();

      const scoreResult = scoreExamSession(lk2Questions, lk2Answers);
      const durationSecs = Math.max(1, activeModule.lk2DurationMinutes) * 60;
      const elapsedSeconds =
        lk2StartedAtMs > 0
          ? Math.min(
              durationSecs,
              Math.max(1, Math.round((Date.now() - lk2StartedAtMs) / 1000))
            )
          : Math.max(1, durationSecs - lk2SecondsLeft);

      const fallbackPoints = calculateLk2PointsEarned(
        activeModule,
        scoreResult.score
      );
      const nowIso = new Date().toISOString();
      const prevProg = progressMap[activeModule.id];
      let finalPointsEarned = Math.max(
        prevProg?.lk2PointsEarned ?? 0,
        fallbackPoints
      );

      let updatedProgressMap: Record<string, LmsModuleProgress> = {
        ...progressMap,
        [activeModule.id]: {
          moduleId: activeModule.id,
          lk1Completed: true,
          lk1CompletedAt: prevProg?.lk1CompletedAt || nowIso,
          lk1PointsEarned: prevProg?.lk1PointsEarned ?? activeModule.lk1Points,
          lk2Completed: true,
          lk2Score: Math.max(prevProg?.lk2Score ?? 0, scoreResult.score),
          lk2CorrectCount: Math.max(
            prevProg?.lk2CorrectCount ?? 0,
            scoreResult.correctCount
          ),
          lk2TotalQuestions: Math.max(
            prevProg?.lk2TotalQuestions ?? 0,
            scoreResult.totalQuestions
          ),
          lk2PointsEarned: finalPointsEarned,
          lk2CompletedAt: nowIso,
          updatedAt: nowIso,
        },
      };

      if (!token.startsWith('cloud-student:')) {
        try {
          const res = await fetch('/api/student/lms/lk2-submit', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              moduleId: activeModule.id,
              score: scoreResult.score,
              correctCount: scoreResult.correctCount,
              totalQuestions: scoreResult.totalQuestions,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              lmsProgress?: Record<string, LmsModuleProgress>;
              progressMap?: Record<string, LmsModuleProgress>;
              moduleProgress?: LmsModuleProgress;
              record?: LmsModuleProgress;
            };
            const serverMap = data.lmsProgress ?? data.progressMap;
            const serverRecord = data.moduleProgress ?? data.record;
            if (serverMap) {
              updatedProgressMap = serverMap;
            }
            if (serverRecord) {
              finalPointsEarned = serverRecord.lk2PointsEarned;
            }
          }
        } catch {
          // Retain local progress map when backend endpoint is offline (Cloud-only mode)
        }
      }

      const cloudSyncRes = await saveStudentLmsProgressToCloud({
        nis: student.nis,
        studentId: student.id,
        progressMap: updatedProgressMap,
      });
      if (cloudSyncRes.synced) {
        updatedProgressMap = cloudSyncRes.progressMap;
        const syncedMod = cloudSyncRes.progressMap[activeModule.id];
        if (syncedMod) {
          finalPointsEarned = syncedMod.lk2PointsEarned;
        }
      }

      onProgressUpdated(updatedProgressMap);
      const attemptSnapshot: LastLk2ResultState = {
        module: activeModule,
        questions: lk2Questions,
        answers: lk2Answers,
        scoreResult,
        pointsEarned: fallbackPoints,
        elapsedSeconds,
        submitReason: reason,
      };
      setAttemptsByModule((prev) => {
        const next = { ...prev, [activeModule.id]: attemptSnapshot };
        try {
          localStorage.setItem(attemptsStorageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      setLastLk2Result(attemptSnapshot);
      setSavingLk2(false);
      setViewMode('lk2_result');
      void exitAppFullscreen();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      activeModule,
      savingLk2,
      resetShieldState,
      lk2Questions,
      lk2Answers,
      lk2StartedAtMs,
      lk2SecondsLeft,
      progressMap,
      token,
      onProgressUpdated,
      attemptsStorageKey,
    ]
  );

  // Auto-submit LK 2 at 00:00
  useEffect(() => {
    if (
      viewMode === 'lk2_running' &&
      lk2SecondsLeft === 0 &&
      lk2Questions.length > 0
    ) {
      void finishLk2('timeout');
    }
  }, [viewMode, lk2SecondsLeft, lk2Questions.length, finishLk2]);

  function handleStartLk1(mod: LmsModule) {
    setBanner(null);
    setActiveModule(mod);
    setScrollPercent(0);
    setHasScrolledToBottom(false);
    setReadElapsedSeconds(0);
    setConfirmExitLk1(false);
    resetShieldState();
    setViewMode('lk1_reading');
    void enterFullscreen();
  }

  async function handleCompleteLk1() {
    if (!activeModule || savingLk1) return;
    if (!hasScrolledToBottom || readElapsedSeconds < activeModule.lk1MinReadSeconds) {
      return;
    }
    setSavingLk1(true);
    const nowIso = new Date().toISOString();
    const prev = progressMap[activeModule.id];
    const points = Math.max(prev?.lk1PointsEarned ?? 0, activeModule.lk1Points);

    let nextMap: Record<string, LmsModuleProgress> = {
      ...progressMap,
      [activeModule.id]: {
        moduleId: activeModule.id,
        lk1Completed: true,
        lk1CompletedAt: prev?.lk1CompletedAt || nowIso,
        lk1PointsEarned: points,
        lk2Completed: Boolean(prev?.lk2Completed),
        lk2Score: prev?.lk2Score ?? 0,
        lk2CorrectCount: prev?.lk2CorrectCount ?? 0,
        lk2TotalQuestions: prev?.lk2TotalQuestions ?? 0,
        lk2PointsEarned: prev?.lk2PointsEarned ?? 0,
        lk2CompletedAt: prev?.lk2CompletedAt,
        updatedAt: nowIso,
      },
    };

    if (!token.startsWith('cloud-student:')) {
      try {
        const res = await fetch('/api/student/lms/lk1-complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ moduleId: activeModule.id }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            lmsProgress?: Record<string, LmsModuleProgress>;
            progressMap?: Record<string, LmsModuleProgress>;
          };
          const serverMap = data.lmsProgress ?? data.progressMap;
          if (serverMap) {
            nextMap = serverMap;
          }
        }
      } catch {
        // Fallback to local progress state
      }
    }

    const cloudSyncRes = await saveStudentLmsProgressToCloud({
      nis: student.nis,
      studentId: student.id,
      progressMap: nextMap,
    });
    if (cloudSyncRes.synced) {
      nextMap = cloudSyncRes.progressMap;
    }

    onProgressUpdated(nextMap);
    resetShieldState();
    setSavingLk1(false);
    setViewMode('overview');
    void exitAppFullscreen();
    setBanner({
      type: 'success',
      text: `LK 1 "${activeModule.title}" selesai dibaca penuh (+${points} Poin LMS)! LK 2 sekarang sudah terbuka dan siap dikerjakan.`,
      unlockModuleId: activeModule.id,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAbortLk1BeforeFinish() {
    resetShieldState();
    setConfirmExitLk1(false);
    setViewMode('overview');
    void exitAppFullscreen();
    if (activeModule && !progressMap[activeModule.id]?.lk1Completed) {
      setBanner({
        type: 'info',
        text: `Anda keluar sebelum membaca materi "${activeModule.title}" sampai tuntas. LK 2 masih terkunci hingga LK 1 dibaca penuh.`,
      });
    }
  }

  function handleStartLk2(mod: LmsModule) {
    const prog = progressMap[mod.id];
    if (!prog?.lk1Completed) {
      setBanner({
        type: 'error',
        text: `LK 2 "${mod.title}" masih terkunci! Anda wajib membaca penuh LK 1 hingga selesai terlebih dahulu.`,
      });
      return;
    }

    setBanner(null);
    const { questions, topicMatchCount } = buildLmsLk2Session(
      examQuestions,
      mod
    );
    if (questions.length < MIN_LMS_LK2_QUESTIONS) {
      setBanner({
        type: 'error',
        text: `Bank soal untuk "${mod.topic}" belum mencapai minimal ${MIN_LMS_LK2_QUESTIONS} soal. Hubungi Guru PJOK.`,
      });
      return;
    }

    setActiveModule(mod);
    setLk2Questions(questions);
    setLk2TopicMatchCount(topicMatchCount);
    setLk2CurrentIdx(0);
    setLk2Answers({});
    setLk2SecondsLeft(Math.max(1, mod.lk2DurationMinutes) * 60);
    setLk2StartedAtMs(Date.now());
    setConfirmSubmitLk2(false);
    resetShieldState();
    setViewMode('lk2_running');
    void enterFullscreen();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const lk2AnsweredCount = useMemo(
    () =>
      lk2Questions.reduce(
        (acc, q) => (lk2Answers[q.id] !== undefined ? acc + 1 : acc),
        0
      ),
    [lk2Questions, lk2Answers]
  );
  const lk2UnansweredCount = Math.max(
    0,
    lk2Questions.length - lk2AnsweredCount
  );
  const currentLk2Question = lk2Questions[lk2CurrentIdx] ?? null;

  // ============================================================================
  // VIEW 1: LK 1 FULLSCREEN READER (ANTI-CAPTURE + ANTI-COPY + FULL-READ GATE)
  // ============================================================================
  if (viewMode === 'lk1_reading' && activeModule) {
    const minSeconds = Math.max(3, activeModule.lk1MinReadSeconds || 15);
    const remainingReadSecs = Math.max(0, minSeconds - readElapsedSeconds);
    const canFinishLk1 = hasScrolledToBottom && remainingReadSecs === 0;
    const paragraphs = activeModule.lk1Content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    return (
      <div
        className="exam-protected-surface fixed inset-0 z-50 flex flex-col bg-slate-50"
        onContextMenu={blockContextEvent}
        onCopy={blockClipboardEvent}
        onCut={blockClipboardEvent}
        onPaste={blockClipboardEvent}
        onDragStart={blockDragEvent}
      >
        {/* Print Protection Fallback */}
        <div className="exam-print-blocked-msg rounded-2xl border border-red-300 bg-red-50 p-8 text-center">
          <h2 className="font-display text-xl font-bold text-red-800">
            Materi Ajar LK 1 Dilindungi
          </h2>
          <p className="mt-2 text-sm text-red-700">
            Materi ajar PJOK tidak dapat dicetak, disalin, atau disimpan ke PDF.
          </p>
        </div>

        {/* Sticky Top Bar */}
        <header className="exam-no-print shrink-0 border-b border-slate-800 bg-slate-900 px-4 py-3 text-white sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <Lock className="h-3 w-3" />
                  <span>LK 1 TERKUNCI · FULL SCREEN</span>
                </span>
                <span className="text-[11px] font-semibold text-amber-300">
                  +{activeModule.lk1Points} Poin LMS
                </span>
              </div>
              <h1 className="mt-1 truncate font-display text-sm font-bold text-white sm:text-base">
                {activeModule.lk1Title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!fullscreenActive && (
                <button
                  type="button"
                  onClick={() => void enterFullscreen()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Full Screen</span>
                </button>
              )}

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs font-semibold text-slate-200 tabular-nums">
                <span>Scroll {scrollPercent}%</span>
                <span className="text-slate-500">·</span>
                <span
                  className={
                    remainingReadSecs === 0
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  {remainingReadSecs === 0
                    ? 'Waktu Baca Terpenuhi'
                    : `Baca ${remainingReadSecs} dtk lagi`}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setConfirmExitLk1(true)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                Keluar
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Protected Reading Area */}
        <div
          ref={lk1ScrollRef}
          onScroll={updateLk1ScrollMetrics}
          className="exam-no-print flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        >
          <div className="mx-auto max-w-3xl space-y-5">
            {securityBanner && (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                <span>{securityBanner}</span>
              </div>
            )}

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
              <p className="font-semibold">
                Petunjuk Wajib LK 1 · {student.name} ({student.className})
              </p>
              <p className="mt-0.5 text-emerald-800">
                Baca seluruh materi ajar di bawah ini sampai bagian paling akhir
                (100%) dan minimal {minSeconds} detik. Materi dilindungi dari
                tangkapan layar (screenshot) & copy-paste. Tombol lanjut ke LK 2
                otomatis aktif setelah Anda membaca tuntas.
              </p>
            </div>

            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
              <div className="border-b border-slate-100 pb-4">
                <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  Topik: {activeModule.topic}
                </span>
                <h2 className="mt-2 font-display text-xl font-bold text-slate-900 sm:text-2xl">
                  {activeModule.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {activeModule.summary}
                </p>
              </div>

              <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-800 sm:text-[15px]">
                {paragraphs.map((block, idx) => {
                  const lines = block
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const headingLine = lines[0];
                  const bodyLines = lines.slice(1);
                  const looksLikeHeading =
                    /^\d+\./.test(headingLine) && headingLine.length < 110;

                  return (
                    <section
                      key={`${activeModule.id}-p-${idx}`}
                      className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 sm:p-5"
                    >
                      {looksLikeHeading ? (
                        <>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {headingLine}
                          </h3>
                          <div className="mt-2.5 space-y-2 text-slate-700">
                            {bodyLines.map((line, lineIdx) => (
                              <p key={lineIdx}>{line}</p>
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-2 text-slate-700">
                          {lines.map((line, lineIdx) => (
                            <p key={lineIdx}>{line}</p>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              <div className="mt-8 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-4 text-center">
                <p className="text-xs font-bold text-emerald-900">
                  — Akhir Materi Ajar {activeModule.lk1Title} —
                </p>
                <p className="mt-1 text-[11px] text-emerald-700">
                  {hasScrolledToBottom
                    ? 'Anda sudah membaca hingga akhir materi.'
                    : 'Gulir terus hingga bagian akhir untuk membuka tombol penyelesaian.'}
                </p>
              </div>
            </article>
          </div>
        </div>

        {/* Sticky Bottom Completion Bar */}
        <footer className="exam-no-print shrink-0 border-t border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  hasScrolledToBottom ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {hasScrolledToBottom ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Clock className="h-4 w-4 text-amber-600" />
                )}
                <span>Scroll Materi Penuh ({scrollPercent}%)</span>
              </span>
              <span className="text-slate-300">|</span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  remainingReadSecs === 0
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {remainingReadSecs === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Clock className="h-4 w-4 text-amber-600" />
                )}
                <span>
                  {remainingReadSecs === 0
                    ? `Durasi Baca ≥ ${minSeconds}s Tercapai`
                    : `Tunggu ${remainingReadSecs} dtk baca fokus`}
                </span>
              </span>
            </div>

            <button
              type="button"
              disabled={!canFinishLk1 || savingLk1}
              onClick={() => void handleCompleteLk1()}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-colors ${
                canFinishLk1
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'cursor-not-allowed bg-slate-200 text-slate-500'
              }`}
            >
              {canFinishLk1 ? (
                <LockOpen className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              <span>
                {savingLk1
                  ? 'Menyimpan...'
                  : canFinishLk1
                    ? `Selesai Baca Penuh & Buka LK 2 (+${activeModule.lk1Points} Poin)`
                    : 'Baca Penuh Hingga Akhir untuk Buka LK 2'}
              </span>
            </button>
          </div>
        </footer>

        {/* Confirm Early Exit Modal */}
        {confirmExitLk1 && (
          <div className="exam-no-print fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Keluar dari Materi Ajar LK 1?
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Jika Anda keluar sebelum menyelesaikan pembacaan penuh, poin LK 1
                belum diberikan dan <strong>LK 2 masih tetap terkunci</strong>.
              </p>
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmExitLk1(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Lanjut Membaca
                </button>
                <button
                  type="button"
                  onClick={handleAbortLk1BeforeFinish}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Keluar Sekarang
                </button>
              </div>
            </div>
          </div>
        )}

        <LockdownPrivacyCurtain
          visible={shieldActive}
          reason={shieldReason}
          onResume={() => void handleResumeFromShield()}
        />
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: LK 2 FULLSCREEN QUIZ (RANDOMIZED QUESTIONS + ANTI-CAPTURE)
  // ============================================================================
  if (viewMode === 'lk2_running' && activeModule) {
    const isCriticalTime = lk2SecondsLeft <= 60;

    return (
      <main
        className="exam-protected-surface fixed inset-0 z-50 overflow-y-auto bg-slate-50 px-4 py-5 sm:px-6 lg:px-8"
        onContextMenu={blockContextEvent}
        onCopy={blockClipboardEvent}
        onCut={blockClipboardEvent}
        onPaste={blockClipboardEvent}
        onDragStart={blockDragEvent}
      >
        <div className="exam-print-blocked-msg rounded-2xl border border-red-300 bg-red-50 p-8 text-center">
          <h2 className="font-display text-xl font-bold text-red-800">
            Soal Latihan LK 2 Dilindungi
          </h2>
          <p className="mt-2 text-sm text-red-700">
            Soal dan jawaban LK 2 tidak dapat dicetak atau disimpan ke PDF selama
            sesi berlangsung.
          </p>
        </div>

        <div className="exam-no-print mx-auto max-w-6xl space-y-5">
          {/* Sticky LK 2 Header */}
          <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 px-5 py-3.5 text-white shadow-md">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <Lock className="h-3 w-3" />
                  <span>LK 2 TERKUNCI</span>
                </span>
                <p className="truncate text-xs font-semibold text-emerald-400">
                  {activeModule.lk2Title}
                </p>
              </div>
              <p className="mt-1 text-xs text-slate-300 tabular-nums">
                Terjawab{' '}
                <strong className="font-mono text-white">
                  {lk2AnsweredCount} / {lk2Questions.length}
                </strong>{' '}
                soal · {student.name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!fullscreenActive && (
                <button
                  type="button"
                  onClick={() => void enterFullscreen()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Full Screen</span>
                </button>
              )}

              <div
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-sm font-bold tabular-nums ${
                  isCriticalTime
                    ? 'border-red-500/60 bg-red-500/20 text-red-200 animate-pulse'
                    : 'border-slate-700 bg-slate-800 text-emerald-300'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatTimerClock(lk2SecondsLeft)}</span>
              </div>

              <button
                type="button"
                disabled={savingLk2}
                onClick={() => {
                  if (lk2UnansweredCount > 0) {
                    setConfirmSubmitLk2(true);
                  } else {
                    void finishLk2('manual');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Selesai & Lihat Pembahasan</span>
              </button>
            </div>
          </div>

          {securityBanner && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
              <span>{securityBanner}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Active Question Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-8">
              {currentLk2Question && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-3 py-1 font-mono text-xs font-bold text-white tabular-nums">
                        Soal {lk2CurrentIdx + 1} / {lk2Questions.length}
                      </span>
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                        {currentLk2Question.topic || activeModule.topic}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-400">
                      Soal & Opsi Teracak
                    </span>
                  </div>

                  <p className="mt-5 text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">
                    {currentLk2Question.question}
                  </p>

                  <div className="mt-6 space-y-3">
                    {currentLk2Question.options.map((opt, optIdx) => {
                      const selected =
                        lk2Answers[currentLk2Question.id] === optIdx;
                      return (
                        <button
                          key={`${currentLk2Question.id}-${opt.displayKey}`}
                          type="button"
                          onClick={() =>
                            setLk2Answers((prev) => ({
                              ...prev,
                              [currentLk2Question.id]: optIdx,
                            }))
                          }
                          className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50 text-slate-900 ring-1 ring-emerald-600'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                              selected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {opt.displayKey || OPTION_LABELS[optIdx]}
                          </span>
                          <span className="pt-0.5 text-sm leading-relaxed">
                            {opt.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
                    <button
                      type="button"
                      disabled={lk2CurrentIdx === 0}
                      onClick={() => setLk2CurrentIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Sebelumnya</span>
                    </button>

                    {lk2CurrentIdx < lk2Questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLk2CurrentIdx((i) =>
                            Math.min(lk2Questions.length - 1, i + 1)
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <span>Soal Berikutnya</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (lk2UnansweredCount > 0) {
                            setConfirmSubmitLk2(true);
                          } else {
                            void finishLk2('manual');
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Kumpulkan LK 2</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Question Navigator Sidebar */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Navigasi Soal LK 2 ({lk2Questions.length} Soal)
                </h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  Sumber bank soal topik {activeModule.topic} (
                  {lk2TopicMatchCount} soal cocok langsung).
                </p>

                <div className="mt-4 grid grid-cols-5 gap-2">
                  {lk2Questions.map((q, idx) => {
                    const isCurrent = idx === lk2CurrentIdx;
                    const isAnswered = lk2Answers[q.id] !== undefined;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setLk2CurrentIdx(idx)}
                        className={`h-10 rounded-lg font-mono text-xs font-bold tabular-nums transition-colors ${
                          isCurrent
                            ? 'bg-slate-900 text-white ring-2 ring-emerald-500 ring-offset-1'
                            : isAnswered
                              ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Proteksi Anti-Screenshot Aktif</span>
                </div>
                <p className="mt-2 leading-relaxed">
                  Layar LK 2 berjalan dalam mode Full Screen terkunci hingga Anda
                  mengumpulkan jawaban. Pembahasan lengkap tampil otomatis
                  setelah pengumpulan.
                </p>
              </div>
            </aside>
          </div>
        </div>

        {/* Submit Confirmation Modal */}
        {confirmSubmitLk2 && (
          <div className="exam-no-print fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Kumpulkan Jawaban LK 2?
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Masih ada{' '}
                <strong className="font-mono text-amber-700">
                  {lk2UnansweredCount} soal
                </strong>{' '}
                yang belum dijawab. Lanjutkan mengumpulkan untuk melihat nilai,
                poin LMS, dan pembahasan lengkap?
              </p>
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSubmitLk2(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Periksa Kembali
                </button>
                <button
                  type="button"
                  onClick={() => void finishLk2('manual')}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Ya, Kumpulkan
                </button>
              </div>
            </div>
          </div>
        )}

        <LockdownPrivacyCurtain
          visible={shieldActive}
          reason={shieldReason}
          onResume={() => void handleResumeFromShield()}
        />
      </main>
    );
  }

  // ============================================================================
  // VIEW 3: LK 2 RESULT + PEMBAHASAN SOAL SESUAI BANK SOAL MATERI
  // ============================================================================
  if (viewMode === 'lk2_result' && lastLk2Result) {
    const {
      module: resMod,
      questions: resQuestions,
      answers: resAnswers,
      scoreResult,
      pointsEarned,
      elapsedSeconds,
      submitReason,
    } = lastLk2Result;

    const passedTarget = scoreResult.score >= resMod.lk2MinPassScore;

    return (
      <section className="mt-6 space-y-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="bg-slate-900 px-6 py-6 text-white sm:px-8">
            <p className="text-xs font-semibold text-emerald-400">
              {submitReason === 'timeout'
                ? 'Waktu LK 2 Berakhir · Tersimpan Otomatis'
                : 'Hasil & Pembahasan LK 2'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">
              {resMod.lk2Title}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {student.name} · Kelas {student.className} · Topik {resMod.topic}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  SKOR LK 2 & POIN LMS DIPEROLEH
                </p>
                <div className="mt-2 flex flex-wrap items-baseline gap-4">
                  <div>
                    <span className="font-mono text-5xl font-bold text-slate-900 tabular-nums">
                      {scoreResult.score}
                    </span>
                    <span className="ml-1 font-mono text-base font-semibold text-slate-400">
                      / 100
                    </span>
                  </div>
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2">
                    <p className="text-[10px] font-bold uppercase text-emerald-700">
                      Poin LMS LK 2
                    </p>
                    <p className="font-mono text-xl font-bold text-emerald-800 tabular-nums">
                      +{pointsEarned} Poin
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold ${
                      passedTarget
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>
                      {passedTarget
                        ? `Tuntas Target (${scoreResult.predicate})`
                        : `Di Bawah Target ${resMod.lk2MinPassScore} (${scoreResult.predicate})`}
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-center">
                  <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {scoreResult.correctCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Benar</p>
                </div>
                <div className="rounded-xl border border-red-200 bg-white p-3.5 text-center">
                  <XCircle className="mx-auto h-4 w-4 text-red-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-red-600 tabular-nums">
                    {scoreResult.wrongCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Salah</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <HelpCircle className="mx-auto h-4 w-4 text-slate-500" />
                  <p className="mt-1 font-mono text-xl font-bold text-slate-700 tabular-nums">
                    {scoreResult.unansweredCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Kosong</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <Clock className="mx-auto h-4 w-4 text-slate-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {formatTimerClock(elapsedSeconds)}
                  </p>
                  <p className="text-[11px] text-slate-500">Durasi</p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setViewMode('overview');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Daftar Modul LMS</span>
              </button>

              <button
                type="button"
                onClick={() => handleStartLk2(resMod)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Kerjakan Ulang LK 2 (Tingkatkan Poin)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Pembahasan LK 2 dari Bank Soal Materi Terkait */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Pembahasan LK 2 · Materi {resMod.topic} ({resQuestions.length}{' '}
              Soal)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Pembahasan diambil otomatis dari Bank Soal Ujian sesuai topik{' '}
              <strong>{resMod.topic}</strong> untuk evaluasi belajar mandiri.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {resQuestions.map((q, idx) => {
              const userChoice = resAnswers[q.id];
              const rawCorrect = (
                q as RandomizedExamQuestion & { correctIndex?: number }
              ).correctDisplayIndex;
              const legacyCorrect = (
                q as RandomizedExamQuestion & { correctIndex?: number }
              ).correctIndex;
              const safeCorrectIdx =
                typeof rawCorrect === 'number'
                  ? rawCorrect
                  : typeof legacyCorrect === 'number'
                    ? legacyCorrect
                    : 0;
              const isCorrect = userChoice === safeCorrectIdx;
              const isUnanswered = userChoice === undefined;

              const normalizedOpts = (Array.isArray(q.options) ? q.options : []).map(
                (opt, optIdx) => {
                  const key =
                    (typeof opt === 'string'
                      ? OPTION_LABELS[optIdx]
                      : opt?.displayKey) ||
                    OPTION_LABELS[optIdx] ||
                    'A';
                  const text =
                    typeof opt === 'string' ? opt : String(opt?.text ?? '');
                  return { key, text };
                }
              );

              const correctOpt = normalizedOpts[safeCorrectIdx];
              const userOpt =
                typeof userChoice === 'number'
                  ? normalizedOpts[userChoice]
                  : undefined;

              return (
                <div
                  key={`${q.id}-review-${idx}`}
                  className={`rounded-xl border p-4 sm:p-5 ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/35'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                        No. {idx + 1}
                      </span>
                      <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {q.topic || resMod.topic}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        isCorrect
                          ? 'text-emerald-700'
                          : isUnanswered
                            ? 'text-amber-700'
                            : 'text-red-600'
                      }`}
                    >
                      {isCorrect
                        ? 'Jawaban Benar'
                        : isUnanswered
                          ? 'Tidak Dijawab'
                          : 'Kurang Tepat'}
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-semibold leading-relaxed text-slate-900">
                    {q.question}
                  </p>

                  {/* Semua Opsi Jawaban A-D */}
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {normalizedOpts.map((opt, optIdx) => {
                      const isTrueOpt = optIdx === safeCorrectIdx;
                      const isUserOpt = optIdx === userChoice;
                      return (
                        <div
                          key={`${q.id}-ans-${opt.key}-${optIdx}`}
                          className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                            isTrueOpt
                              ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-950'
                              : isUserOpt
                                ? 'border-red-300 bg-red-50 font-semibold text-red-900'
                                : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <span
                              className={`font-mono font-bold ${
                                isTrueOpt
                                  ? 'text-emerald-700'
                                  : isUserOpt
                                    ? 'text-red-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {opt.key}.
                            </span>
                            <span>{opt.text}</span>
                          </div>
                          {(isTrueOpt || isUserOpt) && (
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                isTrueOpt
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-red-600 text-white'
                              }`}
                            >
                              {isTrueOpt && isUserOpt
                                ? 'Pilihan Anda · Benar'
                                : isTrueOpt
                                  ? 'Jawaban Benar'
                                  : 'Pilihan Anda'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Ringkasan Kunci Jawaban & Pembahasan */}
                  <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 pb-2">
                      <p className="font-semibold text-emerald-800">
                        Jawaban Benar:{' '}
                        <span className="font-bold text-emerald-900">
                          {correctOpt
                            ? `${correctOpt.key}. ${correctOpt.text}`
                            : '-'}
                        </span>
                      </p>
                      <p
                        className={`font-semibold ${
                          isCorrect
                            ? 'text-emerald-700'
                            : isUnanswered
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        Jawaban Anda:{' '}
                        <span>
                          {userOpt
                            ? `${userOpt.key}. ${userOpt.text}`
                            : 'Tidak dijawab'}
                        </span>
                      </p>
                    </div>
                    <p className="leading-relaxed">
                      <span className="font-bold text-slate-900">
                        Pembahasan:{' '}
                      </span>
                      {q.explanation?.trim()
                        ? q.explanation
                        : `Jawaban yang benar adalah ${correctOpt ? `${correctOpt.key}. "${correctOpt.text}"` : '-'} sesuai kaidah materi ajar ${resMod.topic}.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // ============================================================================
  // VIEW 4: LMS OVERVIEW (MODULE CARDS, LOCK STATUS & POINTS)
  // ============================================================================
  return (
    <section className="mt-6 space-y-6">
      {/* LMS Points Summary Card */}
      <div className="rounded-2xl border border-slate-200 bg-slate-900 p-6 text-white">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-400">
              Learning Management System (LMS) PJOK · LK 1 & LK 2
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              Modul Materi Ajar & Latihan Soal Terbimbing
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300">
              Pelajari <strong>LK 1 (Materi Ajar Full Screen)</strong> sampai
              tuntas 100% agar <strong>LK 2 (Soal Latihan min. 10 soal)</strong>{' '}
              terbuka. Setiap LK yang diselesaikan menambah Poin LMS pada
              dashboard Anda.
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-center">
            <div>
              <p className="text-[10px] font-medium text-slate-400">Poin LMS</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-400 tabular-nums">
                {lmsSummary.totalPoints}
              </p>
              <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                / {lmsSummary.maxPoints}
              </p>
            </div>
            <div className="border-x border-slate-800 px-3">
              <p className="text-[10px] font-medium text-slate-400">
                LK 1 Tuntas
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                {lmsSummary.completedLk1Count}
              </p>
              <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                / {lmsSummary.totalModules}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-slate-400">
                LK 2 Selesai
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {lmsSummary.completedLk2Count}
              </p>
              <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                / {lmsSummary.totalModules}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border px-4 py-3.5 text-xs sm:flex-row sm:items-center ${
            banner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : banner.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{banner.text}</span>
          </div>
          {banner.unlockModuleId && (
            <button
              type="button"
              onClick={() => {
                const target = publishedModules.find(
                  (m) => m.id === banner.unlockModuleId
                );
                if (target) handleStartLk2(target);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <span>Lanjut Kerjakan LK 2</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Module Cards Grid */}
      {publishedModules.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Belum ada modul LMS yang dipublikasikan oleh Guru PJOK.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {publishedModules.map((mod) => {
            const prog = progressMap[mod.id];
            const lk1Done = Boolean(prog?.lk1Completed);
            const lk2Done = Boolean(prog?.lk2Completed);
            const lk1PtsEarned = prog?.lk1PointsEarned ?? 0;
            const lk2PtsEarned = prog?.lk2PointsEarned ?? 0;
            const modPtsEarned = lk1PtsEarned + lk2PtsEarned;
            const modPtsMax = mod.lk1Points + mod.lk2Points;
            const topicPoolInfo = getExamQuestionsForLmsTopic(
              examQuestions,
              mod.topic,
              Math.max(MIN_LMS_LK2_QUESTIONS, mod.lk2QuestionCount)
            );
            const effectiveLk2Count = Math.min(
              topicPoolInfo.effectivePool.length,
              Math.max(MIN_LMS_LK2_QUESTIONS, mod.lk2QuestionCount)
            );

            return (
              <div
                key={mod.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          Modul {mod.order}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {mod.topic}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                        {mod.title}
                      </h3>
                    </div>

                    <div className="shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-right">
                      <p className="text-[10px] font-semibold text-amber-800">
                        Poin Modul
                      </p>
                      <p className="font-mono text-sm font-bold text-amber-900 tabular-nums">
                        {modPtsEarned} / {modPtsMax}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {mod.summary}
                  </p>

                  {/* LK 1 Step Card */}
                  <div
                    className={`mt-5 rounded-xl border p-4 ${
                      lk1Done
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpen
                          className={`h-4 w-4 ${
                            lk1Done ? 'text-emerald-600' : 'text-slate-700'
                          }`}
                        />
                        <span className="text-xs font-bold text-slate-900">
                          {mod.lk1Title}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums ${
                          lk1Done ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {lk1Done
                          ? `Tuntas (+${lk1PtsEarned} Poin)`
                          : `+${mod.lk1Points} Poin`}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-600">
                      Mode Full Screen terkunci anti-screenshot · Wajib baca
                      sampai akhir (min. {mod.lk1MinReadSeconds} dtk) untuk
                      membuka LK 2.
                    </p>

                    <button
                      type="button"
                      onClick={() => handleStartLk1(mod)}
                      className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        lk1Done
                          ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>
                        {lk1Done
                          ? 'Baca Ulang Materi LK 1 (Full Screen)'
                          : 'Buka & Baca LK 1 (Full Screen)'}
                      </span>
                    </button>
                  </div>

                  {/* LK 2 Step Card */}
                  <div
                    className={`mt-3 rounded-xl border p-4 ${
                      !lk1Done
                        ? 'border-slate-200 bg-slate-100/80 opacity-85'
                        : lk2Done
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-emerald-300 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {lk1Done ? (
                          <ClipboardList className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Lock className="h-4 w-4 text-slate-500" />
                        )}
                        <span className="text-xs font-bold text-slate-900">
                          {mod.lk2Title}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums ${
                          lk2Done ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {lk2Done
                          ? `Skor ${prog?.lk2Score ?? 0} (+${lk2PtsEarned} Poin)`
                          : `+${mod.lk2Points} Poin`}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {effectiveLk2Count} Soal Acak ({mod.lk2DurationMinutes}{' '}
                      menit) + Pembahasan Otomatis dari Bank Soal {mod.topic}.
                    </p>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      {lk1Done && attemptsByModule[mod.id] && (
                        <button
                          type="button"
                          onClick={() => {
                            setLastLk2Result(attemptsByModule[mod.id]);
                            setViewMode('lk2_result');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                        >
                          <Award className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Lihat Pembahasan & Kunci</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!lk1Done}
                        onClick={() => handleStartLk2(mod)}
                        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                          !lk1Done
                            ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                            : lk2Done
                              ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {lk1Done ? (
                          <Trophy className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {!lk1Done
                            ? 'Terkunci · Selesaikan LK 1 Dahulu'
                            : lk2Done
                              ? 'Kerjakan Ulang LK 2'
                              : 'Kerjakan Soal LK 2 Sekarang'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
