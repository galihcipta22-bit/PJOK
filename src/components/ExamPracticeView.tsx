import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  LogIn,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  exitAppFullscreen,
  requestAppFullscreen,
  useContentLockdown,
} from '../hooks/useExamLockdown.ts';
import {
  getExamAttemptReportId,
  subscribeStudentExamAttemptFromCloudByNis,
  upsertStudentExamAttemptToCloud,
} from '../lib/cloudStore.ts';
import type {
  ExamAttemptRecord,
  ExamQuestionStat,
  PublicExamPayload,
  StudentRecord,
} from '../types.ts';
import {
  buildRandomizedExamSession,
  evaluateExamAvailability,
  scoreExamSession,
  type ExamScoreResult,
  type RandomizedExamQuestion,
} from '../utils/examBank.ts';
import { LockdownPrivacyCurtain } from './LockdownPrivacyCurtain.tsx';

export const requestExamFullscreen = requestAppFullscreen;
export const exitExamFullscreen = exitAppFullscreen;

interface ExamPracticeViewProps {
  examData: PublicExamPayload;
  loading: boolean;
  schoolName: string;
  teacherName: string;
  activeSemester?: string;
  /** Authenticated student account; when omitted, a login gate is shown and no questions are rendered */
  student?: StudentRecord | null;
  studentToken?: string;
  initialAttempt?: ExamAttemptRecord | null;
  onRequireLogin?: () => void;
  onBackToDashboard: () => void;
  onExamLockChange?: (locked: boolean) => void;
  onExamScoreSynced?: () => void;
  backLabel?: string;
}

