import {
  AlertCircle,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  ImagePlus,
  Info,
  Medal,
  RefreshCw,
  Sparkles,
  Trophy,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  fetchAchievementMediaCloud,
  submitStudentAchievementCloud,
  subscribeStudentAchievementsByNisCloud,
} from '../lib/achievementStore.ts';
import type {
  AchievementRecord,
  AchievementTierId,
  MaterialDefinition,
  StudentPortalPayload,
} from '../types.ts';
import {
  ACHIEVEMENT_TIERS,
  compressAchievementImageFile,
  computeAchievementBonusMap,
  computeSemesterSlug,
  downloadAchievementGuideJpg,
  getAchievementTier,
} from '../utils/achievements.ts';

interface StudentAchievementViewProps {
  student: StudentPortalPayload['student'];
  schoolName: string;
  activeSemester: string;
  activeMaterials: MaterialDefinition[];
}

export function StudentAchievementView({
  student,
  schoolName,
  activeSemester,
  activeMaterials,
}: StudentAchievementViewProps) {
  const [records, setRecords] = useState<AchievementRecord[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [certPreviewUrl, setCertPreviewUrl] = useState<string>('');
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');

  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [lightboxUrl, setLightboxUrl] = useState<{ url: string; title: string } | null>(null);

  // Form state
  const [title, setTitle] = useState<string>('');
  const [organizer, setOrganizer] = useState<string>('');
  const [eventDate, setEventDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [categoryLabel, setCategoryLabel] = useState<string>('');
  const [matchedMaterialCode, setMatchedMaterialCode] = useState<string>('');
  const [tierId, setTierId] = useState<AchievementTierId>(1);
  const [certDataUrl, setCertDataUrl] = useState<string>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [compressingCert, setCompressingCert] = useState<boolean>(false);
  const [compressingPhoto, setCompressingPhoto] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Live Camera / Webcam Capture State
  const [cameraTarget, setCameraTarget] = useState<'cert' | 'photo' | null>(null);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraStarting, setCameraStarting] = useState<boolean>(false);
  const [capturedPreview, setCapturedPreview] = useState<string>('');
  const [processingCapture, setProcessingCapture] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const closeCameraModal = useCallback(() => {
    stopCameraStream();
    setCameraTarget(null);
    setCameraError('');
    setCapturedPreview('');
    setCameraStarting(false);
    setProcessingCapture(false);
  }, [stopCameraStream]);

  useEffect(() => {
    if (!cameraTarget || capturedPreview) {
      stopCameraStream();
      return;
    }
    let cancelled = false;
    setCameraStarting(true);
    setCameraError('');

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser atau perangkat ini tidak mendukung akses kamera langsung. Gunakan tombol Upload Foto.'
        );
        setCameraStarting(false);
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: cameraFacing },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.name : '';
          if (msg === 'NotAllowedError' || msg === 'PermissionDeniedError') {
            setCameraError(
              'Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan tombol Upload Foto.'
            );
          } else if (msg === 'NotFoundError' || msg === 'DevicesNotFoundError') {
            setCameraError(
              'Kamera / webcam tidak ditemukan di perangkat ini. Gunakan tombol Upload Foto.'
            );
          } else {
            setCameraError(
              'Tidak dapat membuka kamera saat ini. Coba ulangi atau gunakan tombol Upload Foto.'
            );
          }
        }
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraTarget, cameraFacing, capturedPreview, stopCameraStream]);

  async function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Kamera belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }
    setProcessingCapture(true);
    setCameraError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung pengambilan gambar.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) throw new Error('Gagal menangkap foto dari kamera.');
      const file = new File([blob], `prestasi-${cameraTarget ?? 'foto'}.jpg`, {
        type: 'image/jpeg',
      });
      const compressed = await compressAchievementImageFile(file);
      setCapturedPreview(compressed);
      stopCameraStream();
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal mengambil foto dari kamera.'
      );
    } finally {
      setProcessingCapture(false);
    }
  }

  function handleConfirmCapturedPhoto() {
    if (!capturedPreview || !cameraTarget) return;
    if (cameraTarget === 'cert') {
      setCertDataUrl(capturedPreview);
    } else {
      setPhotoDataUrl(capturedPreview);
    }
    setFeedback(null);
    closeCameraModal();
  }

  useEffect(() => {
    setLoadingList(true);
    const unsub = subscribeStudentAchievementsByNisCloud(student.nis, (list) => {
      setRecords(list);
      setLoadingList(false);
    });
    return () => unsub();
  }, [student.nis]);

  const activeSemesterSlug = useMemo(
    () => computeSemesterSlug(activeSemester),
    [activeSemester]
  );

  const currentRecord = useMemo(
    () =>
      records.find((r) => r.semesterSlug === activeSemesterSlug) ?? null,
    [records, activeSemesterSlug]
  );

  const pastRecords = useMemo(
    () => records.filter((r) => r.semesterSlug !== activeSemesterSlug),
    [records, activeSemesterSlug]
  );

  useEffect(() => {
    let cancelled = false;
    if (!currentRecord) {
      setCertPreviewUrl('');
      setPhotoPreviewUrl('');
      return;
    }
    void fetchAchievementMediaCloud(currentRecord.certificateAssetId).then((url) => {
      if (!cancelled) setCertPreviewUrl(url);
    });
    void fetchAchievementMediaCloud(currentRecord.photoAssetId).then((url) => {
      if (!cancelled) setPhotoPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [currentRecord?.certificateAssetId, currentRecord?.photoAssetId, currentRecord]);

  const isUpgradeLocked = Boolean(
    currentRecord && currentRecord.status !== 'rejected' && currentRecord.points >= 20
  );
  const minRequiredPoints =
    currentRecord && currentRecord.status !== 'rejected' ? currentRecord.points : 0;

  // Ensure selected tierId always meets upgrade requirement when currentRecord loads
  useEffect(() => {
    if (minRequiredPoints > 0 && minRequiredPoints < 20) {
      const currentSelected = getAchievementTier(tierId);
      if (currentSelected.points <= minRequiredPoints) {
        const nextTier = ACHIEVEMENT_TIERS.find((t) => t.points > minRequiredPoints);
        if (nextTier) setTierId(nextTier.id);
      }
    }
  }, [minRequiredPoints, tierId]);

  const selectedTier = useMemo(() => getAchievementTier(tierId), [tierId]);
  const selectedMaterialObj = useMemo(
    () =>
      activeMaterials.find(
        (m) => m.code.toUpperCase() === matchedMaterialCode.trim().toUpperCase()
      ) ?? null,
    [activeMaterials, matchedMaterialCode]
  );

  const previewBonuses = useMemo(
    () =>
      computeAchievementBonusMap({
        points: selectedTier.points,
        matchedMaterialCode: selectedMaterialObj?.code ?? '',
        materialCodes: activeMaterials.map((m) => m.code),
      }),
    [selectedTier.points, selectedMaterialObj, activeMaterials]
  );

  async function handleImagePick(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'cert' | 'photo'
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    if (kind === 'cert') setCompressingCert(true);
    else setCompressingPhoto(true);

    try {
      const compressed = await compressAchievementImageFile(file);
      if (kind === 'cert') setCertDataUrl(compressed);
      else setPhotoDataUrl(compressed);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar.',
      });
    } finally {
      if (kind === 'cert') setCompressingCert(false);
      else setCompressingPhoto(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isUpgradeLocked) {
      setFeedback({
        type: 'error',
        text: 'Prestasi kamu sudah berada pada tingkatan tertinggi (Internasional, 20 poin) untuk semester ini.',
      });
      return;
    }

    if (minRequiredPoints > 0 && selectedTier.points <= minRequiredPoints) {
      setFeedback({
        type: 'error',
        text: `Pilih tingkatan kejuaraan yang lebih tinggi dari "${currentRecord?.tierLabel}" (${minRequiredPoints} poin).`,
      });
      return;
    }

    if (!title.trim() || !organizer.trim() || !categoryLabel.trim()) {
      setFeedback({
        type: 'error',
        text: 'Lengkapi nama kejuaraan, penyelenggara, dan cabang/bidang prestasi.',
      });
      return;
    }

    if (!certDataUrl || !photoDataUrl) {
      setFeedback({
        type: 'error',
        text: 'Wajib mengunggah kedua foto bukti: (1) Sertifikat/Medali/Piala dan (2) Foto saat mengikuti kejuaraan.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await submitStudentAchievementCloud({
        studentId: student.id,
        studentName: student.name,
        studentNis: student.nis,
        className: student.className,
        semester: activeSemester,
        title: title.trim(),
        organizer: organizer.trim(),
        eventDate,
        categoryLabel: categoryLabel.trim(),
        matchedMaterialCode: selectedMaterialObj?.code ?? '',
        matchedMaterialName: selectedMaterialObj?.name ?? 'Di Luar Materi Inti',
        tierId,
        certificateDataUrl: certDataUrl,
        photoDataUrl,
      });

      setTitle('');
      setOrganizer('');
      setCategoryLabel('');
      setMatchedMaterialCode('');
      setCertDataUrl('');
      setPhotoDataUrl('');
      setFeedback({
        type: 'success',
        text: currentRecord && currentRecord.status !== 'rejected'
          ? 'Pengajuan penggantian prestasi yang lebih tinggi berhasil dikirim. Menunggu konfirmasi guru.'
          : 'Bukti prestasi berhasil dikirim! Menunggu verifikasi guru untuk masuk ke nilai semester aktif.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah data prestasi.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-4 space-y-5 pb-20 md:pb-8">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
              <Trophy className="h-3.5 w-3.5" />
              <span>Prestasi & Kejuaraan Siswa • {activeSemester}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Upload Prestasi & Tambahan Poin Keterampilan
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-600">
              Unggah <strong>1 prestasi tertinggi</strong> yang kamu raih pada semester aktif ini
              (dapat diganti apabila meraih juara yang lebih tinggi lagi). Setelah dikonfirmasi guru,
              poin otomatis masuk ke nilai keterampilan (<em>praktik</em>) maksimal 100.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <span>Lihat Panduan</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadAchievementGuideJpg({ schoolName, activeSemester })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              <span>Unduh Panduan (JPG)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Current Submission Status Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Medal className="h-4 w-4 text-amber-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Status Prestasi Semester Aktif ({activeSemester})
            </h3>
          </div>
          {currentRecord && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                currentRecord.status === 'approved'
                  ? 'bg-emerald-100 text-emerald-800'
                  : currentRecord.status === 'rejected'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {currentRecord.status === 'approved' ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Dikonfirmasi (+{currentRecord.points} Poin)
                </>
              ) : currentRecord.status === 'rejected' ? (
                <>
                  <XCircle className="h-3.5 w-3.5" />
                  Ditolak — Bisa Upload Ulang
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Menunggu Konfirmasi
                </>
              )}
            </span>
          )}
        </div>

        {loadingList ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Memuat data prestasi...
          </p>
        ) : !currentRecord ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-xs text-slate-600">
            <Info className="h-5 w-5 shrink-0 text-slate-400" />
            <div>
              Belum ada prestasi yang diunggah pada <strong>{activeSemester}</strong>.
              Gunakan formulir di bawah ini jika kamu meraih juara atau bertanding di kejuaraan.
            </div>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  {currentRecord.title}
                </h4>
                <p className="mt-0.5 text-xs text-slate-600">
                  {currentRecord.organizer} • Tanggal lomba:{' '}
                  {currentRecord.eventDate || '-'}
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Tingkatan & Poin
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-slate-900">
                    {currentRecord.tierLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                    +{currentRecord.points} poin (sesuai) / +{currentRecord.points / 2} poin (lainnya)
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Cabang / Kategori Materi
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-slate-900">
                    {currentRecord.categoryLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-sky-700">
                    {currentRecord.matchedMaterialCode
                      ? `Materi Inti: ${currentRecord.matchedMaterialName}`
                      : 'Di luar materi inti (setengah poin semua materi)'}
                  </div>
                </div>
              </div>

              {currentRecord.adminNote && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    currentRecord.status === 'rejected'
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <span className="font-bold">Catatan Guru:</span>{' '}
                  {currentRecord.adminNote}
                </div>
              )}

              {currentRecord.status === 'approved' &&
                currentRecord.appliedBonuses &&
                Object.keys(currentRecord.appliedBonuses).length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <div className="text-[11px] font-bold text-emerald-900">
                      Tambahan Poin Nilai Keterampilan yang Sudah Masuk:
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(currentRecord.appliedBonuses).map(
                        ([code, bonus]) => {
                          const matName =
                            activeMaterials.find(
                              (m) => m.code.toUpperCase() === code.toUpperCase()
                            )?.name || code;
                          const isFull =
                            currentRecord.matchedMaterialCode &&
                            code.toUpperCase() ===
                              currentRecord.matchedMaterialCode.toUpperCase();
                          return (
                            <span
                              key={code}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                                isFull
                                  ? 'border-emerald-400 bg-emerald-600 text-white'
                                  : 'border-sky-200 bg-white text-sky-800'
                              }`}
                            >
                              {matName}: +{bonus}
                            </span>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {[
                {
                  url: certPreviewUrl,
                  label: 'Sertifikat / Medali / Piala',
                },
                {
                  url: photoPreviewUrl,
                  label: 'Foto Saat Kejuaraan',
                },
              ].map((img) => (
                <button
                  key={img.label}
                  type="button"
                  disabled={!img.url}
                  onClick={() =>
                    img.url && setLightboxUrl({ url: img.url, title: img.label })
                  }
                  className="group relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-center transition-colors hover:border-slate-400 disabled:cursor-default"
                >
                  {img.url ? (
                    <>
                      <img
                        src={img.url}
                        alt={img.label}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-slate-950/70 px-2 py-1 text-[10px] font-semibold text-white">
                        <span className="truncate">{img.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </span>
                    </>
                  ) : (
                    <span className="px-2 text-[11px] text-slate-400">
                      Memuat foto...
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Upload / Upgrade Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-emerald-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              {currentRecord && currentRecord.status !== 'rejected'
                ? 'Ganti dengan Prestasi yang Lebih Tinggi'
                : 'Formulir Upload Prestasi Baru'}
            </h3>
          </div>
          {currentRecord && currentRecord.status !== 'rejected' && !isUpgradeLocked && (
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 border border-amber-200">
              Wajib lebih tinggi dari {currentRecord.tierLabel} ({currentRecord.points} poin)
            </span>
          )}
        </div>

        {isUpgradeLocked ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-xs text-emerald-900">
            <Sparkles className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              Selamat! Prestasi semester ini sudah berada pada tingkatan tertinggi (
              <strong>Internasional • 20 poin</strong>). Tidak perlu mengunggah lagi
              sampai semester berikutnya.
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {feedback && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Kejuaraan / Kompetisi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: O2SN Cabang Atletik Lari 100m Putra"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Penyelenggara <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="Contoh: Disdikbud Kab. Ciamis / PBVSI"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tanggal Kejuaraan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cabang Olahraga / Bidang <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={categoryLabel}
                  onChange={(e) => setCategoryLabel(e.target.value)}
                  placeholder="Contoh: Atletik, Bola Voli, Pencak Silat"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kesesuaian dengan Materi Inti PJOK
                </label>
                <select
                  value={matchedMaterialCode}
                  onChange={(e) => setMatchedMaterialCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                >
                  <option value="">
                    Lainnya / Bukan Materi Inti (Setengah Poin Semua Materi)
                  </option>
                  {activeMaterials.map((mat) => (
                    <option key={mat.code} value={mat.code}>
                      Sesuai Materi: {mat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tingkatan & Hasil Juara <span className="text-rose-500">*</span>
                </label>
                <select
                  value={tierId}
                  onChange={(e) => setTierId(Number(e.target.value) as AchievementTierId)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                >
                  {ACHIEVEMENT_TIERS.map((tier) => {
                    const disabled = minRequiredPoints > 0 && tier.points <= minRequiredPoints;
                    return (
                      <option key={tier.id} value={tier.id} disabled={disabled}>
                        {tier.id}. {tier.label} — {tier.points} poin (lainnya: {tier.halfPoints} poin)
                        {disabled ? ' [Lebih rendah/sama]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Live Bonus Simulation Preview */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                <Award className="h-4 w-4 text-sky-600" />
                <span>Simulasi Tambahan Poin Nilai Keterampilan (Jika Dikonfirmasi)</span>
              </div>
              <p className="mt-1 text-[11px] text-sky-800">
                {selectedMaterialObj
                  ? `Materi inti "${selectedMaterialObj.name}" mendapat +${selectedTier.points} poin penuh, dan materi inti lainnya mendapat +${selectedTier.halfPoints} poin.`
                  : `Prestasi di luar kategori materi inti: seluruh materi inti mendapat setengah poin (+${selectedTier.halfPoints} poin).`}
              </p>
              {activeMaterials.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeMaterials.map((mat) => {
                    const pts = previewBonuses[mat.code] ?? selectedTier.halfPoints;
                    const isFull =
                      selectedMaterialObj &&
                      selectedMaterialObj.code.toUpperCase() === mat.code.toUpperCase();
                    return (
                      <span
                        key={mat.code}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                          isFull
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : 'border-sky-200 bg-white text-sky-800'
                        }`}
                      >
                        {mat.name}: +{pts}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Two Required Image Uploads */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Photo 1: Certificate / Medal / Trophy */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    1. Sertifikat / Medali / Piala <span className="text-rose-500">*</span>
                  </label>
                  <ImagePlus className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Unggah file foto atau ambil langsung dengan kamera HP / webcam.
                </p>

                {certDataUrl ? (
                  <div className="mt-2.5 space-y-2">
                    <img
                      src={certDataUrl}
                      alt="Pratinjau sertifikat"
                      className="h-36 w-full rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Ulang</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={compressingCert}
                          onChange={(e) => void handleImagePick(e, 'cert')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedback(null);
                          setCapturedPreview('');
                          setCameraFacing('environment');
                          setCameraTarget('cert');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Foto Ulang</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 bg-white px-2 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50/40">
                        <Upload className="h-5 w-5 text-emerald-600" />
                        <span className="text-[11px] font-semibold text-slate-800">
                          {compressingCert ? 'Mengompres...' : 'Upload Foto'}
                        </span>
                        <span className="text-[10px] text-slate-400">JPG / PNG / WebP</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={compressingCert}
                          onChange={(e) => void handleImagePick(e, 'cert')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={compressingCert}
                        onClick={() => {
                          setFeedback(null);
                          setCapturedPreview('');
                          setCameraFacing('environment');
                          setCameraTarget('cert');
                        }}
                        className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-emerald-300 bg-emerald-50/60 px-2 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-100/70 disabled:opacity-60"
                      >
                        <Camera className="h-5 w-5 text-emerald-700" />
                        <span className="text-[11px] font-semibold text-emerald-900">
                          Pakai Kamera
                        </span>
                        <span className="text-[10px] text-emerald-700">HP / Webcam</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Photo 2: Competition Photo */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    2. Foto Saat Mengikuti Kejuaraan <span className="text-rose-500">*</span>
                  </label>
                  <Camera className="h-4 w-4 text-sky-600" />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Unggah file foto atau ambil langsung dengan kamera HP / webcam.
                </p>

                {photoDataUrl ? (
                  <div className="mt-2.5 space-y-2">
                    <img
                      src={photoDataUrl}
                      alt="Pratinjau foto kejuaraan"
                      className="h-36 w-full rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Ulang</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={compressingPhoto}
                          onChange={(e) => void handleImagePick(e, 'photo')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedback(null);
                          setCapturedPreview('');
                          setCameraFacing('environment');
                          setCameraTarget('photo');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Foto Ulang</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 bg-white px-2 text-center transition-colors hover:border-sky-400 hover:bg-sky-50/40">
                        <Upload className="h-5 w-5 text-sky-600" />
                        <span className="text-[11px] font-semibold text-slate-800">
                          {compressingPhoto ? 'Mengompres...' : 'Upload Foto'}
                        </span>
                        <span className="text-[10px] text-slate-400">JPG / PNG / WebP</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={compressingPhoto}
                          onChange={(e) => void handleImagePick(e, 'photo')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={compressingPhoto}
                        onClick={() => {
                          setFeedback(null);
                          setCapturedPreview('');
                          setCameraFacing('environment');
                          setCameraTarget('photo');
                        }}
                        className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-sky-300 bg-sky-50/60 px-2 text-center transition-colors hover:border-sky-500 hover:bg-sky-100/70 disabled:opacity-60"
                      >
                        <Camera className="h-5 w-5 text-sky-700" />
                        <span className="text-[11px] font-semibold text-sky-900">
                          Pakai Kamera
                        </span>
                        <span className="text-[10px] text-sky-700">HP / Webcam</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500">
                Guru akan mengecek kesesuaian materi inti & keaslian bukti sebelum nilai diterapkan.
              </p>
              <button
                type="submit"
                disabled={submitting || compressingCert || compressingPhoto}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Mengunggah Bukti...'
                    : currentRecord && currentRecord.status !== 'rejected'
                      ? 'Kirim Penggantian Prestasi'
                      : 'Kirim Bukti Prestasi'}
                </span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Past Semester History */}
      {pastRecords.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Riwayat Prestasi Semester Sebelumnya
          </h3>
          <div className="mt-3 divide-y divide-slate-100">
            {pastRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">{rec.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {rec.semester} • {rec.tierLabel} (+{rec.points} poin)
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    rec.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : rec.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {rec.status === 'approved'
                    ? 'Dikonfirmasi'
                    : rec.status === 'rejected'
                      ? 'Ditolak'
                      : 'Menunggu'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Panduan Penguploadan Modal */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Panduan Penguploadan Prestasi"
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">
                  Panduan Penguploadan Prestasi Siswa
                </h3>
                <p className="text-[11px] text-slate-300">
                  {schoolName} • {activeSemester}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadAchievementGuideJpg({ schoolName, activeSemester })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh JPG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Tutup panduan"
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 text-xs text-slate-700">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                  <div className="font-bold text-emerald-900">
                    Aturan Pengajuan Semester
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-emerald-900">
                    <li>
                      Hanya <strong>1 prestasi tertinggi</strong> yang dapat diunggah setiap
                      semester aktif.
                    </li>
                    <li>
                      Jika meraih juara yang lebih tinggi lagi pada semester yang sama,
                      kamu <strong>boleh mengganti</strong> pengajuan sebelumnya.
                    </li>
                    <li>
                      Jika pengajuan ditolak guru, kamu dapat mengunggah ulang bukti yang
                      benar.
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <div className="font-bold text-amber-900">
                    Syarat 2 Foto Bukti Wajib
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-amber-900">
                    <li>
                      <strong>Foto Sertifikat / Medali / Piala:</strong> foto lurus, terang,
                      tidak blur, nama & peringkat terbaca.
                    </li>
                    <li>
                      <strong>Foto Saat Mengikuti Kejuaraan:</strong> dokumentasi asli saat
                      bertanding atau podium.
                    </li>
                    <li>
                      Format JPG, PNG, atau WebP (sistem mengompres otomatis).
                    </li>
                  </ul>
                </div>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5">
                <div className="font-bold text-sky-900">
                  Rumus Tambahan Poin Nilai Keterampilan (Otomatis)
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-sky-900">
                  • Jika prestasi <strong>sesuai dengan kategori materi inti</strong>{' '}
                  (contoh: prestasi Atletik), maka materi inti tersebut mendapat{' '}
                  <strong>poin penuh</strong> dan materi inti lainnya mendapat{' '}
                  <strong>setengah poin (½)</strong>.
                  <br />• Jika prestasi <strong>tidak termasuk kategori materi inti</strong>,
                  maka seluruh materi inti mendapat <strong>setengah poin (½)</strong>.
                  Nilai akhir keterampilan maksimal <strong>100</strong>.
                </p>
              </div>

              <div>
                <div className="mb-2 font-bold text-slate-900">
                  Rincian Poin Kejuaraan (1 – 10)
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-3 py-2">No</th>
                        <th className="px-3 py-2">Tingkatan & Hasil Juara</th>
                        <th className="px-3 py-2 text-center">Poin Penuh</th>
                        <th className="px-3 py-2 text-center">Setengah Poin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {ACHIEVEMENT_TIERS.map((tier) => (
                        <tr key={tier.id} className="odd:bg-white even:bg-slate-50">
                          <td className="px-3 py-2 font-bold text-slate-500">{tier.id}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {tier.label}
                          </td>
                          <td className="px-3 py-2 text-center font-bold text-emerald-700">
                            +{tier.points}
                          </td>
                          <td className="px-3 py-2 text-center font-semibold text-sky-700">
                            +{tier.halfPoints}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-slate-900 p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-white">
              <span>{lightboxUrl.title}</span>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                aria-label="Tutup pratinjau"
                className="rounded-lg p-1 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxUrl.url}
              alt={lightboxUrl.title}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Live Camera / Webcam Capture Modal */}
      {cameraTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-5"
          onClick={closeCameraModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              cameraTarget === 'cert'
                ? 'Ambil Foto Sertifikat / Medali / Piala'
                : 'Ambil Foto Saat Kejuaraan'
            }
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-slate-900 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
              <div>
                <h3 className="font-display text-sm font-bold">
                  {cameraTarget === 'cert'
                    ? 'Kamera: Sertifikat / Medali / Piala'
                    : 'Kamera: Foto Saat Kejuaraan'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {capturedPreview
                    ? 'Periksa hasil foto sebelum digunakan.'
                    : 'Arahkan kamera dengan pencahayaan cukup lalu tekan Ambil Foto.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCameraModal}
                aria-label="Tutup kamera"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden bg-black">
              {capturedPreview ? (
                <img
                  src={capturedPreview}
                  alt="Hasil jepretan kamera"
                  className="max-h-[58vh] w-full object-contain"
                />
              ) : cameraError ? (
                <div className="space-y-3 px-6 py-10 text-center">
                  <AlertCircle className="mx-auto h-8 w-8 text-amber-400" />
                  <p className="text-xs leading-relaxed text-slate-200">{cameraError}</p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500">
                    <Upload className="h-4 w-4" />
                    <span>Pilih / Kamera Bawaan HP</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => {
                        const target = cameraTarget;
                        closeCameraModal();
                        void handleImagePick(e, target);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`max-h-[58vh] w-full object-contain ${
                      cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                    }`}
                  />
                  {cameraStarting && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-xs font-medium text-slate-200">
                      Menyiapkan kamera...
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900 px-4 py-3.5">
              {capturedPreview ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCapturedPreview('')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>Ulangi Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCapturedPhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Gunakan Foto Ini</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() =>
                      setCameraFacing((prev) =>
                        prev === 'environment' ? 'user' : 'environment'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {cameraFacing === 'environment'
                        ? 'Kamera Belakang'
                        : 'Kamera Depan'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={cameraStarting || Boolean(cameraError) || processingCapture}
                    onClick={() => void handleCapturePhoto()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{processingCapture ? 'Memproses...' : 'Ambil Foto'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
