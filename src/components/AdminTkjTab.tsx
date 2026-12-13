import {
  Activity,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Eraser,
  FileSpreadsheet,
  FileText,
  Flame,
  Gauge,
  HeartPulse,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminStudentSummary,
  Gender,
  SchoolSettings,
  TkjAssessmentRecord,
  TkjCardioMethod,
  TkjCategoryGuide,
  TkjCategoryId,
  TkjConfig,
  TkjNormBand,
  TkjNormsConfig,
} from '../types.ts';
import { exportTkjRecapToFile } from '../utils/excelHelper.ts';
import { exportTkjSelfAssessmentPdf } from '../utils/tkjPdfExport.ts';
import {
  TKJ_ATTRIBUTE_META,
  TKJ_CATEGORY_ORDER,
  buildTkjRecordId,
  cloneDefaultTkjConfig,
  computeTkjOverallScore,
  formatSecondsToMmSs,
  getTkjClassification,
  hasAnyTkjMeasurement,
  normalizeTkjConfig,
  parseMmSsToSeconds,
  recomputeTkjRecordScores,
} from '../utils/tkjAssessment.ts';

const TKJ_META_BY_CATEGORY = Object.fromEntries(
  TKJ_ATTRIBUTE_META.map((item) => [item.categoryId, item])
) as Record<TkjCategoryId, (typeof TKJ_ATTRIBUTE_META)[number]>;

type TkjSubTab = 'rekap' | TkjCategoryId;

