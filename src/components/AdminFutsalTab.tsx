import {
  Eye,
  EyeOff,
  FileSpreadsheet,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type {
  FutsalGenderCategory,
  FutsalRegistrationRecord,
} from '../types.ts';
import { DEFAULT_CLASSES } from '../utils/athleteAnalytics.ts';
import { exportFutsalRegistrationsToFile } from '../utils/excelHelper.ts';
import { matchesTextColumnFilter } from '../utils/tableFilter.ts';

interface AdminFutsalTabProps {
  registrations: FutsalRegistrationRecord[];
  availableClasses: string[];
  refreshing: boolean;
  saving: boolean;
  futsalMenuEnabled: boolean;
  savingVisibility?: boolean;
  onToggleVisibility: (nextVisible: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
  onSaveRegistration: (input: {
    id?: string;
    fullName: string;
    className: string;
    category: FutsalGenderCategory;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRegistration: (id: string) => Promise<void>;
}

function formatRegistrationDate(iso: string): string {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso.slice(0, 16).replace('T', ' ');
  }
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminFutsalTab({
  registrations,
  availableClasses,
  refreshing,
  saving,
  futsalMenuEnabled,
  savingVisibility = false,
  onToggleVisibility,
  onRefresh,
  onSaveRegistration,
  onDeleteRegistration,
}: AdminFutsalTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('Semua Kelas');
  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | FutsalGenderCategory
  >('ALL');
  const [colFilters, setColFilters] = useState<{
    fullName: string;
    className: string;
    category: 'ALL' | FutsalGenderCategory;
    createdAt: string;
    source: 'ALL' | 'admin' | 'public';
  }>({
    fullName: '',
    className: 'ALL',
    category: 'ALL',
    createdAt: '',
    source: 'ALL',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formFullName, setFormFullName] = useState('');
  const [formClassOption, setFormClassOption] = useState(
    availableClasses[0] || DEFAULT_CLASSES[0] || 'VII A'
  );
  const [formCustomClass, setFormCustomClass] = useState('');
  const [formCategory, setFormCategory] =
    useState<FutsalGenderCategory>('Putra');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const classOptions = useMemo(() => {
    const merged = new Set<string>([
      ...DEFAULT_CLASSES,
      ...availableClasses,
      ...registrations.map((r) => r.className),
    ]);
    return Array.from(merged).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [availableClasses, registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((item) => {
      if (classFilter !== 'Semua Kelas' && item.className !== classFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const matchName = item.fullName.toLowerCase().includes(q);
        const matchClass = item.className.toLowerCase().includes(q);
        const matchCat = item.category.toLowerCase().includes(q);
        if (!matchName && !matchClass && !matchCat) return false;
      }
      if (!matchesTextColumnFilter(item.fullName, colFilters.fullName)) {
        return false;
      }
      if (
        colFilters.className !== 'ALL' &&
        item.className !== colFilters.className
      ) {
        return false;
      }
      if (
        colFilters.category !== 'ALL' &&
        item.category !== colFilters.category
      ) {
        return false;
      }
      if (
        !matchesTextColumnFilter(
          formatRegistrationDate(item.createdAt),
          colFilters.createdAt
        )
      ) {
        return false;
      }
      if (colFilters.source !== 'ALL') {
        const isAdminSource = item.source === 'admin';
        if (colFilters.source === 'admin' && !isAdminSource) return false;
        if (colFilters.source === 'public' && isAdminSource) return false;
      }
      return true;
    });
  }, [registrations, classFilter, categoryFilter, searchQuery, colFilters]);

  const registrationClasses = useMemo(() => {
    return Array.from(new Set(registrations.map((r) => r.className))).sort(
      (a, b) => a.localeCompare(b, 'id', { numeric: true })
    );
  }, [registrations]);

  const hasColFilters =
    colFilters.fullName.trim() !== '' ||
    colFilters.className !== 'ALL' ||
    colFilters.category !== 'ALL' ||
    colFilters.createdAt.trim() !== '' ||
    colFilters.source !== 'ALL';

  const summaryCounts = useMemo(() => {
    const putra = filteredRegistrations.filter(
      (r) => r.category === 'Putra'
    ).length;
    const putri = filteredRegistrations.filter(
      (r) => r.category === 'Putri'
    ).length;
    return {
      total: filteredRegistrations.length,
      putra,
      putri,
    };
  }, [filteredRegistrations]);

  function openAddModal() {
    setEditingId(undefined);
    setFormFullName('');
    setFormClassOption(classOptions[0] || 'VII A');
    setFormCustomClass('');
    setFormCategory('Putra');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(item: FutsalRegistrationRecord) {
    setEditingId(item.id);
    setFormFullName(item.fullName);
    if (classOptions.includes(item.className)) {
      setFormClassOption(item.className);
      setFormCustomClass('');
    } else {
      setFormClassOption('__CUSTOM__');
      setFormCustomClass(item.className);
    }
    setFormCategory(item.category);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmitForm(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const effectiveClass =
      formClassOption === '__CUSTOM__'
        ? formCustomClass.trim()
        : formClassOption.trim();

    if (formFullName.trim().length < 2) {
      setFormError('Nama Lengkap wajib diisi minimal 2 huruf.');
      return;
    }
    if (!effectiveClass) {
      setFormError('Kelas wajib dipilih atau diisi.');
      return;
    }

    const res = await onSaveRegistration({
      id: editingId,
      fullName: formFullName.trim(),
      className: effectiveClass,
      category: formCategory,
    });
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan data pendataan Futsal.');
      return;
    }
    setModalOpen(false);
  }

  function handleExportExcel() {
    exportFutsalRegistrationsToFile({
      registrations,
      classFilter,
      categoryFilter,
      format: 'xlsx',
    });
  }

  return (
    <section className="mt-6 space-y-6">
      {/* Header & Action Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <Trophy className="h-4 w-4" />
              <span>Database Ekstrakurikuler Olahraga</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
              Database Pendataan Ekstrakurikuler Futsal
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Rekap otomatis pengisian formulir peserta Futsal (Nama Lengkap,
              Kelas, Putra/Putri) beserta menu edit data dan export Excel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>{refreshing ? 'Menyegarkan...' : 'Refresh Data'}</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Peserta</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Quick Visibility Bar */}
        <div
          className={`mt-5 flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
            futsalMenuEnabled
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-amber-300 bg-amber-50/80'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                futsalMenuEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
            >
              {futsalMenuEnabled ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-slate-900">
                  {futsalMenuEnabled
                    ? 'Halaman Ekskul Futsal Sedang TAMPIL di Portal & Akun Siswa'
                    : 'Halaman Ekskul Futsal Sedang DISEMBUNYIKAN (Hide)'}
                </p>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    futsalMenuEnabled
                      ? 'border border-emerald-300 bg-emerald-100 text-emerald-800'
                      : 'border border-amber-300 bg-amber-100 text-amber-800'
                  }`}
                >
                  {futsalMenuEnabled ? 'Aktif' : 'Mode Hide'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                {futsalMenuEnabled
                  ? 'Menu navigasi, formulir pendaftaran publik, dan tab Daftar Ekskul Futsal di Portal Siswa dapat diakses.'
                  : 'Menu navigasi, kartu pendaftaran publik, dan tab Daftar Ekskul Futsal di Portal Siswa disembunyikan sementara.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center">
            {futsalMenuEnabled ? (
              <button
                type="button"
                disabled={savingVisibility}
                onClick={() => void onToggleVisibility(false)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-100 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-200 disabled:opacity-60 sm:w-auto whitespace-nowrap"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>
                  {savingVisibility
                    ? 'Menyimpan...'
                    : 'Sembunyikan (Hide) Halaman Futsal'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={savingVisibility}
                onClick={() => void onToggleVisibility(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 sm:w-auto whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>
                  {savingVisibility
                    ? 'Menyimpan...'
                    : 'Tampilkan Kembali Halaman Futsal'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Pendaftar (Filter Aktif)</span>
              <Users className="h-4 w-4 text-slate-600" />
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summaryCounts.total}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
              <span>Futsal Putra</span>
              <Trophy className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
              {summaryCounts.putra}
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-medium text-sky-800">
              <span>Futsal Putri</span>
              <Trophy className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-sky-900 tabular-nums">
              {summaryCounts.putri}
            </p>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lengkap atau kelas..."
              aria-label="Cari peserta Futsal"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter kelas peserta Futsal"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="Semua Kelas">Semua Kelas</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              {(['ALL', 'Putra', 'Putri'] as const).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat === 'ALL' ? 'Semua' : cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Data List: Mobile Cards + Desktop Table */}
        <div className="mt-5">
          {registrations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-12 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Belum ada data pendataan ekstrakurikuler Futsal
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Siswa dapat mengisi formulir publik dari halaman utama atau Admin
                dapat menambahkan peserta secara manual.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Vertical Cards */}
              <div className="space-y-3 md:hidden">
                {filteredRegistrations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                    Tidak ada peserta Futsal yang sesuai dengan filter saat ini.
                  </div>
                ) : (
                  filteredRegistrations.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-semibold text-slate-400">
                          #{idx + 1} · {item.className}
                        </p>
                        <h3 className="mt-0.5 text-sm font-bold text-slate-900 break-words">
                          {item.fullName}
                        </h3>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          item.category === 'Putra'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-sky-50 text-sky-800 border border-sky-200'
                        }`}
                      >
                        {item.category}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{formatRegistrationDate(item.createdAt)}</span>
                      <span>
                        {item.source === 'admin'
                          ? 'Input Admin'
                          : 'Formulir Publik'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              void onDeleteRegistration(item.id).finally(() =>
                                setConfirmDeleteId(null)
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <span>Ya, Hapus</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <tr className="border-b border-slate-200">
                      <th className="px-4 py-3 w-12">No</th>
                      <th className="px-4 py-3">Nama Lengkap</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Putra / Putri</th>
                      <th className="px-4 py-3">Tanggal Daftar</th>
                      <th className="px-4 py-3">Sumber</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                    <tr className="border-b border-slate-200 bg-slate-100/80">
                      <th className="px-4 py-1.5" />
                      <th className="px-4 py-1.5">
                        <input
                          type="text"
                          value={colFilters.fullName}
                          onChange={(e) =>
                            setColFilters((p) => ({
                              ...p,
                              fullName: e.target.value,
                            }))
                          }
                          placeholder="Filter nama..."
                          aria-label="Filter kolom nama peserta futsal"
                          className="w-full min-w-[120px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                        />
                      </th>
                      <th className="px-4 py-1.5">
                        <select
                          value={colFilters.className}
                          onChange={(e) =>
                            setColFilters((p) => ({
                              ...p,
                              className: e.target.value,
                            }))
                          }
                          aria-label="Filter kolom kelas peserta futsal"
                          className="w-full min-w-[78px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="ALL">Semua</option>
                          {registrationClasses.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </th>
                      <th className="px-4 py-1.5">
                        <select
                          value={colFilters.category}
                          onChange={(e) =>
                            setColFilters((p) => ({
                              ...p,
                              category: e.target.value as
                                | 'ALL'
                                | FutsalGenderCategory,
                            }))
                          }
                          aria-label="Filter kolom kategori putra putri futsal"
                          className="w-full min-w-[80px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="ALL">Semua</option>
                          <option value="Putra">Putra</option>
                          <option value="Putri">Putri</option>
                        </select>
                      </th>
                      <th className="px-4 py-1.5">
                        <input
                          type="text"
                          value={colFilters.createdAt}
                          onChange={(e) =>
                            setColFilters((p) => ({
                              ...p,
                              createdAt: e.target.value,
                            }))
                          }
                          placeholder="Tgl / bulan..."
                          aria-label="Filter kolom tanggal daftar futsal"
                          className="w-full min-w-[95px] rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-normal text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                        />
                      </th>
                      <th className="px-4 py-1.5">
                        <select
                          value={colFilters.source}
                          onChange={(e) =>
                            setColFilters((p) => ({
                              ...p,
                              source: e.target.value as
                                | 'ALL'
                                | 'admin'
                                | 'public',
                            }))
                          }
                          aria-label="Filter kolom sumber pendaftaran futsal"
                          className="w-full min-w-[100px] rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-normal text-slate-800 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="ALL">Semua</option>
                          <option value="public">Formulir Publik</option>
                          <option value="admin">Input Admin</option>
                        </select>
                      </th>
                      <th className="px-4 py-1.5 text-right">
                        {hasColFilters && (
                          <button
                            type="button"
                            onClick={() =>
                              setColFilters({
                                fullName: '',
                                className: 'ALL',
                                category: 'ALL',
                                createdAt: '',
                                source: 'ALL',
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Reset
                          </button>
                        )}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredRegistrations.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-8 text-center text-xs text-slate-500"
                        >
                          Tidak ada peserta Futsal yang sesuai dengan filter kolom saat ini.
                        </td>
                      </tr>
                    ) : (
                      filteredRegistrations.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {item.fullName}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                          {item.className}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              item.category === 'Putra'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-sky-50 text-sky-800 border border-sky-200'
                            }`}
                          >
                            {item.category}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                          {formatRegistrationDate(item.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {item.source === 'admin'
                            ? 'Input Admin'
                            : 'Formulir Publik'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>

                            {confirmDeleteId === item.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => {
                                    void onDeleteRegistration(item.id).finally(
                                      () => setConfirmDeleteId(null)
                                    );
                                  }}
                                  className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                  Batal
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Futsal Participant Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="futsal-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  Pendataan Ekstrakurikuler Futsal
                </p>
                <h3
                  id="futsal-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  {editingId ? 'Edit Data Peserta Futsal' : 'Tambah Peserta Futsal'}
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal edit peserta Futsal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-futsal-name"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Nama Lengkap <span className="text-red-600">*</span>
                </label>
                <input
                  id="admin-futsal-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="Nama lengkap siswa"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-futsal-class"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Kelas <span className="text-red-600">*</span>
                </label>
                <select
                  id="admin-futsal-class"
                  value={formClassOption}
                  onChange={(e) => setFormClassOption(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {classOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Lainnya (Ketik Manual)</option>
                </select>
                {formClassOption === '__CUSTOM__' && (
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={formCustomClass}
                    onChange={(e) => setFormCustomClass(e.target.value)}
                    placeholder="Ketik kelas, misal: VII J"
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                )}
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-800">
                  Putra / Putri <span className="text-red-600">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  {(['Putra', 'Putri'] as const).map((cat) => {
                    const selected = formCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFormCategory(cat)}
                        className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editingId
                      ? 'Simpan Perubahan'
                      : 'Simpan Peserta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
