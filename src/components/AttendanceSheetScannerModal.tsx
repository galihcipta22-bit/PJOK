import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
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
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { auth } from '../lib/firebase.ts';
import type { AttendanceStatus, StudentRecord } from '../types.ts';

type ScannedRowStatus = AttendanceStatus | 'KOSONG' | 'RAGU';

interface ScannedRow {
  studentId: string;
  no: number;
  nis: string;
  name: string;
  className: string;
  status: ScannedRowStatus;
  confidence: 'high' | 'medium' | 'low';
  note: string;
}

interface ScanApiResponse {
  ok?: boolean;
  detectedClass?: string;
  detectedDate?: string;
  sheetQuality?: 'good' | 'fair' | 'poor';
  overallNote?: string;
  summary?: {
    totalRoster: number;
    detectedCount: number;
    hadir: number;
    izin: number;
    sakit: number;
    alpa: number;
    terlambat: number;
    kosong: number;
    ragu: number;
  };
  rows?: ScannedRow[];
  error?: string;
}

interface AttendanceSheetScannerModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  activeClasses: string[];
  students: StudentRecord[];
  defaultClassFilter: string;
  defaultDate: string;
  onApply: (params: {
    targetDate: string;
    targetClass: string;
    entries: Array<{ studentId: string; status: AttendanceStatus }>;
    mode: 'draft' | 'save';
  }) => Promise<void>;
}

const VALID_ATT_STATUSES = new Set<string>([
  'Hadir',
  'Izin',
  'Sakit',
  'Alpa',
  'Terlambat',
]);

