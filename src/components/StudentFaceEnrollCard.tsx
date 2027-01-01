import {
  Camera,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Sun,
  SwitchCamera,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudentFaceProfileRecord, StudentRecord } from '../types.ts';
import {
  fetchStudentFaceProfileCloud,
  saveStudentFaceProfileCloud,
} from '../lib/faceProfileStore.ts';
import {
  averageAndNormalizeDescriptors,
  checkFaceCentering,
  detectSingleFaceDescriptor,
  formatFaceEnrolledAt,
  loadFaceModels,
} from '../utils/faceRecognition.ts';

const REQUIRED_SAMPLES = 3;
const SAMPLE_INTERVAL_MS = 650;

interface FaceEnrollModalProps {
  student: StudentRecord;
  enrolledBy: 'student' | 'admin';
  initialFacingMode?: 'user' | 'environment';
  onClose: () => void;
  onSaved: (profile: StudentFaceProfileRecord) => void;
}

export function FaceEnrollModal({
  student,
  enrolledBy,
  initialFacingMode = 'user',
  onClose,
  onSaved,
}: FaceEnrollModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const samplesRef = useRef<number[][]>([]);
  const lastCaptureAtRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const savingRef = useRef<boolean>(false);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    initialFacingMode
  );
  const [phase, setPhase] = useState<
    'loading' | 'ready' | 'capturing' | 'saving' | 'done' | 'error'
  >('loading');
  const [statusText, setStatusText] = useState<string>(
    'Menyiapkan kamera & model deteksi wajah...'
  );
  const [sampleCount, setSampleCount] = useState<number>(0);
  const [faceReady, setFaceReady] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [autoCapture, setAutoCapture] = useState<boolean>(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const finishAndSave = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setPhase('saving');
    setStatusText('Menyimpan data ciri wajah ke server...');
    try {
      const avgDescriptor = averageAndNormalizeDescriptors(samplesRef.current);
      const saved = await saveStudentFaceProfileCloud({
        nis: student.nis,
        studentId: student.id,
        descriptor: avgDescriptor,
        sampleCount: samplesRef.current.length,
        enrolledBy,
      });
      if (!mountedRef.current) return;
      stopCamera();
      setPhase('done');
      setStatusText('Perekaman wajah berhasil disimpan!');
      onSaved(saved);
    } catch (err) {
      savingRef.current = false;
      if (!mountedRef.current) return;
      setPhase('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data wajah. Periksa koneksi internet lalu coba lagi.'
      );
    }
  }, [enrolledBy, onSaved, stopCamera, student.id, student.nis]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    async function init() {
      samplesRef.current = [];
      savingRef.current = false;
      setSampleCount(0);
      setErrorMsg('');
      setPhase('loading');
      setStatusText('Memuat kamera & model deteksi wajah...');

      if (!navigator.mediaDevices?.getUserMedia) {
        setPhase('error');
        setErrorMsg(
          'Browser ini tidak mendukung akses kamera. Gunakan Chrome/Safari versi terbaru.'
        );
        return;
      }

      try {
        const [, stream] = await Promise.all([
          loadFaceModels((msg) => {
            if (!cancelled && mountedRef.current) setStatusText(msg);
          }),
          navigator.mediaDevices
            .getUserMedia({
              video: {
                facingMode: { ideal: facingMode },
                width: {
                  ideal:
                    typeof window !== 'undefined' && window.innerWidth < 640
                      ? 480
                      : 640,
                },
                height: {
                  ideal:
                    typeof window !== 'undefined' && window.innerWidth < 640
                      ? 640
                      : 480,
                },
              },
              audio: false,
            })
            .catch(() =>
              navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            ),
        ]);

        if (cancelled || !mountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          videoRef.current.setAttribute('webkit-playsinline', 'true');
          videoRef.current.muted = true;
          await videoRef.current.play().catch(() => undefined);
        }
        setPhase('capturing');
        setStatusText('Posisikan wajah di tengah bingkai oval');
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Aktifkan izin kamera pada browser lalu coba lagi.'
            : err instanceof Error && err.name === 'NotFoundError'
              ? 'Kamera tidak ditemukan pada perangkat ini.'
              : err instanceof Error && err.name === 'NotReadableError'
                ? 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.'
                : err instanceof Error
                  ? err.message
                  : 'Gagal membuka kamera atau memuat model wajah.';
        setPhase('error');
        setErrorMsg(msg);
      }
    }

    void init();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopCamera();
    };
  }, [facingMode, stopCamera]);

  useEffect(() => {
    if (phase !== 'capturing' && phase !== 'ready') return;
    let active = true;
    let timerId: number | null = null;

    const tick = async () => {
      if (!active || savingRef.current) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        try {
          const sample = await detectSingleFaceDescriptor(video, undefined, 0.55);
          if (!active || savingRef.current) return;

          if (!sample) {
            setFaceReady(false);
            setStatusText('Wajah belum terdeteksi. Pastikan cahaya cukup terang.');
          } else {
            const check = checkFaceCentering(
              sample.box,
              video.videoWidth,
              video.videoHeight
            );
            setFaceReady(check.ok);
            setStatusText(check.hint);

            if (autoCapture && check.ok) {
              const now = Date.now();
              if (now - lastCaptureAtRef.current >= SAMPLE_INTERVAL_MS) {
                lastCaptureAtRef.current = now;
                samplesRef.current.push(sample.descriptor);
                const nextCount = samplesRef.current.length;
                setSampleCount(nextCount);
                if (nextCount >= REQUIRED_SAMPLES) {
                  void finishAndSave();
                  return;
                }
                setStatusText(
                  `Sampel ${nextCount}/${REQUIRED_SAMPLES} terekam. Tahan sebentar...`
                );
              }
            }
          }
        } catch {
          // transient detection error; continue polling
        }
      }
      if (active && !savingRef.current) {
        timerId = window.setTimeout(() => void tick(), 260);
      }
    };

    timerId = window.setTimeout(() => void tick(), 350);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [autoCapture, finishAndSave, phase]);

  const handleManualCapture = async () => {
    const video = videoRef.current;
    if (!video || savingRef.current) return;
    try {
      const sample = await detectSingleFaceDescriptor(video, undefined, 0.45);
      if (!sample) {
        setStatusText('Wajah belum terdeteksi. Coba arahkan wajah ke kamera.');
        return;
      }
      samplesRef.current.push(sample.descriptor);
      const nextCount = samplesRef.current.length;
      setSampleCount(nextCount);
      if (nextCount >= REQUIRED_SAMPLES) {
        await finishAndSave();
      } else {
        setStatusText(
          `Sampel ${nextCount}/${REQUIRED_SAMPLES} terekam. Ambil ${
            REQUIRED_SAMPLES - nextCount
          } lagi.`
        );
      }
    } catch {
      setStatusText('Gagal membaca frame wajah. Coba ulangi.');
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((sampleCount / REQUIRED_SAMPLES) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Perekaman Wajah ${student.name}`}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <ScanFace className="h-5 w-5 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <h3 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                Perekaman Wajah
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                {student.name} · Kelas {student.className}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Tutup perekaman wajah"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Camera preview: portrait 3:4 on mobile, landscape 4:3 on tablet/desktop */}
          <div className="relative mx-auto aspect-[3/4] max-h-[58vh] w-full overflow-hidden rounded-xl bg-slate-950 sm:aspect-[4/3] sm:max-h-none">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />

            {/* Oval Guide Overlay */}
            {(phase === 'capturing' || phase === 'ready' || phase === 'saving') && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`h-[64%] w-[68%] rounded-full border-[3px] transition-colors duration-200 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] sm:h-[70%] sm:w-[52%] ${
                    faceReady || phase === 'saving'
                      ? 'border-emerald-400'
                      : 'border-white/75 border-dashed'
                  }`}
                />
              </div>
            )}

            {/* Loading overlay */}
            {(phase === 'loading' || phase === 'saving') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/65 px-4 text-center text-white">
                <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
                <p className="text-xs font-semibold">{statusText}</p>
              </div>
            )}

            {/* Done overlay */}
            {phase === 'done' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-950/85 px-4 text-center text-white">
                <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                <p className="font-display text-base font-bold">
                  Wajah Berhasil Direkam!
                </p>
                <p className="text-xs text-emerald-100">
                  Data ciri wajah sudah aktif untuk absensi Face Scan oleh guru.
                </p>
              </div>
            )}

            {/* Error overlay */}
            {phase === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 px-5 text-center text-white">
                <Camera className="h-8 w-8 text-amber-400" />
                <p className="text-xs font-semibold text-amber-200">
                  {errorMsg}
                </p>
              </div>
            )}

            {/* Camera Switch Button (useful for admin enrolling students) */}
            {(phase === 'capturing' || phase === 'ready') &&
              enrolledBy === 'admin' && (
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === 'user' ? 'environment' : 'user'
                    )
                  }
                  title="Ganti kamera depan/belakang"
                  aria-label="Ganti kamera depan/belakang"
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs hover:bg-slate-900"
                >
                  <SwitchCamera className="h-3.5 w-3.5" />
                  <span>{facingMode === 'user' ? 'Depan' : 'Belakang'}</span>
                </button>
              )}
          </div>

          {/* Status & Progress */}
          {phase !== 'done' && phase !== 'error' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-semibold ${
                    faceReady ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {statusText}
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {sampleCount}/{REQUIRED_SAMPLES}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  Hanya angka ciri wajah (bukan foto mentah) yang disimpan di
                  server. Pastikan tidak memakai masker/kacamata gelap.
                </span>
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {phase === 'done' ? (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Selesai
              </button>
            ) : phase === 'error' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onClose();
                  }}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFacingMode((prev) => prev);
                    setErrorMsg('');
                    setPhase('loading');
                    window.setTimeout(() => {
                      setFacingMode((prev) =>
                        prev === 'user' ? 'user' : 'environment'
                      );
                    }, 50);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Coba Lagi</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAutoCapture((prev) => !prev)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {autoCapture ? 'Otomatis: Aktif' : 'Otomatis: Mati'}
                </button>
                <button
                  type="button"
                  disabled={phase === 'loading' || phase === 'saving'}
                  onClick={() => void handleManualCapture()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Ambil Sampel</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FaceEnrollGuideModal({
  onClose,
  onStartEnroll,
  hasProfile,
}: {
  onClose: () => void;
  onStartEnroll: () => void;
  hasProfile: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Perekaman Wajah yang Benar"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <HelpCircle className="h-5 w-5 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <h3 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                Panduan Perekaman Wajah
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                Ikuti contoh di bawah agar Face Scan cepat &amp; akurat
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan perekaman wajah"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Do / Don't Visual Comparison */}
          <div className="grid grid-cols-2 gap-3">
            {/* Correct Example */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Benar</span>
              </div>
              <div className="mt-2.5 flex justify-center">
                <svg
                  viewBox="0 0 120 130"
                  className="h-28 w-28 rounded-lg border border-emerald-200 bg-white p-1"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="60"
                    cy="65"
                    rx="38"
                    ry="48"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="3"
                    strokeDasharray="6 4"
                  />
                  {/* Centered face */}
                  <circle cx="60" cy="58" r="24" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" />
                  <path d="M36 53 C38 30, 82 30, 84 53 C80 41, 40 41, 36 53 Z" fill="#1e293b" />
                  <circle cx="51" cy="58" r="2.8" fill="#0f172a" />
                  <circle cx="69" cy="58" r="2.8" fill="#0f172a" />
                  <path d="M52 69 Q60 75 68 69" fill="none" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
                  <path d="M36 102 C38 86, 82 86, 84 102" fill="#059669" />
                  <circle cx="96" cy="22" r="10" fill="#10b981" />
                  <path d="M91.5 22 L94.8 25.3 L100.8 18.8" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <ul className="mt-2.5 space-y-1.5 text-[11px] leading-snug text-emerald-950">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Wajah lurus &amp; pas di tengah bingkai oval</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <Sun className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Cahaya terang merata dari depan</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Tanpa masker, topi, atau kacamata hitam</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Jarak ideal ±30–50 cm &amp; diam sebentar</span>
                </li>
              </ul>
            </div>

            {/* Incorrect Example */}
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-red-800">
                <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>Hindari</span>
              </div>
              <div className="mt-2.5 flex justify-center">
                <svg
                  viewBox="0 0 120 130"
                  className="h-28 w-28 rounded-lg border border-red-200 bg-slate-900 p-1"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="60"
                    cy="65"
                    rx="38"
                    ry="48"
                    fill="none"
                    stroke="#f87171"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                  />
                  {/* Off-center dark masked face */}
                  <circle cx="80" cy="68" r="22" fill="#64748b" opacity="0.85" />
                  <rect x="65" y="68" width="30" height="15" rx="4" fill="#cbd5e1" />
                  <rect x="64" y="56" width="13" height="7" rx="2" fill="#0f172a" />
                  <rect x="81" y="56" width="13" height="7" rx="2" fill="#0f172a" />
                  <circle cx="26" cy="24" r="10" fill="#ef4444" />
                  <path d="M22 20 L30 28 M30 20 L22 28" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </div>
              <ul className="mt-2.5 space-y-1.5 text-[11px] leading-snug text-red-950">
                <li className="flex items-start gap-1.5">
                  <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />
                  <span>Terlalu gelap atau membelakangi jendela</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />
                  <span>Wajah miring, menunduk, atau terpotong</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />
                  <span>Memakai masker / rambut menutupi mata</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />
                  <span>Bergerak cepat atau ada wajah lain di frame</span>
                </li>
              </ul>
            </div>
          </div>

          {/* 4 Simple Steps */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-bold text-slate-900">
              4 Langkah Perekaman Cepat
            </p>
            <ol className="mt-2 space-y-1.5 text-[11px] leading-snug text-slate-700">
              <li className="flex items-start gap-2">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                  1
                </span>
                <span>Berdiri atau duduk di tempat terang dengan posisi HP tegak (portrait).</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                  2
                </span>
                <span>Tekan tombol <strong>Izinkan</strong> saat browser meminta akses kamera.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                  3
                </span>
                <span>Arahkan wajah ke tengah bingkai oval hingga garis berubah menjadi <strong>hijau</strong>.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                  4
                </span>
                <span>Tahan sebentar hingga progres mencapai <strong>3/3</strong> dan tersimpan otomatis.</span>
              </li>
            </ol>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={onStartEnroll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{hasProfile ? 'Rekam Ulang Wajah' : 'Mengerti, Rekam Wajah'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface StudentFaceEnrollCardProps {
  student: StudentRecord;
}

export function StudentFaceEnrollCard({ student }: StudentFaceEnrollCardProps) {
  const [profile, setProfile] = useState<StudentFaceProfileRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStudentFaceProfileCloud(student.nis)
      .then((res) => {
        if (active) setProfile(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [student.nis]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ScanFace className="h-5 w-5 shrink-0 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
              Perekaman Wajah (Face Scan)
            </h2>
            {loading ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Memeriksa...</span>
              </span>
            ) : profile ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                <span>Terdaftar</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                <span>Belum Direkam</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {profile
              ? `Wajah Anda sudah aktif untuk absensi Face Scan oleh guru (${profile.sampleCount} sampel · diperbarui ${formatFaceEnrolledAt(
                  profile.enrolledAt
                )}).`
              : 'Rekam wajah Anda sekali agar dapat melakukan presensi cepat melalui kamera Face Scan guru.'}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:shrink-0">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Lihat Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold shadow-xs transition-colors ${
              profile
                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {profile ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>Rekam Ulang Wajah</span>
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5 shrink-0" />
                <span>Rekam Wajah Sekarang</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-snug text-slate-600">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
        <span>
          Privasi terjaga: sistem hanya menyimpan pola angka ciri wajah (bukan
          foto selfie mentah). Kartu QR &amp; RFID tetap dapat digunakan kapan
          saja sebagai cadangan.
        </span>
      </div>

      {guideOpen && (
        <FaceEnrollGuideModal
          hasProfile={Boolean(profile)}
          onClose={() => setGuideOpen(false)}
          onStartEnroll={() => {
            setGuideOpen(false);
            setModalOpen(true);
          }}
        />
      )}

      {modalOpen && (
        <FaceEnrollModal
          student={student}
          enrolledBy="student"
          initialFacingMode="user"
          onClose={() => setModalOpen(false)}
          onSaved={(saved) => setProfile(saved)}
        />
      )}
    </section>
  );
}
