import {
  BookMarked,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type {
  AiReferenceRecord,
  LessonPlanRecord,
  MaterialCode,
  MaterialDefinition,
  SchoolSettings,
  TeachingResourceGrade,
  TeachingResourceItem,
  TeachingResourceType,
} from '../types.ts';
import { LessonPlanBuilder } from './LessonPlanBuilder.tsx';
import {
  exportAiTeachingReferenceToPdf,
  exportTeachingResourcesToPdf,
} from '../utils/pdfExport.ts';
import {
  TEACHING_RESOURCE_GRADE_LABELS,
  TEACHING_RESOURCE_TYPE_LABELS,
  getOfficialDirectPdfUrl,
  sanitizeExternalUrl,
} from '../utils/teachingResources.ts';

interface AdminResourcesTabProps {
  settings: SchoolSettings;
  resources: TeachingResourceItem[];
  aiReferences: AiReferenceRecord[];
  availableMaterials: MaterialDefinition[];
  savingResource: boolean;
  lessonPlans: LessonPlanRecord[];
  savingLessonPlan: boolean;
  fallbackKkm?: number;
  onSaveResource: (
    input: Partial<TeachingResourceItem> & {
      title: string;
      url: string;
      bookType: TeachingResourceType;
      gradeLevel: TeachingResourceGrade;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteResource: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onResetDefaults: () => Promise<{ ok: boolean; error?: string }>;
  onAskAiReference: (params: {
    prompt: string;
    gradeLevel: TeachingResourceGrade;
    materialName?: string;
    topic?: string;
  }) => Promise<{ ok: boolean; record?: AiReferenceRecord; error?: string }>;
  onDeleteAiReference: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveLessonPlan: (
    plan: LessonPlanRecord
  ) => Promise<{ ok: boolean; plan?: LessonPlanRecord; error?: string }>;
  onDeleteLessonPlan: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onGenerateAiLessonPlan: (params: {
    gradeLevel: TeachingResourceGrade;
    materialCode?: string;
    materialName: string;
    materialDescription?: string;
    kktp?: number;
    duration: string;
    meetingCount: string;
    learningModel: string;
    customNotes?: string;
  }) => Promise<{ ok: boolean; draft?: LessonPlanRecord; error?: string }>;
}

const RESOURCE_TYPE_BADGES: Record<TeachingResourceType, string> = {
  BUKU_GURU: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  BUKU_SISWA: 'bg-sky-50 text-sky-700 border-sky-200',
  MODUL_AJAR: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PANDUAN: 'bg-amber-50 text-amber-800 border-amber-200',
  VIDEO: 'bg-rose-50 text-rose-700 border-rose-200',
  ARTIKEL: 'bg-slate-100 text-slate-700 border-slate-200',
};

const QUICK_AI_PROMPTS = [
  'Susun referensi modul ajar & aktivitas pemanasan bola voli kelas VIII (2 JP) lengkap dengan asesmen formatif.',
  'Rekomendasikan latihan kebugaran jasmani remaja SMP untuk meningkatkan daya tahan & kelincahan sesuai buku Kurikulum Merdeka.',
  'Buat ide permainan modifikasi atletik (lari estafet / lompat jauh) yang aman dan menyenangkan untuk kelas VII.',
  'Berikan referensi rubrik penilaian praktik & pengetahuan senam lantai guling depan untuk Fase D.',
];

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function SafeMarkdownContent({ text }: { text: string }) {
  const lines = String(text ?? '').split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700">
      {lines.map((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (headingMatch) {
          return (
            <h4
              key={idx}
              className="pt-2 font-display text-sm font-bold text-slate-900"
            >
              {headingMatch[1].replace(/\*\*/g, '')}
            </h4>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <p className="min-w-0 flex-1">{renderInlineBold(bulletMatch[1])}</p>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+[.)])\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="shrink-0 font-mono text-xs font-bold text-emerald-700">
                {numMatch[1]}
              </span>
              <p className="min-w-0 flex-1">{renderInlineBold(numMatch[2])}</p>
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export function AdminResourcesTab({
  settings,
  resources,
  aiReferences,
  availableMaterials,
  savingResource,
  lessonPlans,
  savingLessonPlan,
  fallbackKkm,
  onSaveResource,
  onDeleteResource,
  onResetDefaults,
  onAskAiReference,
  onDeleteAiReference,
  onSaveLessonPlan,
  onDeleteLessonPlan,
  onGenerateAiLessonPlan,
}: AdminResourcesTabProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'ai' | 'rpp'>('catalog');

  // Catalog filters
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | TeachingResourceGrade>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TeachingResourceType>('ALL');
  const [materialFilter, setMaterialFilter] = useState<string>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Resource modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TeachingResourceItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<TeachingResourceType>('BUKU_GURU');
  const [formGrade, setFormGrade] = useState<TeachingResourceGrade>('VII');
  const [formCurriculum, setFormCurriculum] = useState('Kurikulum Merdeka (Fase D)');
  const [formPublisher, setFormPublisher] = useState('Pusat Perbukuan Kemendikdasmen');
  const [formAuthor, setFormAuthor] = useState('');
  const [formYear, setFormYear] = useState(String(new Date().getFullYear()));
  const [formUrl, setFormUrl] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formMaterials, setFormMaterials] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // AI Assistant state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGrade, setAiGrade] = useState<TeachingResourceGrade>('SEMUA');
  const [aiMaterial, setAiMaterial] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selectedRefId, setSelectedRefId] = useState<string | null>(null);
  const [exportingAiId, setExportingAiId] = useState<string | null>(null);

  const materialNameMap = useMemo(
    () => new Map(availableMaterials.map((m) => [m.code, m.name])),
    [availableMaterials]
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((item) => {
      if (gradeFilter !== 'ALL' && item.gradeLevel !== gradeFilter && item.gradeLevel !== 'SEMUA') {
        return false;
      }
      if (typeFilter !== 'ALL' && item.bookType !== typeFilter) return false;
      if (materialFilter !== 'ALL' && !item.materialCodes.includes(materialFilter)) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.publisher} ${item.author ?? ''} ${item.description} ${item.curriculum}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, searchQuery, gradeFilter, typeFilter, materialFilter]);

  const activeAiRecord = useMemo(() => {
    if (selectedRefId) {
      return aiReferences.find((r) => r.id === selectedRefId) ?? aiReferences[0] ?? null;
    }
    return aiReferences[0] ?? null;
  }, [aiReferences, selectedRefId]);

  const counts = useMemo(
    () => ({
      total: resources.length,
      guru: resources.filter((r) => r.bookType === 'BUKU_GURU').length,
      siswa: resources.filter((r) => r.bookType === 'BUKU_SISWA').length,
      ai: aiReferences.length,
      rpp: lessonPlans.length,
    }),
    [resources, aiReferences, lessonPlans]
  );

  function openCreateModal() {
    setEditingItem(null);
    setFormTitle('');
    setFormType('BUKU_GURU');
    setFormGrade('VII');
    setFormCurriculum('Kurikulum Merdeka (Fase D)');
    setFormPublisher('Pusat Perbukuan Kemendikdasmen');
    setFormAuthor('');
    setFormYear(String(new Date().getFullYear()));
    setFormUrl('https://');
    setFormDescription('');
    setFormMaterials([]);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(item: TeachingResourceItem) {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormType(item.bookType);
    setFormGrade(item.gradeLevel);
    setFormCurriculum(item.curriculum);
    setFormPublisher(item.publisher);
    setFormAuthor(item.author ?? '');
    setFormYear(item.year);
    setFormUrl(item.url);
    setFormDescription(item.description);
    setFormMaterials(item.materialCodes ?? []);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmitResource(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanTitle = formTitle.trim();
    const safeUrl = sanitizeExternalUrl(formUrl);
    if (!cleanTitle) {
      setFormError('Judul buku atau sumber ajar wajib diisi.');
      return;
    }
    if (!safeUrl) {
      setFormError('URL wajib valid dan diawali dengan http:// atau https://.');
      return;
    }

    const res = await onSaveResource({
      ...(editingItem ? { id: editingItem.id, isDefault: editingItem.isDefault } : {}),
      title: cleanTitle,
      bookType: formType,
      gradeLevel: formGrade,
      curriculum: formCurriculum.trim() || 'Kurikulum Merdeka (Fase D)',
      publisher: formPublisher.trim() || 'Kemendikdasmen / Sumber Mandiri',
      author: formAuthor.trim() || undefined,
      year: formYear.trim() || String(new Date().getFullYear()),
      url: safeUrl,
      description: formDescription.trim(),
      materialCodes: formMaterials,
    });
    if (!res.ok) {
      setFormError(res.error || 'Gagal menyimpan sumber ajar.');
      return;
    }
    setModalOpen(false);
  }

  async function handleCopyUrl(item: TeachingResourceItem) {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleExportCatalogPdf() {
    setExportingPdf(true);
    try {
      const labelParts: string[] = [];
      if (gradeFilter !== 'ALL') labelParts.push(TEACHING_RESOURCE_GRADE_LABELS[gradeFilter]);
      if (typeFilter !== 'ALL') labelParts.push(TEACHING_RESOURCE_TYPE_LABELS[typeFilter]);
      if (materialFilter !== 'ALL') labelParts.push(materialNameMap.get(materialFilter as MaterialCode) || materialFilter);
      await exportTeachingResourcesToPdf({
        settings,
        resources: filteredResources,
        availableMaterials,
        filterLabel: labelParts.length > 0 ? labelParts.join(' · ') : 'Semua Jenjang & Tipe',
      });
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleAskSubmit(e: FormEvent) {
    e.preventDefault();
    const prompt = aiPrompt.trim();
    if (prompt.length < 4) {
      setAiError('Tuliskan pertanyaan atau kebutuhan bahan ajar minimal 4 karakter.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await onAskAiReference({
        prompt,
        gradeLevel: aiGrade,
        materialName: aiMaterial || undefined,
      });
      if (!res.ok) {
        setAiError(res.error || 'Gagal mendapatkan jawaban dari AI.');
        return;
      }
      if (res.record) {
        setSelectedRefId(res.record.id);
      }
      setAiPrompt('');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleExportSingleAiPdf(rec: AiReferenceRecord) {
    setExportingAiId(rec.id);
    try {
      await exportAiTeachingReferenceToPdf({
        settings,
        records: [rec],
        title: 'REFERENSI BAHAN AJAR PJOK (AI)',
      });
    } finally {
      setExportingAiId(null);
    }
  }

  async function handleExportAllAiPdf() {
    if (aiReferences.length === 0) return;
    setExportingAiId('ALL');
    try {
      await exportAiTeachingReferenceToPdf({
        settings,
        records: aiReferences,
        title: 'KUMPULAN REFERENSI AJAR PJOK (AI)',
      });
    } finally {
      setExportingAiId(null);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
              Perpustakaan & Kurikulum Merdeka (Fase D)
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
              Sumber Ajar & Asisten AI PJOK
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Katalog Buku Guru, Buku Siswa, tautan resmi Kemendikdasmen/SIBI, serta asisten AI untuk mencari referensi bahan ajar yang dapat diekspor ke PDF.
            </p>
          </div>

          {/* Sub-tab Switcher (icon-only on mobile, icon+text on desktop) */}
          <div className="inline-flex shrink-0 self-start rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('catalog')}
              title="Daftar Buku & Sumber Ajar"
              aria-label="Daftar Buku & Sumber Ajar"
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                subTab === 'catalog'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookMarked className="h-4 w-4" />
              <span className="hidden sm:inline">Buku & Sumber</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ai')}
              title="Tanya AI Referensi Ajar"
              aria-label="Tanya AI Referensi Ajar"
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                subTab === 'ai'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span className="hidden sm:inline">Tanya AI Referensi</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('rpp')}
              title="Pembuat RPP / Modul Ajar (Manual & AI)"
              aria-label="Pembuat RPP / Modul Ajar"
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                subTab === 'rpp'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">RPP / Modul Ajar</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Total Sumber
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
              {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-emerald-700 uppercase">
              Buku Guru
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-900">
              {counts.guru}
            </p>
          </div>
          <div className="rounded-xl border border-sky-200/70 bg-sky-50/70 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-sky-700 uppercase">
              Buku Siswa
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-sky-900">
              {counts.siswa}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-amber-800 uppercase">
              Arsip AI
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-amber-900">
              {counts.ai}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-3.5 py-2.5 sm:col-span-1">
            <span className="text-[10px] font-bold tracking-wider text-indigo-800 uppercase">
              RPP Tersimpan
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-indigo-900">
              {counts.rpp}
            </p>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: KATALOG BUKU & SUMBER */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul buku, penulis..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value as 'ALL' | TeachingResourceGrade)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                <option value="ALL">Semua Kelas</option>
                <option value="VII">Kelas VII</option>
                <option value="VIII">Kelas VIII</option>
                <option value="IX">Kelas IX</option>
                <option value="SEMUA">Lintas Kelas (Fase D)</option>
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TeachingResourceType)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                <option value="ALL">Semua Jenis Sumber</option>
                {(Object.keys(TEACHING_RESOURCE_TYPE_LABELS) as TeachingResourceType[]).map((t) => (
                  <option key={t} value={t}>
                    {TEACHING_RESOURCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>

              <select
                value={materialFilter}
                onChange={(e) => setMaterialFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                <option value="ALL">Semua Materi Inti</option>
                {availableMaterials.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleExportCatalogPdf()}
                disabled={exportingPdf || filteredResources.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                {exportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void onResetDefaults()}
                disabled={savingResource}
                title="Pulihkan buku resmi bawaan Kemendikdasmen"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Bawaan</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Sumber</span>
              </button>
            </div>
          </div>

          {filteredResources.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Tidak ada buku atau sumber ajar yang cocok
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ubah filter pencarian atau tambahkan tautan buku/modul ajar baru.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredResources.map((item) => {
                const safeHref = sanitizeExternalUrl(item.url);
                const directPdfHref = sanitizeExternalUrl(getOfficialDirectPdfUrl(item.id));
                const showSeparatePdf =
                  Boolean(directPdfHref) && directPdfHref !== safeHref;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-emerald-300"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${RESOURCE_TYPE_BADGES[item.bookType]}`}
                          >
                            {TEACHING_RESOURCE_TYPE_LABELS[item.bookType]}
                          </span>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {TEACHING_RESOURCE_GRADE_LABELS[item.gradeLevel]}
                          </span>
                          {item.isDefault && (
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                              Resmi
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit sumber ajar"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteResource(item.id)}
                            disabled={savingResource}
                            title="Hapus sumber ajar"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="mt-2.5 font-display text-sm font-bold leading-snug text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        {item.publisher}
                        {item.author ? ` · ${item.author}` : ''}
                        {item.year ? ` (${item.year})` : ''}
                      </p>

                      {item.description && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          {item.description}
                        </p>
                      )}

                      {item.materialCodes.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {item.materialCodes.slice(0, 5).map((code) => (
                            <span
                              key={code}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600"
                            >
                              {materialNameMap.get(code as MaterialCode) || code}
                            </span>
                          ))}
                          {item.materialCodes.length > 5 && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              +{item.materialCodes.length - 5} lagi
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="truncate font-mono text-[10px] text-slate-400 max-w-[180px] sm:max-w-[240px]">
                        {safeHref}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                        {showSeparatePdf && (
                          <a
                            href={directPdfHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka langsung file PDF resmi Kemendikdasmen"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                          >
                            <FileDown className="h-3 w-3" />
                            <span>PDF Resmi</span>
                          </a>
                        )}
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{showSeparatePdf ? 'Katalog Resmi' : 'Buka Buku'}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: TANYA AI REFERENSI AJAR */}
      {subTab === 'ai' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Prompt Composer */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={(e) => void handleAskSubmit(e)}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Tanya AI Referensi Ajar
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Selaras Kurikulum Merdeka Fase D (SMP)
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Jenjang Kelas
                  </label>
                  <select
                    value={aiGrade}
                    onChange={(e) => setAiGrade(e.target.value as TeachingResourceGrade)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  >
                    <option value="SEMUA">Semua Kelas (Fase D)</option>
                    <option value="VII">Kelas VII</option>
                    <option value="VIII">Kelas VIII</option>
                    <option value="IX">Kelas IX</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Materi Inti (Opsional)
                  </label>
                  <select
                    value={aiMaterial}
                    onChange={(e) => setAiMaterial(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  >
                    <option value="">Umum / Lintas Materi</option>
                    {availableMaterials.map((m) => (
                      <option key={m.code} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Pertanyaan / Kebutuhan Bahan Ajar
                </label>
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  placeholder="Contoh: Buatkan referensi aktivitas inti, diferensiasi gerak, dan rubrik penilaian untuk materi Bola Basket kelas VIII..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
                <div className="mt-1 flex justify-end text-[10px] text-slate-400">
                  {aiPrompt.length}/1000
                </div>
              </div>

              {aiError && (
                <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {aiError}
                </div>
              )}

              <button
                type="submit"
                disabled={aiLoading}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyusun Referensi...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Minta Referensi ke AI</span>
                  </>
                )}
              </button>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Contoh Pertanyaan Cepat
                </p>
                <div className="flex flex-col gap-1.5">
                  {QUICK_AI_PROMPTS.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAiPrompt(q)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] leading-snug text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </form>

            {/* Saved AI History List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h4 className="font-display text-xs font-bold text-slate-900">
                  Riwayat Referensi AI ({aiReferences.length})
                </h4>
                {aiReferences.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleExportAllAiPdf()}
                    disabled={exportingAiId === 'ALL'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {exportingAiId === 'ALL' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FileDown className="h-3 w-3" />
                    )}
                    <span>Export Semua PDF</span>
                  </button>
                )}
              </div>

              {aiReferences.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Belum ada catatan referensi AI tersimpan.
                </p>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {aiReferences.map((rec) => {
                    const isSelected = activeAiRecord?.id === rec.id;
                    return (
                      <div
                        key={rec.id}
                        className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                          isSelected
                            ? 'border-emerald-300 bg-emerald-50/70'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedRefId(rec.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {rec.topic}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {TEACHING_RESOURCE_GRADE_LABELS[rec.gradeLevel]} ·{' '}
                            {new Date(rec.createdAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteAiReference(rec.id)}
                          title="Hapus catatan AI"
                          className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Active AI Output Panel */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              {!activeAiRecord ? (
                <div className="py-16 text-center">
                  <Sparkles className="mx-auto h-9 w-9 text-emerald-500/70" />
                  <h3 className="mt-3 font-display text-sm font-bold text-slate-900">
                    Hasil Referensi AI Akan Tampil di Sini
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                    Ajukan pertanyaan seputar materi ajar, modul ajar, diferensiasi gerak, atau rubrik penilaian PJOK Kurikulum Merdeka. Anda dapat mengekspor hasilnya langsung ke PDF.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                          {TEACHING_RESOURCE_GRADE_LABELS[activeAiRecord.gradeLevel]}
                        </span>
                        {activeAiRecord.materialName && (
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {activeAiRecord.materialName}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                        {activeAiRecord.topic}
                      </h3>
                      <p className="mt-1 text-xs italic text-slate-500">
                        “{activeAiRecord.prompt}”
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExportSingleAiPdf(activeAiRecord)}
                      disabled={exportingAiId === activeAiRecord.id}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {exportingAiId === activeAiRecord.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileDown className="h-3.5 w-3.5" />
                      )}
                      <span>Export PDF</span>
                    </button>
                  </div>

                  <div className="mt-4">
                    <SafeMarkdownContent text={activeAiRecord.answer} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PEMBUAT RPP / MODUL AJAR (MANUAL & AI + PDF/WORD) */}
      {subTab === 'rpp' && (
        <LessonPlanBuilder
          settings={settings}
          availableMaterials={availableMaterials}
          lessonPlans={lessonPlans}
          savingLessonPlan={savingLessonPlan}
          fallbackKkm={fallbackKkm}
          onSaveLessonPlan={onSaveLessonPlan}
          onDeleteLessonPlan={onDeleteLessonPlan}
          onGenerateAiLessonPlan={onGenerateAiLessonPlan}
        />
      )}

      {/* Modal Tambah / Edit Sumber Ajar */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmitResource(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingItem ? 'Edit Buku / Sumber Ajar' : 'Tambah Buku / Sumber Ajar'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Judul Buku / Sumber Ajar *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  required
                  maxLength={180}
                  placeholder="Contoh: Buku Panduan Guru PJOK Kelas VII"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jenis Sumber
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as TeachingResourceType)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  >
                    {(Object.keys(TEACHING_RESOURCE_TYPE_LABELS) as TeachingResourceType[]).map((t) => (
                      <option key={t} value={t}>
                        {TEACHING_RESOURCE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jenjang Kelas
                  </label>
                  <select
                    value={formGrade}
                    onChange={(e) => setFormGrade(e.target.value as TeachingResourceGrade)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  >
                    {(Object.keys(TEACHING_RESOURCE_GRADE_LABELS) as TeachingResourceGrade[]).map((g) => (
                      <option key={g} value={g}>
                        {TEACHING_RESOURCE_GRADE_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Link / URL Buku Sumber (https://) *
                </label>
                <input
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  required
                  maxLength={1000}
                  placeholder="https://buku.kemendikdasmen.go.id/..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Penerbit
                  </label>
                  <input
                    type="text"
                    value={formPublisher}
                    onChange={(e) => setFormPublisher(e.target.value)}
                    maxLength={120}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tahun Terbit
                  </label>
                  <input
                    type="text"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    maxLength={32}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Penulis (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    maxLength={120}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Kurikulum
                  </label>
                  <input
                    type="text"
                    value={formCurriculum}
                    onChange={(e) => setFormCurriculum(e.target.value)}
                    maxLength={80}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Deskripsi Singkat
                </label>
                <textarea
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  rows={2}
                  maxLength={600}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  Terkait Materi Inti PJOK (Opsional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {availableMaterials.map((m) => {
                    const active = formMaterials.includes(m.code);
                    return (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() =>
                          setFormMaterials((prev) =>
                            active ? prev.filter((c) => c !== m.code) : [...prev, m.code]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {formError}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingResource}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingResource && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Simpan Sumber</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