async function prepareFileForScan(file: File): Promise<{
  mimeType: string;
  dataBase64: string;
  previewUrl: string | null;
  isPdf: boolean;
}> {
  const mime = (file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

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
    const base64 = dataUrl.replace(/^data:[^;]+;base64,/i, '');
    return {
      mimeType: 'application/pdf',
      dataBase64: base64,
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

  const maxDim = 1500;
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
    const fallbackMime = mime.startsWith('image/') ? mime : 'image/jpeg';
    return {
      mimeType: fallbackMime,
      dataBase64: rawDataUrl.replace(/^data:[^;]+;base64,/i, ''),
      previewUrl: rawDataUrl,
      isPdf: false,
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {
    mimeType: 'image/jpeg',
    dataBase64: compressedDataUrl.replace(/^data:[^;]+;base64,/i, ''),
    previewUrl: compressedDataUrl,
    isPdf: false,
  };
}

function getStatusBadgeClasses(status: ScannedRowStatus): string {
  switch (status) {
    case 'Hadir':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'Izin':
      return 'border-blue-300 bg-blue-50 text-blue-800';
    case 'Sakit':
      return 'border-amber-300 bg-amber-50 text-amber-800';
    case 'Alpa':
      return 'border-rose-300 bg-rose-50 text-rose-800';
    case 'Terlambat':
      return 'border-indigo-300 bg-indigo-50 text-indigo-800';
    case 'RAGU':
      return 'border-orange-300 bg-orange-50 text-orange-800';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-600';
  }
}

export function AttendanceSheetScannerModal({
  open,
  onClose,
  token,
  activeClasses,
  students,
  defaultClassFilter,
  defaultDate,
  onApply,
}: AttendanceSheetScannerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [targetClass, setTargetClass] = useState<string>(defaultClassFilter);
  const [targetDate, setTargetDate] = useState<string>(defaultDate);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [fileMimeType, setFileMimeType] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPdf, setIsPdf] = useState<boolean>(false);

  // Live camera / webcam / external USB camera states
  const [liveCameraActive, setLiveCameraActive] = useState<boolean>(false);
  const [startingCamera, setStartingCamera] = useState<boolean>(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const [scanning, setScanning] = useState<boolean>(false);
  const [committing, setCommitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [backendStatus, setBackendStatus] = useState<
    'checking' | 'ready' | 'no_key' | 'offline'
  >('checking');

  const [detectedMeta, setDetectedMeta] = useState<{
    detectedClass: string;
    detectedDate: string;
    sheetQuality: 'good' | 'fair' | 'poor';
    overallNote: string;
  } | null>(null);
  const [rows, setRows] = useState<ScannedRow[]>([]);
  const [filterOnlyNeedsCheck, setFilterOnlyNeedsCheck] = useState<boolean>(false);

  const stopLiveCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLiveCameraActive(false);
    setStartingCamera(false);
  }, []);

  const refreshVideoDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(cams);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const startLiveCamera = useCallback(
    async (opts?: { deviceId?: string; facing?: 'environment' | 'user' }) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol "Foto HP" atau "Pilih Foto / PDF".'
        );
        return;
      }

      stopLiveCamera();
      setErrorMsg('');
      setStartingCamera(true);

      const useDeviceId = opts?.deviceId ?? '';
      const useFacing = opts?.facing ?? facingMode;

      const buildConstraints = (exactDevice: boolean): MediaStreamConstraints => {
        const video: MediaTrackConstraints = {
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        };
        if (exactDevice && useDeviceId) {
          video.deviceId = { exact: useDeviceId };
        } else {
          video.facingMode = { ideal: useFacing };
        }
        return { video, audio: false };
      };

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(
            buildConstraints(Boolean(useDeviceId))
          );
        } catch {
          // Fallback with relaxed constraints for older webcams / USB cameras
          stream = await navigator.mediaDevices.getUserMedia({
            video: useDeviceId ? { deviceId: useDeviceId } : true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const activeTrack = stream.getVideoTracks()[0];
        const activeSettings = activeTrack?.getSettings?.();
        if (activeSettings?.deviceId) {
          setSelectedDeviceId(activeSettings.deviceId);
        }
        setLiveCameraActive(true);
        await refreshVideoDevices();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const lower = msg.toLowerCase();
        if (lower.includes('notallowed') || lower.includes('permission')) {
          setErrorMsg(
            'Izin kamera ditolak oleh browser. Aktifkan izin kamera pada ikon gembok di address bar, lalu coba lagi.'
          );
        } else if (lower.includes('notfound') || lower.includes('requested device')) {
          setErrorMsg(
            'Kamera atau webcam tidak terdeteksi. Pastikan kamera terpasang atau gunakan tombol "Pilih Foto / PDF".'
          );
        } else {
          setErrorMsg(
            'Gagal membuka kamera langsung. Pastikan tidak sedang dipakai aplikasi lain, atau gunakan tombol "Pilih Foto / PDF".'
          );
        }
        stopLiveCamera();
      } finally {
        setStartingCamera(false);
      }
    },
    [facingMode, refreshVideoDevices, stopLiveCamera]
  );

  // Attach MediaStream to <video> whenever active
  useEffect(() => {
    if (liveCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [liveCameraActive]);

  // Reset & cleanup stream when modal closes + check backend AI readiness
  useEffect(() => {
    let cancelled = false;
    if (open) {
      setTargetClass(defaultClassFilter);
      setTargetDate(defaultDate);
      setErrorMsg('');
      setBackendStatus('checking');
      void (async () => {
        try {
          const res = await fetch('/api/health', { cache: 'no-store' });
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || !ct.includes('application/json')) {
            if (!cancelled) setBackendStatus('offline');
            return;
          }
          const data = (await res.json()) as {
            ok?: boolean;
            aiConfigured?: boolean;
          };
          if (!cancelled) {
            if (data.ok && data.aiConfigured) setBackendStatus('ready');
            else if (data.ok) setBackendStatus('no_key');
            else setBackendStatus('offline');
          }
        } catch {
          if (!cancelled) setBackendStatus('offline');
        }
      })();
    } else {
      stopLiveCamera();
    }
    return () => {
      cancelled = true;
      stopLiveCamera();
    };
  }, [open, defaultClassFilter, defaultDate, stopLiveCamera]);

  // Keep target student roster sorted identically to the printed PDF
  const targetRoster = useMemo(() => {
    const filtered =
      targetClass === 'Semua Kelas'
        ? students
        : students.filter((s) => s.className === targetClass);
    return [...filtered]
      .sort((a, b) => {
        const classCmp = a.className.localeCompare(b.className, 'id');
        if (classCmp !== 0) return classCmp;
        return a.name.localeCompare(b.name, 'id');
      })
      .map((s, idx) => ({
        id: s.id,
        no: idx + 1,
        nis: s.nis,
        name: s.name,
        className: s.className,
      }));
  }, [students, targetClass]);

  const liveSummary = useMemo(() => {
    let hadir = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    let terlambat = 0;
    let kosong = 0;
    let ragu = 0;
    for (const r of rows) {
      if (r.status === 'Hadir') hadir++;
      else if (r.status === 'Izin') izin++;
      else if (r.status === 'Sakit') sakit++;
      else if (r.status === 'Alpa') alpa++;
      else if (r.status === 'Terlambat') terlambat++;
      else if (r.status === 'RAGU') ragu++;
      else kosong++;
    }
    return {
      total: rows.length,
      readyToSave: hadir + izin + sakit + alpa + terlambat,
      hadir,
      izin,
      sakit,
      alpa,
      terlambat,
      kosong,
      ragu,
    };
  }, [rows]);

  const visibleRows = useMemo(() => {
    if (!filterOnlyNeedsCheck) return rows;
    return rows.filter(
      (r) => r.status === 'KOSONG' || r.status === 'RAGU' || r.confidence === 'low'
    );
  }, [rows, filterOnlyNeedsCheck]);

  if (!open) return null;

  function handleCaptureFromLiveCamera() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMsg('Kamera belum siap. Tunggu sebentar hingga gambar tampil jelas.');
      return;
    }

    const maxDim = 1500;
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
    if (!ctx) {
      setErrorMsg('Gagal mengambil gambar dari kamera.');
      return;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(video, 0, 0, w, h);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const base64 = dataUrl.replace(/^data:[^;]+;base64,/i, '');

    stopLiveCamera();
    setErrorMsg('');
    setRows([]);
    setDetectedMeta(null);
    setSelectedFileName(`Foto_Kamera_${targetDate}.jpg`);
    setFileMimeType('image/jpeg');
    setFileBase64(base64);
    setPreviewUrl(dataUrl);
    setIsPdf(false);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopLiveCamera();
    setErrorMsg('');
    setRows([]);
    setDetectedMeta(null);

    try {
      const prepared = await prepareFileForScan(file);
      const approxBytes = Math.floor((prepared.dataBase64.length * 3) / 4);
      if (approxBytes > 9.5 * 1024 * 1024) {
        setErrorMsg(
          'Ukuran file terlalu besar setelah diproses (maksimal 9.5 MB). Silakan gunakan foto beresolusi lebih kecil atau scan PDF per halaman.'
        );
        return;
      }
      setSelectedFileName(file.name);
      setFileMimeType(prepared.mimeType);
      setFileBase64(prepared.dataBase64);
      setPreviewUrl(prepared.previewUrl);
      setIsPdf(prepared.isPdf);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat file lembar absen.'
      );
    }
  }

  async function handleRunScan() {
    if (!fileBase64 || !fileMimeType) {
      setErrorMsg('Pilih file atau ambil foto lembar absen manual terlebih dahulu.');
      return;
    }
    if (targetRoster.length === 0) {
      setErrorMsg('Tidak ada data siswa pada kelas yang dipilih.');
      return;
    }

    setScanning(true);
    setErrorMsg('');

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

      const res = await fetch('/api/admin/ai/scan-attendance-sheet', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mimeType: fileMimeType,
          dataBase64: fileBase64,
          targetClass,
          targetDate,
          students: targetRoster,
        }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        if (res.status === 413) {
          setErrorMsg(
            'Ukuran foto/PDF terlalu besar untuk dikirim ke server (HTTP 413). Kompres file lalu coba lagi.'
          );
        } else if (res.status === 502 || res.status === 503 || res.status === 504) {
          setErrorMsg(
            `Waktu proses server habis atau sedang sibuk (HTTP ${res.status}). Coba foto ulang lebih dekat & terang lalu scan kembali.`
          );
        } else {
          setErrorMsg(
            'Layanan pemindai AI tidak merespons dari URL ini. Pastikan membuka aplikasi melalui URL server backend yang aktif.'
          );
        }
        return;
      }

      const data = (await res.json()) as ScanApiResponse;
      if (!res.ok || !data.ok || !Array.isArray(data.rows)) {
        setErrorMsg(
          data.error ||
            'Gagal mendeteksi isi lembar absen. Pastikan foto terang dan tidak terpotong.'
        );
        return;
      }

      setRows(data.rows);
      setDetectedMeta({
        detectedClass: data.detectedClass || '',
        detectedDate: data.detectedDate || '',
        sheetQuality: data.sheetQuality || 'fair',
        overallNote: data.overallNote || '',
      });
      if (data.detectedDate && /^\d{4}-\d{2}-\d{2}$/.test(data.detectedDate)) {
        setTargetDate(data.detectedDate);
      }
      setFilterOnlyNeedsCheck(false);
    } catch {
      setErrorMsg(
        'Terjadi kesalahan jaringan saat memindai lembar absen. Silakan coba kembali.'
      );
    } finally {
      setScanning(false);
    }
  }

  function handleRowStatusChange(studentId: string, nextStatus: ScannedRowStatus) {
    setRows((prev) =>
      prev.map((row) =>
        row.studentId === studentId
          ? {
              ...row,
              status: nextStatus,
              confidence: 'high',
            }
          : row
      )
    );
  }

  function handleMarkEmptyAs(status: AttendanceStatus) {
    setRows((prev) =>
      prev.map((row) =>
        row.status === 'KOSONG' || row.status === 'RAGU'
          ? { ...row, status, confidence: 'high', note: row.note || 'Diisi manual' }
          : row
      )
    );
  }

  async function handleCommit(mode: 'draft' | 'save') {
    const entries = rows
      .filter((r) => VALID_ATT_STATUSES.has(r.status))
      .map((r) => ({
        studentId: r.studentId,
        status: r.status as AttendanceStatus,
      }));

    if (entries.length === 0) {
      setErrorMsg(
        'Belum ada siswa dengan status kehadiran valid (Hadir/Izin/Sakit/Alpa/Terlambat) untuk diterapkan.'
      );
      return;
    }

    setCommitting(true);
    setErrorMsg('');
    try {
      await onApply({
        targetDate,
        targetClass,
        entries,
        mode,
      });
      stopLiveCamera();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menerapkan hasil scan ke sistem.'
      );
    } finally {
      setCommitting(false);
    }
  }

  function resetAll() {
    stopLiveCamera();
    setSelectedFileName('');
    setFileMimeType('');
    setFileBase64('');
    setPreviewUrl(null);
    setIsPdf(false);
    setRows([]);
    setDetectedMeta(null);
    setErrorMsg('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Lembar Absen Manual"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-900 px-4 py-3.5 text-white sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <ScanLine className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold truncate">
                Scan Lembar Absen Manual (Kamera / Webcam / PDF)
              </h3>
              <p className="text-[11px] text-slate-300">
                Pindai langsung memakai kamera HP, webcam laptop, kamera USB eksternal, atau upload hasil scan PDF/foto.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopLiveCamera();
              onClose();
            }}
            disabled={scanning || committing}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-50"
            aria-label="Tutup modal scan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Target class & date selector */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Kelas Lembar Absen
              </label>
              <select
                value={targetClass}
                onChange={(e) => {
                  setTargetClass(e.target.value);
                  setRows([]);
                  setDetectedMeta(null);
                }}
                disabled={scanning || committing}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="Semua Kelas">
                  Semua Kelas ({students.length} siswa)
                </option>
                {activeClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls} ({students.filter((s) => s.className === cls).length} siswa)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">
                Tanggal Absensi
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                disabled={scanning || committing}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900"
              />
            </div>
            <div className="flex items-end">
              <div className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
                Acuan deteksi:{' '}
                <span className="font-bold">{targetRoster.length} siswa</span>
                {targetClass !== 'Semua Kelas' ? ` (Kelas ${targetClass})` : ''}
              </div>
            </div>
          </div>

          {backendStatus === 'offline' && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Server backend pemindai AI tidak terjangkau dari alamat URL ini. Pastikan Anda membuka aplikasi dari tautan development/server aktif agar fitur scan AI dapat berjalan.
              </span>
            </div>
          )}

          {backendStatus === 'no_key' && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Server backend aktif, tetapi kunci <strong>GEMINI_API_KEY</strong> belum terpasang di panel <strong>Settings &gt; Secrets</strong>.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Upload / Live Camera section */}
          {rows.length === 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 sm:p-5 text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {liveCameraActive ? (
                  <div className="w-full space-y-3">
                    {/* Device selector bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Video className="h-4 w-4 shrink-0 text-emerald-600" />
                        <select
                          value={selectedDeviceId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setSelectedDeviceId(nextId);
                            void startLiveCamera({ deviceId: nextId });
                          }}
                          className="w-full min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                          aria-label="Pilih kamera atau webcam"
                        >
                          {videoDevices.length === 0 ? (
                            <option value="">Kamera Default</option>
                          ) : (
                            videoDevices.map((dev, idx) => (
                              <option key={dev.deviceId || idx} value={dev.deviceId}>
                                {dev.label || `Kamera ${idx + 1}`}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextFacing =
                            facingMode === 'environment' ? 'user' : 'environment';
                          setFacingMode(nextFacing);
                          void startLiveCamera({ facing: nextFacing });
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        title="Tukar kamera depan/belakang"
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                        <span>Putar Kamera</span>
                      </button>
                    </div>

                    {/* Live viewfinder with 4 corner alignment markers */}
                    <div className="relative mx-auto w-full max-w-2xl overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="block max-h-[380px] w-full object-contain"
                      />
                      {/* Alignment corner guides matching the PDF's 4 black corner squares */}
                      <div className="pointer-events-none absolute inset-4">
                        <div className="absolute left-0 top-0 h-7 w-7 border-l-4 border-t-4 border-emerald-400 rounded-tl-md" />
                        <div className="absolute right-0 top-0 h-7 w-7 border-r-4 border-t-4 border-emerald-400 rounded-tr-md" />
                        <div className="absolute bottom-0 left-0 h-7 w-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-md" />
                        <div className="absolute bottom-0 right-0 h-7 w-7 border-b-4 border-r-4 border-emerald-400 rounded-br-md" />
                      </div>
                      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/75 px-3 py-1 text-[10px] font-medium text-white backdrop-blur-xs">
                        Sejajarkan 4 sudut hitam kertas di dalam bingkai hijau
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleCaptureFromLiveCamera}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Jepret Foto Lembar</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopLiveCamera}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <VideoOff className="h-4 w-4" />
                        <span>Tutup Kamera</span>
                      </button>
                    </div>
                  </div>
                ) : selectedFileName ? (
                  <div className="w-full space-y-3">
                    {isPdf ? (
                      <div className="mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left">
                        <FileUp className="h-7 w-7 shrink-0 text-emerald-700" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {selectedFileName}
                          </p>
                          <p className="text-[11px] text-emerald-700">
                            Dokumen PDF siap dipindai
                          </p>
                        </div>
                      </div>
                    ) : (
                      previewUrl && (
                        <div className="mx-auto max-h-72 max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
                          <img
                            src={previewUrl}
                            alt="Pratinjau lembar absen"
                            className="mx-auto max-h-68 w-auto rounded-lg object-contain"
                          />
                        </div>
                      )
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleRunScan}
                        disabled={scanning}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {scanning ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Memindai Lembar...</span>
                          </>
                        ) : (
                          <>
                            <ScanLine className="h-4 w-4" />
                            <span>Scan & Deteksi Kehadiran</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void startLiveCamera()}
                        disabled={scanning}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Foto Ulang</span>
                      </button>
                      <button
                        type="button"
                        onClick={resetAll}
                        disabled={scanning}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Ganti File</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 py-4">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                      <ScanLine className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Scan dengan Kamera / Webcam atau Upload PDF
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Mendukung kamera HP, webcam laptop, kamera USB eksternal, maupun file JPG/PNG/WEBP/PDF (maks. 9.5 MB)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void startLiveCamera()}
                        disabled={startingCamera}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {startingCamera ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Membuka Kamera...</span>
                          </>
                        ) : (
                          <>
                            <Video className="h-4 w-4" />
                            <span>Buka Kamera / Webcam</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <FileUp className="h-4 w-4" />
                        <span>Pilih Foto / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Kamera HP Native</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2.5">
                <p className="font-bold text-slate-900">Tips Agar Akurasi Maksimal</p>
                <ul className="space-y-1.5 text-[11px] leading-relaxed list-disc pl-4">
                  <li>Setiap kelas dicetak dalam <strong>1 halaman A4 penuh</strong> agar seluruh daftar siswa terbaca sekali foto.</li>
                  <li>Klik <strong>Buka Kamera / Webcam</strong> untuk memilih kamera HP, webcam laptop, atau kamera USB eksternal.</li>
                  <li>Pastikan <strong>4 kotak hitam di sudut kertas</strong> berada utuh di dalam frame dan cahaya cukup terang.</li>
                  <li>Gunakan pulpen hitam/biru pada kotak <strong>H / I/D / S / A</strong> lalu cek kembali hasil sebelum menyimpan.</li>
                </ul>
              </div>
            </div>
          )}

          {/* Review Table after scanning */}
          {rows.length > 0 && (
            <div className="space-y-3">
              {/* Detected meta banner */}
              <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Hasil Deteksi Lembar Absen
                    </span>
                    {detectedMeta?.detectedClass && (
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                        Header: {detectedMeta.detectedClass}
                      </span>
                    )}
                    {detectedMeta?.detectedDate && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 border border-slate-200">
                        {detectedMeta.detectedDate}
                      </span>
                    )}
                    {detectedMeta?.sheetQuality && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${
                          detectedMeta.sheetQuality === 'good'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : detectedMeta.sheetQuality === 'fair'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        Kualitas:{' '}
                        {detectedMeta.sheetQuality === 'good'
                          ? 'Jelas'
                          : detectedMeta.sheetQuality === 'fair'
                            ? 'Cukup'
                            : 'Kurang Jelas'}
                      </span>
                    )}
                  </div>
                  {detectedMeta?.overallNote && (
                    <p className="text-[11px] text-slate-600">
                      {detectedMeta.overallNote}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={resetAll}
                    disabled={committing}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Scan Ulang
                  </button>
                </div>
              </div>

              {/* KPI chips */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-emerald-700">Hadir</div>
                  <div className="font-mono text-base font-bold text-emerald-900">
                    {liveSummary.hadir}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-blue-700">Izin/Dispen</div>
                  <div className="font-mono text-base font-bold text-blue-900">
                    {liveSummary.izin}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-amber-700">Sakit</div>
                  <div className="font-mono text-base font-bold text-amber-900">
                    {liveSummary.sakit}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-rose-700">Alpa</div>
                  <div className="font-mono text-base font-bold text-rose-900">
                    {liveSummary.alpa}
                  </div>
                </div>
                <div className="rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-orange-700">Ragu</div>
                  <div className="font-mono text-base font-bold text-orange-900">
                    {liveSummary.ragu}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-slate-600">Kosong</div>
                  <div className="font-mono text-base font-bold text-slate-800">
                    {liveSummary.kosong}
                  </div>
                </div>
              </div>

              {/* Filter & quick helpers */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterOnlyNeedsCheck(false)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                      !filterOnlyNeedsCheck
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Semua ({rows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterOnlyNeedsCheck(true)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                      filterOnlyNeedsCheck
                        ? 'border-orange-600 bg-orange-600 text-white'
                        : 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100'
                    }`}
                  >
                    Perlu Cek (
                    {
                      rows.filter(
                        (r) =>
                          r.status === 'KOSONG' ||
                          r.status === 'RAGU' ||
                          r.confidence === 'low'
                      ).length
                    }
                    )
                  </button>
                </div>

                {liveSummary.kosong + liveSummary.ragu > 0 && (
                  <button
                    type="button"
                    onClick={() => handleMarkEmptyAs('Hadir')}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Isi Kosong/Ragu sebagai Hadir
                  </button>
                )}
              </div>

              {/* Editable results table */}
              <div className="max-h-[340px] overflow-x-auto overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-900 text-white">
                    <tr>
                      <th className="px-2.5 py-2 text-center w-10">No</th>
                      <th className="px-2.5 py-2">Siswa</th>
                      <th className="px-2.5 py-2 w-20 text-center">Kelas</th>
                      <th className="px-2.5 py-2 w-36">Status Terdeteksi</th>
                      <th className="px-2.5 py-2 w-24 text-center">Akurasi</th>
                      <th className="px-2.5 py-2">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-6 text-center text-xs text-slate-500"
                        >
                          Tidak ada baris yang perlu dicek ulang. Semua status terbaca jelas.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row) => (
                        <tr key={row.studentId} className="hover:bg-slate-50">
                          <td className="px-2.5 py-2 text-center font-mono text-[11px] font-semibold text-slate-600">
                            {row.no}
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="font-semibold text-slate-900">
                              {row.name}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              NISN: {row.nis || '-'}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-center font-semibold text-slate-700">
                            {row.className}
                          </td>
                          <td className="px-2.5 py-2">
                            <select
                              value={row.status}
                              onChange={(e) =>
                                handleRowStatusChange(
                                  row.studentId,
                                  e.target.value as ScannedRowStatus
                                )
                              }
                              className={`w-full rounded-lg border px-2 py-1 text-[11px] font-bold focus:outline-none ${getStatusBadgeClasses(
                                row.status
                              )}`}
                            >
                              <option value="Hadir">Hadir (H)</option>
                              <option value="Izin">Izin / Dispen (I/D)</option>
                              <option value="Sakit">Sakit (S)</option>
                              <option value="Alpa">Alpa (A)</option>
                              <option value="Terlambat">Terlambat</option>
                              <option value="RAGU">Ragu (Lewati)</option>
                              <option value="KOSONG">Kosong (Lewati)</option>
                            </select>
                          </td>
                          <td className="px-2.5 py-2 text-center">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold border ${
                                row.confidence === 'high'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : row.confidence === 'medium'
                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {row.confidence === 'high'
                                ? 'Tinggi'
                                : row.confidence === 'medium'
                                  ? 'Sedang'
                                  : 'Rendah'}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-[11px] text-slate-600">
                            {row.note || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="text-[11px] text-slate-600">
            {rows.length > 0 ? (
              <>
                Siap direkap:{' '}
                <strong className="text-slate-900">
                  {liveSummary.readyToSave} siswa
                </strong>{' '}
                (tanggal <span className="font-mono">{targetDate}</span>)
              </>
            ) : (
              'Buka kamera/webcam atau pilih foto/PDF lembar absen lalu klik Scan & Deteksi Kehadiran.'
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                stopLiveCamera();
                onClose();
              }}
              disabled={scanning || committing}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Tutup
            </button>
            {rows.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCommit('draft')}
                  disabled={committing || liveSummary.readyToSave === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Terapkan ke Form Manual</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCommit('save')}
                  disabled={committing || liveSummary.readyToSave === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {committing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Simpan & Rekap ({liveSummary.readyToSave})</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
