import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileUp,
  FlipHorizontal2,
  Loader2,
  RefreshCw,
  Save,
  ScanLine,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  applyBatchGradesCloudLocal,
  tryJsonApiFetch,
} from '../lib/cloudAdminOperations.ts';
import {
  getExamAttemptReportId,
  isCloudAdminToken,
  isFirebaseAdminReady,
  upsertStudentExamAttemptToCloud,
} from '../lib/cloudStore.ts';
import { auth } from '../lib/firebase.ts';
import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  ExamAttemptRecord,
  ExamQuestionStat,
  ExamSettings,
  GradeRecord,
  MaterialCode,
  MaterialDefinition,
  NotificationRecord,
} from '../types.ts';
import { resolveActiveMaterialsForSemester } from '../utils/athleteAnalytics.ts';
import {
  ANSWER_LETTERS,
  EXAM_PACKET_CODES,
  type ExamPacketCode,
  type OfflineExamPacket,
} from '../utils/offlineExamPdf.ts';

type MarkedValue = 'A' | 'B' | 'C' | 'D' | 'MULTIPLE' | 'EMPTY';

interface ScannedAnswerRow {
  number: number;
  markedLetter: MarkedValue;
  confidence: 'high' | 'medium' | 'low';
  note: string;
}

interface ScanExamApiResponse {
  ok?: boolean;
  detectedPacket?: ExamPacketCode | '';
  detectedCode?: string;
  detectedName?: string;
  detectedNis?: string;
  detectedClass?: string;
  matchedStudentId?: string;
  sheetQuality?: 'good' | 'fair' | 'poor';
  overallNote?: string;
  answers?: ScannedAnswerRow[];
  error?: string;
}

export interface ScannedExamSavedSummary {
  studentName: string;
  studentNis: string;
  className: string;
  packetCode: ExamPacketCode;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  score: number;
  syncedToPengetahuan: boolean;
  savedAt: string;
}

interface ExamAnswerSheetScannerModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  payload: AdminDashboardPayload;
  examSettings: ExamSettings;
  allPackets: Record<ExamPacketCode, OfflineExamPacket>;
  defaultPacket: ExamPacketCode;
  students: AdminStudentSummary[];
  activeClasses: string[];
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  onApplyGradeMutations: (mutation: {
    savedGrades: GradeRecord[];
    createdNotifications?: NotificationRecord[];
  }) => Promise<{ cloudSynced: boolean; warning?: string }>;
  onSaved: (summary: ScannedExamSavedSummary) => void;
}

