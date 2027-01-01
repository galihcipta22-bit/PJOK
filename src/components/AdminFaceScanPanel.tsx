import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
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
  computeStudentFaceReportId,
  deleteStudentFaceProfileCloud,
  subscribeFaceProfilesCloud,
} from '../lib/faceProfileStore.ts';
import {
  FACE_MATCH_THRESHOLD,
  detectAllFaceDescriptors,
  findBestFaceMatch,
  formatFaceEnrolledAt,
  loadFaceModels,
  mapBoxToCoverCanvas,
} from '../utils/faceRecognition.ts';
import {
  announceAttendanceAlreadyAttended,
  unlockAttendanceAudio,
} from '../utils/attendanceVoice.ts';
import { FaceEnrollModal } from './StudentFaceEnrollCard.tsx';

const CONFIRM_STREAK_REQUIRED = 2;
const STUDENT_COOLDOWN_MS = 6000;

export interface FaceScanMatchResult {
  ok: boolean;
  alreadyAttended?: boolean;
  status?: AttendanceStatus;
  message?: string;
}

interface AdminFaceScanPanelProps {
  students: StudentRecord[];
  classes: string[];
  defaultClassFilter?: string;
  attendanceDate: string;
  attendanceStatus: AttendanceStatus;
  existingAttendance: AttendanceRecord[];
  voiceNotifEnabled: boolean;
  onToggleVoice: () => void;
  onMatchStudent: (student: StudentRecord) => Promise<FaceScanMatchResult | void>;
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

  const [profilesByReportId, setProfilesByReportId] = useState<
    Map<string, StudentFaceProfileRecord>
  >(new Map());
  const [profilesByStudentId, setProfilesByStudentId] = useState<
    Map<string, StudentFaceProfileRecord>
  >(new Map());
  const [reportIdByStudentId, setReportIdByStudentId] = useState<
    Map<string, string>
  >(new Map());
  const [studentByReportId, setStudentByReportId] = useState<
    Map<string, StudentRecord>
  >(new Map());

