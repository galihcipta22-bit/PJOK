import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  MaterialDefinition,
  PjokScheduleDay,
  PjokScheduleEntry,
  SchoolSettings,
} from '../types.ts';
import { DEFAULT_CLASSES } from '../utils/athleteAnalytics.ts';
import {
  downloadPjokScheduleTemplate,
  exportPjokScheduleToFile,
  parsePjokScheduleSpreadsheetFile,
  type ParsedPjokScheduleImportResult,
} from '../utils/excelHelper.ts';
import {
  PJOK_SCHEDULE_DAYS,
  compareClassNames,
  getDayBadgeStyles,
  groupPjokSchedulesByClass,
} from '../utils/pjokSchedule.ts';

interface AdminScheduleTabProps {
  settings: SchoolSettings;
  schedules: PjokScheduleEntry[];
  availableClasses: string[];
  availableMaterials: MaterialDefinition[];
  scheduleMenuEnabled: boolean;
  savingSchedule: boolean;
  savingVisibility: boolean;
  refreshing: boolean;
  onToggleVisibility: (nextVisible: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
  onSaveEntry: (
    input: Partial<PjokScheduleEntry> & {
      className: string;
      day: PjokScheduleDay;
      startTime: string;
      endTime: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteEntry: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onImportEntries: (
    entries: PjokScheduleEntry[],
    mode: 'merge' | 'replace'
  ) => Promise<{
    ok: boolean;
    createdCount?: number;
    updatedCount?: number;
    error?: string;
  }>;
}

const VENUE_PRESETS = [
  'Lapangan Utama Sekolah',
  'Lapangan Basket / Voli',
  'GOR / Aula Olahraga',
  'GOR Bulu Tangkis',
  'Lintasan Lari / Stadion Mini',
  'Ruang Teori Kelas',
];

const PERIOD_PRESETS = [
  'Jam ke-1–2',
  'Jam ke-3–4',
  'Jam ke-5–6',
  'Jam ke-7–8',
  'Jam ke-1–3',
];

export function AdminScheduleTab({
  settings,
  schedules,
  availableClasses,
  availableMaterials,
  scheduleMenuEnabled,
  savingSchedule,
  savingVisibility,
  refreshing,
  onToggleVisibility,
  onRefresh,
  onSaveEntry,
  onDeleteEntry,
  onImportEntries,
}: AdminScheduleTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('Semua Kelas');
  const [dayFilter, setDayFilter] = useState<'ALL' | PjokScheduleDay>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formClassOption, setFormClassOption] = useState(
    availableClasses[0] || DEFAULT_CLASSES[0] || 'VII A'
  );
  const [formCustomClass, setFormCustomClass] = useState('');
  const [formDay, setFormDay] = useState<PjokScheduleDay>('Senin');
  const [formPeriodLabel, setFormPeriodLabel] = useState('Jam ke-1–2');
  const [formStartTime, setFormStartTime] = useState('07:00');
  const [formEndTime, setFormEndTime] = useState('08:20');
  const [formMaterialTopic, setFormMaterialTopic] = useState('');
  const [formVenue, setFormVenue] = useState('Lapangan Utama Sekolah');
  const [formTeacherName, setFormTeacherName] = useState(settings.teacherName);
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] =
    useState<ParsedPjokScheduleImportResult | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [parsingImport, setParsingImport] = useState(false);

  const classOptions = useMemo(() => {
    const merged = new Set<string>([
      ...DEFAULT_CLASSES,
      ...availableClasses,
      ...schedules.map((s) => s.className),
    ]);
    return Array.from(merged).filter(Boolean).sort(compareClassNames);
  }, [availableClasses, schedules]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((item) => {
      if (classFilter !== 'Semua Kelas' && item.className !== classFilter) {
        return false;
      }
      if (dayFilter !== 'ALL' && item.day !== dayFilter) {
        return false;
      }
      if (q) {
        const hay = [
          item.className,
          item.day,
          item.periodLabel,
          item.materialTopic || '',
          item.venue || '',
          item.teacherName || '',
          item.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schedules, classFilter, dayFilter, searchQuery]);

  const groupedByClass = useMemo(
    () => groupPjokSchedulesByClass(filteredEntries),
    [filteredEntries]
  );

  const statsSummary = useMemo(() => {
    const classSet = new Set(schedules.map((s) => s.className));
    const daySet = new Set(schedules.map((s) => s.day));
    return {
      totalSlots: schedules.length,
      totalClasses: classSet.size,
      totalDays: daySet.size,
      filteredSlots: filteredEntries.length,
    };
  }, [schedules, filteredEntries]);

  function openAddModal(presetClass?: string) {
    setEditingId(undefined);
    const chosenClass =
      presetClass && presetClass !== 'Semua Kelas'
        ? presetClass
        : classFilter !== 'Semua Kelas'
          ? classFilter
          : classOptions[0] || 'VII A';
    if (classOptions.includes(chosenClass)) {
      setFormClassOption(chosenClass);
      setFormCustomClass('');
    } else {
      setFormClassOption('__CUSTOM__');
      setFormCustomClass(chosenClass);
    }
    setFormDay(dayFilter !== 'ALL' ? dayFilter : 'Senin');
    setFormPeriodLabel('Jam ke-1–2');
    setFormStartTime('07:00');
    setFormEndTime('08:20');
    setFormMaterialTopic('');
    setFormVenue('Lapangan Utama Sekolah');
    setFormTeacherName(settings.teacherName);
    setFormNotes('Gunakan seragam olahraga & sepatu kets.');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(entry: PjokScheduleEntry) {
    setEditingId(entry.id);
    if (classOptions.includes(entry.className)) {
      setFormClassOption(entry.className);
      setFormCustomClass('');
    } else {
      setFormClassOption('__CUSTOM__');
      setFormCustomClass(entry.className);
    }
    setFormDay(entry.day);
    setFormPeriodLabel(entry.periodLabel || 'Jam ke-1–2');
    setFormStartTime(entry.startTime);
    setFormEndTime(entry.endTime);
    setFormMaterialTopic(entry.materialTopic || '');
    setFormVenue(entry.venue || '');
    setFormTeacherName(entry.teacherName || settings.teacherName);
    setFormNotes(entry.notes || '');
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

    if (!effectiveClass) {
      setFormError('Kelas wajib dipilih atau diisi.');
      return;
    }
    if (!formStartTime || !formEndTime) {
      setFormError('Jam mulai dan jam selesai wajib diisi.');
      return;
    }

    const res = await onSaveEntry({
      id: editingId,
      className: effectiveClass,
      day: formDay,
      periodLabel: formPeriodLabel.trim() || 'Jam ke-1–2',
      startTime: formStartTime,
      endTime: formEndTime,
      materialTopic: formMaterialTopic.trim(),
      venue: formVenue.trim(),
      teacherName: formTeacherName.trim(),
      notes: formNotes.trim(),
    });
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan jadwal pelajaran PJOK.');
      return;
    }
    setModalOpen(false);
  }

  function handleExportExcel() {
    exportPjokScheduleToFile({
      entries: schedules,
      classFilter,
      dayFilter,
      schoolName: settings.schoolName,
      format: 'xlsx',
    });
  }

  function handleDownloadTemplate() {
    downloadPjokScheduleTemplate({
      availableClasses: classOptions,
      teacherName: settings.teacherName,
    });
  }

  async function handleImportFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParsingImport(true);
    setImportError(null);
    try {
      const parsed = await parsePjokScheduleSpreadsheetFile(file, {
        availableClasses: classOptions,
        defaultTeacherName: settings.teacherName,
      });
      setImportFileName(file.name);
      setImportPreview(parsed);
    } catch {
      setImportError(
        'File Excel/CSV gagal dibaca. Pastikan format sesuai template jadwal PJOK.'
      );
    } finally {
      setParsingImport(false);
    }
  }

  async function handleConfirmImport() {
    if (!importPreview || importPreview.entries.length === 0) return;
    setImportError(null);
    const res = await onImportEntries(importPreview.entries, importMode);
    if (!res.ok) {
      setImportError(res.error || 'Gagal mengimpor jadwal pelajaran PJOK.');
      return;
    }
    setImportPreview(null);
    setImportFileName('');
  }

  return (
    <section className="mt-6 space-y-5">
      {/* Hidden Excel/CSV file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportFileSelected}
      />

      {/* Header & Action Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>Manajemen Jadwal Pembelajaran PJOK</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
              Jadwal Jam Pelajaran PJOK Per Kelas
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Atur jadwal jam pelajaran per kelas, ekspor &amp; impor Excel, serta
              kontrol visibilitas jadwal pada halaman publik.
            </p>
          </div>

          {/* Mobile: compact 5-icon grid fitting viewport with zero horizontal scroll; Desktop: labeled buttons */}
          <div className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void onRefresh()}
              title="Refresh Data Jadwal"
              aria-label="Refresh Data Jadwal"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">
                {refreshing ? 'Menyegarkan...' : 'Refresh'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              title="Unduh Template Excel Jadwal PJOK"
              aria-label="Unduh Template Excel Jadwal PJOK"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
            >
              <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Template</span>
            </button>

            <button
              type="button"
              disabled={parsingImport}
              onClick={() => fileInputRef.current?.click()}
              title="Impor Jadwal dari Excel (.xlsx/.csv)"
              aria-label="Impor Jadwal dari Excel"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
            >
              <Upload className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">
                {parsingImport ? 'Membaca...' : 'Impor Excel'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              title="Export Jadwal PJOK ke Excel (.xlsx)"
              aria-label="Export Jadwal PJOK ke Excel"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            <button
              type="button"
              onClick={() => openAddModal()}
              title="Tambah Jadwal Kelas"
              aria-label="Tambah Jadwal Kelas"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
            >
              <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Tambah Jadwal</span>
            </button>
          </div>
        </div>

        {/* Hide / Show Public Visibility Bar */}
        <div
          className={`mt-4 flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
            scheduleMenuEnabled
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-amber-300 bg-amber-50/80'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                scheduleMenuEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
            >
              {scheduleMenuEnabled ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-slate-900">
                  {scheduleMenuEnabled
                    ? 'Jadwal Pelajaran PJOK Sedang TAMPIL di Dashboard Publik'
                    : 'Jadwal Pelajaran PJOK Sedang DISEMBUNYIKAN (Hide)'}
                </p>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    scheduleMenuEnabled
                      ? 'border border-emerald-300 bg-emerald-100 text-emerald-800'
                      : 'border border-amber-300 bg-amber-100 text-amber-800'
                  }`}
                >
                  {scheduleMenuEnabled ? 'Tampil Publik' : 'Mode Hide'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                {scheduleMenuEnabled
                  ? 'Pengunjung halaman umum dan menu navigasi atas dapat melihat jadwal jam pelajaran PJOK per kelas.'
                  : 'Bagian jadwal PJOK dan tautan navigasinya pada halaman umum disembunyikan sementara dari pengunjung.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center">
            {scheduleMenuEnabled ? (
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
                    : 'Sembunyikan (Hide) dari Publik'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={savingVisibility}
                onClick={() => void onToggleVisibility(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 sm:w-auto whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>
                  {savingVisibility
                    ? 'Menyimpan...'
                    : 'Tampilkan Kembali di Publik'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Total Jam Terjadwal</span>
            <Clock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {statsSummary.totalSlots}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Kelas Terjadwal</span>
            <CalendarDays className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {statsSummary.totalClasses}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Hari Aktif PJOK</span>
            <BookOpen className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {statsSummary.totalDays}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Status Halaman Publik</span>
            {scheduleMenuEnabled ? (
              <Eye className="h-4 w-4 text-emerald-600" />
            ) : (
              <EyeOff className="h-4 w-4 text-amber-600" />
            )}
          </div>
          <p className="mt-1.5 font-display text-lg font-bold text-slate-900">
            {scheduleMenuEnabled ? 'Ditampilkan' : 'Disembunyikan'}
          </p>
        </div>
      </div>

      {importError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{importError}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="rounded p-1 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kelas, materi, lapangan, atau guru..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 md:col-span-7 md:flex md:items-center md:justify-end">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter Kelas"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none md:w-auto"
            >
              <option value="Semua Kelas">Semua Kelas</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>

            <select
              value={dayFilter}
              onChange={(e) =>
                setDayFilter(e.target.value as 'ALL' | PjokScheduleDay)
              }
              aria-label="Filter Hari"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none md:w-auto"
            >
              <option value="ALL">Semua Hari</option>
              {PJOK_SCHEDULE_DAYS.map((day) => (
                <option key={day} value={day}>
                  Hari {day}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Per-Class Schedule Grid */}
      {groupedByClass.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
          <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            Belum ada jadwal pelajaran PJOK yang sesuai filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik &ldquo;Tambah Jadwal&rdquo; atau impor jadwal dari file Excel (.xlsx).
          </p>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Jadwal Pertama</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groupedByClass.map((group) => (
            <article
              key={group.className}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden"
            >
              {/* Card Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-8 min-w-[3.25rem] items-center justify-center rounded-lg bg-slate-900 px-2.5 font-display text-xs font-bold text-white">
                    {group.className}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Kelas {group.className}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {group.items.length} sesi jadwal/minggu
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openAddModal(group.className)}
                  title={`Tambah sesi untuk Kelas ${group.className}`}
                  aria-label={`Tambah sesi untuk Kelas ${group.className}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {/* Sessions List */}
              <div className="divide-y divide-slate-100 p-3.5 space-y-3">
                {group.items.map((item, idx) => {
                  const badge = getDayBadgeStyles(item.day);
                  const isConfirmDelete = confirmDeleteId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={idx > 0 ? 'pt-3 space-y-2' : 'space-y-2'}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                            />
                            {item.day}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {item.periodLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit jadwal"
                            aria-label="Edit jadwal"
                            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {isConfirmDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingSchedule}
                                onClick={async () => {
                                  await onDeleteEntry(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-slate-200 px-1.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Hapus jadwal"
                              aria-label="Hapus jadwal"
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          {item.startTime} – {item.endTime} WIB
                        </span>
                      </div>

                      {item.materialTopic && (
                        <div className="flex items-start gap-1.5 text-xs text-slate-700">
                          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="font-medium leading-snug">
                            {item.materialTopic}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        {item.venue && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                            <span>{item.venue}</span>
                          </span>
                        )}
                        {item.teacherName && (
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3 w-3 shrink-0 text-slate-400" />
                            <span>{item.teacherName}</span>
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Schedule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Jadwal PJOK' : 'Tambah Jadwal PJOK'}
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-emerald-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingId
                    ? 'Edit Jadwal Pelajaran PJOK'
                    : 'Tambah Jadwal Pelajaran PJOK'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal jadwal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas / Rombel
                  </label>
                  <select
                    value={formClassOption}
                    onChange={(e) => setFormClassOption(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {classOptions.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Isi Kelas Lainnya</option>
                  </select>
                  {formClassOption === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={formCustomClass}
                      onChange={(e) => setFormCustomClass(e.target.value)}
                      placeholder="Contoh: VII D"
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Hari Pelajaran
                  </label>
                  <select
                    value={formDay}
                    onChange={(e) =>
                      setFormDay(e.target.value as PjokScheduleDay)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {PJOK_SCHEDULE_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Ke / Sesi
                  </label>
                  <input
                    type="text"
                    list="pjok-period-presets"
                    value={formPeriodLabel}
                    onChange={(e) => setFormPeriodLabel(e.target.value)}
                    placeholder="Jam ke-1–2"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  />
                  <datalist id="pjok-period-presets">
                    {PERIOD_PRESETS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Materi Fokus / Pokok Bahasan (Opsional)
                </label>
                <input
                  type="text"
                  list="pjok-material-presets"
                  value={formMaterialTopic}
                  onChange={(e) => setFormMaterialTopic(e.target.value)}
                  placeholder="Contoh: Atletik & Kebugaran Jasmani (TKJ)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
                <datalist id="pjok-material-presets">
                  {availableMaterials.map((m) => (
                    <option key={m.code} value={m.name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Lokasi / Lapangan
                  </label>
                  <input
                    type="text"
                    list="pjok-venue-presets"
                    value={formVenue}
                    onChange={(e) => setFormVenue(e.target.value)}
                    placeholder="Lapangan Utama Sekolah"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  />
                  <datalist id="pjok-venue-presets">
                    {VENUE_PRESETS.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Guru Pengajar
                  </label>
                  <input
                    type="text"
                    value={formTeacherName}
                    onChange={(e) => setFormTeacherName(e.target.value)}
                    placeholder={settings.teacherName}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Catatan Perlengkapan / Arahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Contoh: Wajib memakai pakaian olahraga & membawa botol minum."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingSchedule ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Preview Modal */}
      {importPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Impor Excel Jadwal PJOK"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pratinjau Impor Jadwal PJOK
                </h3>
                <p className="text-[11px] text-slate-500">
                  File: <span className="font-semibold">{importFileName}</span> ·{' '}
                  {importPreview.entries.length} baris valid dari{' '}
                  {importPreview.totalRowsScanned} baris
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                aria-label="Tutup pratinjau impor"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <span className="font-semibold text-slate-700">Mode Impor:</span>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  importMode === 'merge'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Gabungkan / Perbarui
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  importMode === 'replace'
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Ganti Semua Jadwal Lama
              </button>
            </div>

            {importPreview.invalidRows.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">
                  {importPreview.invalidRows.length} baris dilewati karena tidak valid:
                </p>
                <ul className="mt-1 max-h-20 list-disc overflow-y-auto pl-4 text-[11px]">
                  {importPreview.invalidRows.map((row) => (
                    <li key={row.rowNumber}>
                      Baris {row.rowNumber}: {row.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3 flex-1 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Hari</th>
                    <th className="px-3 py-2">Kelas</th>
                    <th className="px-3 py-2">Jam</th>
                    <th className="px-3 py-2">Materi &amp; Lokasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.entries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Tidak ada baris jadwal valid yang dapat diimpor.
                      </td>
                    </tr>
                  ) : (
                    importPreview.entries.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-800">
                          {item.day}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-900">
                          {item.className}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-700">
                          {item.periodLabel} ({item.startTime}–{item.endTime})
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          <div className="font-medium text-slate-800">
                            {item.materialTopic || '-'}
                          </div>
                          {item.venue && (
                            <div className="text-slate-500">{item.venue}</div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingSchedule || importPreview.entries.length === 0}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {savingSchedule
                    ? 'Mengimpor...'
                    : `Impor ${importPreview.entries.length} Jadwal`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