async function prepareFileForScan(file: File): Promise<{
  mimeType: string;
  dataBase64: string;
  previewUrl: string | null;
  isPdf: boolean;
}> {
  const mime = (file.type || '').toLowerCase();
  const isPdf =
    mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error('Gagal membaca file PDF.'));
      reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
      reader.readAsDataURL(file);
    });
    return {
      mimeType: 'application/pdf',
      dataBase64: dataUrl.replace(/^data:[^;]+;base64,/i, ''),
      previewUrl: null,
      isPdf: true,
    };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Gagal membaca gambar.'));
    reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('File gambar tidak dapat dibuka.'));
    image.src = rawDataUrl;
  });

  const maxDim = 1650;
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;
  if (targetW > maxDim || targetH > maxDim) {
    const ratio = Math.min(maxDim / targetW, maxDim / targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      mimeType: mime.startsWith('image/') ? mime : 'image/jpeg',
      dataBase64: rawDataUrl.replace(/^data:[^;]+;base64,/i, ''),
      previewUrl: rawDataUrl,
      isPdf: false,
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const compressed = canvas.toDataURL('image/jpeg', 0.86);
  return {
    mimeType: 'image/jpeg',
    dataBase64: compressed.replace(/^data:[^;]+;base64,/i, ''),
    previewUrl: compressed,
    isPdf: false,
  };
}

export function ExamAnswerSheetScannerModal({
  open,
  onClose,
  token,
  payload,
  examSettings,
  allPackets,
  defaultPacket,
  students,
  activeClasses,
  availableMaterials,
  semesterMaterials,
  onApplyGradeMutations,
  onSaved,
}: ExamAnswerSheetScannerModalProps) {
  const [selectedPacket, setSelectedPacket] =
    useState<ExamPacketCode>(defaultPacket);
  const [classFilter, setClassFilter] = useState<string>('Semua Kelas');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [syncToPengetahuan, setSyncToPengetahuan] = useState<boolean>(
    examSettings.syncToPengetahuan !== false
  );

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [mirrorCamera, setMirrorCamera] = useState(false);

  // Scan state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPdfPreview, setIsPdfPreview] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [scanMeta, setScanMeta] = useState<{
    detectedPacket: ExamPacketCode | '';
    detectedCode: string;
    detectedName: string;
    detectedNis: string;
    detectedClass: string;
    sheetQuality: 'good' | 'fair' | 'poor';
    overallNote: string;
  } | null>(null);

  const [answers, setAnswers] = useState<ScannedAnswerRow[]>([]);

  const activePacket = allPackets[selectedPacket];
  const totalQuestions = activePacket.totalQuestions;

  useEffect(() => {
    if (open) {
      setSelectedPacket(defaultPacket);
      setSyncToPengetahuan(examSettings.syncToPengetahuan !== false);
      setScanError(null);
      setSaveNotice(null);
    }
  }, [open, defaultPacket, examSettings.syncToPengetahuan]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  const loadCameraDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === 'videoinput');
      setCameraDevices(cams);
      if (cams.length > 0 && !selectedDeviceId) {
        const back = cams.find((c) =>
          /back|rear|belakang|environment/i.test(c.label)
        );
        setSelectedDeviceId((back ?? cams[0]).deviceId);
      }
    } catch {
      // ignore
    }
  }, [selectedDeviceId]);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser tidak mendukung akses kamera langsung. Gunakan tombol Upload Foto / PDF.'
        );
        return;
      }
      stopCamera();
      try {
        const devId = deviceIdOverride ?? selectedDeviceId;
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: devId
            ? {
                deviceId: { exact: devId },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              }
            : {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);
        await loadCameraDevices();
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Gagal membuka kamera: ${err.message}`
            : 'Tidak dapat mengakses kamera. Pastikan izin kamera telah diaktifkan.'
        );
      }
    },
    [selectedDeviceId, stopCamera, loadCameraDevices]
  );

  const runAiScan = useCallback(
    async (input: {
      mimeType: string;
      dataBase64: string;
      previewUrl: string | null;
      isPdf: boolean;
    }) => {
      setScanning(true);
      setScanError(null);
      setSaveNotice(null);
      setPreviewUrl(input.previewUrl);
      setIsPdfPreview(input.isPdf);

      try {
        let authHeader = token;
        if (isCloudAdminToken(token) && auth.currentUser) {
          authHeader = await auth.currentUser.getIdToken();
        }
        const res = await fetch('/api/admin/ai/scan-exam-sheet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authHeader}`,
          },
          body: JSON.stringify({
            mimeType: input.mimeType,
            dataBase64: input.dataBase64,
            totalQuestions,
            selectedPacket,
            students: students.map((s) => ({
              id: s.id,
              nis: s.nis,
              name: s.name,
              className: s.className,
            })),
          }),
        });

        const data = (await res.json()) as ScanExamApiResponse;
        if (!res.ok || !data.ok) {
          setScanError(
            data.error ||
              'Gagal memindai Lembar Jawaban (LJK). Pastikan foto jelas lalu coba lagi.'
          );
          return;
        }

        const detPkt =
          data.detectedPacket === 'A' ||
          data.detectedPacket === 'B' ||
          data.detectedPacket === 'C' ||
          data.detectedPacket === 'D'
            ? data.detectedPacket
            : '';

        if (detPkt) {
          setSelectedPacket(detPkt);
        }
        if (data.matchedStudentId) {
          setSelectedStudentId(data.matchedStudentId);
          const matchedStu = students.find((s) => s.id === data.matchedStudentId);
          if (matchedStu) setClassFilter(matchedStu.className);
        } else if (data.detectedClass) {
          const exactCls = activeClasses.find(
            (c) =>
              c.trim().toLowerCase() ===
              data.detectedClass!.trim().toLowerCase()
          );
          if (exactCls) setClassFilter(exactCls);
        }

        setScanMeta({
          detectedPacket: detPkt,
          detectedCode: data.detectedCode || '',
          detectedName: data.detectedName || '',
          detectedNis: data.detectedNis || '',
          detectedClass: data.detectedClass || '',
          sheetQuality: data.sheetQuality || 'fair',
          overallNote: data.overallNote || '',
        });

        const aiRows = Array.isArray(data.answers) ? data.answers : [];
        const normalized: ScannedAnswerRow[] = Array.from(
          { length: totalQuestions },
          (_, i) => {
            const no = i + 1;
            const hit = aiRows.find((r) => r.number === no);
            return {
              number: no,
              markedLetter: hit?.markedLetter ?? 'EMPTY',
              confidence: hit?.confidence ?? 'low',
              note: hit?.note ?? '',
            };
          }
        );
        setAnswers(normalized);
      } catch (err) {
        setScanError(
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menghubungi layanan pemindai AI.'
        );
      } finally {
        setScanning(false);
      }
    },
    [token, totalQuestions, selectedPacket, students, activeClasses]
  );

  async function handleCaptureFromCamera() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera belum siap. Tunggu gambar tampil lalu tekan Ambil Foto.');
      return;
    }
    const maxDim = 1650;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (mirrorCamera) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    await runAiScan({
      mimeType: 'image/jpeg',
      dataBase64: dataUrl.replace(/^data:[^;]+;base64,/i, ''),
      previewUrl: dataUrl,
      isPdf: false,
    });
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const prepared = await prepareFileForScan(file);
      stopCamera();
      await runAiScan(prepared);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Gagal memuat file untuk dipindai.'
      );
    }
  }

  function handleCycleAnswer(number: number, nextLetter: MarkedValue) {
    setAnswers((prev) =>
      prev.map((row) =>
        row.number === number
          ? { ...row, markedLetter: nextLetter, confidence: 'high' }
          : row
      )
    );
  }

  const filteredStudents = useMemo(() => {
    const list =
      classFilter === 'Semua Kelas'
        ? students
        : students.filter((s) => s.className === classFilter);
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [students, classFilter]);

  const gradingSummary = useMemo(() => {
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let multipleCount = 0;
    let lowConfCount = 0;

    const details = activePacket.items.map((item) => {
      const ans = answers.find((a) => a.number === item.number);
      const marked: MarkedValue = ans?.markedLetter ?? 'EMPTY';
      const conf = ans?.confidence ?? 'low';
      if (conf === 'low') lowConfCount += 1;
      let isCorrect = false;
      if (marked === 'EMPTY') {
        unansweredCount += 1;
      } else if (marked === 'MULTIPLE') {
        multipleCount += 1;
        wrongCount += 1;
      } else if (marked === item.correctLetter) {
        correctCount += 1;
        isCorrect = true;
      } else {
        wrongCount += 1;
      }

      const displayIdx = ANSWER_LETTERS.indexOf(
        marked as (typeof ANSWER_LETTERS)[number]
      );
      const selectedOriginalIndex =
        displayIdx >= 0 ? item.optionIndexMap[displayIdx] : null;

      return {
        item,
        marked,
        conf,
        isCorrect,
        selectedOriginalIndex,
      };
    });

    const score =
      totalQuestions > 0
        ? Math.round((correctCount / totalQuestions) * 100)
        : 0;

    return {
      details,
      correctCount,
      wrongCount,
      unansweredCount,
      multipleCount,
      lowConfCount,
      answeredCount: totalQuestions - unansweredCount,
      score,
    };
  }, [activePacket, answers, totalQuestions]);

  async function handleSaveResult(scanNext: boolean) {
    const stu = students.find((s) => s.id === selectedStudentId);
    if (!stu) {
      setScanError('Pilih nama siswa pemilik Lembar Jawaban ini terlebih dahulu.');
      return;
    }
    if (answers.length === 0) {
      setScanError('Belum ada hasil scan jawaban untuk disimpan.');
      return;
    }

    setSaving(true);
    setScanError(null);
    setSaveNotice(null);

    try {
      const nowIso = new Date().toISOString();
      const reportId = await getExamAttemptReportId(stu.nis);
      const effectiveSemester =
        examSettings.targetSemester || payload.settings.activeSemester;
      const effectiveMaterialCode = examSettings.targetMaterialCode || 'ALL';

      const questionStats: ExamQuestionStat[] = gradingSummary.details.map(
        (d) => ({
          questionId: d.item.questionId,
          correct: d.isCorrect,
          selectedOriginalIndex: d.selectedOriginalIndex,
        })
      );

      const attemptRecord: ExamAttemptRecord = {
        reportId,
        studentId: stu.id,
        className: stu.className,
        status: 'submitted',
        startedAt: nowIso,
        updatedAt: nowIso,
        submittedAt: nowIso,
        submitReason: 'manual',
        answeredCount: gradingSummary.answeredCount,
        totalQuestions,
        correctCount: gradingSummary.correctCount,
        wrongCount: gradingSummary.wrongCount,
        unansweredCount: gradingSummary.unansweredCount,
        score: gradingSummary.score,
        elapsedSeconds: 0,
        shieldCount: 0,
        examTitle: `${examSettings.title} (Offline Paket ${selectedPacket})`,
        examVersion: examSettings.examVersion ?? 1,
        syncedToPengetahuan: syncToPengetahuan,
        syncedAt: syncToPengetahuan ? nowIso : undefined,
        syncedSemester: syncToPengetahuan ? effectiveSemester : undefined,
        syncedMaterialCode: syncToPengetahuan ? effectiveMaterialCode : undefined,
        questionStats,
      };

      // 1) Save to backend (if reachable)
      let serverSavedGrades = false;
      if (!isCloudAdminToken(token)) {
        const apiRes = await tryJsonApiFetch<{
          ok?: boolean;
          savedGrades?: GradeRecord[];
          createdNotifications?: NotificationRecord[];
        }>(
          '/api/admin/exam/attempts/upsert-offline',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              attempt: attemptRecord,
              syncToPengetahuan,
              semester: effectiveSemester,
              materialCode: effectiveMaterialCode,
            }),
          },
          false
        );
        if (apiRes.reachable && apiRes.ok && syncToPengetahuan) {
          if (apiRes.data.savedGrades && apiRes.data.savedGrades.length > 0) {
            serverSavedGrades = true;
            await onApplyGradeMutations({
              savedGrades: apiRes.data.savedGrades,
              createdNotifications: apiRes.data.createdNotifications ?? [],
            });
          }
        }
      }

      // 2) Fallback cloud grade mutation if backend unreachable
      if (syncToPengetahuan && !serverSavedGrades) {
        const activeMats = resolveActiveMaterialsForSemester(
          availableMaterials,
          semesterMaterials,
          effectiveSemester
        );
        const matCodes =
          effectiveMaterialCode && effectiveMaterialCode !== 'ALL'
            ? [effectiveMaterialCode]
            : activeMats.length > 0
              ? activeMats.map((m) => m.code)
              : availableMaterials.map((m) => m.code);

        if (matCodes.length > 0) {
          const existingMap = new Map<string, GradeRecord>();
          payload.grades.forEach((g) =>
            existingMap.set(
              `${g.studentId}::${g.semester}::${g.materialCode}`,
              g
            )
          );
          const items = matCodes.map((code) => {
            const prev = existingMap.get(
              `${stu.id}::${effectiveSemester}::${code}`
            );
            return {
              studentId: stu.id,
              semester: effectiveSemester,
              materialCode: code,
              praktikScore: prev?.praktikScore ?? null,
              pengetahuanScore: gradingSummary.score,
              teacherNote:
                prev?.teacherNote ||
                `Scan LJK Offline Paket ${selectedPacket} (${examSettings.title})`,
            };
          });
          const localRes = applyBatchGradesCloudLocal(payload, items);
          if (localRes.ok) {
            await onApplyGradeMutations({
              savedGrades: localRes.savedGrades,
              createdNotifications: localRes.createdNotifications,
            });
          }
        }
      }

      // 3) Persist to Firestore real-time exam shard
      if (isFirebaseAdminReady()) {
        await upsertStudentExamAttemptToCloud(stu.nis, attemptRecord).catch(
          () => undefined
        );
      }

      onSaved({
        studentName: stu.name,
        studentNis: stu.nis,
        className: stu.className,
        packetCode: selectedPacket,
        correctCount: gradingSummary.correctCount,
        wrongCount: gradingSummary.wrongCount,
        unansweredCount: gradingSummary.unansweredCount,
        totalQuestions,
        score: gradingSummary.score,
        syncedToPengetahuan: syncToPengetahuan,
        savedAt: nowIso,
      });

      if (scanNext) {
        setAnswers([]);
        setScanMeta(null);
        setPreviewUrl(null);
        setIsPdfPreview(false);
        setSelectedStudentId('');
        setSaveNotice(
          `Tersimpan! ${stu.name} (Paket ${selectedPacket}) — Nilai ${gradingSummary.score}. Silakan scan lembar berikutnya.`
        );
        if (!cameraActive) {
          void startCamera();
        }
      } else {
        onClose();
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan hasil scan LJK.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold sm:text-base">
                Scan Lembar Jawaban (LJK) Otomatis
              </h2>
              <p className="text-[11px] text-slate-300">
                Kamera HP / Webcam / USB / Upload PDF · Auto-Deteksi Paket A–D &amp; Koreksi Nilai Instan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {saveNotice && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {saveNotice}
              </span>
              <button
                type="button"
                onClick={() => setSaveNotice(null)}
                className="text-emerald-700 hover:underline"
              >
                Tutup
              </button>
            </div>
          )}

          {scanError && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{scanError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT: Camera / Upload Capture Panel */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    cameraActive ? stopCamera() : void startCamera()
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    cameraActive
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {cameraActive ? (
                    <>
                      <VideoOff className="h-4 w-4" />
                      <span>Tutup Kamera</span>
                    </>
                  ) : (
                    <>
                      <Video className="h-4 w-4" />
                      <span>Buka Kamera Live</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileUp className="h-4 w-4 text-emerald-600" />
                  <span>Upload Foto / PDF</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => void handleFileSelected(e)}
                  className="hidden"
                />
              </div>

              {cameraActive && cameraDevices.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedDeviceId(nextId);
                      void startCamera(nextId);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800"
                  >
                    {cameraDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Kamera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setMirrorCamera((v) => !v)}
                    title="Balik cermin kamera"
                    className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    <FlipHorizontal2 className="h-4 w-4" />
                  </button>
                </div>
              )}

              {cameraError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  {cameraError}
                </p>
              )}

              {/* Viewport */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                {cameraActive ? (
                  <div className="relative">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`aspect-[3/4] w-full object-cover ${
                        mirrorCamera ? '-scale-x-100' : ''
                      }`}
                    />
                    {/* Framing guide overlay */}
                    <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-emerald-400/80" />
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => void handleCaptureFromCamera()}
                      className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {scanning ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Memindai LJK...</span>
                        </>
                      ) : (
                        <>
                          <Camera className="h-4 w-4" />
                          <span>Ambil Foto &amp; Scan</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : previewUrl ? (
                  <div className="relative bg-slate-100">
                    <img
                      src={previewUrl}
                      alt="Pratinjau LJK"
                      className="max-h-[420px] w-full object-contain"
                    />
                    {scanning && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 text-white">
                        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                        <span className="text-xs font-semibold">
                          Membaca bulatan jawaban LJK...
                        </span>
                      </div>
                    )}
                  </div>
                ) : isPdfPreview ? (
                  <div className="flex h-64 flex-col items-center justify-center gap-2 bg-slate-100 text-slate-600">
                    {scanning ? (
                      <>
                        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                        <span className="text-xs font-semibold">
                          Membaca file PDF LJK...
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                        <span className="text-xs font-semibold">
                          File PDF LJK selesai dipindai
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex h-64 flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
                    <ScanLine className="h-10 w-10 text-emerald-400" />
                    <p className="text-xs font-semibold text-white">
                      Arahkan kamera ke LJK 1 halaman atau unggah foto/PDF
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Pastikan keempat kotak hitam di sudut kertas terlihat jelas dan
                      pencahayaan cukup.
                    </p>
                  </div>
                )}
              </div>

              {scanMeta && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Info Terdeteksi dari LJK
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        scanMeta.sheetQuality === 'good'
                          ? 'bg-emerald-100 text-emerald-800'
                          : scanMeta.sheetQuality === 'fair'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                      }`}
                    >
                      Kualitas: {scanMeta.sheetQuality}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                    <div>
                      Paket: <strong>{scanMeta.detectedPacket || '-'}</strong>
                    </div>
                    <div>
                      Kode: <strong className="font-mono">{scanMeta.detectedCode || '-'}</strong>
                    </div>
                    <div className="col-span-2 truncate">
                      Nama: <strong>{scanMeta.detectedName || '-'}</strong>
                    </div>
                    <div>
                      NISN: <strong className="font-mono">{scanMeta.detectedNis || '-'}</strong>
                    </div>
                    <div>
                      Kelas: <strong>{scanMeta.detectedClass || '-'}</strong>
                    </div>
                  </div>
                  {scanMeta.overallNote && (
                    <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-slate-500">
                      {scanMeta.overallNote}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT: Student & Packet Matching + Interactive Bubble Review */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Paket Soal (Kunci Jawaban)
                  </label>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {EXAM_PACKET_CODES.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedPacket(code)}
                        className={`rounded-lg border py-1.5 text-xs font-bold transition-colors ${
                          selectedPacket === code
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    Kode: {activePacket.seedShort}
                  </p>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Filter Kelas
                  </label>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
                  >
                    <option value="Semua Kelas">Semua Kelas</option>
                    {activeClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Pilih / Verifikasi Siswa
                  </label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Pilih Siswa --</option>
                    {filteredStudents.map((stu) => (
                      <option key={stu.id} value={stu.id}>
                        {stu.name} ({stu.className} · {stu.nis})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Score Strip */}
              <div className="grid grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center">
                  <p className="text-[10px] font-bold text-emerald-700">BENAR</p>
                  <p className="font-mono text-xl font-bold text-emerald-900">
                    {answers.length > 0 ? gradingSummary.correctCount : '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-center">
                  <p className="text-[10px] font-bold text-red-700">SALAH</p>
                  <p className="font-mono text-xl font-bold text-red-900">
                    {answers.length > 0 ? gradingSummary.wrongCount : '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-[10px] font-bold text-slate-600">KOSONG</p>
                  <p className="font-mono text-xl font-bold text-slate-800">
                    {answers.length > 0 ? gradingSummary.unansweredCount : '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-900 bg-slate-900 p-3 text-center text-white">
                  <p className="text-[10px] font-bold text-emerald-400">NILAI</p>
                  <p className="font-mono text-xl font-bold">
                    {answers.length > 0 ? gradingSummary.score : '-'}
                  </p>
                </div>
              </div>

              {answers.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
                  <RefreshCw className="h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    Menunggu Hasil Scan Lembar Jawaban
                  </p>
                  <p className="mt-1 max-w-sm text-[11px] text-slate-500">
                    Ambil foto LJK lewat kamera atau unggah PDF/foto hasil scan. Seluruh
                    jawaban bulatan akan otomatis terdeteksi &amp; dicocokkan dengan kunci
                    Paket {selectedPacket}.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-800">
                      Review Jawaban Terdeteksi (Klik huruf untuk koreksi manual)
                    </span>
                    <span className="text-slate-500">
                      {gradingSummary.multipleCount > 0 && (
                        <strong className="mr-2 text-amber-700">
                          {gradingSummary.multipleCount} ganda
                        </strong>
                      )}
                      {gradingSummary.lowConfCount > 0 && (
                        <strong className="text-amber-700">
                          {gradingSummary.lowConfCount} perlu dicek
                        </strong>
                      )}
                    </span>
                  </div>

                  <div className="max-h-[300px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {gradingSummary.details.map(({ item, marked, conf, isCorrect }) => {
                        const rowTone =
                          marked === 'MULTIPLE'
                            ? 'border-amber-300 bg-amber-50'
                            : marked === 'EMPTY'
                              ? 'border-slate-200 bg-slate-50'
                              : isCorrect
                                ? 'border-emerald-200 bg-emerald-50/70'
                                : 'border-red-200 bg-red-50/60';
                        return (
                          <div
                            key={item.number}
                            className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] ${rowTone}`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 font-mono font-bold text-slate-700">
                                {item.number}.
                              </span>
                              <div className="flex items-center gap-0.5">
                                {ANSWER_LETTERS.map((ltr) => {
                                  const active = marked === ltr;
                                  return (
                                    <button
                                      key={ltr}
                                      type="button"
                                      onClick={() =>
                                        handleCycleAnswer(item.number, ltr)
                                      }
                                      className={`h-5 w-5 rounded-full border font-mono text-[10px] font-bold transition-colors ${
                                        active
                                          ? isCorrect
                                            ? 'border-emerald-700 bg-emerald-600 text-white'
                                            : 'border-red-700 bg-red-600 text-white'
                                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      {ltr}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  title="Kosongkan"
                                  onClick={() =>
                                    handleCycleAnswer(item.number, 'EMPTY')
                                  }
                                  className={`ml-0.5 rounded px-1 py-0.5 text-[9px] font-bold ${
                                    marked === 'EMPTY'
                                      ? 'bg-slate-700 text-white'
                                      : 'text-slate-400 hover:bg-slate-200'
                                  }`}
                                >
                                  —
                                </button>
                              </div>
                            </div>
                            <span
                              className={`font-mono text-[10px] font-bold ${
                                marked === 'MULTIPLE' || conf === 'low'
                                  ? 'text-amber-800'
                                  : isCorrect
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {marked === 'MULTIPLE'
                                ? 'GANDA'
                                : `Kunci:${item.correctLetter}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Sync Toggle & Save Actions */}
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={syncToPengetahuan}
                    onChange={(e) => setSyncToPengetahuan(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    Sekaligus simpan nilai ke <strong>Nilai Pengetahuan</strong>{' '}
                    rapor ({examSettings.targetSemester || payload.settings.activeSemester})
                  </span>
                </label>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={saving || answers.length === 0 || !selectedStudentId}
                    onClick={() => void handleSaveResult(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>
                      {saving
                        ? 'Menyimpan...'
                        : 'Simpan & Scan Lembar Berikutnya'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || answers.length === 0 || !selectedStudentId}
                    onClick={() => void handleSaveResult(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Simpan &amp; Tutup</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