  const [scanClassFilter, setScanClassFilter] = useState<string>(
    defaultClassFilter || 'ALL'
  );
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [loadingModel, setLoadingModel] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastMatchBanner, setLastMatchBanner] = useState<{
    name: string;
    className: string;
    similarityPct: number;
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [cameraToast, setCameraToast] = useState<{
    id: number;
    tone: 'success' | 'warning' | 'error';
    title: string;
    subtitle: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showCameraToast = useCallback(
    (
      tone: 'success' | 'warning' | 'error',
      title: string,
      subtitle: string
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setCameraToast({ id: Date.now(), tone, title, subtitle });
      toastTimerRef.current = window.setTimeout(() => {
        setCameraToast(null);
        toastTimerRef.current = null;
      }, 3600);
    },
    []
  );

  const [showRoster, setShowRoster] = useState<boolean>(false);
  const [faceFilter, setFaceFilter] = useState<'ALL' | 'ENROLLED' | 'UNENROLLED'>(
    'ALL'
  );
  const [enrollTarget, setEnrollTarget] = useState<StudentRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Sync default class filter when teacher selects a class outside
  useEffect(() => {
    if (defaultClassFilter && defaultClassFilter !== 'ALL') {
      setScanClassFilter(defaultClassFilter);
    }
  }, [defaultClassFilter]);

  // Precompute SHA-256 reportId lookup for every student so matching survives
  // cross-device syncs and CSV re-imports even if internal studentId changes.
  useEffect(() => {
    let active = true;
    void Promise.all(
      students.map(async (s) => ({
        student: s,
        reportId: await computeStudentFaceReportId(s.nis),
      }))
    ).then((pairs) => {
      if (!active) return;
      const rByS = new Map<string, string>();
      const sByR = new Map<string, StudentRecord>();
      pairs.forEach(({ student, reportId }) => {
        rByS.set(student.id, reportId);
        sByR.set(reportId, student);
      });
      setReportIdByStudentId(rByS);
      setStudentByReportId(sByR);
    });
    return () => {
      active = false;
    };
  }, [students]);

  // Live Firestore subscription to all 10 face profile shards
  useEffect(() => {
    const unsub = subscribeFaceProfilesCloud((byStudentId) => {
      const byReportId = new Map<string, StudentFaceProfileRecord>();
      byStudentId.forEach((profile) => {
        if (profile.reportId) {
          byReportId.set(profile.reportId, profile);
        }
      });
      setProfilesByStudentId(byStudentId);
      setProfilesByReportId(byReportId);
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

  const resolveProfileForStudent = useCallback(
    (stu: StudentRecord): StudentFaceProfileRecord | undefined => {
      const reportId = reportIdByStudentId.get(stu.id);
      if (reportId) {
        const byReport = profilesByReportId.get(reportId);
        if (byReport) return byReport;
      }
      return profilesByStudentId.get(stu.id);
    },
    [profilesByReportId, profilesByStudentId, reportIdByStudentId]
  );

  const attendedTodaySet = useMemo(() => {
    const set = new Set<string>();
    existingAttendance.forEach((att) => {
      if (att.date === attendanceDate) {
        set.add(att.studentId);
      }
    });
    return set;
  }, [attendanceDate, existingAttendance]);

  const attendedRecordByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    existingAttendance.forEach((att) => {
      if (att.date === attendanceDate) {
        map.set(att.studentId, att);
      }
    });
    return map;
  }, [attendanceDate, existingAttendance]);

  const activeCandidates = useMemo(() => {
    const list: StudentFaceProfileRecord[] = [];
    const seen = new Set<string>();
    scopedStudents.forEach((stu) => {
      const profile = resolveProfileForStudent(stu);
      if (profile && !seen.has(profile.reportId)) {
        seen.add(profile.reportId);
        list.push(profile);
      }
    });
    return list;
  }, [resolveProfileForStudent, scopedStudents]);

  const enrolledStudents = useMemo(
    () => scopedStudents.filter((stu) => Boolean(resolveProfileForStudent(stu))),
    [resolveProfileForStudent, scopedStudents]
  );

  const unenrolledStudents = useMemo(
    () => scopedStudents.filter((stu) => !resolveProfileForStudent(stu)),
    [resolveProfileForStudent, scopedStudents]
  );

  const filteredRosterStudents = useMemo(() => {
    if (faceFilter === 'ENROLLED') return enrolledStudents;
    if (faceFilter === 'UNENROLLED') return unenrolledStudents;
    return scopedStudents;
  }, [enrolledStudents, faceFilter, scopedStudents, unenrolledStudents]);

  const candidatesRef = useRef<StudentFaceProfileRecord[]>(activeCandidates);
  const studentByIdRef = useRef<Map<string, StudentRecord>>(studentById);
  const studentByReportIdRef = useRef<Map<string, StudentRecord>>(studentByReportId);
  const attendedTodayRef = useRef<Set<string>>(attendedTodaySet);
  const attendedRecordRef = useRef<Map<string, AttendanceRecord>>(
    attendedRecordByStudent
  );
  const voiceNotifEnabledRef = useRef<boolean>(voiceNotifEnabled);
  const onMatchStudentRef = useRef(onMatchStudent);

  useEffect(() => {
    candidatesRef.current = activeCandidates;
  }, [activeCandidates]);
  useEffect(() => {
    studentByIdRef.current = studentById;
  }, [studentById]);
  useEffect(() => {
    studentByReportIdRef.current = studentByReportId;
  }, [studentByReportId]);
  useEffect(() => {
    attendedTodayRef.current = attendedTodaySet;
  }, [attendedTodaySet]);
  useEffect(() => {
    attendedRecordRef.current = attendedRecordByStudent;
  }, [attendedRecordByStudent]);
  useEffect(() => {
    voiceNotifEnabledRef.current = voiceNotifEnabled;
  }, [voiceNotifEnabled]);
  useEffect(() => {
    onMatchStudentRef.current = onMatchStudent;
  }, [onMatchStudent]);

  // Enumerate cameras cleanly (after permission is granted labels are populated)
  const refreshCameraList = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videos = devices.filter((d) => d.kind === 'videoinput');
      setCameraDevices(videos);
    } catch {
      // ignore unsupported enumerateDevices
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setActiveStream(null);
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

  // Synchronously attach stream to <video> so iOS Safari / Android Chrome / Firefox play reliably
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStream) return;
    if (video.srcObject !== activeStream) {
      video.srcObject = activeStream;
    }
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.muted = true;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => undefined);
    }
  }, [activeStream, cameraActive]);

  const startCamera = useCallback(
    async (
      mode: 'user' | 'environment' = facingMode,
      explicitDeviceId = ''
    ) => {
      unlockAttendanceAudio();
      setErrorMessage('');
      setLastMatchBanner(null);
      setCameraToast(null);
      streakMapRef.current.clear();

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          'Browser tidak mendukung akses kamera untuk Face Scan. Gunakan Chrome, Edge, Safari, atau Firefox terbaru melalui HTTPS.'
        );
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setActiveStream(null);
      }

      setLoadingModel(true);
      setStatusMessage('Memuat model pengenalan wajah & kamera...');

      const isMobileViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      const idealWidth = isMobileViewport ? 480 : 640;
      const idealHeight = isMobileViewport ? 640 : 480;

      const acquireStream = async (): Promise<MediaStream> => {
        if (explicitDeviceId) {
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: explicitDeviceId },
                width: { ideal: idealWidth },
                height: { ideal: idealHeight },
              },
              audio: false,
            });
          } catch {
            // fallback to facingMode
          }
        }
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: idealWidth },
              height: { ideal: idealHeight },
            },
            audio: false,
          });
        } catch {
          return navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      };

      try {
        const [, stream] = await Promise.all([
          loadFaceModels((msg) => setStatusMessage(msg)),
          acquireStream(),
        ]);

        // Infer whether active track is mirrored front camera vs rear/external webcam
        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings?.();
        if (settings?.facingMode === 'environment') {
          setFacingMode('environment');
        } else if (settings?.facingMode === 'user') {
          setFacingMode('user');
        }
        if (settings?.deviceId) {
          setSelectedDeviceId(settings.deviceId);
        }

        streamRef.current = stream;
        setActiveStream(stream);
        setCameraActive(true);
        setLoadingModel(false);
        setStatusMessage(
          'Arahkan wajah siswa ke kamera (konfirmasi otomatis 2 frame).'
        );
        void refreshCameraList();
      } catch (err) {
        setLoadingModel(false);
        setCameraActive(false);
        setErrorMessage(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Aktifkan izin kamera pada browser Anda lalu coba lagi.'
            : err instanceof Error && err.name === 'NotFoundError'
              ? 'Kamera tidak ditemukan pada perangkat ini.'
              : err instanceof Error && err.name === 'NotReadableError'
                ? 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.'
                : err instanceof Error
                  ? err.message
                  : 'Gagal memulai kamera Face Scan.'
        );
      }
    },
    [facingMode, refreshCameraList]
  );

  // Stop camera cleanly on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      stopCamera();
    };
  }, [stopCamera]);

  // Real-time detection loop with exact object-cover bounding box alignment
  useEffect(() => {
    if (!cameraActive || !activeStream) return;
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
          const rect = canvas.getBoundingClientRect();
          const cssW = Math.max(1, Math.round(rect.width));
          const cssH = Math.max(1, Math.round(rect.height));
          if (canvas.width !== cssW || canvas.height !== cssH) {
            canvas.width = cssW;
            canvas.height = cssH;
          }
          const ctx = canvas.getContext('2d');
          ctx?.clearRect(0, 0, cssW, cssH);

          const faces = await detectAllFaceDescriptors(video, undefined, 0.5);
          if (!active) return;

          const now = Date.now();
          const candidates = candidatesRef.current;
          const seenMatchedIds = new Set<string>();
          const mirrored = facingMode === 'user';

          if (ctx) {
            for (const face of faces) {
              const mapped = mapBoxToCoverCanvas(
                face.box,
                video.videoWidth,
                video.videoHeight,
                cssW,
                cssH,
                mirrored
              );
              const { x: drawX, y, width, height } = mapped;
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
                const unknownLabel =
                  candidates.length === 0
                    ? 'Belum ada wajah terdaftar'
                    : 'Tidak dikenali';
                ctx.font = 'bold 12px sans-serif';
                const uW = ctx.measureText(unknownLabel).width + 12;
                ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
                ctx.fillRect(
                  Math.max(0, Math.min(drawX, cssW - uW)),
                  Math.max(0, y - 24),
                  uW,
                  22
                );
                ctx.fillStyle = '#ffffff';
                ctx.fillText(
                  unknownLabel,
                  Math.max(6, Math.min(drawX, cssW - uW) + 6),
                  Math.max(15, y - 9)
                );
                continue;
              }

              const stu =
                studentByReportIdRef.current.get(match.profile.reportId) ??
                studentByIdRef.current.get(match.profile.studentId);
              if (!stu) continue;
              seenMatchedIds.add(stu.id);

              const alreadyAttended = attendedTodayRef.current.has(stu.id);
              const prevStreak = streakMapRef.current.get(stu.id);
              const count =
                prevStreak && now - prevStreak.lastAt <= 2200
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
              ctx.font = 'bold 12px sans-serif';
              const textW = ctx.measureText(label).width + 14;
              const labelX = Math.max(0, Math.min(drawX, cssW - textW));
              ctx.fillStyle = color;
              ctx.fillRect(labelX, Math.max(0, y - 25), textW, 23);
              ctx.fillStyle = '#ffffff';
              ctx.fillText(label, labelX + 7, Math.max(15, y - 9));

              if (count >= CONFIRM_STREAK_REQUIRED) {
                const lastTriggeredAt = cooldownMapRef.current.get(stu.id) ?? 0;
                if (now - lastTriggeredAt >= STUDENT_COOLDOWN_MS) {
                  cooldownMapRef.current.set(stu.id, now);
                  if (alreadyAttended) {
                    const existingRec = attendedRecordRef.current.get(stu.id);
                    const detailText = existingRec
                      ? `${existingRec.status} pukul ${existingRec.time} · Kelas ${stu.className}`
                      : `Kelas ${stu.className} · ${attendanceDate}`;
                    announceAttendanceAlreadyAttended(
                      stu.name,
                      voiceNotifEnabledRef.current
                    );
                    showCameraToast(
                      'warning',
                      `${stu.name} Sudah Absen`,
                      detailText
                    );
                    setLastMatchBanner({
                      name: stu.name,
                      className: stu.className,
                      similarityPct: match.similarityPct,
                      tone: 'info',
                      text: `${stu.name} Sudah Absen`,
                    });
                  } else {
                    setLastMatchBanner({
                      name: stu.name,
                      className: stu.className,
                      similarityPct: match.similarityPct,
                      tone: 'success',
                      text: 'Mencatat langsung ke log kehadiran...',
                    });
                    void Promise.resolve(onMatchStudentRef.current(stu))
                      .then((res) => {
                        if (!active) return;
                        if (!res) {
                          showCameraToast(
                            'success',
                            `${stu.name} Tercatat Hadir`,
                            `Kelas ${stu.className} · ${match.similarityPct}% cocok`
                          );
                          setLastMatchBanner({
                            name: stu.name,
                            className: stu.className,
                            similarityPct: match.similarityPct,
                            tone: 'success',
                            text: 'Tercatat di log kehadiran',
                          });
                        } else if (res.ok) {
                          const recordedLabel = res.status ?? attendanceStatus;
                          showCameraToast(
                            'success',
                            `${stu.name} Tercatat ${recordedLabel}`,
                            `Kelas ${stu.className} · ${match.similarityPct}% cocok`
                          );
                          setLastMatchBanner({
                            name: stu.name,
                            className: stu.className,
                            similarityPct: match.similarityPct,
                            tone: 'success',
                            text: `Tercatat langsung di log (${recordedLabel})`,
                          });
                        } else if (res.alreadyAttended) {
                          showCameraToast(
                            'warning',
                            `${stu.name} Sudah Absen`,
                            `Kelas ${stu.className} · ${attendanceDate}`
                          );
                          setLastMatchBanner({
                            name: stu.name,
                            className: stu.className,
                            similarityPct: match.similarityPct,
                            tone: 'info',
                            text: `${stu.name} Sudah Absen`,
                          });
                        } else {
                          cooldownMapRef.current.delete(stu.id);
                          showCameraToast(
                            'error',
                            `Gagal Mencatat ${stu.name}`,
                            res.message || 'Coba ulangi pemindaian.'
                          );
                          setLastMatchBanner({
                            name: stu.name,
                            className: stu.className,
                            similarityPct: match.similarityPct,
                            tone: 'error',
                            text: res.message || 'Gagal mencatat presensi.',
                          });
                        }
                      })
                      .catch(() => {
                        cooldownMapRef.current.delete(stu.id);
                      });
                  }
                }
              }
            }
          }

          streakMapRef.current.forEach((entry, id) => {
            if (!seenMatchedIds.has(id) && now - entry.lastAt > 2400) {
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
        timerId = window.setTimeout(() => void runLoop(), 240);
      }
    };

    timerId = window.setTimeout(() => void runLoop(), 300);
    return () => {
      active = false;
      busyScanRef.current = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [activeStream, attendanceDate, attendanceStatus, cameraActive, facingMode, showCameraToast]);

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    setSelectedDeviceId('');
    if (cameraActive) {
      void startCamera(next, '');
    }
  };

  const handleSelectCameraDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (cameraActive) {
      void startCamera(facingMode, deviceId);
    }
  };

  const handleDeleteFace = async (stu: StudentRecord) => {
    setDeletingId(stu.id);
    setErrorMessage('');
    try {
      await deleteStudentFaceProfileCloud(stu.nis);
      const reportId = reportIdByStudentId.get(stu.id);
      setProfilesByStudentId((prev) => {
        const next = new Map(prev);
        next.delete(stu.id);
        return next;
      });
      if (reportId) {
        setProfilesByReportId((prev) => {
          const next = new Map(prev);
          next.delete(reportId);
          return next;
        });
      }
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

  const [exportingJpg, setExportingJpg] = useState<boolean>(false);

  const handleDownloadRosterJpg = () => {
    if (filteredRosterStudents.length === 0 || exportingJpg) return;
    setExportingJpg(true);
    setErrorMessage('');

    try {
      const width = 1080;
      const padX = 48;
      const headerHeight = 196;
      const tableHeaderHeight = 46;
      const rowHeight = 42;
      const footerHeight = 64;
      const totalRows = filteredRosterStudents.length;
      const height =
        headerHeight + tableHeaderHeight + totalRows * rowHeight + footerHeight;

      const dpr = height > 6000 ? 1 : 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Browser tidak mendukung pembuatan gambar canvas.');
      }

      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Top emerald accent bar
      ctx.fillStyle = '#059669';
      ctx.fillRect(0, 0, width, 10);

      // Header title & metadata
      const classLabel =
        scanClassFilter === 'ALL' ? 'Semua Kelas' : `Kelas ${scanClassFilter}`;
      const filterLabel =
        faceFilter === 'ENROLLED'
          ? 'Sudah Terdaftar'
          : faceFilter === 'UNENROLLED'
            ? 'Belum Terdaftar'
            : 'Semua Status';
      const printedAt = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('Daftar Status Wajah Siswa — Face Scan', padX, 34);

      ctx.fillStyle = '#475569';
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `${classLabel}  ·  Filter: ${filterLabel}  ·  Dicetak: ${printedAt}`,
        padX,
        72
      );

      // Summary cards
      const summaryY = 108;
      const cardGap = 14;
      const cardW = (width - padX * 2 - cardGap * 3) / 4;
      const cardH = 62;
      const summaryItems = [
        {
          label: 'Total Siswa',
          value: String(scopedStudents.length),
          bg: '#f8fafc',
          border: '#e2e8f0',
          color: '#0f172a',
        },
        {
          label: 'Sudah Terdaftar',
          value: String(enrolledStudents.length),
          bg: '#ecfdf5',
          border: '#a7f3d0',
          color: '#065f46',
        },
        {
          label: 'Belum Terdaftar',
          value: String(unenrolledStudents.length),
          bg: '#fffbeb',
          border: '#fde68a',
          color: '#92400e',
        },
        {
          label: 'Ditampilkan',
          value: String(filteredRosterStudents.length),
          bg: '#f1f5f9',
          border: '#cbd5e1',
          color: '#1e293b',
        },
      ];

      summaryItems.forEach((item, idx) => {
        const x = padX + idx * (cardW + cardGap);
        ctx.fillStyle = item.bg;
        ctx.strokeStyle = item.border;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x, summaryY, cardW, cardH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.label.toUpperCase(), x + 14, summaryY + 12);

        ctx.fillStyle = item.color;
        ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.value, x + 14, summaryY + 30);
      });

      // Column layout
      const tableX = padX;
      const tableW = width - padX * 2;
      const cols = {
        no: tableX + 14,
        name: tableX + 60,
        cls: tableX + 410,
        nis: tableX + 510,
        status: tableX + 668,
        time: tableX + 802,
      };

      const headerY = headerHeight;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(tableX, headerY, tableW, tableHeaderHeight, [10, 10, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      const headMidY = headerY + tableHeaderHeight / 2;
      ctx.fillText('No', cols.no, headMidY);
      ctx.fillText('Nama Siswa', cols.name, headMidY);
      ctx.fillText('Kelas', cols.cls, headMidY);
      ctx.fillText('NISN', cols.nis, headMidY);
      ctx.fillText('Status Wajah', cols.status, headMidY);
      ctx.fillText('Waktu Rekam', cols.time, headMidY);

      const truncateText = (text: string, maxWidth: number): string => {
        if (ctx.measureText(text).width <= maxWidth) return text;
        let out = text;
        while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
          out = out.slice(0, -1);
        }
        return `${out}…`;
      };

      filteredRosterStudents.forEach((stu, idx) => {
        const rowY = headerHeight + tableHeaderHeight + idx * rowHeight;
        const midY = rowY + rowHeight / 2;
        const profile = resolveProfileForStudent(stu);

        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        ctx.fillRect(tableX, rowY, tableW, rowHeight);

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tableX, rowY + rowHeight);
        ctx.lineTo(tableX + tableW, rowY + rowHeight);
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = '500 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(String(idx + 1), cols.no, midY);

        ctx.fillStyle = '#0f172a';
        ctx.font = '600 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(truncateText(stu.name, 336), cols.name, midY);

        ctx.fillStyle = '#334155';
        ctx.font = '500 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(truncateText(stu.className, 90), cols.cls, midY);

        ctx.fillStyle = '#475569';
        ctx.font = '500 12px monospace';
        ctx.fillText(truncateText(stu.nis || '-', 148), cols.nis, midY);

        // Status badge
        const badgeText = profile ? 'Terdaftar' : 'Belum';
        const badgeW = profile ? 96 : 74;
        const badgeH = 24;
        ctx.fillStyle = profile ? '#d1fae5' : '#fef3c7';
        ctx.strokeStyle = profile ? '#6ee7b7' : '#fcd34d';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cols.status, midY - badgeH / 2, badgeW, badgeH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = profile ? '#065f46' : '#92400e';
        ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
        ctx.fillText(badgeText, cols.status + 12, midY + 0.5);

        ctx.fillStyle = profile ? '#475569' : '#94a3b8';
        ctx.font = '500 12px system-ui, -apple-system, sans-serif';
        const timeText = profile
          ? `${formatFaceEnrolledAt(profile.enrolledAt)} (${
              profile.enrolledBy === 'admin' ? 'Guru' : 'Siswa'
            })`
          : '-';
        ctx.fillText(truncateText(timeText, width - padX - cols.time - 8), cols.time, midY);
      });

      // Outer border around table
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        tableX,
        headerHeight + tableHeaderHeight,
        tableW,
        totalRows * rowHeight
      );

      // Footer
      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Diekspor otomatis dari Panel Face Scan · Total ${totalRows} siswa ditampilkan`,
        padX,
        height - footerHeight / 2
      );

      const safeClass = scanClassFilter
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const filterSlug =
        faceFilter === 'ENROLLED'
          ? 'terdaftar'
          : faceFilter === 'UNENROLLED'
            ? 'belum'
            : 'semua';
      const dateSlug = new Date().toISOString().slice(0, 10);
      const fileName = `daftar-wajah-${safeClass || 'semua'}-${filterSlug}-${dateSlug}.jpg`;

      const triggerDownload = (href: string, revoke?: boolean) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revoke) {
          window.setTimeout(() => URL.revokeObjectURL(href), 2000);
        }
      };

      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              triggerDownload(URL.createObjectURL(blob), true);
            } else {
              triggerDownload(canvas.toDataURL('image/jpeg', 0.92));
            }
            setExportingJpg(false);
          },
          'image/jpeg',
          0.92
        );
      } else {
        triggerDownload(canvas.toDataURL('image/jpeg', 0.92));
        setExportingJpg(false);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Gagal mengunduh daftar wajah JPG: ${err.message}`
          : 'Gagal mengunduh daftar wajah JPG.'
      );
      setExportingJpg(false);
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
        Dapat digunakan di HP, tablet, laptop, atau browser lain. Setiap wajah
        cocok langsung tercatat &amp; tersinkronisasi real-time ke log kehadiran
        (status: <strong className="text-slate-700">{attendanceStatus}</strong> ·{' '}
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

        <button
          type="button"
          onClick={() => {
            setFaceFilter('ENROLLED');
            setShowRoster(true);
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-bold tabular-nums transition-colors ${
            showRoster && faceFilter === 'ENROLLED'
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
          }`}
          title="Lihat daftar siswa yang wajahnya sudah terdaftar"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{enrolledStudents.length} terdaftar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFaceFilter('UNENROLLED');
            setShowRoster(true);
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-bold tabular-nums transition-colors ${
            showRoster && faceFilter === 'UNENROLLED'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
          }`}
          title="Lihat daftar siswa yang wajahnya belum terdaftar"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{unenrolledStudents.length} belum</span>
        </button>
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!cameraActive ? (
          <button
            type="button"
            disabled={loadingModel}
            onClick={() => void startCamera(facingMode, selectedDeviceId)}
            title={loadingModel ? 'Memuat Model...' : 'Mulai Face Scan'}
            aria-label={loadingModel ? 'Memuat Model' : 'Mulai Face Scan'}
            className="inline-flex h-10 w-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 p-0 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
          >
            {loadingModel ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {loadingModel ? 'Memuat Model...' : 'Mulai Face Scan'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            title="Matikan Kamera"
            aria-label="Matikan Kamera"
            className="inline-flex h-10 w-10 items-center justify-center gap-2 rounded-lg bg-red-600 p-0 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
          >
            <CameraOff className="h-4 w-4" />
            <span className="hidden sm:inline">Matikan Kamera</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleFlipCamera}
          title={
            facingMode === 'user'
              ? 'Kamera Depan (Ketuk untuk ganti)'
              : 'Kamera Belakang (Ketuk untuk ganti)'
          }
          aria-label={
            facingMode === 'user' ? 'Kamera Depan' : 'Kamera Belakang'
          }
          className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 p-0 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 sm:h-auto sm:w-auto sm:px-3 sm:py-2"
        >
          <SwitchCamera className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline">
            {facingMode === 'user' ? 'Kamera Depan' : 'Kamera Belakang'}
          </span>
        </button>

        {cameraDevices.length > 1 && (
          <select
            value={selectedDeviceId}
            onChange={(e) => handleSelectCameraDevice(e.target.value)}
            aria-label="Pilih perangkat kamera"
            className="max-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="">Kamera Otomatis</option>
            {cameraDevices.map((dev, idx) => (
              <option key={dev.deviceId || idx} value={dev.deviceId}>
                {dev.label || `Kamera ${idx + 1}`}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => setShowRoster((prev) => !prev)}
          title={showRoster ? 'Tutup Daftar Wajah' : 'Kelola Wajah Siswa'}
          aria-label={showRoster ? 'Tutup Daftar Wajah' : 'Kelola Wajah Siswa'}
          className={`inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-lg border p-0 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:h-auto sm:w-auto sm:px-3 sm:py-2 ${
            showRoster
              ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Users className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline">
            {showRoster ? 'Tutup Daftar Wajah' : 'Kelola Wajah Siswa'}
          </span>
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

      {/* Always-mounted Video Viewport (hidden when inactive) for reliable iOS Safari / cross-browser autoplay */}
      <div className={cameraActive ? 'mt-3 space-y-2' : 'hidden'}>
        <div className="relative mx-auto aspect-[3/4] max-h-[68vh] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 sm:aspect-[4/3] sm:max-h-none">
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
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {cameraToast && (
            <div
              key={cameraToast.id}
              role="status"
              aria-live="assertive"
              className={`pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg backdrop-blur-sm ${
                cameraToast.tone === 'warning'
                  ? 'border-sky-300 bg-sky-900/90 text-white'
                  : cameraToast.tone === 'error'
                    ? 'border-red-300 bg-red-900/90 text-white'
                    : 'border-emerald-300 bg-emerald-900/90 text-white'
              }`}
            >
              {cameraToast.tone === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
              ) : (
                <AlertCircle
                  className={`h-5 w-5 shrink-0 ${
                    cameraToast.tone === 'warning'
                      ? 'text-sky-300'
                      : 'text-red-300'
                  }`}
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold sm:text-sm">
                  {cameraToast.title}
                </p>
                <p className="truncate text-[10px] opacity-90 sm:text-[11px]">
                  {cameraToast.subtitle}
                </p>
              </div>
            </div>
          )}
        </div>

        {lastMatchBanner && (
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              lastMatchBanner.tone === 'info'
                ? 'border-sky-200 bg-sky-50 text-sky-900'
                : lastMatchBanner.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span className="font-semibold">
              {lastMatchBanner.name} ({lastMatchBanner.className}) —{' '}
              {lastMatchBanner.text}
            </span>
            <span className="font-mono text-[11px] font-bold tabular-nums shrink-0">
              {lastMatchBanner.similarityPct}%
            </span>
          </div>
        )}
      </div>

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
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFaceFilter('ALL')}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  faceFilter === 'ALL'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Semua ({scopedStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setFaceFilter('ENROLLED')}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  faceFilter === 'ENROLLED'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                Sudah Terdaftar ({enrolledStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setFaceFilter('UNENROLLED')}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  faceFilter === 'UNENROLLED'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                Belum Terdaftar ({unenrolledStudents.length})
              </button>
            </div>

            <button
              type="button"
              disabled={filteredRosterStudents.length === 0 || exportingJpg}
              onClick={handleDownloadRosterJpg}
              title="Unduh daftar wajah yang tampil dalam format JPG"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {exportingJpg ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{exportingJpg ? 'Membuat...' : 'Unduh JPG'}</span>
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/80">
            {filteredRosterStudents.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500">
                {faceFilter === 'ENROLLED'
                  ? 'Belum ada siswa yang wajahnya terdaftar pada kelas ini.'
                  : faceFilter === 'UNENROLLED'
                    ? 'Semua siswa pada kelas ini sudah mendaftarkan wajah.'
                    : 'Tidak ada siswa pada kelas yang dipilih.'}
              </p>
            ) : (
              filteredRosterStudents.map((stu) => {
                const profile = resolveProfileForStudent(stu);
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
            setProfilesByReportId((prev) => {
              const next = new Map(prev);
              next.set(saved.reportId, saved);
              return next;
            });
          }}
        />
      )}
    </div>
  );
}