export interface AdminTkjTabProps {
  settings?: SchoolSettings;
  students: AdminStudentSummary[];
  availableClasses: string[];
  availableSemesters: string[];
  activeSemester: string;
  tkjConfig: TkjConfig;
  tkjRecords: TkjAssessmentRecord[];
  savingRecords: boolean;
  savingConfig: boolean;
  onSaveConfig: (nextConfig: TkjConfig) => Promise<{ ok: boolean; error?: string }>;
  onSaveRecordsBatch: (
    records: Array<
      Partial<TkjAssessmentRecord> & { studentId: string; semester: string }
    >
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRecord: (recordId: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncTkjToPraktikGrade?: (input: {
    semester: string;
    classFilter: string;
    entries: Array<{ studentId: string; score: number }>;
  }) => Promise<{ ok: boolean; error?: string }>;
}

interface DraftTkjValues {
  cardioMethod: TkjCardioMethod;
  run1200Text: string; // supports "mm:ss" or seconds
  beepTestText: string;
  pushUpText: string;
  sitUpText: string;
  sprint60mText: string;
  shuttleRunText: string;
  vSitText: string;
  verticalJumpText: string;
  notes: string;
}

const CATEGORY_ICONS: Record<TkjCategoryId, typeof HeartPulse> = {
  cardio: HeartPulse,
  strength: Dumbbell,
  speed: Gauge,
  agility: Shuffle,
  flexibility: Flame,
  explosive: Zap,
};

function parseNullableNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function recordToDraft(rec?: TkjAssessmentRecord): DraftTkjValues {
  return {
    cardioMethod: rec?.edcMethod === 'beep_test' ? 'beep_test' : 'run_1200m',
    run1200Text:
      rec?.edcRunSeconds !== null && rec?.edcRunSeconds !== undefined
        ? formatSecondsToMmSs(rec.edcRunSeconds)
        : '',
    beepTestText:
      rec?.edcBeepLevel !== null && rec?.edcBeepLevel !== undefined
        ? String(rec.edcBeepLevel)
        : '',
    pushUpText:
      rec?.stgPushUpReps !== null && rec?.stgPushUpReps !== undefined
        ? String(rec.stgPushUpReps)
        : '',
    sitUpText:
      rec?.stgSitUpReps !== null && rec?.stgSitUpReps !== undefined
        ? String(rec.stgSitUpReps)
        : '',
    sprint60mText:
      rec?.spdSprintSeconds !== null && rec?.spdSprintSeconds !== undefined
        ? String(rec.spdSprintSeconds)
        : '',
    shuttleRunText:
      rec?.agtShuttleReps !== null && rec?.agtShuttleReps !== undefined
        ? String(rec.agtShuttleReps)
        : '',
    vSitText:
      rec?.flxVsitCm !== null && rec?.flxVsitCm !== undefined
        ? String(rec.flxVsitCm)
        : '',
    verticalJumpText:
      rec?.expJumpCm !== null && rec?.expJumpCm !== undefined
        ? String(rec.expJumpCm)
        : '',
    notes: rec?.notes ?? '',
  };
}

function draftToPartialRecord(
  studentId: string,
  semester: string,
  draft: DraftTkjValues
): Partial<TkjAssessmentRecord> & { studentId: string; semester: string } {
  const runSec = draft.run1200Text.trim()
    ? parseMmSsToSeconds(draft.run1200Text)
    : null;
  return {
    id: buildTkjRecordId(studentId, semester),
    studentId,
    semester,
    edcMethod: draft.cardioMethod,
    edcRunSeconds: runSec,
    edcBeepLevel: parseNullableNumber(draft.beepTestText),
    stgPushUpReps: parseNullableNumber(draft.pushUpText),
    stgSitUpReps: parseNullableNumber(draft.sitUpText),
    spdSprintSeconds: parseNullableNumber(draft.sprint60mText),
    agtShuttleReps: parseNullableNumber(draft.shuttleRunText),
    flxVsitCm: parseNullableNumber(draft.vSitText),
    expJumpCm: parseNullableNumber(draft.verticalJumpText),
    notes: draft.notes.trim(),
  };
}

function getCategoryMetricsMeta(category: TkjCategoryId): Array<{
  id: string;
  putraKey: keyof TkjNormsConfig;
  putriKey: keyof TkjNormsConfig;
  label: string;
  unit: string;
  directionHint: string;
  isTimeMmSs?: boolean;
  formatBandValue: (val: number) => string;
}> {
  switch (category) {
    case 'cardio':
      return [
        {
          id: 'run1200',
          putraKey: 'run1200Putra',
          putriKey: 'run1200Putri',
          label: 'Lari Jarak Jauh 1,2 km',
          unit: 'detik (mm:ss)',
          directionHint: 'Lebih kecil / cepat lebih baik',
          isTimeMmSs: true,
          formatBandValue: (v) => `${formatSecondsToMmSs(v)} (${v} dtk)`,
        },
        {
          id: 'beep',
          putraKey: 'beepPutra',
          putriKey: 'beepPutri',
          label: 'Beep Test (Bleep / Level)',
          unit: 'level / balikan',
          directionHint: 'Lebih besar lebih baik',
          formatBandValue: (v) => String(v),
        },
      ];
    case 'strength':
      return [
        {
          id: 'pushUp',
          putraKey: 'pushUpPutra',
          putriKey: 'pushUpPutri',
          label: 'Push-Up (60 Detik)',
          unit: 'kali',
          directionHint: 'Lebih banyak lebih baik (Putri lebih ringan)',
          formatBandValue: (v) => `${v}x`,
        },
        {
          id: 'sitUp',
          putraKey: 'sitUpPutra',
          putriKey: 'sitUpPutri',
          label: 'Sit-Up (60 Detik)',
          unit: 'kali',
          directionHint: 'Lebih banyak lebih baik (Putri lebih ringan)',
          formatBandValue: (v) => `${v}x`,
        },
      ];
    case 'speed':
      return [
        {
          id: 'sprint60',
          putraKey: 'sprint60Putra',
          putriKey: 'sprint60Putri',
          label: 'Lari Cepat (Sprint) 60 Meter',
          unit: 'detik',
          directionHint: 'Lebih kecil / cepat lebih baik',
          formatBandValue: (v) => `${v} dtk`,
        },
      ];
    case 'agility':
      return [
        {
          id: 'shuttle',
          putraKey: 'shuttlePutra',
          putriKey: 'shuttlePutri',
          label: 'Shuttle Run (Lari Bolak-Balik)',
          unit: 'balikan',
          directionHint: 'Lebih banyak balikan lebih baik',
          formatBandValue: (v) => `${v} balikan`,
        },
      ];
    case 'flexibility':
      return [
        {
          id: 'vsit',
          putraKey: 'vsitPutra',
          putriKey: 'vsitPutri',
          label: 'V-Sit & Reach',
          unit: 'cm',
          directionHint: 'Lebih jauh (cm) lebih baik',
          formatBandValue: (v) => `${v} cm`,
        },
      ];
    case 'explosive':
      return [
        {
          id: 'jump',
          putraKey: 'jumpPutra',
          putriKey: 'jumpPutri',
          label: 'Vertical Jump (Loncat Tegak)',
          unit: 'cm',
          directionHint: 'Lebih tinggi (cm) lebih baik',
          formatBandValue: (v) => `${v} cm`,
        },
      ];
  }
}

export function AdminTkjTab({
  settings,
  students,
  availableClasses,
  availableSemesters,
  activeSemester,
  tkjConfig,
  tkjRecords,
  savingRecords,
  savingConfig,
  onSaveConfig,
  onSaveRecordsBatch,
  onDeleteRecord,
  onSyncTkjToPraktikGrade,
}: AdminTkjTabProps) {
  const normalizedConfig = useMemo(
    () => normalizeTkjConfig(tkjConfig),
    [tkjConfig]
  );

  const [subTab, setSubTab] = useState<TkjSubTab>('rekap');
  const [selectedSemester, setSelectedSemester] = useState<string>(
    activeSemester || availableSemesters[0] || ''
  );
  const [selectedClass, setSelectedClass] = useState<string>(
    availableClasses[0] || 'Semua Kelas'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAbsenJump, setShowAbsenJump] = useState<boolean>(false);
  const [localBanner, setLocalBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Category guide & norm editor state
  const [showGuidePanel, setShowGuidePanel] = useState<boolean>(true);
  const [editingGuideNorm, setEditingGuideNorm] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] = useState<TkjConfig>(() =>
    normalizeTkjConfig(tkjConfig)
  );
  const [confirmResetNorm, setConfirmResetNorm] = useState<boolean>(false);

  // Per-student drafts keyed by `${semester}::${studentId}`
  const [draftsByKey, setDraftsByKey] = useState<Record<string, DraftTkjValues>>(
    {}
  );
  const [dirtyStudentIds, setDirtyStudentIds] = useState<Set<string>>(
    () => new Set()
  );

  // Full 6-test edit modal for a single student
  const [modalStudentId, setModalStudentId] = useState<string | null>(null);

  // PDF Format Penilaian Mandiri modal state
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [pdfSelectedStudentId, setPdfSelectedStudentId] = useState<string>('');
  const [pdfStudentName, setPdfStudentName] = useState<string>('');
  const [pdfClassName, setPdfClassName] = useState<string>('');
  const [pdfNis, setPdfNis] = useState<string>('');
  const [pdfGender, setPdfGender] = useState<Gender | ''>('');
  const [pdfSemester, setPdfSemester] = useState<string>(
    activeSemester || availableSemesters[0] || ''
  );
  const [pdfTestDate, setPdfTestDate] = useState<string>('');
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  // Sync-to-grade loading state
  const [syncingToPraktik, setSyncingToPraktik] = useState<boolean>(false);

  const rowRefs = useRef<Record<string, HTMLDivElement | HTMLTableRowElement | null>>({});

  const openPdfExportModal = () => {
    setPdfSemester(selectedSemester || activeSemester || availableSemesters[0] || '');
    setPdfSelectedStudentId('');
    setPdfStudentName('');
    setPdfClassName(selectedClass !== 'Semua Kelas' ? selectedClass : '');
    setPdfNis('');
    setPdfGender('');
    setPdfTestDate('');
    setShowPdfModal(true);
  };

  const handleSelectPdfStudent = (stuId: string) => {
    setPdfSelectedStudentId(stuId);
    if (!stuId) return;
    const found = students.find((s) => s.id === stuId);
    if (found) {
      setPdfStudentName(found.name);
      setPdfClassName(found.className);
      setPdfNis(found.nis);
      setPdfGender(found.gender);
    }
  };

  const handleClearPdfBiodata = () => {
    setPdfSelectedStudentId('');
    setPdfStudentName('');
    setPdfClassName('');
    setPdfNis('');
    setPdfGender('');
  };

  const handleExportSelfAssessmentPdf = async () => {
    setExportingPdf(true);
    try {
      const dateFormatted = pdfTestDate.trim()
        ? /^\d{4}-\d{2}-\d{2}$/.test(pdfTestDate.trim())
          ? new Date(`${pdfTestDate.trim()}T00:00:00`).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : pdfTestDate.trim()
        : '';

      await exportTkjSelfAssessmentPdf({
        settings,
        tkjConfig: normalizedConfig,
        semester: pdfSemester || selectedSemester,
        studentName: pdfStudentName.trim(),
        className: pdfClassName.trim(),
        nis: pdfNis.trim(),
        gender: pdfGender,
        testDateLabel: dateFormatted,
      });
      setShowPdfModal(false);
      setLocalBanner({
        type: 'success',
        text: pdfStudentName.trim()
          ? `PDF Format Penilaian Mandiri TKJ untuk ${pdfStudentName.trim()} (${pdfSemester || selectedSemester}) berhasil diunduh.`
          : `PDF Format Penilaian Mandiri TKJ (${pdfSemester || selectedSemester}) berhasil diunduh.`,
      });
    } catch {
      setLocalBanner({
        type: 'error',
        text: 'Gagal membuat PDF Format Penilaian Mandiri TKJ. Silakan coba lagi.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  useEffect(() => {
    setDraftConfig(normalizeTkjConfig(tkjConfig));
  }, [tkjConfig]);

  useEffect(() => {
    if (
      selectedSemester &&
      availableSemesters.length > 0 &&
      !availableSemesters.includes(selectedSemester)
    ) {
      setSelectedSemester(activeSemester || availableSemesters[0]);
    }
  }, [availableSemesters, activeSemester, selectedSemester]);

  useEffect(() => {
    if (
      selectedClass !== 'Semua Kelas' &&
      availableClasses.length > 0 &&
      !availableClasses.includes(selectedClass)
    ) {
      setSelectedClass(availableClasses[0] || 'Semua Kelas');
    }
  }, [availableClasses, selectedClass]);

  const recordByStudentId = useMemo(() => {
    const map = new Map<string, TkjAssessmentRecord>();
    tkjRecords.forEach((rec) => {
      if (rec.semester === selectedSemester) {
        map.set(rec.studentId, recomputeTkjRecordScores(
          rec,
          students.find((s) => s.id === rec.studentId)?.gender ?? 'L',
          normalizedConfig
        ));
      }
    });
    return map;
  }, [tkjRecords, selectedSemester, students, normalizedConfig]);

  const classStudents = useMemo(() => {
    const base =
      selectedClass === 'Semua Kelas'
        ? [...students]
        : students.filter((s) => s.className === selectedClass);
    return base.sort((a, b) => {
      const clsCmp = a.className.localeCompare(b.className, 'id', {
        numeric: true,
      });
      if (clsCmp !== 0) return clsCmp;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [students, selectedClass]);

  // Numbered 1..N inside active class filter (matching attendance number / No Absen)
  const indexedClassStudents = useMemo(
    () =>
      classStudents.map((stu, idx) => ({
        student: stu,
        absenNo: idx + 1,
      })),
    [classStudents]
  );

  const filteredIndexedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return indexedClassStudents;
    return indexedClassStudents.filter(
      ({ student, absenNo }) =>
        student.name.toLowerCase().includes(q) ||
        student.nis.toLowerCase().includes(q) ||
        student.className.toLowerCase().includes(q) ||
        String(absenNo) === q
    );
  }, [indexedClassStudents, searchQuery]);

  // Clear dirty flags when semester changes
  useEffect(() => {
    setDirtyStudentIds(new Set());
    setModalStudentId(null);
  }, [selectedSemester]);

  const getDraft = (studentId: string): DraftTkjValues => {
    const key = `${selectedSemester}::${studentId}`;
    if (draftsByKey[key]) return draftsByKey[key];
    return recordToDraft(recordByStudentId.get(studentId));
  };

  const updateDraft = (
    studentId: string,
    patch: Partial<DraftTkjValues>
  ) => {
    const key = `${selectedSemester}::${studentId}`;
    setDraftsByKey((prev) => {
      const current =
        prev[key] ?? recordToDraft(recordByStudentId.get(studentId));
      return {
        ...prev,
        [key]: { ...current, ...patch },
      };
    });
    setDirtyStudentIds((prev) => {
      const next = new Set(prev);
      next.add(studentId);
      return next;
    });
  };

  const computeLivePreview = (student: AdminStudentSummary) => {
    const draft = getDraft(student.id);
    const partial = draftToPartialRecord(student.id, selectedSemester, draft);
    return recomputeTkjRecordScores(partial, student.gender, normalizedConfig);
  };

  // KPI Metrics for active class filter + semester
  const kpiStats = useMemo(() => {
    let testedCount = 0;
    let complete6Count = 0;
    let totalOverall = 0;
    const catTotals: Record<TkjCategoryId, { sum: number; count: number }> = {
      cardio: { sum: 0, count: 0 },
      strength: { sum: 0, count: 0 },
      speed: { sum: 0, count: 0 },
      agility: { sum: 0, count: 0 },
      flexibility: { sum: 0, count: 0 },
      explosive: { sum: 0, count: 0 },
    };

    classStudents.forEach((stu) => {
      const rec = recordByStudentId.get(stu.id);
      if (!rec) return;
      const vals: Array<[TkjCategoryId, number | null]> = [
        ['cardio', rec.edcScore],
        ['strength', rec.stgScore],
        ['speed', rec.spdScore],
        ['agility', rec.agtScore],
        ['flexibility', rec.flxScore],
        ['explosive', rec.expScore],
      ];
      let filled = 0;
      vals.forEach(([cid, val]) => {
        if (val !== null) {
          filled += 1;
          catTotals[cid].sum += val;
          catTotals[cid].count += 1;
        }
      });
      if (filled > 0) testedCount += 1;
      if (filled === 6) complete6Count += 1;
      const overall = computeTkjOverallScore(rec);
      if (overall !== null) totalOverall += overall;
    });

    const avgOverall =
      testedCount > 0 ? Math.round(totalOverall / testedCount) : null;

    let topCat: { abbr: string; label: string; avg: number } | null = null;
    for (const cid of TKJ_CATEGORY_ORDER) {
      const entry = catTotals[cid];
      if (entry.count > 0) {
        const avg = Math.round(entry.sum / entry.count);
        if (!topCat || avg > topCat.avg) {
          const meta = TKJ_META_BY_CATEGORY[cid];
          topCat = {
            abbr: meta.abbr,
            label: meta.name,
            avg,
          };
        }
      }
    }

    return {
      totalStudents: classStudents.length,
      testedCount,
      complete6Count,
      avgOverall,
      topCat,
    };
  }, [classStudents, recordByStudentId]);

  const handleSaveSingleStudent = async (student: AdminStudentSummary) => {
    setLocalBanner(null);
    const draft = getDraft(student.id);
    const partial = draftToPartialRecord(student.id, selectedSemester, draft);
    const res = await onSaveRecordsBatch([partial]);
    if (res.ok) {
      setDirtyStudentIds((prev) => {
        const next = new Set(prev);
        next.delete(student.id);
        return next;
      });
      setLocalBanner({
        type: 'success',
        text: `Nilai TKJ ${student.name} berhasil disimpan & dikonversi ke kartu FUT.`,
      });
    } else {
      setLocalBanner({
        type: 'error',
        text: res.error || 'Gagal menyimpan data TKJ siswa.',
      });
    }
  };

  const handleSaveAllDirty = async () => {
    if (dirtyStudentIds.size === 0) return;
    setLocalBanner(null);
    const batch = Array.from(dirtyStudentIds).map((studentId) =>
      draftToPartialRecord(studentId, selectedSemester, getDraft(studentId))
    );
    const res = await onSaveRecordsBatch(batch);
    if (res.ok) {
      setDirtyStudentIds(new Set());
      setLocalBanner({
        type: 'success',
        text: `${batch.length} data tes TKJ siswa berhasil disimpan & disinkronkan ke atribut FUT.`,
      });
    } else {
      setLocalBanner({
        type: 'error',
        text: res.error || 'Gagal menyimpan perubahan batch TKJ.',
      });
    }
  };

  const handleDeleteStudentRecord = async (student: AdminStudentSummary) => {
    const rec = recordByStudentId.get(student.id);
    if (!rec) return;
    setLocalBanner(null);
    const res = await onDeleteRecord(rec.id);
    if (res.ok) {
      const key = `${selectedSemester}::${student.id}`;
      setDraftsByKey((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setDirtyStudentIds((prev) => {
        const next = new Set(prev);
        next.delete(student.id);
        return next;
      });
      setLocalBanner({
        type: 'success',
        text: `Catatan TKJ ${student.name} pada ${selectedSemester} berhasil dihapus.`,
      });
    } else {
      setLocalBanner({
        type: 'error',
        text: res.error || 'Gagal menghapus data TKJ siswa.',
      });
    }
  };

  const handleSaveConfigChanges = async () => {
    setLocalBanner(null);
    const clean = normalizeTkjConfig({
      ...draftConfig,
      updatedAt: new Date().toISOString(),
    });
    const res = await onSaveConfig(clean);
    if (res.ok) {
      setEditingGuideNorm(false);
      setConfirmResetNorm(false);
      setLocalBanner({
        type: 'success',
        text: 'Panduan TKJI dan rentang norma konversi nilai berhasil diperbarui.',
      });
    } else {
      setLocalBanner({
        type: 'error',
        text: res.error || 'Gagal menyimpan pengaturan TKJ.',
      });
    }
  };

  const handleResetDefaultConfig = async () => {
    setLocalBanner(null);
    const fresh = cloneDefaultTkjConfig();
    setDraftConfig(fresh);
    const res = await onSaveConfig(fresh);
    if (res.ok) {
      setConfirmResetNorm(false);
      setEditingGuideNorm(false);
      setLocalBanner({
        type: 'success',
        text: 'Panduan dan norma konversi TKJ dikembalikan ke standar TKJI SMP (13–15 tahun).',
      });
    } else {
      setLocalBanner({
        type: 'error',
        text: res.error || 'Gagal mereset pengaturan TKJ.',
      });
    }
  };

  const handleSyncToPraktik = async () => {
    if (!onSyncTkjToPraktikGrade) return;
    const entries: Array<{ studentId: string; score: number }> = [];
    classStudents.forEach((stu) => {
      const computed = computeLivePreview(stu);
      const overall = computeTkjOverallScore(computed);
      if (overall !== null) {
        entries.push({ studentId: stu.id, score: overall });
      }
    });
    if (entries.length === 0) {
      setLocalBanner({
        type: 'error',
        text: 'Belum ada siswa dengan skor rata-rata TKJ pada filter kelas & semester ini.',
      });
      return;
    }
    setSyncingToPraktik(true);
    setLocalBanner(null);
    try {
      const res = await onSyncTkjToPraktikGrade({
        semester: selectedSemester,
        classFilter: selectedClass,
        entries,
      });
      if (res.ok) {
        setLocalBanner({
          type: 'success',
          text: `Skor rata-rata TKJ (${entries.length} siswa) berhasil diterapkan ke Nilai Praktik materi Kebugaran Jasmani (KEBUGARAN_TKJ).`,
        });
      } else {
        setLocalBanner({
          type: 'error',
          text: res.error || 'Gagal menerapkan skor TKJ ke nilai praktik.',
        });
      }
    } finally {
      setSyncingToPraktik(false);
    }
  };

  const jumpToStudentRow = (studentId: string) => {
    const el = rowRefs.current[studentId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setShowAbsenJump(false);
  };

  const updateDraftGuide = (
    category: TkjCategoryId,
    patch: Partial<TkjCategoryGuide>
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      guides: {
        ...prev.guides,
        [category]: {
          ...prev.guides[category],
          ...patch,
        },
      },
    }));
  };

  const updateDraftNormBand = (
    normKey: keyof TkjNormsConfig,
    bandField: keyof TkjNormBand,
    rawVal: string,
    isTimeMmSs = false
  ) => {
    const parsed = isTimeMmSs
      ? parseMmSsToSeconds(rawVal)
      : parseNullableNumber(rawVal);
    if (parsed === null) return;
    setDraftConfig((prev) => ({
      ...prev,
      norms: {
        ...prev.norms,
        [normKey]: {
          ...prev.norms[normKey],
          [bandField]: parsed,
        },
      },
    }));
  };

  const renderCategoryInputControls = (
    category: TkjCategoryId,
    student: AdminStudentSummary,
    draft: DraftTkjValues,
    preview: TkjAssessmentRecord,
    compact = false
  ) => {
    const norm = normalizedConfig.norms;
    const isPutri = student.gender === 'P';

    if (category === 'cardio') {
      return (
        <div className="space-y-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() =>
                updateDraft(student.id, { cardioMethod: 'run_1200m' })
              }
              className={`rounded-md px-2.5 py-1 transition-colors ${
                draft.cardioMethod === 'run_1200m'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lari 1,2 km
            </button>
            <button
              type="button"
              onClick={() =>
                updateDraft(student.id, { cardioMethod: 'beep_test' })
              }
              className={`rounded-md px-2.5 py-1 transition-colors ${
                draft.cardioMethod === 'beep_test'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Beep Test
            </button>
          </div>
          {draft.cardioMethod === 'run_1200m' ? (
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Waktu Lari 1,2 km (mm:ss atau detik) · Norma{' '}
                {isPutri ? 'Putri' : 'Putra'}: ≥100 pada{' '}
                {formatSecondsToMmSs(
                  norm[isPutri ? 'run1200Putri' : 'run1200Putra'].score100
                )}
              </label>
              <input
                type="text"
                value={draft.run1200Text}
                onChange={(e) =>
                  updateDraft(student.id, { run1200Text: e.target.value })
                }
                placeholder={isPutri ? 'cth: 06:30 atau 390' : 'cth: 05:20 atau 320'}
                className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
                  compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
                }`}
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Skor / Level Beep Test · Norma {isPutri ? 'Putri' : 'Putra'}: ≥100 pada{' '}
                {norm[isPutri ? 'beepPutri' : 'beepPutra'].score100}
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={draft.beepTestText}
                onChange={(e) =>
                  updateDraft(student.id, { beepTestText: e.target.value })
                }
                placeholder={isPutri ? 'cth: 6.5' : 'cth: 8.2'}
                className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
                  compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
                }`}
              />
            </div>
          )}
        </div>
      );
    }

    if (category === 'strength') {
      return (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-600">
              Push-Up 60 dtk (kali)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.pushUpText}
              onChange={(e) =>
                updateDraft(student.id, { pushUpText: e.target.value })
              }
              placeholder={isPutri ? '≥20 (Putri)' : '≥32 (Putra)'}
              className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
                compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
              }`}
            />
            {preview.stgPushUpScore !== null &&
              preview.stgPushUpScore !== undefined && (
                <p className="mt-1 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                  Konversi Push-Up: {preview.stgPushUpScore}
                </p>
              )}
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600">
              Sit-Up 60 dtk (kali)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.sitUpText}
              onChange={(e) =>
                updateDraft(student.id, { sitUpText: e.target.value })
              }
              placeholder={isPutri ? '≥26 (Putri)' : '≥36 (Putra)'}
              className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
                compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
              }`}
            />
            {preview.stgSitUpScore !== null &&
              preview.stgSitUpScore !== undefined && (
                <p className="mt-1 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                  Konversi Sit-Up: {preview.stgSitUpScore}
                </p>
              )}
          </div>
        </div>
      );
    }

    if (category === 'speed') {
      return (
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Waktu Lari Cepat / Sprint 60m (detik) · 100 pada ≤
            {norm[isPutri ? 'sprint60Putri' : 'sprint60Putra'].score100} dtk
          </label>
          <input
            type="number"
            step="0.01"
            min={0}
            value={draft.sprint60mText}
            onChange={(e) =>
              updateDraft(student.id, { sprint60mText: e.target.value })
            }
            placeholder={isPutri ? 'cth: 8.6' : 'cth: 7.4'}
            className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
              compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
            }`}
          />
        </div>
      );
    }

    if (category === 'agility') {
      return (
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Jumlah Balikan Shuttle Run · 100 pada ≥
            {norm[isPutri ? 'shuttlePutri' : 'shuttlePutra'].score100} balikan
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.shuttleRunText}
            onChange={(e) =>
              updateDraft(student.id, { shuttleRunText: e.target.value })
            }
            placeholder={isPutri ? 'cth: 12' : 'cth: 14'}
            className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
              compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
            }`}
          />
        </div>
      );
    }

