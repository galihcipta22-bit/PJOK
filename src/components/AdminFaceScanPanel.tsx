import {
  Camera,
  CheckCircle2,
  Loader2,
  ScanFace,
  SwitchCamera,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  StudentFaceProfileRecord,
  StudentRecord,
} from '../types.ts';
import {
  deleteStudentFaceProfileCloud,
  subscribeFaceProfilesCloud,
} from '../lib/faceProfileStore.ts';
import {
  FACE_MATCH_THRESHOLD,
  detectAllFaceDescriptors,
  findBestFaceMatch,
  formatFaceEnrolledAt,
  loadFaceModels,
} from '../utils/faceRecognition.ts';
import { FaceEnrollModal } from './StudentFaceEnrollCard.tsx';

const CONFIRM_STREAK_REQUIRED = 2;
const STUDENT_COOLDOWN_MS = 6000;

interface AdminFaceScanPanelProps {
  students: StudentRecord[];
  classes: string[];
  defaultClassFilter?: string;
  attendanceDate: string;
  attendanceStatus: AttendanceStatus;
  existingAttendance: AttendanceRecord[];
  voiceNotifEnabled: boolean;
  onToggleVoice: () => void;
  onMatchStudent: (student: StudentRecord) => Promise<void> | void;
}

export function AdminFaceScanPanel({
  students,
  classes,
  defaultClassFilter = 'ALL',
  attendanceDate,
  attendanceStatus,
  existingAttendance,
  voiceNotifEnabled,
  onToggleVoice,
  onMatchStudent,
}: AdminFaceScanPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const streakMapRef = useRef<Map<string, { count: number; lastAt: number }>>(
    new Map()
  );
  const cooldownMapRef = useRef<Map<string, number>>(new Map());
  const busyScanRef = useRef<boolean>(false);

  const [profilesByStudentId, setProfilesByStudentId] = useState<
    Map<string, StudentFaceProfileRecord>
  >(new Map());
  const [scanClassFilter, setScanClassFilter] = useState<string>(
    defaultClassFilter || 'ALL'
  );
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [loadingModel, setLoadingModel] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastMatchBanner, setLastMatchBanner] = useState<{
    name: string;
    className: string;
    similarityPct: number;
    alreadyAttended: boolean;
  } | null>(null);

  const [showRoster, setShowRoster] = useState<boolean>(false);
  const [enrollTarget, setEnrollTarget] = useState<StudentRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Sync default class filter when teacher selects a class outside
  useEffect(() => {
    if (defaultClassFilter && defaultClassFilter !== 'ALL') {
      setScanClassFilter(defaultClassFilter);
    }
  }, [defaultClassFilter]);

  // Live Firestore subscription to all 10 face profile shards
  useEffect(() => {
    const unsub = subscribeFaceProfilesCloud((map) => {
      setProfilesByStudentId(map);
    });
    return () => unsub();
  }, []);

  const scopedStudents = useMemo(() => {
    const list =
      scanClassFilter === 'ALL'
        ? students
        : students.filter((s) => s.className === scanClassFilter);
    return [...list].sort((a, b) =>
      `${a.className} ${a.name}`.localeCompare(`${b.className} ${b.name}`)
    );
  }, [scanClassFilter, students]);

  const studentById = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const attendedTodaySet = useMemo(() => {
    const set = new Set<string>();
    existingAttendance.forEach((att) => {
      if (att.date === attendanceDate) {
        set.add(att.studentId);
      }
    });
    return set;
  }, [attendanceDate, existingAttendance]);

  const activeCandidates = useMemo(() => {
    const allowedIds = new Set(scopedStudents.map((s) => s.id));
    const list: StudentFaceProfileRecord[] = [];
    profilesByStudentId.forEach((profile, studentId) => {
      if (allowedIds.has(studentId)) {
        list.push(profile);
      }
    });
    return list;
  }, [profilesByStudentId, scopedStudents]);

  const candidatesRef = useRef<StudentFaceProfileRecord[]>(activeCandidates);
  const studentByIdRef = useRef<Map<string, StudentRecord>>(studentById);
  const attendedTodayRef = useRef<Set<string>>(attendedTodaySet);
  const onMatchStudentRef = useRef(onMatchStudent);

  useEffect(() => {
    candidatesRef.current = activeCandidates;
  }, [activeCandidates]);
  useEffect(() => {
    studentByIdRef.current = studentById;
  }, [studentById]);
  useEffect(() => {
    attendedTodayRef.current = attendedTodaySet;
  }, [attendedTodaySet]);
  useEffect(() => {
    onMatchStudentRef.current = onMatchStudent;
  }, [onMatchStudent]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCameraActive(false);
    setLoadingModel(false);
    setStatusMessage('');
  }, []);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setErrorMessage('');
      setLastMatchBanner(null);
      streakMapRef.current.clear();

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          'Browser tidak mendukung akses kamera untuk Face Scan.'
        );
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      setLoadingModel(true);
      setStatusMessage('Memuat model pengenalan wajah & kamera...');

      try {
        const [, stream] = await Promise.all([
          loadFaceModels((msg) => setStatusMessage(msg)),
          navigator.mediaDevices
            .getUserMedia({
              video: {
                facingMode: { ideal: mode },
                width: { ideal: 640 },
                height: { ideal: 480 },
              },
              audio: false,
            })
            .catch(() =>
              navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            ),
        ]);

        streamRef.current = stream;
        setCameraActive(true);
        setLoadingModel(false);
        setStatusMessage(
          'Arahkan wajah siswa ke kamera (konfirmasi otomatis 2 frame).'
        );

        window.setTimeout(() => {
          if (videoRef.current && streamRef.current === stream) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play().catch(() => undefined);
          }
        }, 40);
      } catch (err) {
        setLoadingModel(false);
        setCameraActive(false);
        setErrorMessage(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Aktifkan izin kamera pada browser Anda.'
            : err instanceof Error
              ? err.message
              : 'Gagal memulai kamera Face Scan.'
        );
      }
    },
    [facingMode]
  );

  // Stop camera cleanly on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Real-time detection loop while cameraActive
  useEffect(() => {
    if (!cameraActive) return;
    let active = true;
    let timerId: number | null = null;

    const runLoop = async () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (
        video &&
        canvas &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        !busyScanRef.current
      ) {
        busyScanRef.current = true;
        try {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (canvas.width !== vw || canvas.height !== vh) {
            canvas.width = vw;
            canvas.height = vh;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, vw, vh);
          }

          const faces = await detectAllFaceDescriptors(video, 320, 0.5);
          if (!active) return;

          const now = Date.now();
          const candidates = candidatesRef.current;
          const seenMatchedIds = new Set<string>();

          if (ctx) {
            for (const face of faces) {
              const { x, y, width, height } = face.box;
              // Mirror box X if video is mirrored (front camera)
              const drawX = facingMode === 'user' ? vw - x - width : x;
              const match = findBestFaceMatch(
                face.descriptor,
                candidates,
                FACE_MATCH_THRESHOLD
              );

              if (!match) {
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([6, 4]);
                ctx.strokeRect(drawX, y, width, height);
                ctx.setLineDash([]);
                ctx.fillStyle = 'rgba(239, 68, 68, 0.88)';
                ctx.fillRect(drawX, Math.max(0, y - 24), Math.min(width + 40, 180), 22);
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 12px sans-serif';
                ctx.fillText(
                  candidates.length === 0
                    ? 'Belum ada wajah terdaftar'
                    : 'Tidak dikenali',
                  drawX + 6,
                  Math.max(15, y - 9)
                );
                continue;
              }

              const stu = studentByIdRef.current.get(match.profile.studentId);
              if (!stu) continue;
              seenMatchedIds.add(stu.id);

              const alreadyAttended = attendedTodayRef.current.has(stu.id);
              const prevStreak = streakMapRef.current.get(stu.id);
              const count =
                prevStreak && now - prevStreak.lastAt <= 1800
                  ? prevStreak.count + 1
                  : 1;
              streakMapRef.current.set(stu.id, { count, lastAt: now });

              const color = alreadyAttended
                ? '#0284c7'
                : count >= CONFIRM_STREAK_REQUIRED
                  ? '#10b981'
                  : '#f59e0b';

              ctx.strokeStyle = color;
              ctx.lineWidth = 3;
              ctx.strokeRect(drawX, y, width, height);

              const shortName =
                stu.name.length > 22 ? `${stu.name.slice(0, 21)}…` : stu.name;
              const label = alreadyAttended
                ? `${shortName} · Sudah Absen`
                : `${shortName} (${match.similarityPct}%)`;
              ctx.font = 'bold 13px sans-serif';
              const textW = ctx.measureText(label).width;
              ctx.fillStyle = color;
              ctx.fillRect(drawX, Math.max(0, y - 26), textW + 14, 24);
              ctx.fillStyle = '#ffffff';
              ctx.fillText(label, drawX + 7, Math.max(16, y - 9));

              if (count >= CONFIRM_STREAK_REQUIRED) {
                const lastTriggeredAt = cooldownMapRef.current.get(stu.id) ?? 0;
                if (now - lastTriggeredAt >= STUDENT_COOLDOWN_MS) {
                  cooldownMapRef.current.set(stu.id, now);
                  setLastMatchBanner({
                    name: stu.name,
                    className: stu.className,
                    similarityPct: match.similarityPct,
                    alreadyAttended,
                  });
                  if (!alreadyAttended) {
                    void onMatchStudentRef.current(stu);
                  }
                }
              }
            }
          }

          // Decay stale streaks not seen in this frame
          streakMapRef.current.forEach((entry, id) => {
            if (!seenMatchedIds.has(id) && now - entry.lastAt > 2000) {
              streakMapRef.current.delete(id);
            }
          });
        } catch {
          // ignore transient frame error
        } finally {
          busyScanRef.current = false;
        }
      }

      if (active) {
        timerId = window.setTimeout(() => void runLoop(), 280);
      }
    };

    timerId = window.setTimeout(() => void runLoop(), 300);
    return () => {
      active = false;
      busyScanRef.current = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [cameraActive, facingMode]);

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const handleDeleteFace = async (stu: StudentRecord) => {
    setDeletingId(stu.id);
    setErrorMessage('');
    try {
      await deleteStudentFaceProfileCloud(stu.nis);
      setProfilesByStudentId((prev) => {
        const next = new Map(prev);
        next.delete(stu.id);
        return next;
      });
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Gagal menghapus data wajah ${stu.name}: ${err.message}`
          : `Gagal menghapus data wajah ${stu.name}.`
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanFace className="h-5 w-5 text-emerald-600 shrink-0" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Face Scan Attendance Real-Time
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleVoice}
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
        Pindai wajah siswa yang sudah merekam wajah di akun masing-masing.
        Status tercatat otomatis:{' '}
        <strong className="text-slate-700">{attendanceStatus}</strong> (
        {attendanceDate}).
      </p>

      {/* Class Filter + Enrolled Counter */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          value={scanClassFilter}
          onChange={(e) => setScanClassFilter(e.target.value)}
          aria-label="Filter kelas Face Scan"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
        >
          <option value="ALL">Semua Kelas ({students.length} siswa)</option>
          {classes.map((cls) => (
            <option key={cls} value={cls}>
              Kelas {cls}
            </option>
          ))}
        </select>

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-800 tabular-nums">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            {activeCandidates.length} / {scopedStudents.length} wajah terdaftar
          </span>
        </span>
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap gap-2">
        {!cameraActive ? (
          <button
            type="button"
            disabled={loadingModel}
            onClick={() => void startCamera(facingMode)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loadingModel ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            <span>
              {loadingModel ? 'Memuat Model...' : 'Mulai Face Scan'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <span>Matikan Kamera</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleFlipCamera}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
        >
          <SwitchCamera className="h-3.5 w-3.5" />
          <span>{facingMode === 'user' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowRoster((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
        >
          <Users className="h-3.5 w-3.5" />
          <span>{showRoster ? 'Tutup Daftar Wajah' : 'Kelola Wajah Siswa'}</span>
        </button>
      </div>

      {/* Feedback / Error Messages */}
      {errorMessage && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {errorMessage}
        </div>
      )}

      {statusMessage && (cameraActive || loadingModel) && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Camera Viewport + Live Canvas Overlay */}
      {cameraActive && (
        <div className="mt-3 space-y-2">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
          </div>

          {lastMatchBanner && (
            <div
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                lastMatchBanner.alreadyAttended
                  ? 'border-sky-200 bg-sky-50 text-sky-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <span className="font-semibold">
                {lastMatchBanner.name} ({lastMatchBanner.className}) —{' '}
                {lastMatchBanner.alreadyAttended
                  ? 'Sudah tercatat absen hari ini'
                  : 'Cocok & sedang dicatat hadir'}
              </span>
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {lastMatchBanner.similarityPct}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Empty enrollment hint */}
      {!showRoster && activeCandidates.length === 0 && (
        <p className="mt-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800">
          Belum ada siswa yang merekam wajah di filter kelas ini. Minta siswa
          merekam wajah di menu <strong>Absensi</strong> akun masing-masing,
          atau klik <strong>Kelola Wajah Siswa</strong> untuk merekamkan
          langsung.
        </p>
      )}

      {/* Expandable Student Face Enrollment Status & Admin Actions */}
      {showRoster && (
        <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 divide-y divide-slate-200/80">
          {scopedStudents.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">
              Tidak ada siswa pada kelas yang dipilih.
            </p>
          ) : (
            scopedStudents.map((stu) => {
              const profile = profilesByStudentId.get(stu.id);
              const isConfirming = confirmDeleteId === stu.id;
              return (
                <div
                  key={stu.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs bg-white/80"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {stu.name}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {stu.className} · NISN {stu.nis}
                      {profile
                        ? ` · ${formatFaceEnrolledAt(profile.enrolledAt)} (${
                            profile.enrolledBy === 'admin' ? 'Guru' : 'Siswa'
                          })`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {profile ? (
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        Terdaftar
                      </span>
                    ) : (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                        Belum
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        setEnrollTarget(stu);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Camera className="h-3 w-3" />
                      <span>{profile ? 'Ulang' : 'Rekam'}</span>
                    </button>

                    {profile &&
                      (isConfirming ? (
                        <button
                          type="button"
                          disabled={deletingId === stu.id}
                          onClick={() => void handleDeleteFace(stu)}
                          className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          {deletingId === stu.id ? '...' : 'Yakin Hapus'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          title={`Hapus data wajah ${stu.name}`}
                          aria-label={`Hapus data wajah ${stu.name}`}
                          onClick={() => setConfirmDeleteId(stu.id)}
                          className="rounded border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {enrollTarget && (
        <FaceEnrollModal
          student={enrollTarget}
          enrolledBy="admin"
          initialFacingMode="environment"
          onClose={() => setEnrollTarget(null)}
          onSaved={(saved) => {
            setProfilesByStudentId((prev) => {
              const next = new Map(prev);
              next.set(saved.studentId, saved);
              return next;
            });
          }}
        />
      )}
    </div>
  );
}
