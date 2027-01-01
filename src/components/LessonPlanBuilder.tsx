import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  LessonPlanRecord,
  MaterialDefinition,
  SchoolSettings,
  TeachingResourceGrade,
} from '../types.ts';
import { exportLessonPlanToDocx, exportLessonPlanToPdf } from '../utils/lessonPlanExport.ts';
import {
  LESSON_PLAN_DURATIONS,
  LESSON_PLAN_MAX_LONG,
  LESSON_PLAN_MAX_MEDIUM,
  LESSON_PLAN_MAX_SHORT,
  LESSON_PLAN_MODELS,
  LESSON_PLAN_MODEL_DETAILS,
  createEmptyLessonPlanDraft,
  getLearningModelDetail,
  recommendLearningModelForMaterial,
} from '../utils/lessonPlans.ts';
import { TEACHING_RESOURCE_GRADE_LABELS } from '../utils/teachingResources.ts';

interface LessonPlanBuilderProps {
  settings: SchoolSettings;
  availableMaterials: MaterialDefinition[];
  lessonPlans: LessonPlanRecord[];
  savingLessonPlan: boolean;
  fallbackKkm?: number;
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

const SECTION_FIELDS: {
  key: keyof Pick<
    LessonPlanRecord,
    | 'profilPelajarPancasila'
    | 'facilities'
    | 'learningObjectives'
    | 'meaningfulUnderstanding'
    | 'openingActivity'
    | 'coreActivity'
    | 'closingActivity'
    | 'assessment'
    | 'enrichmentRemedial'
    | 'references'
  >;
  label: string;
  rows: number;
  maxLength: number;
  placeholder: string;
}[] = [
  {
    key: 'profilPelajarPancasila',
    label: 'A. Profil Pelajar Pancasila',
    rows: 2,
    maxLength: LESSON_PLAN_MAX_MEDIUM,
    placeholder: 'Contoh: Mandiri, Gotong Royong, Bernalar Kritis, dan Sportif',
  },
  {
    key: 'facilities',
    label: 'B. Sarana, Prasarana & Media',
    rows: 2,
    maxLength: LESSON_PLAN_MAX_MEDIUM,
    placeholder: 'Lapangan, bola, peluit, stopwatch, cone, LKPD, buku sumber...',
  },
  {
    key: 'learningObjectives',
    label: 'C. Tujuan Pembelajaran',
    rows: 4,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Tuliskan tujuan pembelajaran yang terukur sesuai Fase D...',
  },
  {
    key: 'meaningfulUnderstanding',
    label: 'D. Pemahaman Bermakna & Pertanyaan Pemantik',
    rows: 3,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Tuliskan pemahaman bermakna dan 2-3 pertanyaan pemantik...',
  },
  {
    key: 'openingActivity',
    label: 'E. Kegiatan Pendahuluan',
    rows: 4,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Salam, doa, presensi, apersepsi, penyampaian tujuan & KKTP, pemanasan...',
  },
  {
    key: 'coreActivity',
    label: 'F. Kegiatan Inti',
    rows: 8,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Langkah pembelajaran runtut sesuai sintaks model, variasi gerak, dan keselamatan kerja...',
  },
  {
    key: 'closingActivity',
    label: 'G. Kegiatan Penutup & Refleksi',
    rows: 4,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Pendinginan, refleksi bersama, umpan balik guru, rencana pertemuan berikutnya, doa...',
  },
  {
    key: 'assessment',
    label: 'H. Asesmen & Rubrik Penilaian',
    rows: 5,
    maxLength: LESSON_PLAN_MAX_LONG,
    placeholder: 'Asesmen sikap, pengetahuan, keterampilan praktik beserta rubrik skor...',
  },
  {
    key: 'enrichmentRemedial',
    label: 'I. Pengayaan & Remedial',
    rows: 3,
    maxLength: LESSON_PLAN_MAX_MEDIUM,
    placeholder: 'Tindak lanjut peserta didik di bawah KKTP dan di atas KKTP...',
  },
  {
    key: 'references',
    label: 'J. Daftar Pustaka / Referensi Sumber Ajar',
    rows: 3,
    maxLength: LESSON_PLAN_MAX_MEDIUM,
    placeholder: 'Buku Guru & Buku Siswa PJOK Kemendikdasmen / tautan sumber resmi...',
  },
];

export function LessonPlanBuilder({
  settings,
  availableMaterials,
  lessonPlans,
  savingLessonPlan,
  fallbackKkm = 78,
  onSaveLessonPlan,
  onDeleteLessonPlan,
  onGenerateAiLessonPlan,
}: LessonPlanBuilderProps) {
  const defaultMaterial = availableMaterials[0];

  // Generator / Quick Create Form State
  const [createMode, setCreateMode] = useState<'ai' | 'manual'>('ai');
  const [genMaterialCode, setGenMaterialCode] = useState<string>(defaultMaterial?.code ?? '');
  const [customMaterialName, setCustomMaterialName] = useState<string>('');
  const [genGrade, setGenGrade] = useState<TeachingResourceGrade>('VII');
  const [genDuration, setGenDuration] = useState<string>(LESSON_PLAN_DURATIONS[0]);
  const [genMeetingCount, setGenMeetingCount] = useState<string>('1 Pertemuan');
  const [genModel, setGenModel] = useState<string>(LESSON_PLAN_MODELS[0]);
  const [genKktp, setGenKktp] = useState<number>(
    typeof defaultMaterial?.kktp === 'number' ? Math.round(defaultMaterial.kktp) : fallbackKkm
  );
  const [genCustomNotes, setGenCustomNotes] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [modelGuideTarget, setModelGuideTarget] = useState<'generator' | 'editor' | null>(null);
  const [showModelDetail, setShowModelDetail] = useState<boolean>(true);
  const [showModelSyntax, setShowModelSyntax] = useState<boolean>(false);

  // Saved List State
  const [listSearch, setListSearch] = useState<string>('');

  // Active Editor State
  const [activeDraft, setActiveDraft] = useState<LessonPlanRecord>(() =>
    lessonPlans[0]
      ? { ...lessonPlans[0] }
      : createEmptyLessonPlanDraft({
          settings,
          material: defaultMaterial,
          gradeLevel: 'VII',
          fallbackKkm,
        })
  );
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [exportingType, setExportingType] = useState<'pdf' | 'docx' | null>(null);

  const selectedMaterialObj = useMemo(
    () => availableMaterials.find((m) => m.code === genMaterialCode),
    [availableMaterials, genMaterialCode]
  );

  const activeGenMaterialName = useMemo(
    () =>
      genMaterialCode === '__CUSTOM__'
        ? customMaterialName.trim()
        : selectedMaterialObj?.name ?? customMaterialName.trim(),
    [customMaterialName, genMaterialCode, selectedMaterialObj]
  );

  const genModelRecommendation = useMemo(
    () =>
      recommendLearningModelForMaterial(
        activeGenMaterialName,
        genMaterialCode === '__CUSTOM__' ? undefined : selectedMaterialObj?.description
      ),
    [activeGenMaterialName, genMaterialCode, selectedMaterialObj]
  );

  const genModelDetail = useMemo(() => getLearningModelDetail(genModel), [genModel]);

  const editorModelRecommendation = useMemo(
    () => recommendLearningModelForMaterial(activeDraft.materialName),
    [activeDraft.materialName]
  );

  const editorModelDetail = useMemo(
    () => getLearningModelDetail(activeDraft.learningModel),
    [activeDraft.learningModel]
  );

  // Keep KKTP synchronized when selecting another core material
  useEffect(() => {
    if (selectedMaterialObj && typeof selectedMaterialObj.kktp === 'number') {
      setGenKktp(Math.round(selectedMaterialObj.kktp));
    }
  }, [selectedMaterialObj]);

  const savedPlanIds = useMemo(() => new Set(lessonPlans.map((p) => p.id)), [lessonPlans]);

  const filteredPlans = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return lessonPlans;
    return lessonPlans.filter((p) =>
      `${p.title} ${p.materialName} ${p.gradeLevel} ${p.learningModel}`.toLowerCase().includes(q)
    );
  }, [lessonPlans, listSearch]);

  function updateDraftField<K extends keyof LessonPlanRecord>(key: K, value: LessonPlanRecord[K]) {
    setActiveDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setNotice(null);
  }

  function handleSelectSavedPlan(plan: LessonPlanRecord) {
    setActiveDraft({ ...plan });
    setIsDirty(false);
    setNotice(null);
  }

  function handleCreateManualDraft() {
    const matName =
      genMaterialCode === '__CUSTOM__'
        ? customMaterialName.trim()
        : selectedMaterialObj?.name ?? customMaterialName.trim();
    const customMat: MaterialDefinition | undefined =
      genMaterialCode === '__CUSTOM__'
        ? matName
          ? {
              code: 'CUSTOM',
              name: matName,
              kktp: genKktp,
            }
          : undefined
        : selectedMaterialObj;

    const draft = createEmptyLessonPlanDraft({
      settings,
      material: customMat,
      gradeLevel: genGrade,
      fallbackKkm: genKktp,
    });
    draft.duration = genDuration.trim() || LESSON_PLAN_DURATIONS[0];
    draft.meetingCount = genMeetingCount.trim() || '1 Pertemuan';
    draft.learningModel = genModel;
    draft.kktp = genKktp;
    if (matName && !draft.title) {
      draft.title = `RPP / Modul Ajar ${matName} (Kelas ${genGrade})`;
    }
    setActiveDraft(draft);
    setIsDirty(true);
    setEditorMode('edit');
    setNotice({
      type: 'success',
      text: 'Draft RPP manual siap diisi. Jangan lupa klik "Simpan RPP" setelah selesai.',
    });
  }

  async function handleGenerateAi() {
    const matName =
      genMaterialCode === '__CUSTOM__'
        ? customMaterialName.trim()
        : selectedMaterialObj?.name ?? customMaterialName.trim();

    if (matName.length < 2) {
      setNotice({
        type: 'error',
        text: 'Pilih Materi Inti PJOK atau tuliskan nama materi terlebih dahulu.',
      });
      return;
    }

    setGenerating(true);
    setNotice(null);
    try {
      const res = await onGenerateAiLessonPlan({
        gradeLevel: genGrade,
        materialCode: genMaterialCode && genMaterialCode !== '__CUSTOM__' ? genMaterialCode : undefined,
        materialName: matName,
        materialDescription: selectedMaterialObj?.description || undefined,
        kktp: genKktp,
        duration: genDuration.trim() || LESSON_PLAN_DURATIONS[0],
        meetingCount: genMeetingCount.trim() || '1 Pertemuan',
        learningModel: genModel,
        customNotes: genCustomNotes.trim() || undefined,
      });

      if (!res.ok || !res.draft) {
        setNotice({
          type: 'error',
          text: res.error || 'Gagal membuat RPP otomatis dengan AI. Silakan coba kembali.',
        });
        return;
      }

      setActiveDraft(res.draft);
      setIsDirty(true);
      setEditorMode('edit');
      setNotice({
        type: 'success',
        text: 'RPP berhasil dibuat otomatis oleh AI. Silakan tinjau, sesuaikan bila perlu, lalu klik "Simpan RPP".',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveActive() {
    if (!activeDraft.title.trim()) {
      setNotice({ type: 'error', text: 'Judul RPP / Modul Ajar wajib diisi.' });
      return;
    }
    if (!activeDraft.materialName.trim()) {
      setNotice({ type: 'error', text: 'Nama Materi Inti wajib diisi.' });
      return;
    }
    setNotice(null);
    const res = await onSaveLessonPlan({
      ...activeDraft,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error || 'Gagal menyimpan RPP.' });
      return;
    }
    if (res.plan) {
      setActiveDraft(res.plan);
    }
    setIsDirty(false);
    setNotice({
      type: 'success',
      text: 'RPP / Modul Ajar berhasil disimpan dan siap diekspor ke PDF atau Word.',
    });
  }

  function handleDuplicatePlan(plan: LessonPlanRecord) {
    const now = new Date().toISOString();
    setActiveDraft({
      ...plan,
      id: `rpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${plan.title} (Salinan)`.slice(0, LESSON_PLAN_MAX_SHORT),
      createdAt: now,
      updatedAt: now,
    });
    setIsDirty(true);
    setEditorMode('edit');
    setNotice({
      type: 'success',
      text: 'Salinan draft RPP dibuat. Klik "Simpan RPP" untuk menyimpan sebagai dokumen baru.',
    });
  }

  async function handleDeleteSaved(plan: LessonPlanRecord) {
    const res = await onDeleteLessonPlan(plan.id);
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error || 'Gagal menghapus RPP.' });
      return;
    }
    if (activeDraft.id === plan.id) {
      const remaining = lessonPlans.filter((p) => p.id !== plan.id);
      if (remaining[0]) {
        setActiveDraft({ ...remaining[0] });
        setIsDirty(false);
      } else {
        setActiveDraft(
          createEmptyLessonPlanDraft({
            settings,
            material: defaultMaterial,
            gradeLevel: 'VII',
            fallbackKkm,
          })
        );
        setIsDirty(false);
      }
    }
    setNotice({ type: 'success', text: `RPP "${plan.title}" berhasil dihapus.` });
  }

  async function handleExportPdf(plan: LessonPlanRecord) {
    if (!plan.title.trim() || !plan.materialName.trim()) {
      setNotice({ type: 'error', text: 'Lengkapi Judul RPP dan Materi Inti sebelum export PDF.' });
      return;
    }
    setExportingType('pdf');
    try {
      await exportLessonPlanToPdf(plan, settings);
      setNotice({ type: 'success', text: 'File PDF RPP / Modul Ajar berhasil diunduh.' });
    } catch {
      setNotice({ type: 'error', text: 'Gagal membuat file PDF. Silakan coba kembali.' });
    } finally {
      setExportingType(null);
    }
  }

  async function handleExportDocx(plan: LessonPlanRecord) {
    if (!plan.title.trim() || !plan.materialName.trim()) {
      setNotice({ type: 'error', text: 'Lengkapi Judul RPP dan Materi Inti sebelum export Word.' });
      return;
    }
    setExportingType('docx');
    try {
      await exportLessonPlanToDocx(plan, settings);
      setNotice({ type: 'success', text: 'File Word (.docx) RPP / Modul Ajar berhasil diunduh.' });
    } catch {
      setNotice({ type: 'error', text: 'Gagal membuat file Word (.docx). Silakan coba kembali.' });
    } finally {
      setExportingType(null);
    }
  }

  const isSaved = savedPlanIds.has(activeDraft.id);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left Column: Generator / New Draft + Saved RPP List */}
      <div className="min-w-0 space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Pembuat RPP / Modul Ajar
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Buat manual atau generate otomatis dengan AI berbasis Materi Inti & KKTP.
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setCreateMode('ai')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                createMode === 'ai'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generate AI</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateMode('manual')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                createMode === 'manual'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Buat Manual</span>
            </button>
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Materi Inti PJOK</label>
              <select
                value={genMaterialCode}
                onChange={(e) => setGenMaterialCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                {availableMaterials.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} {typeof m.kktp === 'number' ? `(KKTP ${Math.round(m.kktp)})` : ''}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Materi Kustom Lainnya...</option>
              </select>
            </div>

            {genMaterialCode === '__CUSTOM__' && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Materi Kustom</label>
                <input
                  type="text"
                  value={customMaterialName}
                  onChange={(e) => setCustomMaterialName(e.target.value)}
                  placeholder="Contoh: Aktivitas Ritmik Senam Irama"
                  maxLength={120}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {selectedMaterialObj?.description && genMaterialCode !== '__CUSTOM__' && (
              <p className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2 text-[11px] leading-relaxed text-emerald-900">
                <span className="font-semibold">Cakupan materi:</span>{' '}
                {selectedMaterialObj.description}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Jenjang Kelas</label>
                <select
                  value={genGrade}
                  onChange={(e) => setGenGrade(e.target.value as TeachingResourceGrade)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="VII">Kelas VII</option>
                  <option value="VIII">Kelas VIII</option>
                  <option value="IX">Kelas IX</option>
                  <option value="SEMUA">Fase D (VII–IX)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">KKTP (0–100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={genKktp}
                  onChange={(e) =>
                    setGenKktp(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono tabular-nums text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Alokasi Waktu</label>
                <input
                  type="text"
                  list="rpp-duration-list"
                  value={genDuration}
                  onChange={(e) => setGenDuration(e.target.value)}
                  maxLength={80}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
                <datalist id="rpp-duration-list">
                  {LESSON_PLAN_DURATIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Pertemuan</label>
                <input
                  type="text"
                  value={genMeetingCount}
                  onChange={(e) => setGenMeetingCount(e.target.value)}
                  placeholder="1 Pertemuan"
                  maxLength={60}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block font-semibold text-slate-700">Model Pembelajaran</label>
                <button
                  type="button"
                  onClick={() => setModelGuideTarget('generator')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>Panduan 6 Model</span>
                </button>
              </div>
              <select
                value={genModel}
                onChange={(e) => setGenModel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                {LESSON_PLAN_MODELS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                    {model === genModelRecommendation.primary ? ' ★ Rekomendasi' : ''}
                  </option>
                ))}
              </select>

              {/* Material-based recommendation box */}
              <div className="mt-2 rounded-xl border border-amber-200/90 bg-amber-50/75 p-2.5 text-[11px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-1.5">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div className="min-w-0">
                      <p className="font-bold text-amber-950">
                        Rekomendasi{activeGenMaterialName ? ` (${activeGenMaterialName})` : ''}:
                      </p>
                      <p className="font-semibold text-emerald-800">
                        {genModelRecommendation.primary}
                      </p>
                    </div>
                  </div>
                  {genModel === genModelRecommendation.primary ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      <Check className="h-3 w-3" />
                      Cocok
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setGenModel(genModelRecommendation.primary)}
                      className="shrink-0 rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white transition-colors hover:bg-emerald-700"
                    >
                      Gunakan
                    </button>
                  )}
                </div>
                <p className="mt-1 leading-relaxed text-amber-900/90">
                  {genModelRecommendation.reason}
                </p>
                {genModelRecommendation.alternatives.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-semibold text-amber-800">Alternatif:</span>
                    {genModelRecommendation.alternatives.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => setGenModel(alt)}
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                          genModel === alt
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-amber-300/80 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-800'
                        }`}
                      >
                        {alt.replace(/\s*\(.*?\)/, '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Model Detail Card */}
              {genModelDetail && (
                <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/90">
                  <button
                    type="button"
                    onClick={() => setShowModelDetail((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-semibold text-slate-800 hover:bg-slate-100/80"
                  >
                    <span className="truncate">
                      Detail: {genModelDetail.shortTag}
                    </span>
                    {showModelDetail ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    )}
                  </button>
                  {showModelDetail && (
                    <div className="space-y-1.5 border-t border-slate-200/80 bg-white px-3 py-2.5 text-[11px] leading-relaxed text-slate-700">
                      <p>{genModelDetail.summary}</p>
                      <p>
                        <strong className="text-slate-900">Cocok untuk:</strong>{' '}
                        {genModelDetail.bestFor}
                      </p>
                      <p>
                        <strong className="text-slate-900">Keunggulan:</strong>{' '}
                        {genModelDetail.strengths}
                      </p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowModelSyntax((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-800"
                        >
                          <span>
                            {showModelSyntax
                              ? 'Sembunyikan Sintaks Pembelajaran'
                              : `Lihat ${genModelDetail.syntax.length} Langkah Sintaks Utama`}
                          </span>
                          {showModelSyntax ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                        {showModelSyntax && (
                          <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-[10px] text-slate-600">
                            {genModelDetail.syntax.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {createMode === 'ai' && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Catatan / Fokus Khusus (Opsional)
                </label>
                <textarea
                  value={genCustomNotes}
                  onChange={(e) => setGenCustomNotes(e.target.value)}
                  rows={2}
                  maxLength={600}
                  placeholder="Contoh: Fokus passing bawah berpasangan, lahan terbatas, tambahkan permainan modifikasi & asesmen teman sebaya."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {createMode === 'ai' ? (
              <button
                type="button"
                onClick={() => void handleGenerateAi()}
                disabled={generating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyusun RPP dengan AI...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Generate RPP Otomatis (AI)</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreateManualDraft}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                <span>Buat Draft Manual Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Saved RPP List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Daftar RPP Tersimpan
            </h3>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-700">
              {lessonPlans.length}
            </span>
          </div>

          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Cari RPP atau materi..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>

          {filteredPlans.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-6 text-center text-xs text-slate-500">
              {lessonPlans.length === 0
                ? 'Belum ada RPP tersimpan. Buat draft manual atau generate dengan AI.'
                : 'Tidak ada RPP yang cocok dengan pencarian.'}
            </div>
          ) : (
            <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
              {filteredPlans.map((plan) => {
                const isActive = activeDraft.id === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-50/60'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSavedPlan(plan)}
                      className="block w-full text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            plan.source === 'ai'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {plan.source === 'ai' ? 'AI' : 'Manual'}
                        </span>
                        <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          Kelas {plan.gradeLevel}
                        </span>
                        {typeof plan.kktp === 'number' && (
                          <span className="font-mono text-[10px] font-semibold tabular-nums text-emerald-700">
                            KKTP {plan.kktp}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-bold text-slate-900">
                        {plan.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {plan.materialName} · {plan.duration}
                      </p>
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleExportPdf(plan)}
                          title="Export PDF"
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleExportDocx(plan)}
                          title="Export Word (.docx)"
                          className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          Word
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicatePlan(plan)}
                          title="Duplikasi RPP"
                          aria-label="Duplikasi RPP"
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSaved(plan)}
                          title="Hapus RPP"
                          aria-label="Hapus RPP"
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Active RPP Editor / Document Preview */}
      <div className="min-w-0 lg:col-span-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          {/* Top Action Toolbar */}
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                  activeDraft.source === 'ai'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 text-white'
                }`}
              >
                {activeDraft.source === 'ai' ? 'Hasil AI' : 'Manual'}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                  isDirty || !isSaved
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {isDirty || !isSaved ? 'Belum Disimpan' : 'Tersimpan'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setEditorMode('edit')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    editorMode === 'edit'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    editorMode === 'preview'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Pratinjau</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleSaveActive()}
                disabled={savingLessonPlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {savingLessonPlan ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>Simpan RPP</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportPdf(activeDraft)}
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {exportingType === 'pdf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportDocx(activeDraft)}
                disabled={exportingType !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
              >
                {exportingType === 'docx' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>Word (.docx)</span>
              </button>
            </div>
          </div>

          {notice && (
            <div
              className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {notice.text}
            </div>
          )}

          {editorMode === 'edit' ? (
            <div className="mt-4 space-y-4 text-xs">
              {/* Identity Block */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <h4 className="mb-3 font-display text-xs font-bold tracking-wider text-slate-700 uppercase">
                  Identitas RPP / Modul Ajar
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-slate-700">
                      Judul RPP / Modul Ajar *
                    </label>
                    <input
                      type="text"
                      value={activeDraft.title}
                      onChange={(e) => updateDraftField('title', e.target.value)}
                      maxLength={LESSON_PLAN_MAX_SHORT}
                      placeholder="Contoh: Modul Ajar Bola Voli - Passing Bawah Kelas VIII"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Materi Inti *</label>
                    <input
                      type="text"
                      value={activeDraft.materialName}
                      onChange={(e) => updateDraftField('materialName', e.target.value)}
                      maxLength={120}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Kelas</label>
                      <select
                        value={activeDraft.gradeLevel}
                        onChange={(e) =>
                          updateDraftField('gradeLevel', e.target.value as TeachingResourceGrade)
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="VII">Kelas VII</option>
                        <option value="VIII">Kelas VIII</option>
                        <option value="IX">Kelas IX</option>
                        <option value="SEMUA">Fase D</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">KKTP</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={activeDraft.kktp ?? 78}
                        onChange={(e) =>
                          updateDraftField(
                            'kktp',
                            Math.max(0, Math.min(100, Number(e.target.value) || 0))
                          )
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Satuan Pendidikan
                    </label>
                    <input
                      type="text"
                      value={activeDraft.schoolName}
                      onChange={(e) => updateDraftField('schoolName', e.target.value)}
                      maxLength={140}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Kurikulum</label>
                    <input
                      type="text"
                      value={activeDraft.curriculum}
                      onChange={(e) => updateDraftField('curriculum', e.target.value)}
                      maxLength={100}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Nama Guru</label>
                    <input
                      type="text"
                      value={activeDraft.teacherName}
                      onChange={(e) => updateDraftField('teacherName', e.target.value)}
                      maxLength={120}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">NIP Guru</label>
                    <input
                      type="text"
                      value={activeDraft.teacherNip}
                      onChange={(e) => updateDraftField('teacherNip', e.target.value)}
                      maxLength={64}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Nama Kepala Sekolah (Tanda Tangan)
                    </label>
                    <input
                      type="text"
                      value={activeDraft.principalName ?? ''}
                      onChange={(e) => updateDraftField('principalName', e.target.value)}
                      maxLength={120}
                      placeholder={
                        settings.principalName?.trim()
                          ? `Default: ${settings.principalName.trim()}`
                          : 'Contoh: H. Ahmad Suryadi, S.Pd., M.Pd.'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      NIP Kepala Sekolah
                    </label>
                    <input
                      type="text"
                      value={activeDraft.principalNip ?? ''}
                      onChange={(e) => updateDraftField('principalNip', e.target.value)}
                      maxLength={64}
                      placeholder={
                        settings.principalNip?.trim()
                          ? `Default: ${settings.principalNip.trim()}`
                          : 'Contoh: 19690101 199512 1 001'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Semester / Tahun Ajaran
                    </label>
                    <input
                      type="text"
                      value={activeDraft.academicYear}
                      onChange={(e) => updateDraftField('academicYear', e.target.value)}
                      maxLength={80}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="block font-semibold text-slate-700">
                        Model Pembelajaran
                      </label>
                      <button
                        type="button"
                        onClick={() => setModelGuideTarget('editor')}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>Lihat Detail</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      list="rpp-editor-model-list"
                      value={activeDraft.learningModel}
                      onChange={(e) => updateDraftField('learningModel', e.target.value)}
                      maxLength={120}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                    <datalist id="rpp-editor-model-list">
                      {LESSON_PLAN_MODELS.map((model) => (
                        <option key={model} value={model} />
                      ))}
                    </datalist>
                    {activeDraft.materialName.trim() && (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[10px] text-amber-900">
                        <span className="truncate">
                          <strong className="font-semibold">Rekomendasi:</strong>{' '}
                          {editorModelRecommendation.primary}
                        </span>
                        {activeDraft.learningModel !== editorModelRecommendation.primary && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftField('learningModel', editorModelRecommendation.primary)
                            }
                            className="shrink-0 font-bold text-emerald-700 underline hover:text-emerald-800"
                          >
                            Terapkan
                          </button>
                        )}
                      </div>
                    )}
                    {editorModelDetail && (
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                        {editorModelDetail.summary}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Alokasi Waktu</label>
                    <input
                      type="text"
                      value={activeDraft.duration}
                      onChange={(e) => updateDraftField('duration', e.target.value)}
                      maxLength={80}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Jumlah Pertemuan
                    </label>
                    <input
                      type="text"
                      value={activeDraft.meetingCount}
                      onChange={(e) => updateDraftField('meetingCount', e.target.value)}
                      maxLength={60}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 10 Structured Sections */}
              <div className="space-y-3">
                {SECTION_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 flex items-center justify-between font-semibold text-slate-800">
                      <span>{field.label}</span>
                      <span className="font-mono text-[10px] font-normal text-slate-400">
                        {(activeDraft[field.key] || '').length}/{field.maxLength}
                      </span>
                    </label>
                    <textarea
                      value={activeDraft[field.key] || ''}
                      onChange={(e) => updateDraftField(field.key, e.target.value)}
                      rows={field.rows}
                      maxLength={field.maxLength}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 leading-relaxed text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* A4-Style Document Preview */
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-800 sm:p-7">
              <div className="border-b-2 border-slate-900 pb-3 text-center">
                <p className="font-display text-sm font-bold tracking-wide text-slate-900 uppercase">
                  {activeDraft.schoolName || settings.schoolName || 'SMP Negeri 2 Ciamis'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {settings.schoolAddress || 'Ciamis, Jawa Barat'}
                </p>
                <p className="mt-2 font-display text-xs font-bold text-emerald-800 uppercase">
                  Rencana Pelaksanaan Pembelajaran (RPP) / Modul Ajar PJOK
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {activeDraft.title || '(Belum ada judul)'}
                </p>
              </div>

              {/* Identity Table */}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                  <tbody>
                    <tr className="bg-slate-50">
                      <td className="w-1/4 border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Mata Pelajaran
                      </td>
                      <td className="w-1/4 border border-slate-300 px-2.5 py-1.5">PJOK</td>
                      <td className="w-1/4 border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Kurikulum
                      </td>
                      <td className="w-1/4 border border-slate-300 px-2.5 py-1.5">
                        {activeDraft.curriculum}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Materi Inti
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {activeDraft.materialName || '-'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Kelas / Fase
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {TEACHING_RESOURCE_GRADE_LABELS[activeDraft.gradeLevel] ||
                          activeDraft.gradeLevel}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Alokasi Waktu
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {activeDraft.duration} ({activeDraft.meetingCount})
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Batas KKTP
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-emerald-700">
                        {activeDraft.kktp ?? '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Model Pembelajaran
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {activeDraft.learningModel}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Semester / Tahun
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {activeDraft.academicYear || '-'}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        Guru Pengampu
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5" colSpan={3}>
                        {activeDraft.teacherName || settings.teacherName || '-'}{' '}
                        {(activeDraft.teacherNip || settings.teacherNip) &&
                          `(NIP. ${activeDraft.teacherNip || settings.teacherNip})`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-5 space-y-4">
                {SECTION_FIELDS.map((field) => {
                  const content = (activeDraft[field.key] || '').trim();
                  return (
                    <section key={field.key}>
                      <h4 className="border-l-4 border-emerald-600 bg-slate-50 px-2.5 py-1 font-display text-xs font-bold text-slate-900">
                        {field.label}
                      </h4>
                      <p className="mt-1.5 whitespace-pre-line pl-1 text-[11.5px] leading-relaxed text-slate-700">
                        {content || '-'}
                      </p>
                    </section>
                  );
                })}
              </div>

              {/* Signature Block */}
              <div className="mt-8 grid grid-cols-2 gap-6 border-t border-slate-200 pt-5 text-center text-[11px]">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-semibold">Kepala Sekolah</p>
                  <div className="h-14" />
                  <p className="font-bold underline">
                    {(activeDraft.principalName || '').trim() ||
                      (settings.principalName || '').trim() ||
                      '........................................'}
                  </p>
                  <p>
                    NIP.{' '}
                    {(activeDraft.principalNip || '').trim() ||
                      (settings.principalNip || '').trim() ||
                      '........................................'}
                  </p>
                </div>
                <div>
                  <p>
                    {new Date().toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="font-semibold">Guru Mata Pelajaran PJOK</p>
                  <div className="h-14" />
                  <p className="font-bold underline">
                    {activeDraft.teacherName || settings.teacherName || '-'}
                  </p>
                  {(activeDraft.teacherNip || settings.teacherNip) && (
                    <p>NIP. {activeDraft.teacherNip || settings.teacherNip}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {!activeDraft.title && !activeDraft.coreActivity && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Tip: Gunakan panel <strong>Generate AI</strong> di sebelah kiri untuk menyusun
                keseluruhan RPP secara otomatis dalam hitungan detik.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Full Learning Model Guide & Comparison Modal */}
      {modelGuideTarget && (() => {
        const isGen = modelGuideTarget === 'generator';
        const currentMaterialName = isGen ? activeGenMaterialName : activeDraft.materialName.trim();
        const rec = isGen ? genModelRecommendation : editorModelRecommendation;
        const currentSelected = isGen ? genModel : activeDraft.learningModel;

        const handlePickModel = (modelName: string) => {
          if (isGen) {
            setGenModel(modelName);
          } else {
            updateDraftField('learningModel', modelName);
          }
          setModelGuideTarget(null);
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Panduan Macam-Macam Model Pembelajaran PJOK"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-5"
            onClick={() => setModelGuideTarget(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 shrink-0 text-emerald-600" />
                    <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      Panduan Model Pembelajaran PJOK
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {currentMaterialName ? (
                      <>
                        Rekomendasi utama untuk materi{' '}
                        <strong className="text-slate-900">{currentMaterialName}</strong>:{' '}
                        <strong className="text-emerald-700">{rec.primary}</strong>
                      </>
                    ) : (
                      'Pilih model pembelajaran yang paling sesuai dengan tujuan, keamanan, dan karakter materi inti.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModelGuideTarget(null)}
                  aria-label="Tutup panduan model pembelajaran"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-bold">
                        Saran untuk {currentMaterialName || 'Materi Pilihan Anda'}:{' '}
                        <span className="text-emerald-800">{rec.primary}</span>
                      </p>
                      <p className="mt-0.5 leading-relaxed text-amber-900/90">{rec.reason}</p>
                      {rec.alternatives.length > 0 && (
                        <p className="mt-1 text-[11px] text-amber-900">
                          <strong>Alternatif yang cocok:</strong> {rec.alternatives.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {LESSON_PLAN_MODEL_DETAILS.map((model) => {
                    const isRecommended = model.name === rec.primary;
                    const isAlt = rec.alternatives.includes(model.name);
                    const isSelected = currentSelected === model.name;

                    return (
                      <div
                        key={model.name}
                        className={`flex flex-col rounded-xl border p-4 transition-colors ${
                          isRecommended
                            ? 'border-emerald-400 bg-emerald-50/40 ring-1 ring-emerald-200'
                            : isSelected
                              ? 'border-slate-900 bg-slate-50/70'
                              : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="font-display text-xs font-bold text-slate-900 sm:text-sm">
                              {model.name}
                            </h4>
                            <span className="mt-0.5 inline-block text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                              {model.shortTag}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {isRecommended && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                <Lightbulb className="h-3 w-3" />
                                Rekomendasi
                              </span>
                            )}
                            {!isRecommended && isAlt && (
                              <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Alternatif
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-slate-700">
                          {model.summary}
                        </p>

                        <div className="mt-2.5 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                          <p>
                            <strong className="text-slate-900">Cocok untuk:</strong>{' '}
                            {model.bestFor}
                          </p>
                          <p>
                            <strong className="text-slate-900">Keunggulan:</strong>{' '}
                            {model.strengths}
                          </p>
                          <p>
                            <strong className="text-slate-900">Contoh materi:</strong>{' '}
                            {model.suitableTopics}
                          </p>
                        </div>

                        <div className="mt-3 rounded-lg border border-slate-200/80 bg-white/90 p-2.5">
                          <p className="mb-1 text-[10px] font-bold tracking-wide text-slate-700 uppercase">
                            Sintaks / Tahapan Utama
                          </p>
                          <ol className="list-decimal space-y-0.5 pl-4 text-[11px] leading-snug text-slate-600">
                            {model.syntax.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>

                        <div className="mt-3 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePickModel(model.name)}
                            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                              isSelected
                                ? 'bg-slate-900 text-white'
                                : isRecommended
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>Sedang Dipilih</span>
                              </>
                            ) : (
                              <span>Pilih Model Ini</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
                <button
                  type="button"
                  onClick={() => setModelGuideTarget(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