    if (category === 'flexibility') {
      return (
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Jangkauan V-Sit (cm, boleh negatif mis. -3 atau +18) · 100 pada ≥
            {norm[isPutri ? 'vsitPutri' : 'vsitPutra'].score100} cm
          </label>
          <input
            type="number"
            step="0.5"
            value={draft.vSitText}
            onChange={(e) =>
              updateDraft(student.id, { vSitText: e.target.value })
            }
            placeholder={isPutri ? 'cth: 16' : 'cth: 14'}
            className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
              compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
            }`}
          />
        </div>
      );
    }

    // explosive (Vertical Jump)
    return (
      <div>
        <label className="block text-[11px] font-medium text-slate-600">
          Selisih Tinggi Vertical Jump (cm) · 100 pada ≥
          {norm[isPutri ? 'jumpPutri' : 'jumpPutra'].score100} cm
        </label>
        <input
          type="number"
          step="0.5"
          min={0}
          value={draft.verticalJumpText}
          onChange={(e) =>
            updateDraft(student.id, { verticalJumpText: e.target.value })
          }
          placeholder={isPutri ? 'cth: 38' : 'cth: 50'}
          className={`mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-slate-900 focus:border-emerald-600 focus:outline-none ${
            compact ? 'min-h-[40px] py-1.5 text-xs' : 'min-h-[44px] py-2 text-sm'
          }`}
        />
      </div>
    );
  };

  const getScoreForCategory = (
    rec: TkjAssessmentRecord,
    category: TkjCategoryId
  ): number | null => {
    switch (category) {
      case 'cardio':
        return rec.edcScore;
      case 'strength':
        return rec.stgScore;
      case 'speed':
        return rec.spdScore;
      case 'agility':
        return rec.agtScore;
      case 'flexibility':
        return rec.flxScore;
      case 'explosive':
        return rec.expScore;
    }
  };

  const modalStudent = useMemo(
    () =>
      modalStudentId ? students.find((s) => s.id === modalStudentId) ?? null : null,
    [modalStudentId, students]
  );

  return (
    <div className="space-y-5">
      {/* Header + Filter Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <HeartPulse className="h-4 w-4" />
              <span>Tes Kebugaran Jasmani Indonesia (TKJI SMP 13–15 Tahun)</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
              (TKJ) - Tes Kebugaran Jasmani &amp; Konversi 6 Atribut FUT
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Setiap nilai mentah otomatis dikonversi ke skala 0–100 (dibedakan norma Putra &amp; Putri) dan langsung memperbarui kartu FUT siswa (`EDC`, `STG`, `SPD`, `AGT`, `FLX`, `EXP`).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              aria-label="Filter semester TKJ"
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>

            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              aria-label="Filter kelas TKJ"
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="Semua Kelas">Semua Kelas</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                exportTkjRecapToFile({
                  students,
                  tkjRecords,
                  tkjConfig: normalizedConfig,
                  semester: selectedSemester,
                  classFilter: selectedClass,
                  format: 'xlsx',
                })
              }
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Ekspor Excel</span>
            </button>

            <button
              type="button"
              onClick={openPdfExportModal}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileText className="h-4 w-4 text-emerald-700" />
              <span>Ekspor PDF Mandiri</span>
            </button>

            {onSyncTkjToPraktikGrade && (
              <button
                type="button"
                disabled={syncingToPraktik}
                onClick={handleSyncToPraktik}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span>
                  {syncingToPraktik
                    ? 'Menerapkan...'
                    : 'Terapkan Skor ke Nilai Praktik'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Local feedback alert */}
        {localBanner && (
          <div
            className={`mt-4 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              localBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span>{localBanner.text}</span>
            <button
              type="button"
              onClick={() => setLocalBanner(null)}
              aria-label="Tutup pesan"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 4 Compact KPI Summary Tiles */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Siswa Teruji</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {kpiStats.testedCount} / {kpiStats.totalStudents}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {selectedClass === 'Semua Kelas'
                ? 'Seluruh kelas aktif'
                : `Kelas ${selectedClass}`}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Rata-Rata Skor TKJ
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
              {kpiStats.avgOverall !== null ? kpiStats.avgOverall : '-'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {kpiStats.avgOverall !== null
                ? getTkjClassification(kpiStats.avgOverall).label
                : 'Belum ada skor'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Atribut Dominan
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {kpiStats.topCat ? `${kpiStats.topCat.abbr} (${kpiStats.topCat.avg})` : '-'}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {kpiStats.topCat ? kpiStats.topCat.label : 'Menunggu data tes'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Kelengkapan 6 Tes
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {kpiStats.complete6Count} Siswa
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Lengkap 6 kategori TKJI
            </p>
          </div>
        </div>

        {/* Sub-Tab Selector: Rekap + 6 Categories */}
        <div className="mt-4 grid grid-cols-7 gap-1 border-t border-slate-200 pt-3 pb-1 sm:flex sm:flex-wrap sm:items-center sm:justify-start sm:gap-1.5">
          <button
            type="button"
            title="Rekap 6 Atribut FUT"
            aria-label="Rekap 6 Atribut FUT"
            onClick={() => {
              setSubTab('rekap');
              setEditingGuideNorm(false);
            }}
            className={`inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors sm:h-auto sm:min-h-[40px] sm:w-auto sm:rounded-xl sm:px-3.5 sm:py-2 ${
              subTab === 'rekap'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Award className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Rekap 6 Atribut FUT</span>
          </button>

          {TKJ_CATEGORY_ORDER.map((cid, idx) => {
            const meta = TKJ_META_BY_CATEGORY[cid];
            const Icon = CATEGORY_ICONS[cid];
            const active = subTab === cid;
            const fullLabel = `${idx + 1}. ${meta.name} (${meta.abbr})`;
            return (
              <button
                key={cid}
                type="button"
                title={fullLabel}
                aria-label={fullLabel}
                onClick={() => {
                  setSubTab(cid);
                  setEditingGuideNorm(false);
                }}
                className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors sm:h-auto sm:min-h-[40px] sm:w-auto sm:rounded-xl sm:px-3 sm:py-2 ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{fullLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Panduan & Editable Norma Panel (for the 6 category tabs) */}
      {subTab !== 'rekap' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {(() => {
            const catId = subTab;
            const meta = TKJ_META_BY_CATEGORY[catId];
            const guide = (editingGuideNorm ? draftConfig : normalizedConfig)
              .guides[catId];
            const metricsMeta = getCategoryMetricsMeta(catId);

            return (
              <div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setShowGuidePanel((prev) => !prev)}
                    className="flex items-center gap-2 text-left"
                  >
                    <BookOpen className="h-4 w-4 text-emerald-700" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                        Panduan Pelaksanaan &amp; Norma Konversi: {guide.title} ({meta.abbr})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Standar TKJI SMP usia 13–15 tahun · Norma Putra (L) &amp; Putri (P) dapat diedit
                      </p>
                    </div>
                    {showGuidePanel ? (
                      <ChevronUp className="ml-1 h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="ml-1 h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!editingGuideNorm) {
                          setDraftConfig(normalizeTkjConfig(tkjConfig));
                          setShowGuidePanel(true);
                        }
                        setEditingGuideNorm((prev) => !prev);
                        setConfirmResetNorm(false);
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        editingGuideNorm
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>
                        {editingGuideNorm
                          ? 'Tutup Editor Panduan & Norma'
                          : 'Edit Panduan & Rentang Nilai'}
                      </span>
                    </button>
                  </div>
                </div>

                {showGuidePanel && (
                  <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                    {!editingGuideNorm ? (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        {/* Guide Details */}
                        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-6">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                              Tujuan Tes ({meta.abbr})
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {guide.purpose}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Alat &amp; Perlengkapan
                            </p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                              {guide.equipment.map((eq, i) => (
                                <li key={i}>{eq}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Prosedur Pelaksanaan
                            </p>
                            <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                              {guide.steps.map((st, i) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                          </div>
                          {guide.notes && (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                              Catatan Guru: {guide.notes}
                            </p>
                          )}
                        </div>

                        {/* Norm Reference Table */}
                        <div className="space-y-3 lg:col-span-6">
                          {metricsMeta.map((m) => {
                            const putraBand = normalizedConfig.norms[m.putraKey];
                            const putriBand = normalizedConfig.norms[m.putriKey];
                            return (
                              <div
                                key={m.id}
                                className="rounded-xl border border-slate-200 bg-white p-3.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-slate-900">
                                    Norma Konversi: {m.label}
                                  </p>
                                  <span className="text-[11px] text-slate-500">
                                    {m.directionHint}
                                  </span>
                                </div>
                                <div className="mt-2.5 overflow-x-auto">
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-200 text-slate-500">
                                        <th className="py-1.5 pr-2 font-semibold">
                                          Kelompok
                                        </th>
                                        <th className="px-2 py-1.5 font-semibold">
                                          100
                                        </th>
                                        <th className="px-2 py-1.5 font-semibold">
                                          90
                                        </th>
                                        <th className="px-2 py-1.5 font-semibold">
                                          80
                                        </th>
                                        <th className="px-2 py-1.5 font-semibold">
                                          70
                                        </th>
                                        <th className="px-2 py-1.5 font-semibold">
                                          60
                                        </th>
                                        <th className="pl-2 py-1.5 font-semibold">
                                          40 (Min)
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
                                      <tr>
                                        <td className="py-1.5 pr-2 font-sans font-semibold text-blue-700">
                                          Putra (L)
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putraBand.score100)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putraBand.score90)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putraBand.score80)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putraBand.score70)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putraBand.score60)}
                                        </td>
                                        <td className="pl-2 py-1.5">
                                          {m.formatBandValue(putraBand.scoreMin)}
                                        </td>
                                      </tr>
                                      <tr>
                                        <td className="py-1.5 pr-2 font-sans font-semibold text-rose-700">
                                          Putri (P)
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putriBand.score100)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putriBand.score90)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putriBand.score80)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putriBand.score70)}
                                        </td>
                                        <td className="px-2 py-1.5">
                                          {m.formatBandValue(putriBand.score60)}
                                        </td>
                                        <td className="pl-2 py-1.5">
                                          {m.formatBandValue(putriBand.scoreMin)}
                                        </td>
                                      </tr>
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      /* Inline Editable Guide & Norm Threshold Form */
                      <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Judul Kategori Tes
                            </label>
                            <input
                              type="text"
                              value={draftConfig.guides[catId].title}
                              onChange={(e) =>
                                updateDraftGuide(catId, { title: e.target.value })
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Ringkasan Tujuan Tes
                            </label>
                            <input
                              type="text"
                              value={draftConfig.guides[catId].purpose}
                              onChange={(e) =>
                                updateDraftGuide(catId, { purpose: e.target.value })
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Alat &amp; Perlengkapan (1 baris per item)
                            </label>
                            <textarea
                              rows={3}
                              value={draftConfig.guides[catId].equipment.join('\n')}
                              onChange={(e) =>
                                updateDraftGuide(catId, {
                                  equipment: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Langkah Pelaksanaan (1 baris per langkah)
                            </label>
                            <textarea
                              rows={3}
                              value={draftConfig.guides[catId].steps.join('\n')}
                              onChange={(e) =>
                                updateDraftGuide(catId, {
                                  steps: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Catatan Khusus / Keterangan Penilaian
                            </label>
                            <input
                              type="text"
                              value={draftConfig.guides[catId].notes}
                              onChange={(e) =>
                                updateDraftGuide(catId, { notes: e.target.value })
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        {/* Editable Norm Thresholds */}
                        {metricsMeta.map((m) => {
                          const bandFields: Array<{
                            key: keyof TkjNormBand;
                            label: string;
                          }> = [
                            { key: 'score100', label: 'Skor 100' },
                            { key: 'score90', label: 'Skor 90' },
                            { key: 'score80', label: 'Skor 80' },
                            { key: 'score70', label: 'Skor 70' },
                            { key: 'score60', label: 'Skor 60' },
                            { key: 'scoreMin', label: 'Skor 40 (Min)' },
                          ];
                          return (
                            <div
                              key={m.id}
                              className="rounded-xl border border-slate-200 bg-white p-3.5"
                            >
                              <p className="text-xs font-bold text-slate-900">
                                Edit Norma {m.label} ({m.unit})
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {m.directionHint}
                                {m.isTimeMmSs
                                  ? ' · Masukkan angka dalam detik (mis. 320 atau format 05:20)'
                                  : ''}
                              </p>
                              {(['putra', 'putri'] as const).map((gKey) => {
                                const normKey =
                                  gKey === 'putra' ? m.putraKey : m.putriKey;
                                const targetBand = draftConfig.norms[normKey];
                                return (
                                  <div key={gKey} className="mt-3">
                                    <p
                                      className={`text-[11px] font-bold ${
                                        gKey === 'putra'
                                          ? 'text-blue-700'
                                          : 'text-rose-700'
                                      }`}
                                    >
                                      {gKey === 'putra'
                                        ? 'Norma Putra (L)'
                                        : 'Norma Putri (P)'}
                                    </p>
                                    <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                                      {bandFields.map((bf) => (
                                        <div key={bf.key}>
                                          <label className="block text-[10px] font-medium text-slate-500">
                                            {bf.label}
                                          </label>
                                          <input
                                            type="number"
                                            step="0.1"
                                            defaultValue={targetBand[bf.key]}
                                            key={`${normKey}-${bf.key}-${targetBand[bf.key]}`}
                                            onBlur={(e) =>
                                              updateDraftNormBand(
                                                normKey,
                                                bf.key,
                                                e.target.value,
                                                m.isTimeMmSs
                                              )
                                            }
                                            className="mt-0.5 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div>
                            {!confirmResetNorm ? (
                              <button
                                type="button"
                                onClick={() => setConfirmResetNorm(true)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reset Standar TKJI</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingConfig}
                                  onClick={handleResetDefaultConfig}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                                >
                                  Konfirmasi Reset Standar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetNorm(false)}
                                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                                >
                                  Batal
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDraftConfig(normalizeTkjConfig(tkjConfig));
                                setEditingGuideNorm(false);
                              }}
                              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={savingConfig}
                              onClick={handleSaveConfigChanges}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>
                                {savingConfig
                                  ? 'Menyimpan...'
                                  : 'Simpan Pengaturan TKJ'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Search + Mobile Absen Jump Navigator + Batch Save Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, NISN, atau No. Absen..."
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAbsenJump((prev) => !prev)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-700" />
              <span>
                Loncat No. Absen ({indexedClassStudents.length})
              </span>
            </button>

            {dirtyStudentIds.size > 0 && (
              <button
                type="button"
                disabled={savingRecords}
                onClick={handleSaveAllDirty}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {savingRecords
                    ? 'Menyimpan...'
                    : `Simpan Semua Perubahan (${dirtyStudentIds.size})`}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Grid Navigator Nomor Absen */}
        {showAbsenJump && indexedClassStudents.length > 0 && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold text-slate-700">
                Navigator Nomor Absen ({selectedClass === 'Semua Kelas' ? 'Semua Kelas' : `Kelas ${selectedClass}`})
              </p>
              <span className="text-[10px] text-slate-500">
                Hijau = Sudah ada nilai TKJ · Kuning = Belum disimpan
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-12">
              {indexedClassStudents.map(({ student, absenNo }) => {
                const isDirty = dirtyStudentIds.has(student.id);
                const savedRec = recordByStudentId.get(student.id);
                const catDone =
                  subTab === 'rekap'
                    ? Boolean(savedRec && hasAnyTkjMeasurement(savedRec))
                    : Boolean(
                        savedRec && getScoreForCategory(savedRec, subTab) !== null
                      );
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => jumpToStudentRow(student.id)}
                    title={`${absenNo}. ${student.name} (${student.className})`}
                    className={`flex min-h-[38px] items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums transition-colors ${
                      isDirty
                        ? 'border-amber-400 bg-amber-100 text-amber-900'
                        : catDone
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {absenNo}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Content: Rekap Table/Cards OR Per-Category Input Form */}
      {subTab === 'rekap' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-2">No</th>
                  <th className="px-2 py-2.5">Siswa</th>
                  <th className="px-2 py-2.5">Kelas / JK</th>
                  <th className="px-2 py-2.5 text-center">EDC</th>
                  <th className="px-2 py-2.5 text-center">STG</th>
                  <th className="px-2 py-2.5 text-center">SPD</th>
                  <th className="px-2 py-2.5 text-center">AGT</th>
                  <th className="px-2 py-2.5 text-center">FLX</th>
                  <th className="px-2 py-2.5 text-center">EXP</th>
                  <th className="px-2 py-2.5 text-center">Skor TKJ</th>
                  <th className="px-2 py-2.5">Predikat</th>
                  <th className="pl-2 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIndexedStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="py-8 text-center text-xs text-slate-500"
                    >
                      Tidak ada siswa yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredIndexedStudents.map(({ student, absenNo }) => {
                    const computed = computeLivePreview(student);
                    const overall = computeTkjOverallScore(computed);
                    const pred = getTkjClassification(overall);
                    const hasSaved = Boolean(recordByStudentId.get(student.id));
                    return (
                      <tr
                        key={student.id}
                        ref={(el) => {
                          rowRefs.current[student.id] = el;
                        }}
                        className="scroll-mt-24 hover:bg-slate-50"
                      >
                        <td className="py-2.5 pr-2 font-mono font-bold text-slate-500 tabular-nums">
                          {absenNo}
                        </td>
                        <td className="px-2 py-2.5">
                          <p className="font-semibold text-slate-900">
                            {student.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {student.nis}
                          </p>
                        </td>
                        <td className="px-2 py-2.5 font-mono text-[11px] text-slate-700">
                          {student.className} ·{' '}
                          <span
                            className={`font-bold ${
                              student.gender === 'P'
                                ? 'text-rose-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {student.gender}
                          </span>
                        </td>
                        {([
                          computed.edcScore,
                          computed.stgScore,
                          computed.spdScore,
                          computed.agtScore,
                          computed.flxScore,
                          computed.expScore,
                        ] as const).map(
                          (val, i) => (
                            <td
                              key={i}
                              className={`px-2 py-2.5 text-center font-mono font-bold tabular-nums ${
                                val === null
                                  ? 'text-slate-300'
                                  : val >= 80
                                    ? 'text-emerald-700'
                                    : val >= 60
                                      ? 'text-amber-700'
                                      : 'text-red-600'
                              }`}
                            >
                              {val ?? '--'}
                            </td>
                          )
                        )}
                        <td className="px-2 py-2.5 text-center font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {overall ?? '--'}
                        </td>
                        <td className="px-2 py-2.5 text-[11px] font-semibold text-slate-700">
                          {pred.label}
                        </td>
                        <td className="pl-2 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setModalStudentId(student.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit 6 Tes</span>
                            </button>
                            {hasSaved && (
                              <button
                                type="button"
                                disabled={savingRecords}
                                onClick={() => handleDeleteStudentRecord(student)}
                                title="Hapus nilai TKJ siswa ini"
                                aria-label={`Hapus nilai TKJ ${student.name}`}
                                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredIndexedStudents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Tidak ada siswa yang sesuai dengan filter saat ini.
              </p>
            ) : (
              filteredIndexedStudents.map(({ student, absenNo }) => {
                const computed = computeLivePreview(student);
                const overall = computeTkjOverallScore(computed);
                const pred = getTkjClassification(overall);
                const pairs: Array<[string, number | null]> = [
                  ['EDC', computed.edcScore],
                  ['STG', computed.stgScore],
                  ['SPD', computed.spdScore],
                  ['AGT', computed.agtScore],
                  ['FLX', computed.flxScore],
                  ['EXP', computed.expScore],
                ];
                return (
                  <div
                    key={student.id}
                    ref={(el) => {
                      rowRefs.current[student.id] = el;
                    }}
                    className="scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                            #{absenNo}
                          </span>
                          <p className="truncate text-sm font-bold text-slate-900">
                            {student.name}
                          </p>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {student.className} ·{' '}
                          {student.gender === 'P' ? 'Putri (P)' : 'Putra (L)'} ·{' '}
                          {student.nis}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {overall ?? '--'}
                        </p>
                        <p className="text-[10px] font-semibold text-emerald-700">
                          {pred.label}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      {pairs.map(([abbr, val]) => (
                        <div
                          key={abbr}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        >
                          <span className="font-semibold text-slate-500">
                            {abbr}
                          </span>
                          <span
                            className={`font-bold ${
                              val === null
                                ? 'text-slate-300'
                                : val >= 80
                                  ? 'text-emerald-700'
                                  : val >= 60
                                    ? 'text-amber-700'
                                    : 'text-red-600'
                            }`}
                          >
                            {val ?? '--'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setModalStudentId(student.id)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Input / Edit 6 Tes TKJ</span>
                      </button>
                      {recordByStudentId.get(student.id) && (
                        <button
                          type="button"
                          disabled={savingRecords}
                          onClick={() => handleDeleteStudentRecord(student)}
                          aria-label={`Hapus TKJ ${student.name}`}
                          className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* Per-Category Input Form List */
        <div className="space-y-3">
          {filteredIndexedStudents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-xs text-slate-500">
              Tidak ada siswa yang sesuai dengan filter saat ini.
            </div>
          ) : (
            filteredIndexedStudents.map(({ student, absenNo }) => {
              const draft = getDraft(student.id);
              const preview = computeLivePreview(student);
              const catScore = getScoreForCategory(preview, subTab);
              const catPred = getTkjClassification(catScore);
              const isDirty = dirtyStudentIds.has(student.id);
              const meta = TKJ_META_BY_CATEGORY[subTab];

              return (
                <div
                  key={student.id}
                  ref={(el) => {
                    rowRefs.current[student.id] = el;
                  }}
                  className={`scroll-mt-24 rounded-2xl border bg-white p-4 transition-colors ${
                    isDirty ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    {/* Student Header */}
                    <div className="flex items-start justify-between gap-3 lg:w-64 lg:shrink-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                            #{absenNo}
                          </span>
                          <p className="truncate text-sm font-bold text-slate-900">
                            {student.name}
                          </p>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          {student.className} ·{' '}
                          <span
                            className={`font-bold ${
                              student.gender === 'P'
                                ? 'text-rose-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {student.gender === 'P' ? 'Putri (P)' : 'Putra (L)'}
                          </span>{' '}
                          · {student.nis}
                        </p>
                      </div>

                      {/* Live Converted Score on Mobile */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right lg:hidden">
                        <p className="text-[10px] font-semibold text-slate-500">
                          {meta.abbr}
                        </p>
                        <p
                          className={`font-mono text-lg font-bold tabular-nums ${
                            catScore === null
                              ? 'text-slate-400'
                              : catScore >= 80
                                ? 'text-emerald-700'
                                : catScore >= 60
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                          }`}
                        >
                          {catScore ?? '--'}
                        </p>
                      </div>
                    </div>

                    {/* Category Input Fields */}
                    <div className="flex-1">
                      {renderCategoryInputControls(
                        subTab,
                        student,
                        draft,
                        preview,
                        false
                      )}
                    </div>

                    {/* Desktop Converted Score + Save Action */}
                    <div className="flex items-center justify-between gap-3 lg:w-60 lg:shrink-0 lg:justify-end">
                      <div className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-right lg:block">
                        <p className="text-[10px] font-semibold text-slate-500">
                          Konversi {meta.abbr}
                        </p>
                        <p
                          className={`font-mono text-lg font-bold tabular-nums ${
                            catScore === null
                              ? 'text-slate-400'
                              : catScore >= 80
                                ? 'text-emerald-700'
                                : catScore >= 60
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                          }`}
                        >
                          {catScore ?? '--'}
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-slate-600 lg:hidden">
                        Predikat: {catPred.label}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingRecords}
                          onClick={() => handleSaveSingleStudent(student)}
                          aria-label={`Simpan nilai ${meta.abbr} ${student.name}`}
                          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                            isDirty
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          {isDirty ? (
                            <Save className="h-4 w-4" />
                          ) : (
                            <Check className="h-4 w-4 text-emerald-600" />
                          )}
                          <span>{isDirty ? 'Simpan' : 'Tersimpan'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Full 6-Category Edit Modal for a Single Student */}
      {modalStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6">
            {(() => {
              const draft = getDraft(modalStudent.id);
              const preview = computeLivePreview(modalStudent);
              const overall = computeTkjOverallScore(preview);
              const pred = getTkjClassification(overall);
              return (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Formulir Lengkap 6 Tes TKJ · {selectedSemester}
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 sm:text-lg">
                        {modalStudent.name}
                      </h3>
                      <p className="font-mono text-xs text-slate-500">
                        {modalStudent.className} ·{' '}
                        {modalStudent.gender === 'P' ? 'Putri (P)' : 'Putra (L)'} ·{' '}
                        {modalStudent.nis}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
                        <p className="text-[10px] font-semibold text-slate-500">
                          Rata TKJ
                        </p>
                        <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                          {overall ?? '--'}
                        </p>
                        <p className="text-[10px] font-medium text-slate-600">
                          {pred.label}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalStudentId(null)}
                        aria-label="Tutup modal TKJ"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-4">
                    {TKJ_CATEGORY_ORDER.map((cid, idx) => {
                      const meta = TKJ_META_BY_CATEGORY[cid];
                      const sc = getScoreForCategory(preview, cid);
                      return (
                        <div
                          key={cid}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">
                              {idx + 1}. {meta.name} ({meta.abbr}) —{' '}
                              <span className="font-normal text-slate-500">
                                {normalizedConfig.guides[cid].title}
                              </span>
                            </p>
                            <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-bold text-emerald-700 tabular-nums border border-slate-200">
                              Skor: {sc ?? '--'}
                            </span>
                          </div>
                          {renderCategoryInputControls(
                            cid,
                            modalStudent,
                            draft,
                            preview,
                            true
                          )}
                        </div>
                      );
                    })}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Catatan Penguji / Guru PJOK
                      </label>
                      <input
                        type="text"
                        value={draft.notes}
                        onChange={(e) =>
                          updateDraft(modalStudent.id, { notes: e.target.value })
                        }
                        placeholder="Catatan kondisi fisik atau perkembangan siswa..."
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={() => setModalStudentId(null)}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      disabled={savingRecords}
                      onClick={async () => {
                        await handleSaveSingleStudent(modalStudent);
                        setModalStudentId(null);
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      <span>
                        {savingRecords ? 'Menyimpan...' : 'Simpan Nilai 6 Tes'}
                      </span>
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Ekspor PDF Format Penilaian Mandiri TKJ (A4 2 Halaman) */}
      {showPdfModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tkj-pdf-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-emerald-700">
                  Dokumen A4 (2 Halaman) · Format Pengisian &amp; Panduan Konversi
                </p>
                <h3
                  id="tkj-pdf-modal-title"
                  className="mt-0.5 font-display text-base font-bold text-slate-900 sm:text-lg"
                >
                  Ekspor PDF Format Penilaian Mandiri TKJ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                aria-label="Tutup modal ekspor PDF TKJ"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                <p className="font-semibold text-slate-800">Isi Dokumen PDF A4:</p>
                <p className="mt-1">
                  <span className="font-semibold text-slate-900">Halaman 1:</span> Header sekolah, biodata peserta, formulir isian seluruh 6 komponen TKJ (EDC, STG, SPD, AGT, FLX, EXP), rekap skor &amp; tanda tangan.
                </p>
                <p className="mt-0.5">
                  <span className="font-semibold text-slate-900">Halaman 2:</span> Panduan pelaksanaan &amp; tabel konversi nilai mentah ke 0–100 (Putra &amp; Putri) untuk seluruh komponen TKJ.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="tkj-pdf-student-select"
                    className="block font-semibold text-slate-700"
                  >
                    Ambil Biodata dari Daftar Siswa (Opsional)
                  </label>
                  <button
                    type="button"
                    onClick={handleClearPdfBiodata}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Eraser className="h-3 w-3 text-slate-500" />
                    <span>Kosongkan Nama &amp; Kelas</span>
                  </button>
                </div>
                <select
                  id="tkj-pdf-student-select"
                  value={pdfSelectedStudentId}
                  onChange={(e) => handleSelectPdfStudent(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="">
                    -- Isi Manual / Biarkan Kosong (Garis Tulis) --
                  </option>
                  {students
                    .filter(
                      (s) =>
                        selectedClass === 'Semua Kelas' ||
                        s.className === selectedClass
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — Kelas {s.className} ({s.gender === 'P' ? 'Putri' : 'Putra'})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700">
                    Nama Peserta Didik{' '}
                    <span className="font-normal text-slate-400">
                      (kosongkan untuk garis isian)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={pdfStudentName}
                    onChange={(e) => {
                      setPdfStudentName(e.target.value);
                      if (pdfSelectedStudentId) setPdfSelectedStudentId('');
                    }}
                    placeholder="Contoh: Ahmad Fauzi (atau biarkan kosong)"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    Kelas{' '}
                    <span className="font-normal text-slate-400">
                      (boleh dikosongkan)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={pdfClassName}
                    onChange={(e) => {
                      setPdfClassName(e.target.value);
                      if (pdfSelectedStudentId) setPdfSelectedStudentId('');
                    }}
                    list="tkj-pdf-class-options"
                    placeholder="Contoh: 8A (atau kosongkan)"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <datalist id="tkj-pdf-class-options">
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    Semester Tes
                  </label>
                  <select
                    value={pdfSemester}
                    onChange={(e) => setPdfSemester(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {availableSemesters.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    NIS / NISN{' '}
                    <span className="font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="text"
                    value={pdfNis}
                    onChange={(e) => setPdfNis(e.target.value)}
                    placeholder="Kosongkan jika blangko"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    Jenis Kelamin
                  </label>
                  <select
                    value={pdfGender}
                    onChange={(e) => setPdfGender(e.target.value as Gender | '')}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="">Tampilkan Kotak Centang [ ] L / [ ] P</option>
                    <option value="L">Laki-laki (Putra)</option>
                    <option value="P">Perempuan (Putri)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700">
                    Tanggal Tes{' '}
                    <span className="font-normal text-slate-400">
                      (opsional, kosongkan untuk ditulis manual)
                    </span>
                  </label>
                  <input
                    type="date"
                    value={pdfTestDate}
                    onChange={(e) => setPdfTestDate(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportSelfAssessmentPdf}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                <FileText className="h-4 w-4" />
                <span>
                  {exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF Format TKJ (A4)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
