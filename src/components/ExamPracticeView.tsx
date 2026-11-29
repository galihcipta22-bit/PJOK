import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  EyeOff,
  HelpCircle,
  Lock,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type MouseEvent,
} from 'react';
import type { PublicExamPayload } from '../types.ts';
import {
  buildRandomizedExamSession,
  scoreExamSession,
  type ExamScoreResult,
  type RandomizedExamQuestion,
} from '../utils/examBank.ts';

export async function requestExamFullscreen(): Promise<boolean> {
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Fullscreen API can be rejected by browser permissions or embedded iframes
  }
  return Boolean(document.fullscreenElement);
}

export async function exitExamFullscreen(): Promise<void> {
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement && doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

interface ExamPracticeViewProps {
  examData: PublicExamPayload;
  loading: boolean;
  schoolName: string;
  teacherName: string;
  onBackToDashboard: () => void;
  onExamLockChange?: (locked: boolean) => void;
}

type ExamStage = 'intro' | 'running' | 'finished';

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ExamPracticeView({
  examData,
  loading,
  schoolName,
  teacherName,
  onBackToDashboard,
  onExamLockChange,
}: ExamPracticeViewProps) {
  const { settings, questions } = examData;
  const effectiveQuestionCount = Math.min(
    Math.max(1, settings.questionCount),
    Math.max(1, questions.length)
  );
  const durationMinutes = Math.max(1, settings.durationMinutes);

  const [stage, setStage] = useState<ExamStage>('intro');
  const [participantName, setParticipantName] = useState('');
  const [participantClass, setParticipantClass] = useState('');

  const [sessionQuestions, setSessionQuestions] = useState<
    RandomizedExamQuestion[]
  >([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [scoreResult, setScoreResult] = useState<ExamScoreResult | null>(null);
  const [submitReason, setSubmitReason] = useState<'manual' | 'timeout'>(
    'manual'
  );
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Anti-screen-capture / anti-copy-paste / fullscreen guard state
  const [shieldActive, setShieldActive] = useState(false);
  const [shieldReason, setShieldReason] = useState<string>('');
  const [shieldCount, setShieldCount] = useState(0);
  const [securityBanner, setSecurityBanner] = useState<string | null>(null);
  const [fullscreenActive, setFullscreenActive] = useState<boolean>(() =>
    Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement
    )
  );
  const wasFullscreenRef = useRef(false);
  const securityTimerRef = useRef<number | null>(null);

  const showSecurityWarning = useCallback((msg: string) => {
    setSecurityBanner(msg);
    if (securityTimerRef.current !== null) {
      window.clearTimeout(securityTimerRef.current);
    }
    securityTimerRef.current = window.setTimeout(() => {
      setSecurityBanner(null);
      securityTimerRef.current = null;
    }, 3600);
  }, []);

  const triggerPrivacyCurtain = useCallback((reason: string) => {
    setShieldReason(reason);
    setShieldActive(true);
    setShieldCount((c) => c + 1);
  }, []);

  const handleResumeFromShield = useCallback(async () => {
    const ok = await requestExamFullscreen();
    if (ok) {
      wasFullscreenRef.current = true;
      setFullscreenActive(true);
    }
    setShieldActive(false);
  }, []);

  const finishExam = useCallback(
    (reason: 'manual' | 'timeout') => {
      setConfirmSubmitOpen(false);
      setShieldActive(false);
      wasFullscreenRef.current = false;
      const res = scoreExamSession(sessionQuestions, answers);
      const elapsed =
        startedAtMs > 0
          ? Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
          : Math.max(1, durationMinutes * 60 - secondsLeft);
      setElapsedSeconds(Math.min(durationMinutes * 60, elapsed));
      setSubmitReason(reason);
      setScoreResult(res);
      setStage('finished');
      void exitExamFullscreen();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [sessionQuestions, answers, startedAtMs, durationMinutes, secondsLeft]
  );

  function startNewExamAttempt() {
    if (!settings.isPublished || questions.length === 0) return;
    void requestExamFullscreen().then((entered) => {
      if (entered) {
        wasFullscreenRef.current = true;
        setFullscreenActive(true);
      }
    });
    const picked = buildRandomizedExamSession(
      questions,
      effectiveQuestionCount
    );
    setSessionQuestions(picked);
    setCurrentIndex(0);
    setAnswers({});
    setSecondsLeft(durationMinutes * 60);
    setStartedAtMs(Date.now());
    setElapsedSeconds(0);
    setScoreResult(null);
    setConfirmSubmitOpen(false);
    setShieldActive(false);
    setShieldReason('');
    setShieldCount(0);
    setSecurityBanner(null);
    setStage('running');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // Auto-submit on 00:00
  useEffect(() => {
    if (stage === 'running' && secondsLeft === 0 && sessionQuestions.length > 0) {
      finishExam('timeout');
    }
  }, [stage, secondsLeft, sessionQuestions.length, finishExam]);

  // Sync exam lock state with App shell (hides Navbar/Footer during active exam)
  useEffect(() => {
    const isLocked = stage === 'running';
    onExamLockChange?.(isLocked);
    if (isLocked) {
      document.body.classList.add('exam-lock-active');
    } else {
      document.body.classList.remove('exam-lock-active');
    }
    return () => {
      onExamLockChange?.(false);
      document.body.classList.remove('exam-lock-active');
    };
  }, [stage, onExamLockChange]);

  // Track Fullscreen status and enforce anti-tab-switch / anti-exit / anti-capture / anti-copy during active exam
  useEffect(() => {
    const syncFullscreenFlag = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const active = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement
      );
      setFullscreenActive(active);
      return active;
    };

    if (stage !== 'running') {
      setShieldActive(false);
      syncFullscreenFlag();
      return;
    }

    if (syncFullscreenFlag()) {
      wasFullscreenRef.current = true;
    }

    // Push guard history entry so browser Back button cannot exit exam before finishing
    try {
      window.history.pushState(
        { pjokExamLock: true },
        '',
        window.location.href
      );
    } catch {
      // Ignore restricted history API errors
    }

    const handlePopState = () => {
      try {
        window.history.pushState(
          { pjokExamLock: true },
          '',
          window.location.href
        );
      } catch {
        // Ignore
      }
      showSecurityWarning(
        'Tidak dapat keluar atau kembali sebelum menyelesaikan dan mengumpulkan ujian.'
      );
      triggerPrivacyCurtain(
        'Percobaan keluar dari halaman ujian terdeteksi. Selesaikan dan kumpulkan jawaban untuk keluar dari mode ujian.'
      );
    };

    const handleFullscreenChange = () => {
      const isNowFull = syncFullscreenFlag();
      if (isNowFull) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current) {
        triggerPrivacyCurtain(
          'Anda keluar dari mode Layar Penuh (Full Screen) sebelum ujian selesai. Klik tombol di bawah untuk kembali ke Layar Penuh dan melanjutkan ujian.'
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerPrivacyCurtain(
          'Perpindahan tab atau jendela terdeteksi. Konten soal disembunyikan untuk menjaga kerahasiaan ujian.'
        );
      }
    };

    const handleWindowBlur = () => {
      triggerPrivacyCurtain(
        'Fokus layar berpindah keluar dari halaman ujian atau alat tangkap layar dibuka. Konten soal dikunci sementara.'
      );
    };

    // Baseline area for detecting mobile/tablet Split-Screen or Floating Window shrinks
    let baselineArea = Math.max(1, window.innerWidth * window.innerHeight);

    const handleViewportResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const currentArea = Math.max(1, w * h);
      // Only lock when viewport area shrinks drastically (<65%) to avoid false triggers on normal Portrait/Landscape rotation
      if (currentArea < baselineArea * 0.65) {
        triggerPrivacyCurtain(
          'Mode Split Screen atau jendela mengambang (Floating Window) pada HP/Tablet terdeteksi. Kembalikan tampilan ke Full Screen untuk melanjutkan ujian.'
        );
      } else if (currentArea > baselineArea) {
        baselineArea = currentArea;
      }
    };

    const handleMobileInterrupt = () => {
      triggerPrivacyCurtain(
        'Aplikasi berpindah ke latar belakang, bilah notifikasi/pusat kontrol dibuka, atau tangkapan layar sistem terdeteksi. Konten soal dikunci otomatis.'
      );
    };

    const handleTouchGuard = (e: TouchEvent) => {
      if (e.touches && e.touches.length >= 3) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        triggerPrivacyCurtain(
          'Gestur 3 jari / tangkapan layar HP & Tablet terdeteksi dan diblokir.'
        );
        showSecurityWarning(
          'Gestur screenshot multi-jari diblokir selama ujian aktif.'
        );
      } else if (e.touches && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        showSecurityWarning(
          'Zoom atau gestur dua jari dinonaktifkan selama ujian.'
        );
      }
    };

    const handleGestureBlock = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };

    const handleSelectionWipe = () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        sel.removeAllRanges();
        showSecurityWarning('Menyeleksi atau menyalin teks soal tidak diizinkan.');
      }
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const legacyKeyCode = (e as KeyboardEvent & { keyCode?: number }).keyCode;

      // PrintScreen / SysRq / Android & iPad external keyboard Snapshot keys
      if (
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        key === 'snapshot' ||
        key === 'screencapture' ||
        legacyKeyCode === 44
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        triggerPrivacyCurtain(
          'Tangkapan layar (PrintScreen / Snapshot) diblokir selama ujian berlangsung.'
        );
        showSecurityWarning(
          'PrintScreen diblokir — soal tidak dapat di-screen capture.'
        );
        return;
      }

      // macOS / iPadOS screenshot shortcuts (Cmd+Shift+3/4/5/6, Cmd+Ctrl+Shift+3/4) & Windows Snipping (Ctrl+Shift+S / Meta+Shift+S)
      if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (key === '3' || key === '4' || key === '5' || key === '6' || key === 's')
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerPrivacyCurtain(
          'Kombinasi tangkapan layar sistem terdeteksi dan diblokir.'
        );
        showSecurityWarning(
          'Shortcut screen capture diblokir selama ujian aktif.'
        );
        return;
      }

      // Block Tab switching / Window closing / Address bar / Escape attempts
      if (
        e.key === 'Escape' ||
        e.key === 'F11' ||
        (ctrlOrMeta &&
          (key === 'w' || key === 't' || key === 'n' || key === 'l' || key === 'tab')) ||
        (e.altKey && (key === 'tab' || key === 'f4'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          'Navigasi tab, penutupan halaman, dan keluar layar penuh dikunci sampai ujian selesai.'
        );
        return;
      }

      // DevTools & View Source shortcuts
      if (
        e.key === 'F12' ||
        (ctrlOrMeta &&
          e.shiftKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
        (ctrlOrMeta && key === 'u')
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          'Inspeksi elemen / source halaman dinonaktifkan selama ujian.'
        );
        return;
      }

      // Copy / Cut / Paste / Select All / Save / Print
      if (
        ctrlOrMeta &&
        (key === 'c' ||
          key === 'x' ||
          key === 'v' ||
          key === 'a' ||
          key === 's' ||
          key === 'p')
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          key === 'p'
            ? 'Pencetakan / Print soal diblokir selama ujian.'
            : 'Copy / Cut / Paste & Select All diblokir selama ujian.'
        );
      }
    };

    const handleBeforePrint = (ev: Event) => {
      ev.preventDefault();
      triggerPrivacyCurtain(
        'Pencetakan halaman (Print / Save PDF) diblokir selama ujian berlangsung.'
      );
    };

    const handleDocumentCopy = (ev: globalThis.ClipboardEvent) => {
      ev.preventDefault();
      showSecurityWarning('Menyalin teks soal atau jawaban tidak diizinkan.');
    };

    const handleDocumentSelectStart = (ev: Event) => {
      ev.preventDefault();
    };

    const handleDocumentContextMenu = (ev: Event) => {
      ev.preventDefault();
      showSecurityWarning('Klik kanan & tekan-tahan teks dinonaktifkan selama ujian.');
    };

    const handleDocumentDragStart = (ev: Event) => {
      ev.preventDefault();
    };

    const handleBeforeUnload = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = '';
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handleMobileInterrupt);
    window.addEventListener('pagehide', handleMobileInterrupt);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('touchstart', handleTouchGuard, {
      capture: true,
      passive: false,
    });
    document.addEventListener('touchmove', handleTouchGuard, {
      capture: true,
      passive: false,
    });
    document.addEventListener('gesturestart', handleGestureBlock, {
      capture: true,
      passive: false,
    });
    document.addEventListener('gesturechange', handleGestureBlock, {
      capture: true,
      passive: false,
    });
    document.addEventListener('selectionchange', handleSelectionWipe);
    document.addEventListener('copy', handleDocumentCopy, true);
    document.addEventListener('cut', handleDocumentCopy, true);
    document.addEventListener('paste', handleDocumentCopy, true);
    document.addEventListener('selectstart', handleDocumentSelectStart, true);
    document.addEventListener('contextmenu', handleDocumentContextMenu, true);
    document.addEventListener('dragstart', handleDocumentDragStart, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handleMobileInterrupt);
      window.removeEventListener('pagehide', handleMobileInterrupt);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('touchstart', handleTouchGuard, true);
      document.removeEventListener('touchmove', handleTouchGuard, true);
      document.removeEventListener('gesturestart', handleGestureBlock, true);
      document.removeEventListener('gesturechange', handleGestureBlock, true);
      document.removeEventListener('selectionchange', handleSelectionWipe);
      document.removeEventListener('copy', handleDocumentCopy, true);
      document.removeEventListener('cut', handleDocumentCopy, true);
      document.removeEventListener('paste', handleDocumentCopy, true);
      document.removeEventListener('selectstart', handleDocumentSelectStart, true);
      document.removeEventListener('contextmenu', handleDocumentContextMenu, true);
      document.removeEventListener('dragstart', handleDocumentDragStart, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (securityTimerRef.current !== null) {
        window.clearTimeout(securityTimerRef.current);
      }
    };
  }, [stage, showSecurityWarning, triggerPrivacyCurtain]);

  const answeredCount = useMemo(
    () =>
      sessionQuestions.reduce(
        (acc, q) => (answers[q.id] !== undefined ? acc + 1 : acc),
        0
      ),
    [sessionQuestions, answers]
  );

  const unansweredCount = Math.max(0, sessionQuestions.length - answeredCount);
  const currentQuestion = sessionQuestions[currentIndex] ?? null;

  const blockClipboardEvent = (e: ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
    showSecurityWarning('Copy, Cut, dan Paste diblokir selama ujian.');
  };

  const blockContextEvent = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    showSecurityWarning('Klik kanan dinonaktifkan pada area soal.');
  };

  const blockDragEvent = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
  };

  if (loading && questions.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </main>
    );
  }

  // STAGE 1: INTRO (NO LOGIN REQUIRED)
  if (stage === 'intro') {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              void exitExamFullscreen();
              onBackToDashboard();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Dashboard</span>
          </button>

          {!fullscreenActive && (
            <button
              type="button"
              onClick={() => {
                void requestExamFullscreen().then((entered) => {
                  if (entered) {
                    wasFullscreenRef.current = true;
                    setFullscreenActive(true);
                  }
                });
              }}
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
                  Menu Latihan Soal Ujian · {schoolName} · Akses Terbuka Tanpa Login
                </p>
                <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  {settings.title}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                  {settings.description}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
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
                  Dipilih acak dari {questions.length} soal di bank soal guru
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
                  <span>Acak & Keamanan</span>
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 font-display text-base font-bold text-slate-900">
                  Soal & Jawaban Acak
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Anti copy-paste, anti screen-capture, skor tampil di akhir
                </p>
              </div>
            </div>

            {/* Security & Rules Box */}
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-1">
                  <p className="font-bold">
                    Ketentuan Pengerjaan Latihan Soal Ujian
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-amber-900">
                    <li>
                      Siapa saja dapat langsung mengerjakan tanpa perlu login akun
                      atau NISN.
                    </li>
                    <li>
                      Setiap peserta mendapatkan urutan soal acak dan posisi pilihan
                      jawaban (A/B/C/D) yang diacak berbeda.
                    </li>
                    <li>
                      Selama ujian berlangsung, layar otomatis masuk mode{' '}
                      <strong>Full Screen (Layar Penuh) terkunci</strong>. Peserta
                      tidak dapat berpindah tab atau keluar dari halaman ujian
                      sebelum menyelesaikan seluruh soal dan menekan{' '}
                      <strong>Selesai & Kumpulkan</strong>.
                    </li>
                    <li>
                      Teks soal dan jawaban diproteksi penuh dari seleksi teks,
                      copy-paste, klik kanan, cetak (Print/PDF), serta percobaan
                      tangkapan layar / screen capture.
                    </li>
                    <li>
                      Skor akhir dan jumlah jawaban benar baru ditampilkan setelah
                      seluruh soal diselesaikan dan dikumpulkan.
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Optional Identity Fields */}
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Peserta (Opsional)
                </label>
                <input
                  type="text"
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  maxLength={80}
                  placeholder="Contoh: Ahmad Fauzan (boleh dikosongkan)"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Kelas (Opsional)
                </label>
                <input
                  type="text"
                  value={participantClass}
                  onChange={(e) => setParticipantClass(e.target.value)}
                  maxLength={32}
                  placeholder="Contoh: VII A / Umum"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {!settings.isPublished ? (
              <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800">
                Latihan soal ujian saat ini sedang dinonaktifkan sementara oleh
                Guru PJOK ({teacherName}). Silakan hubungi guru atau cek kembali
                nanti.
              </div>
            ) : questions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
                Belum ada soal yang tersedia di bank soal ujian.
              </div>
            ) : (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
                <p className="text-xs text-slate-500">
                  Guru Pengampu: <strong className="text-slate-800">{teacherName}</strong>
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
                : 'Latihan Soal Selesai'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Hasil Akhir Latihan Ujian PJOK
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Peserta:{' '}
              <strong className="text-white">
                {participantName.trim() || 'Peserta Latihan'}
              </strong>
              {participantClass.trim() ? ` · ${participantClass.trim()}` : ''}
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

            {shieldCount > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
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
                <span>Kembali ke Dashboard</span>
              </button>

              <button
                type="button"
                onClick={startNewExamAttempt}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Kerjakan Ulang (Soal & Jawaban Acak Baru)</span>
              </button>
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
      {/* Print fallback message only shown if print dialog triggers */}
      <div className="exam-print-blocked-msg rounded-2xl border border-red-300 bg-red-50 p-8 text-center">
        <h2 className="font-display text-xl font-bold text-red-800">
          Konten Soal Ujian Dilindungi
        </h2>
        <p className="mt-2 text-sm text-red-700">
          Soal dan pilihan jawaban tidak dapat dicetak atau disimpan ke PDF selama
          sesi ujian berlangsung.
        </p>
      </div>

      <div className="exam-no-print mx-auto max-w-6xl space-y-5">
        {/* Sticky Exam Top Control Bar (Full Screen Locked — No Exit Before Submit) */}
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
              soal
              {participantName.trim() ? ` · ${participantName.trim()}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!fullscreenActive && (
              <button
                type="button"
                onClick={() => {
                  void requestExamFullscreen().then((entered) => {
                    if (entered) {
                      wasFullscreenRef.current = true;
                      setFullscreenActive(true);
                    }
                  });
                }}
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
              onClick={() => {
                if (unansweredCount > 0) {
                  setConfirmSubmitOpen(true);
                } else {
                  finishExam('manual');
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Selesai & Kumpulkan</span>
            </button>
          </div>
        </div>

        {/* Transient Security Toast */}
        {securityBanner && (
          <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
            <span>{securityBanner}</span>
          </div>
        )}

        {/* Active Exam Workspace Grid (Question Card + Navigator) */}
        <div
          className={`grid grid-cols-1 gap-6 lg:grid-cols-12 transition-all duration-150 ${
            shieldActive ? 'blur-xl select-none pointer-events-none opacity-25' : ''
          }`}
        >
          {/* Active Question Card */}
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
                    <span>Terproteksi Anti-Copy & Capture</span>
                  </span>
                </div>

                <h2 className="mt-5 font-display text-lg font-bold leading-relaxed text-slate-900 sm:text-xl">
                  {currentQuestion.question}
                </h2>

                <div className="mt-6 space-y-3">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const selected =
                      answers[currentQuestion.id] === optIdx;
                    return (
                      <button
                        key={`${currentQuestion.id}-opt-${optIdx}`}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: optIdx,
                          }))
                        }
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
                      onClick={() => {
                        if (unansweredCount > 0) {
                          setConfirmSubmitOpen(true);
                        } else {
                          finishExam('manual');
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Kumpulkan Jawaban</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Question Navigator Grid */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 lg:self-start">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Navigasi Nomor Soal
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Hijau menandakan soal sudah dijawab. Skor akhir tampil setelah
              selesai mengerjakan.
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

      {/* Privacy Curtain Overlay on Focus Loss / Fullscreen Exit / PrintScreen / Capture Attempt */}
      {shieldActive && (
        <div
          className="exam-no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 p-6 text-white"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <EyeOff className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold">
              Layar Soal Dikunci
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {shieldReason ||
                'Aktivitas berpindah tab, keluar layar penuh, atau percobaan tangkapan layar terdeteksi.'}
            </p>
            <button
              type="button"
              onClick={() => void handleResumeFromShield()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <Maximize2 className="h-4 w-4" />
              <span>Masuk Full Screen & Lanjutkan Ujian</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Modal when Unanswered Questions Remain */}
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
              langsung ditampilkan dan sesi berakhir.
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
                onClick={() => finishExam('manual')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Ya, Selesai & Lihat Skor
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