type ExamStage = 'intro' | 'running' | 'finished';

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatCountdownLong(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}h ${hrs}j ${mins}m ${secs}d`;
  if (hrs > 0) return `${hrs}j ${mins}m ${secs}d`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function scoreToPredicate(score: number): string {
  if (score >= 90) return 'Sangat Baik';
  if (score >= 78) return 'Baik (Memenuhi KKM)';
  if (score >= 65) return 'Cukup';
  return 'Perlu Bimbingan';
}

export function ExamPracticeView({
  examData,
  loading,
  schoolName,
  teacherName,
  activeSemester = '',
  student = null,
  studentToken = '',
  initialAttempt = null,
  onRequireLogin,
  onBackToDashboard,
  onExamLockChange,
  onExamScoreSynced,
  backLabel = 'Kembali ke Dashboard',
}: ExamPracticeViewProps) {
  const { settings, questions } = examData;
  const effectiveQuestionCount = Math.min(
    Math.max(1, settings.questionCount),
    Math.max(1, questions.length)
  );
  const durationMinutes = Math.max(1, settings.durationMinutes);

  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [stage, setStage] = useState<ExamStage>('intro');
  const [cloudAttempt, setCloudAttempt] = useState<ExamAttemptRecord | null>(
    initialAttempt
  );

  const [sessionQuestions, setSessionQuestions] = useState<
    RandomizedExamQuestion[]
  >([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
  const [startedAtIso, setStartedAtIso] = useState<string>('');
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [scoreResult, setScoreResult] = useState<ExamScoreResult | null>(null);
  const [submitReason, setSubmitReason] = useState<'manual' | 'timeout'>(
    'manual'
  );
  const [submitting, setSubmitting] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    synced: boolean;
    text: string;
  } | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const lastHeartbeatRef = useRef<number>(0);
  const submittingRef = useRef<boolean>(false);

  // Tick every second for accurate schedule countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe live to student's own exam attempt in Cloud Firestore (detects Admin restart/delete in real time!)
  useEffect(() => {
    if (!student?.nis) return;
    let mounted = true;
    const unsub = subscribeStudentExamAttemptFromCloudByNis(
      student.nis,
      (att) => {
        if (!mounted) return;
        setCloudAttempt(att);
      }
    );
    return () => {
      mounted = false;
      unsub();
    };
  }, [student?.nis]);

  const availability = useMemo(
    () =>
      evaluateExamAvailability(
        settings,
        student?.className,
        new Date(nowTick)
      ),
    [settings, student?.className, nowTick]
  );

  const isLockedSubmitted = useMemo(() => {
    if (!student) return false;
    if (settings.allowRetake) return false;
    if (stage === 'running') return false;
    return cloudAttempt?.status === 'submitted';
  }, [student, settings.allowRetake, stage, cloudAttempt]);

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
    active: stage === 'running',
    contextLabel: 'ujian',
    onLockStateChange: onExamLockChange,
  });

  const pushInProgressHeartbeat = useCallback(
    async (opts: {
      answeredCount: number;
      totalQuestions: number;
      elapsed: number;
      shields: number;
      startIso: string;
      force?: boolean;
    }) => {
      if (!student) return;
      const now = Date.now();
      if (!opts.force && now - lastHeartbeatRef.current < 4000) return;
      lastHeartbeatRef.current = now;

      const reportId = await getExamAttemptReportId(student.nis).catch(
        () => ''
      );
      const record: ExamAttemptRecord = {
        reportId: reportId || student.id,
        studentId: student.id,
        className: student.className,
        status: 'in_progress',
        startedAt: opts.startIso || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        answeredCount: opts.answeredCount,
        totalQuestions: opts.totalQuestions,
        correctCount: 0,
        wrongCount: 0,
        unansweredCount: Math.max(0, opts.totalQuestions - opts.answeredCount),
        score: 0,
        elapsedSeconds: opts.elapsed,
        shieldCount: opts.shields,
        examTitle: settings.title,
        examVersion: settings.examVersion ?? 1,
      };

      void upsertStudentExamAttemptToCloud(student.nis, record);

      if (studentToken && !studentToken.startsWith('cloud-student:')) {
        void fetch('/api/student/exam/progress', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify({
            answeredCount: opts.answeredCount,
            totalQuestions: opts.totalQuestions,
            elapsedSeconds: opts.elapsed,
            shieldCount: opts.shields,
            startedAt: opts.startIso,
          }),
        }).catch(() => {});
      }
    },
    [student, studentToken, settings.title, settings.examVersion]
  );

  const finishExam = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setConfirmSubmitOpen(false);
      setSubmitting(true);
      resetShieldState();

      const localRes = scoreExamSession(sessionQuestions, answers);
      const elapsed =
        startedAtMs > 0
          ? Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
          : Math.max(1, durationMinutes * 60 - secondsLeft);
      const safeElapsed = Math.min(durationMinutes * 60, elapsed);

      // Build originalIndex answer map & per-question stats for server-authoritative grading & item analysis
      const answersByOriginalIndex: Record<string, number> = {};
      const localQuestionStats: ExamQuestionStat[] = sessionQuestions.map(
        (q) => {
          const dispIdx = answers[q.id];
          if (typeof dispIdx === 'number' && dispIdx >= 0 && dispIdx <= 3) {
            const origIdx = q.options[dispIdx]?.originalIndex ?? dispIdx;
            answersByOriginalIndex[q.id] = origIdx;
            return {
              questionId: q.id,
              correct: dispIdx === q.correctDisplayIndex,
              selectedOriginalIndex: origIdx,
            };
          }
          return {
            questionId: q.id,
            correct: false,
            selectedOriginalIndex: null,
          };
        }
      );

      const nowIso = new Date().toISOString();
      const targetSem = settings.targetSemester || activeSemester || '';
      const targetMat = settings.targetMaterialCode || 'ALL';

      let finalScoreResult = localRes;
      let finalAttempt: ExamAttemptRecord | null = null;
      let synced = false;
      let syncText = '';

      if (student) {
        const reportId = await getExamAttemptReportId(student.nis).catch(
          () => student.id
        );

        // Try authoritative backend submission first (grades server-side + writes directly to Nilai Pengetahuan!)
        if (studentToken && !studentToken.startsWith('cloud-student:')) {
          try {
            const res = await fetch('/api/student/exam/submit', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${studentToken}`,
              },
              body: JSON.stringify({
                questionIds: sessionQuestions.map((q) => q.id),
                answersByOriginalIndex,
                elapsedSeconds: safeElapsed,
                shieldCount,
                submitReason: reason,
                startedAt: startedAtIso || nowIso,
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as {
                ok?: boolean;
                attempt?: ExamAttemptRecord;
                syncedToPengetahuan?: boolean;
                syncedSemester?: string;
                syncedMaterialCode?: string;
              };
              if (data.ok && data.attempt) {
                finalAttempt = data.attempt;
                synced = Boolean(data.syncedToPengetahuan);
                finalScoreResult = {
                  totalQuestions: data.attempt.totalQuestions,
                  answeredCount: data.attempt.answeredCount,
                  correctCount: data.attempt.correctCount,
                  wrongCount: data.attempt.wrongCount,
                  unansweredCount: data.attempt.unansweredCount,
                  score: data.attempt.score,
                  predicate: scoreToPredicate(data.attempt.score),
                };
                if (synced) {
                  syncText = `Nilai ${data.attempt.score} telah otomatis masuk ke Nilai Pengetahuan (${data.syncedSemester || targetSem}).`;
                  onExamScoreSynced?.();
                } else if (settings.syncToPengetahuan !== false) {
                  syncText =
                    'Hasil ujian tersimpan. Sinkronisasi ke Nilai Pengetahuan menunggu konfirmasi Guru PJOK.';
                }
              }
            }
          } catch {
            // fallback to cloud shard save below
          }
        }

        if (!finalAttempt) {
          finalAttempt = {
            reportId,
            studentId: student.id,
            className: student.className,
            status: 'submitted',
            startedAt: startedAtIso || nowIso,
            updatedAt: nowIso,
            submittedAt: nowIso,
            submitReason: reason,
            answeredCount: localRes.answeredCount,
            totalQuestions: localRes.totalQuestions,
            correctCount: localRes.correctCount,
            wrongCount: localRes.wrongCount,
            unansweredCount: localRes.unansweredCount,
            score: localRes.score,
            elapsedSeconds: safeElapsed,
            shieldCount,
            examTitle: settings.title,
            examVersion: settings.examVersion ?? 1,
            syncedToPengetahuan: false,
            ...(targetSem ? { syncedSemester: targetSem } : {}),
            ...(targetMat ? { syncedMaterialCode: targetMat } : {}),
            questionStats: localQuestionStats,
          };
          syncText =
            settings.syncToPengetahuan !== false
              ? 'Hasil ujian tersimpan secara real-time. Guru PJOK dapat langsung menyinkronkan ke Nilai Pengetahuan.'
              : 'Hasil ujian tersimpan secara real-time.';
        }

        // Push to Firestore shard for real-time admin analytics across all devices
        const cloudRes = await upsertStudentExamAttemptToCloud(
          student.nis,
          finalAttempt
        );
        setCloudAttempt(cloudRes.attempt);
        setSyncNotice({
          synced,
          text:
            syncText ||
            (cloudRes.synced
              ? 'Hasil ujian terekam real-time ke sistem.'
              : 'Hasil ujian tersimpan lokal di sesi ini.'),
        });
      }

      setElapsedSeconds(safeElapsed);
      setSubmitReason(reason);
      setScoreResult(finalScoreResult);
      setStage('finished');
      setSubmitting(false);
      submittingRef.current = false;
      void exitExamFullscreen();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      sessionQuestions,
      answers,
      startedAtMs,
      startedAtIso,
      durationMinutes,
      secondsLeft,
      shieldCount,
      student,
      studentToken,
      settings.title,
      settings.examVersion,
      settings.syncToPengetahuan,
      settings.targetSemester,
      settings.targetMaterialCode,
      activeSemester,
      resetShieldState,
      onExamScoreSynced,
    ]
  );

  function startNewExamAttempt() {
    if (!student || availability.status !== 'open' || questions.length === 0) {
      return;
    }
    if (cloudAttempt?.status === 'submitted' && !settings.allowRetake) {
      return;
    }
    void enterFullscreen();
    const picked = buildRandomizedExamSession(
      questions,
      effectiveQuestionCount
    );
    const nowIso = new Date().toISOString();
    submittingRef.current = false;
    setSessionQuestions(picked);
    setCurrentIndex(0);
    setAnswers({});
    setSecondsLeft(durationMinutes * 60);
    setStartedAtIso(nowIso);
    setStartedAtMs(Date.now());
    setElapsedSeconds(0);
    setScoreResult(null);
    setSyncNotice(null);
    setConfirmSubmitOpen(false);
    resetShieldState();
    setStage('running');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void pushInProgressHeartbeat({
      answeredCount: 0,
      totalQuestions: picked.length,
      elapsed: 0,
      shields: 0,
      startIso: nowIso,
      force: true,
    });
  }

  // Countdown timer while running
  useEffect(() => {
    if (stage !== 'running') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  // Periodic live progress heartbeat while running (every 12s)
  const answeredCount = useMemo(
    () =>
      sessionQuestions.reduce(
        (acc, q) => (answers[q.id] !== undefined ? acc + 1 : acc),
        0
      ),
    [sessionQuestions, answers]
  );

  useEffect(() => {
    if (stage !== 'running' || !student) return;
    const timer = window.setInterval(() => {
      const elapsed =
        startedAtMs > 0
          ? Math.max(0, Math.round((Date.now() - startedAtMs) / 1000))
          : 0;
      void pushInProgressHeartbeat({
        answeredCount,
        totalQuestions: sessionQuestions.length,
        elapsed,
        shields: shieldCount,
        startIso: startedAtIso,
      });
    }, 12000);
    return () => window.clearInterval(timer);
  }, [
    stage,
    student,
    answeredCount,
    sessionQuestions.length,
    startedAtMs,
    startedAtIso,
    shieldCount,
    pushInProgressHeartbeat,
  ]);

  // Auto-submit on 00:00
  useEffect(() => {
    if (
      stage === 'running' &&
      secondsLeft === 0 &&
      sessionQuestions.length > 0
    ) {
      void finishExam('timeout');
    }
  }, [stage, secondsLeft, sessionQuestions.length, finishExam]);

  const unansweredCount = Math.max(0, sessionQuestions.length - answeredCount);
  const currentQuestion = sessionQuestions[currentIndex] ?? null;

  // PUBLIC GATE: No unauthenticated access to exam questions!
  if (!student) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6">
          <button
            type="button"
            onClick={() => {
              void exitExamFullscreen();
              onBackToDashboard();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </button>
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-900 px-6 py-7 text-white sm:px-8">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300">
              <Lock className="h-3.5 w-3.5" />
              <span>Akses Khusus Akun Siswa</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">
              {settings.title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Untuk menjaga keabsahan penilaian & sinkronisasi ke Nilai
              Pengetahuan, soal ujian tidak dibuka untuk umum. Silakan masuk
              terlebih dahulu menggunakan akun NISN siswa.
            </p>
          </div>
          <div className="space-y-4 p-6 sm:p-8">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CalendarClock className="h-4 w-4 text-emerald-600" />
                <span>Jadwal & Target Peserta</span>
              </div>
              <p>{availability.scheduleSummary}</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onBackToDashboard}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={onRequireLogin}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk Akun Siswa (NISN)</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (loading && questions.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </main>
    );
  }

  // ALREADY SUBMITTED LOCK CARD (unless admin clicked Restart or allowRetake = true)
  if (isLockedSubmitted && cloudAttempt) {
    const scoreBadgeTone =
      cloudAttempt.score >= 85
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : cloudAttempt.score >= 75
          ? 'border-sky-200 bg-sky-50 text-sky-800'
          : 'border-amber-200 bg-amber-50 text-amber-800';

    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-5">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </button>
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-900 px-6 py-7 text-white sm:px-8">
            <p className="text-xs font-semibold text-emerald-400">
              Ujian Telah Selesai &amp; Tercatat
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
              {settings.title}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Peserta: <strong className="text-white">{student.name}</strong> ·
              Kelas {student.className} (NISN: {student.nis})
            </p>
          </div>
          <div className="space-y-5 p-6 sm:p-8">
            <div className="flex flex-col items-center justify-between gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:flex-row">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  NILAI UJIAN ANDA
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-bold text-slate-900 tabular-nums">
                    {cloudAttempt.score}
                  </span>
                  <span className="font-mono text-lg font-semibold text-slate-400">
                    / 100
                  </span>
                </div>
                <span
                  className={`mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold ${scoreBadgeTone}`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>{scoreToPredicate(cloudAttempt.score)}</span>
                </span>
              </div>
              <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-center">
                  <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-700">
                    {cloudAttempt.correctCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Benar</p>
                </div>
                <div className="rounded-xl border border-red-200 bg-white p-3.5 text-center">
                  <XCircle className="mx-auto h-4 w-4 text-red-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-red-600">
                    {cloudAttempt.wrongCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Salah</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <HelpCircle className="mx-auto h-4 w-4 text-slate-500" />
                  <p className="mt-1 font-mono text-xl font-bold text-slate-700">
                    {cloudAttempt.unansweredCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Kosong</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <Clock className="mx-auto h-4 w-4 text-slate-600" />
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                    {formatTimerClock(cloudAttempt.elapsedSeconds)}
                  </p>
                  <p className="text-[11px] text-slate-500">Durasi</p>
                </div>
              </div>
            </div>

            <div
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                cloudAttempt.syncedToPengetahuan
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-blue-200 bg-blue-50 text-blue-900'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {cloudAttempt.syncedToPengetahuan
                  ? `Nilai ujian (${cloudAttempt.score}) sudah otomatis masuk ke Nilai Pengetahuan${cloudAttempt.syncedSemester ? ` (${cloudAttempt.syncedSemester})` : ''}.`
                  : 'Hasil ujian sudah tercatat real-time ke panel Guru PJOK untuk direkap ke Nilai Pengetahuan.'}
              </span>
            </div>

            <p className="text-xs text-slate-500">
              Ujian hanya dapat dikerjakan satu kali per sesi. Hubungi Guru PJOK
              ({teacherName}) apabila diperlukan <strong>restart ujian</strong>.
            </p>
          </div>
        </section>
      </main>
    );
  }

  // STAGE 1: INTRO (LOGGED IN STUDENT)
  if (stage === 'intro') {
    const canStart =
      availability.status === 'open' && questions.length > 0;

    return (
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              void exitExamFullscreen();
              onBackToDashboard();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </button>

          {!fullscreenActive && canStart && (
            <button
              type="button"
              onClick={() => void enterFullscreen()}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Aktifkan Full Screen</span>
            </button>
          )}
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-900 px-6 py-7 text-white sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-emerald-400">
                  Ujian Resmi PJOK · {schoolName} · Akun Siswa Terverifikasi
                </p>
                <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  {settings.title}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                  {settings.description}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                  availability.status === 'open'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : availability.status === 'upcoming'
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                }`}
              >
                {availability.badgeLabel}
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {/* Authenticated student identity summary */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-emerald-700" />
                <span>
                  Masuk sebagai <strong>{student.name}</strong> · Kelas{' '}
                  <strong>{student.className}</strong> (NISN:{' '}
                  <span className="font-mono">{student.nis}</span>)
                </span>
              </div>
              {settings.syncToPengetahuan !== false && (
                <span className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                  Nilai Otomatis Masuk ke Nilai Pengetahuan
                </span>
              )}
            </div>

            {/* Key Exam Metrics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Jumlah Soal Ujian</span>
                  <HelpCircle className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {effectiveQuestionCount} Soal
                </p>
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Diacak dari {questions.length} soal di bank soal guru
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Batas Waktu</span>
                  <Clock className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {durationMinutes} Menit
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Otomatis terkumpul saat waktu habis
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Jadwal &amp; Kelas Target</span>
                  <CalendarClock className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-xs font-bold leading-relaxed text-slate-900">
                  {availability.scheduleSummary}
                </p>
              </div>
            </div>

            {/* Security & Rules Box */}
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-1">
                  <p className="font-bold">Ketentuan Pengerjaan Ujian PJOK</p>
                  <ul className="list-disc space-y-1 pl-4 text-amber-900">
                    <li>
                      Progres pengerjaan dipantau secara{' '}
                      <strong>real-time</strong> oleh Guru PJOK.
                    </li>
                    <li>
                      Setiap siswa mendapatkan urutan soal acak dan posisi
                      pilihan jawaban (A/B/C/D) yang diacak berbeda.
                    </li>
                    <li>
                      Selama ujian berlangsung, layar otomatis masuk mode{' '}
                      <strong>Full Screen terkunci</strong> (anti pindah tab,
                      anti copy-paste, anti tangkapan layar).
                    </li>
                    <li>
                      {settings.syncToPengetahuan !== false
                        ? 'Setelah selesai, skor akhir otomatis masuk ke Nilai Pengetahuan di rapor Anda.'
                        : 'Skor akhir ditampilkan dan direkam segera setelah seluruh jawaban dikumpulkan.'}
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Availability Feedback / CTA */}
            {availability.status !== 'open' ? (
              <div
                className={`mt-6 rounded-xl border p-4 text-xs ${
                  availability.status === 'upcoming'
                    ? 'border-sky-200 bg-sky-50 text-sky-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="font-bold">{availability.badgeLabel}</p>
                    <p>{availability.message}</p>
                  </div>
                  {availability.status === 'upcoming' &&
                    typeof availability.msUntilStart === 'number' && (
                      <div className="rounded-lg bg-white px-3 py-2 font-mono text-sm font-bold text-sky-800 border border-sky-200 tabular-nums">
                        Dibuka dalam{' '}
                        {formatCountdownLong(availability.msUntilStart)}
                      </div>
                    )}
                </div>
              </div>
            ) : questions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
                Belum ada soal yang tersedia di bank soal ujian.
              </div>
            ) : (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
                <p className="text-xs text-slate-500">
                  Guru Pengampu:{' '}
                  <strong className="text-slate-800">{teacherName}</strong>
                  {availability.msUntilEnd !== undefined && (
                    <>
                      {' '}
                      · Sisa waktu akses:{' '}
                      <strong className="font-mono text-emerald-700 tabular-nums">
                        {formatCountdownLong(availability.msUntilEnd)}
                      </strong>
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={startNewExamAttempt}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Mulai Kerjakan Ujian</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    );
  }

  // STAGE 3: FINISHED (SCORE ONLY REVEALED HERE)
  if (stage === 'finished' && scoreResult) {
    const scoreBadgeTone =
      scoreResult.score >= 85
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : scoreResult.score >= 75
          ? 'border-sky-200 bg-sky-50 text-sky-800'
          : 'border-amber-200 bg-amber-50 text-amber-800';

    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-900 px-6 py-7 text-white sm:px-8">
            <p className="text-xs font-semibold text-emerald-400">
              {submitReason === 'timeout'
                ? 'Waktu Ujian Berakhir · Tersimpan Otomatis'
                : 'Ujian Selesai & Terekam Real-Time'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Hasil Akhir Ujian PJOK
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Peserta: <strong className="text-white">{student.name}</strong> ·
              Kelas {student.className} (NISN: {student.nis})
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-col items-center justify-between gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:flex-row">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  PEROLEHAN SKOR AKHIR
                </p>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {scoreResult.score}
                  </span>
                  <span className="font-mono text-lg font-semibold text-slate-400">
                    / 100
                  </span>
                </div>
                <div className="mt-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold ${scoreBadgeTone}`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>{scoreResult.predicate}</span>
                  </span>
                </div>
              </div>

              <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-center">
                  <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                  <p className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {scoreResult.correctCount}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">Benar</p>
                </div>

                <div className="rounded-xl border border-red-200 bg-white p-3.5 text-center">
                  <XCircle className="mx-auto h-4 w-4 text-red-600" />
                  <p className="mt-1.5 font-mono text-xl font-bold text-red-600 tabular-nums">
                    {scoreResult.wrongCount}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">Salah</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <HelpCircle className="mx-auto h-4 w-4 text-slate-500" />
                  <p className="mt-1.5 font-mono text-xl font-bold text-slate-700 tabular-nums">
                    {scoreResult.unansweredCount}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    Kosong
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                  <Clock className="mx-auto h-4 w-4 text-slate-600" />
                  <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {formatTimerClock(elapsedSeconds)}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    Durasi
                  </p>
                </div>
              </div>
            </div>

            {syncNotice && (
              <div
                className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                  syncNotice.synced
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-blue-200 bg-blue-50 text-blue-900'
                }`}
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{syncNotice.text}</span>
              </div>
            )}

            {shieldCount > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                Catatan sistem keamanan: terdeteksi{' '}
                <strong className="font-mono">{shieldCount}×</strong> penguncian
                layar / pergantian tab selama pengerjaan.
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-6">
              <button
                type="button"
                onClick={onBackToDashboard}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{backLabel}</span>
              </button>

              {settings.allowRetake && availability.status === 'open' && (
                <button
                  type="button"
                  onClick={startNewExamAttempt}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Kerjakan Ulang</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    );
  }

  // STAGE 2: RUNNING (FULLSCREEN LOCKED + ANTI-CAPTURE & ANTI-COPY-PASTE)
  const isCriticalTime = secondsLeft <= 60;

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
          Konten Soal Ujian Dilindungi
        </h2>
        <p className="mt-2 text-sm text-red-700">
          Soal dan pilihan jawaban tidak dapat dicetak atau disimpan ke PDF
          selama sesi ujian berlangsung.
        </p>
      </div>

      <div className="exam-no-print mx-auto max-w-6xl space-y-5">
        <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 px-5 py-3.5 text-white shadow-md">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <Lock className="h-3 w-3" />
                <span>MODE UJIAN TERKUNCI</span>
              </span>
              <p className="truncate text-xs font-semibold text-emerald-400">
                {settings.title}
              </p>
            </div>
            <p className="mt-1 text-xs text-slate-300 tabular-nums">
              Terjawab{' '}
              <strong className="font-mono text-white">
                {answeredCount} / {sessionQuestions.length}
              </strong>{' '}
              soal · {student.name} ({student.className})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!fullscreenActive && (
              <button
                type="button"
                onClick={() => void enterFullscreen()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-500/30 whitespace-nowrap"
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
              aria-label="Sisa waktu ujian"
            >
              <Clock className="h-4 w-4" />
              <span>{formatTimerClock(secondsLeft)}</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (unansweredCount > 0) {
                  setConfirmSubmitOpen(true);
                } else {
                  void finishExam('manual');
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? 'Mengumpulkan...' : 'Selesai & Kumpulkan'}</span>
            </button>
          </div>
        </div>

        {securityBanner && (
          <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
            <span>{securityBanner}</span>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-6 lg:grid-cols-12 transition-all duration-150 ${
            shieldActive
              ? 'blur-xl select-none pointer-events-none opacity-25'
              : ''
          }`}
        >
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
            {currentQuestion && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums">
                      Soal {currentIndex + 1} / {sessionQuestions.length}
                    </span>
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                      {currentQuestion.topic}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Terproteksi Anti-Copy &amp; Capture</span>
                  </span>
                </div>

                <h2 className="mt-5 font-display text-lg font-bold leading-relaxed text-slate-900 sm:text-xl">
                  {currentQuestion.question}
                </h2>

                <div className="mt-6 space-y-3">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const selected = answers[currentQuestion.id] === optIdx;
                    return (
                      <button
                        key={`${currentQuestion.id}-opt-${optIdx}`}
                        type="button"
                        onClick={() => {
                          setAnswers((prev) => {
                            const next = {
                              ...prev,
                              [currentQuestion.id]: optIdx,
                            };
                            const nextAnswered = sessionQuestions.reduce(
                              (acc, q) =>
                                next[q.id] !== undefined ? acc + 1 : acc,
                              0
                            );
                            const elapsed =
                              startedAtMs > 0
                                ? Math.max(
                                    0,
                                    Math.round((Date.now() - startedAtMs) / 1000)
                                  )
                                : 0;
                            void pushInProgressHeartbeat({
                              answeredCount: nextAnswered,
                              totalQuestions: sessionQuestions.length,
                              elapsed,
                              shields: shieldCount,
                              startIso: startedAtIso,
                            });
                            return next;
                          });
                        }}
                        className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? 'border-emerald-600 bg-emerald-50/75 ring-1 ring-emerald-600'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            selected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {OPTION_LABELS[optIdx]}
                        </span>
                        <span className="pt-0.5 text-sm font-medium leading-relaxed text-slate-800">
                          {opt.text}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() =>
                      setCurrentIndex((idx) => Math.max(0, idx - 1))
                    }
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Sebelumnya</span>
                  </button>

                  {currentIndex < sessionQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((idx) =>
                          Math.min(sessionQuestions.length - 1, idx + 1)
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                    >
                      <span>Berikutnya</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (unansweredCount > 0) {
                          setConfirmSubmitOpen(true);
                        } else {
                          void finishExam('manual');
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Kumpulkan Jawaban</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 lg:self-start">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Navigasi Nomor Soal
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Hijau menandakan soal sudah dijawab. Progres tersinkron otomatis.
            </p>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {sessionQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = answers[q.id] !== undefined;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-lg border font-mono text-xs font-bold tabular-nums transition-colors ${
                      isCurrent
                        ? 'border-slate-900 bg-slate-900 text-white ring-2 ring-slate-900/20'
                        : isAnswered
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-[11px] text-slate-600">
              <div className="flex items-center justify-between">
                <span>Sudah dijawab</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {answeredCount} soal
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Belum dijawab</span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {unansweredCount} soal
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <LockdownPrivacyCurtain
        visible={shieldActive}
        title="Layar Soal Dikunci"
        reason={shieldReason}
        buttonLabel="Masuk Full Screen & Lanjutkan Ujian"
        onResume={() => void handleResumeFromShield()}
      />

      {confirmSubmitOpen && (
        <div
          className="exam-no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Kumpulkan Jawaban Sekarang?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Masih terdapat{' '}
              <strong className="font-mono text-red-600">
                {unansweredCount} soal
              </strong>{' '}
              yang belum Anda jawab. Setelah dikumpulkan, hasil skor akhir akan
              langsung ditampilkan dan direkap.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void finishExam('manual')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                Ya, Selesai &amp; Lihat Skor
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
