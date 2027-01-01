import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Search,
  Trash2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchAchievementMediaCloud } from '../lib/achievementStore.ts';
import type {
  AchievementRecord,
  GradeRecord,
  MaterialDefinition,
} from '../types.ts';
import {
  ACHIEVEMENT_TIERS,
  computeAchievementBonusMap,
  downloadAchievementGuideJpg,
} from '../utils/achievements.ts';

interface AdminAchievementsPanelProps {
  achievements: AchievementRecord[];
  grades: GradeRecord[];
  availableClasses: string[];
  availableSemesters: string[];
  activeSemester: string;
  schoolName: string;
  getMaterialsForSemester: (semester: string) => MaterialDefinition[];
  onApprove: (params: {
    record: AchievementRecord;
    overrideMaterialCode: string;
    adminNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onReject: (params: {
    record: AchievementRecord;
    adminNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (record: AchievementRecord) => Promise<{ ok: boolean; error?: string }>;
}

export function AdminAchievementsPanel({
  achievements,
  grades,
  availableClasses,
  availableSemesters,
  activeSemester,
  schoolName,
  getMaterialsForSemester,
  onApprove,
  onReject,
  onDelete,
}: AdminAchievementsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [reviewRecord, setReviewRecord] = useState<AchievementRecord | null>(null);
  const [overrideMaterialCode, setOverrideMaterialCode] = useState<string>('');
  const [adminNote, setAdminNote] = useState<string>('');
  const [certUrl, setCertUrl] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [loadingMedia, setLoadingMedia] = useState<boolean>(false);
  const [processing, setProcessing] = useState<boolean>(false);
  const [confirmDeleteRecord, setConfirmDeleteRecord] = useState<AchievementRecord | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<{ url: string; title: string } | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const summary = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    achievements.forEach((a) => {
      if (a.status === 'pending') pending += 1;
      else if (a.status === 'approved') approved += 1;
      else rejected += 1;
    });
    return {
      total: achievements.length,
      pending,
      approved,
      rejected,
    };
  }, [achievements]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return achievements.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (classFilter !== 'ALL' && item.className !== classFilter) return false;
      if (semesterFilter !== 'ALL' && item.semester !== semesterFilter) return false;
      if (q) {
        const hay = `${item.studentName} ${item.studentNis} ${item.className} ${item.title} ${item.categoryLabel} ${item.organizer} ${item.tierLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [achievements, statusFilter, classFilter, semesterFilter, searchQuery]);

  // Open review modal & load proof images
  useEffect(() => {
    let cancelled = false;
    if (!reviewRecord) {
      setCertUrl('');
      setPhotoUrl('');
      return;
    }
    setOverrideMaterialCode(reviewRecord.matchedMaterialCode || '');
    setAdminNote(reviewRecord.adminNote || '');
    setLoadingMedia(true);
    void Promise.all([
      fetchAchievementMediaCloud(reviewRecord.certificateAssetId),
      fetchAchievementMediaCloud(reviewRecord.photoAssetId),
    ])
      .then(([cert, photo]) => {
        if (!cancelled) {
          setCertUrl(cert);
          setPhotoUrl(photo);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMedia(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reviewRecord]);

  const reviewMaterials = useMemo(() => {
    if (!reviewRecord) return [];
    return getMaterialsForSemester(reviewRecord.semester);
  }, [reviewRecord, getMaterialsForSemester]);

  const reviewPreviewRows = useMemo(() => {
    if (!reviewRecord) return [];
    const bonusMap = computeAchievementBonusMap({
      points: reviewRecord.points,
      matchedMaterialCode: overrideMaterialCode,
      materialCodes: reviewMaterials.map((m) => m.code),
    });
    const prevBonuses = reviewRecord.appliedBonuses ?? {};

    return reviewMaterials.map((mat) => {
      const existingGrade = grades.find(
        (g) =>
          g.studentId === reviewRecord.studentId &&
          g.semester === reviewRecord.semester &&
          g.materialCode.toUpperCase() === mat.code.toUpperCase()
      );
      const currentScore =
        typeof existingGrade?.praktikScore === 'number'
          ? existingGrade.praktikScore
          : 0;
      const oldBonus = Number(prevBonuses[mat.code] ?? 0);
      const baseScore = Math.max(0, Math.min(100, currentScore - oldBonus));
      const newBonus = Number(bonusMap[mat.code] ?? 0);
      const projectedScore = Math.min(100, baseScore + newBonus);
      const isMatch =
        overrideMaterialCode.trim().length > 0 &&
        mat.code.toUpperCase() === overrideMaterialCode.trim().toUpperCase();
      return {
        code: mat.code,
        name: mat.name,
        hasExistingScore: typeof existingGrade?.praktikScore === 'number',
        baseScore,
        oldBonus,
        newBonus,
        projectedScore,
        isMatch,
      };
    });
  }, [reviewRecord, overrideMaterialCode, reviewMaterials, grades]);

  async function handleConfirmApprove() {
    if (!reviewRecord) return;
    setProcessing(true);
    setBanner(null);
    const res = await onApprove({
      record: reviewRecord,
      overrideMaterialCode,
      adminNote: adminNote.trim(),
    });
    setProcessing(false);
    if (!res.ok) {
      setBanner({
        type: 'error',
        text: res.error || 'Gagal mengonfirmasi prestasi & menerapkan nilai.',
      });
      return;
    }
    setBanner({
      type: 'success',
      text: `Prestasi "${reviewRecord.title}" milik ${reviewRecord.studentName} dikonfirmasi & poin otomatis diterapkan ke nilai keterampilan (${reviewRecord.semester}).`,
    });
    setReviewRecord(null);
  }

  async function handleConfirmReject() {
    if (!reviewRecord) return;
    setProcessing(true);
    setBanner(null);
    const res = await onReject({
      record: reviewRecord,
      adminNote: adminNote.trim() || 'Bukti prestasi belum sesuai. Silakan unggah ulang.',
    });
    setProcessing(false);
    if (!res.ok) {
      setBanner({
        type: 'error',
        text: res.error || 'Gagal menolak pengajuan prestasi.',
      });
      return;
    }
    setBanner({
      type: 'success',
      text: `Pengajuan "${reviewRecord.title}" milik ${reviewRecord.studentName} ditandai ditolak.`,
    });
    setReviewRecord(null);
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteRecord) return;
    setProcessing(true);
    setBanner(null);
    const res = await onDelete(confirmDeleteRecord);
    setProcessing(false);
    if (!res.ok) {
      setBanner({
        type: 'error',
        text: res.error || 'Gagal menghapus data prestasi.',
      });
      return;
    }
    setBanner({
      type: 'success',
      text: `Data prestasi "${confirmDeleteRecord.title}" telah dihapus.`,
    });
    setConfirmDeleteRecord(null);
    if (reviewRecord?.id === confirmDeleteRecord.id) {
      setReviewRecord(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
              <Trophy className="h-3.5 w-3.5" />
              <span>Manajemen Prestasi & Poin Keterampilan</span>
            </div>
            <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">
              Verifikasi Prestasi Kejuaraan Siswa
            </h2>
            <p className="text-xs text-slate-600">
              Konfirmasi sertifikat/medali & foto kejuaraan siswa. Poin otomatis masuk ke nilai
              keterampilan (<em>praktikScore</em>, maks. 100) sesuai semester aktif siswa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadAchievementGuideJpg({ schoolName, activeSemester })}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:self-auto"
          >
            <Download className="h-4 w-4 text-emerald-400" />
            <span>Unduh Panduan (JPG)</span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`rounded-xl border p-3 text-left transition-colors ${
              statusFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div className={`text-[11px] font-semibold ${statusFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
              Total Pengajuan
            </div>
            <div className="mt-1 font-display text-2xl font-bold">{summary.total}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`rounded-xl border p-3 text-left transition-colors ${
              statusFilter === 'pending'
                ? 'border-amber-600 bg-amber-500 text-white'
                : 'border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <div className={`text-[11px] font-semibold ${statusFilter === 'pending' ? 'text-amber-100' : 'text-amber-700'}`}>
              Menunggu Konfirmasi
            </div>
            <div className="mt-1 font-display text-2xl font-bold">{summary.pending}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('approved')}
            className={`rounded-xl border p-3 text-left transition-colors ${
              statusFilter === 'approved'
                ? 'border-emerald-700 bg-emerald-600 text-white'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
            }`}
          >
            <div className={`text-[11px] font-semibold ${statusFilter === 'approved' ? 'text-emerald-100' : 'text-emerald-700'}`}>
              Dikonfirmasi
            </div>
            <div className="mt-1 font-display text-2xl font-bold">{summary.approved}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('rejected')}
            className={`rounded-xl border p-3 text-left transition-colors ${
              statusFilter === 'rejected'
                ? 'border-rose-700 bg-rose-600 text-white'
                : 'border-rose-200 bg-rose-50 text-rose-950 hover:bg-rose-100'
            }`}
          >
            <div className={`text-[11px] font-semibold ${statusFilter === 'rejected' ? 'text-rose-100' : 'text-rose-700'}`}>
              Ditolak
            </div>
            <div className="mt-1 font-display text-2xl font-bold">{summary.rejected}</div>
          </button>
        </div>
      </section>

      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Tutup pesan"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa, NIS, kejuaraan, cabang..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-emerald-500"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu</option>
              <option value="approved">Dikonfirmasi</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none"
            >
              <option value="ALL">Semua Kelas</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium outline-none"
            >
              <option value="ALL">Semua Semester</option>
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* List Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <Award className="h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada pengajuan prestasi yang sesuai filter
            </p>
            <p className="text-xs text-slate-500">
              Siswa dapat mengunggah bukti prestasi melalui menu Prestasi di Portal Siswa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Kejuaraan & Cabang</th>
                  <th className="px-4 py-3">Tingkatan & Poin</th>
                  <th className="px-4 py-3">Materi Inti</th>
                  <th className="px-4 py-3">Semester</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{item.studentName}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.className} • NIS {item.studentNis}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.categoryLabel} • {item.organizer}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{item.tierLabel}</div>
                      <div className="text-[11px] font-semibold text-emerald-700">
                        +{item.points} poin (lainnya +{item.points / 2})
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.matchedMaterialCode ? (
                        <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {item.matchedMaterialName}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                          Bukan Materi Inti (½)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[11px] font-medium text-slate-700">
                      {item.semester}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          item.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.status === 'approved' ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Dikonfirmasi
                          </>
                        ) : item.status === 'rejected' ? (
                          <>
                            <XCircle className="h-3 w-3" />
                            Ditolak
                          </>
                        ) : (
                          <>
                            <Clock className="h-3 w-3" />
                            Menunggu
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReviewRecord(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{item.status === 'pending' ? 'Periksa' : 'Detail'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRecord(item)}
                          aria-label="Hapus prestasi"
                          title="Hapus prestasi"
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Compact Point Table Reference */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="text-xs font-bold text-slate-900">
          Acuan Tabel Poin Kejuaraan (1 – 10)
        </h3>
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
          {ACHIEVEMENT_TIERS.map((tier) => (
            <div
              key={tier.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
            >
              <span className="font-medium text-slate-700 truncate pr-2">
                {tier.id}. {tier.shortLabel}
              </span>
              <span className="font-bold text-emerald-700 shrink-0">
                +{tier.points} / +{tier.halfPoints}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Review & Confirm Modal */}
      {reviewRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Verifikasi Prestasi Siswa"
            className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">
                  Verifikasi Prestasi • {reviewRecord.studentName} ({reviewRecord.className})
                </h3>
                <p className="text-[11px] text-slate-300">
                  {reviewRecord.title} • {reviewRecord.semester}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewRecord(null)}
                aria-label="Tutup modal verifikasi"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 text-xs">
              {/* Info Grid */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Tingkatan & Poin</div>
                  <div className="mt-0.5 font-bold text-slate-900">
                    {reviewRecord.tierLabel}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700">
                    +{reviewRecord.points} poin (penuh) / +{reviewRecord.points / 2} (setengah)
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Penyelenggara & Tanggal</div>
                  <div className="mt-0.5 font-bold text-slate-900">
                    {reviewRecord.organizer || '-'}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {reviewRecord.eventDate || '-'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Cabang / Bidang</div>
                  <div className="mt-0.5 font-bold text-slate-900">
                    {reviewRecord.categoryLabel || '-'}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Diajukan: {new Date(reviewRecord.submittedAt).toLocaleString('id-ID')}
                  </div>
                </div>
              </div>

              {/* Proof Images */}
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { url: certUrl, title: 'Foto Sertifikat / Medali / Piala' },
                  { url: photoUrl, title: 'Foto Saat Mengikuti Kejuaraan' },
                ].map((proof) => (
                  <div key={proof.title} className="space-y-1.5">
                    <div className="font-bold text-slate-800">{proof.title}</div>
                    <button
                      type="button"
                      disabled={!proof.url}
                      onClick={() =>
                        proof.url && setLightboxUrl({ url: proof.url, title: proof.title })
                      }
                      className="group relative flex h-56 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                    >
                      {loadingMedia ? (
                        <span className="text-xs text-slate-500">Memuat foto bukti...</span>
                      ) : proof.url ? (
                        <>
                          <img
                            src={proof.url}
                            alt={proof.title}
                            className="h-full w-full object-contain transition-transform group-hover:scale-105"
                          />
                          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white">
                            <ExternalLink className="h-3 w-3" />
                            Perbesar
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-rose-500">Foto tidak ditemukan</span>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              {/* Admin Override Material Match */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-800">
                    Verifikasi Kesesuaian Materi Inti
                  </label>
                  <select
                    value={overrideMaterialCode}
                    onChange={(e) => setOverrideMaterialCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
                  >
                    <option value="">
                      Tidak Termasuk Materi Inti (Setengah Poin Semua Materi)
                    </option>
                    {reviewMaterials.map((mat) => (
                      <option key={mat.code} value={mat.code}>
                        Sesuai Materi: {mat.name} (+{reviewRecord.points} poin penuh)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-800">
                    Catatan Verifikasi Admin
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="Opsional (wajib diisi alasan jika ditolak)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Impact Preview Table */}
              <div className="overflow-hidden rounded-xl border border-emerald-200">
                <div className="bg-emerald-50 px-3.5 py-2 text-[11px] font-bold text-emerald-900">
                  Simulasi Dampak ke Nilai Keterampilan (Praktik) • {reviewRecord.semester} (Maks. 100)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-emerald-100 bg-white text-[11px] text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Materi Inti</th>
                        <th className="px-3 py-2 text-center">Nilai Dasar</th>
                        <th className="px-3 py-2 text-center">Bonus Prestasi</th>
                        <th className="px-3 py-2 text-center">Nilai Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reviewPreviewRows.map((row) => (
                        <tr key={row.code} className={row.isMatch ? 'bg-emerald-50/60' : 'bg-white'}>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {row.name}{' '}
                            {row.isMatch && (
                              <span className="ml-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                Penuh
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center font-mono text-slate-700">
                            {row.baseScore}
                            {!row.hasExistingScore && (
                              <span className="ml-1 text-[10px] text-slate-400">(baru)</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center font-mono font-bold text-emerald-700">
                            +{row.newBonus}
                          </td>
                          <td className="px-3 py-2 text-center font-mono font-bold text-slate-900">
                            {row.projectedScore}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleConfirmReject()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" />
                <span>Tolak Pengajuan</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setReviewRecord(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleConfirmApprove()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {processing ? 'Menyimpan...' : 'Konfirmasi & Masuk Nilai'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (No window.confirm) */}
      {confirmDeleteRecord && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Hapus Data Prestasi?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Hapus pengajuan <strong>{confirmDeleteRecord.title}</strong> milik{' '}
              <strong>{confirmDeleteRecord.studentName}</strong> beserta foto buktinya?
              {confirmDeleteRecord.status === 'approved' &&
                ' Bonus poin yang telah diterapkan akan dikembalikan (rollback).'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => setConfirmDeleteRecord(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {processing ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-slate-900 p-2 shadow-2xl"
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
              className="max-h-[80vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
