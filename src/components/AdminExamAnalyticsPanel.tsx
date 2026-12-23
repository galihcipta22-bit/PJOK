import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  applyBatchGradesCloudLocal,
  tryJsonApiFetch,
  tryJsonApiFetchWithRetry,
} from '../lib/cloudAdminOperations.ts';
import {
  deleteAllExamAttemptsFromCloud,
  deleteStudentExamAttemptFromCloud,
  fetchExamAttemptShardsFromCloud,
  getExamAttemptReportId,
  isCloudAdminToken,
  isFirebaseAdminReady,
  markExamAttemptSyncedInCloud,
  subscribeExamAttemptShardsFromCloud,
} from '../lib/cloudStore.ts';
import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  ExamAttemptRecord,
  ExamQuestion,
  ExamSettings,
  GradeRecord,
  MaterialCode,
  MaterialDefinition,
  NotificationRecord,
} from '../types.ts';
import {
  resolveActiveMaterialsForSemester,
  resolveEffectiveKkm,
} from '../utils/athleteAnalytics.ts';
import { formatExamScheduleSummary } from '../utils/examBank.ts';

interface AdminExamAnalyticsPanelProps {
  token: string;
  payload: AdminDashboardPayload;
  examSettings: ExamSettings;
  examQuestions: ExamQuestion[];
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  activeClasses: string[];
  availableSemesters: string[];
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  semesterKkm: Record<string, number>;
  classKkm?: Record<string, number>;
  initialAttempts?: ExamAttemptRecord[];
  onApplyGradeMutations: (mutation: {
    savedGrades: GradeRecord[];
    createdNotifications?: NotificationRecord[];
  }) => Promise<{ cloudSynced: boolean; warning?: string }>;
  onRefresh: () => Promise<void>;
  onExamSettingsUpdated?: (next: ExamSettings) => void;
}

type StudentRowStatus = 'submitted' | 'in_progress' | 'not_started';

interface ConfirmActionState {
  kind: 'restart' | 'delete_one' | 'delete_all';
  student?: AdminStudentSummary;
  attempt?: ExamAttemptRecord;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}d`;
}

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function pickFresherAttempt(
  a?: ExamAttemptRecord,
  b?: ExamAttemptRecord
): ExamAttemptRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.status === 'submitted' && b.status !== 'submitted') {
    const tB = Date.parse(b.updatedAt || '') || 0;
    const tA = Date.parse(a.updatedAt || '') || 0;
    if (tA >= tB) return a;
    // Allow newer in_progress only if strictly newer (e.g. restarted/retake)
    return b;
  }
  const tA = Date.parse(a.updatedAt || '') || 0;
  const tB = Date.parse(b.updatedAt || '') || 0;
  return tB > tA ? b : a;
}

function difficultyLabel(pct: number): {
  label: string;
  className: string;
} {
  if (pct >= 80) {
    return {
      label: 'Mudah',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    };
  }
  if (pct >= 50) {
    return {
      label: 'Sedang',
      className: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'Sulit',
    className: 'border-red-200 bg-red-50 text-red-700',
  };
}

export function AdminExamAnalyticsPanel({
  token,
  payload,
  examSettings,
  examQuestions,
  students,
  activeClasses,
  availableMaterials,
  semesterMaterials,
  semesterKkm,
  classKkm,
  initialAttempts = [],
  onApplyGradeMutations,
  onRefresh,
  onExamSettingsUpdated,
}: AdminExamAnalyticsPanelProps) {
  const [cloudAttemptsMap, setCloudAttemptsMap] = useState<
    Record<string, ExamAttemptRecord>
  >({});
  const [serverAttemptsList, setServerAttemptsList] =
    useState<ExamAttemptRecord[]>(initialAttempts);
  const [deletedStudentIds, setDeletedStudentIds] = useState<Set<string>>(
    () => new Set()
  );
  const [reportIdByStudentId, setReportIdByStudentId] = useState<
    Record<string, string>
  >({});
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>('');

  const [classFilter, setClassFilter] = useState<string>('Semua Kelas');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentRowStatus>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [busySync, setBusySync] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(
    null
  );
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  const activeVersion = examSettings.examVersion ?? 1;
  const effectiveSemester =
    examSettings.targetSemester || payload.settings.activeSemester;
  const effectiveMaterialCode = examSettings.targetMaterialCode || 'ALL';

  useEffect(() => {
    setServerAttemptsList(initialAttempts);
  }, [initialAttempts]);

  // Pre-compute SHA-256 reportId for every student so shard entries map seamlessly
  useEffect(() => {
    let active = true;
    void (async () => {
      const pairs = await Promise.all(
        students.map(async (s) => [s.id, await getExamAttemptReportId(s.nis)] as const)
      );
      if (!active) return;
      const map: Record<string, string> = {};
      pairs.forEach(([id, rid]) => {
        map[id] = rid;
      });
      setReportIdByStudentId(map);
    })();
    return () => {
      active = false;
    };
  }, [students]);

  const studentByReportId = useMemo(() => {
    const map = new Map<string, AdminStudentSummary>();
    students.forEach((s) => {
      const rid = reportIdByStudentId[s.id];
      if (rid) map.set(rid, s);
    });
    return map;
  }, [students, reportIdByStudentId]);

  const fetchServerAttempts = useCallback(async () => {
    if (isCloudAdminToken(token)) return;
    try {
      const res = await tryJsonApiFetch<{ attempts?: ExamAttemptRecord[] }>(
        '/api/admin/exam/attempts',
        { headers: { Authorization: `Bearer ${token}` } },
        false
      );
      if (res.reachable && res.ok && Array.isArray(res.data.attempts)) {
        setServerAttemptsList(res.data.attempts);
        setLastUpdatedAt(new Date().toISOString());
      }
    } catch {
      // Ignore transient backend errors
    }
  }, [token]);

  const handleManualRefresh = useCallback(async () => {
    setLoadingLive(true);
    try {
      const [shards] = await Promise.all([
        fetchExamAttemptShardsFromCloud().catch(() => null),
        fetchServerAttempts(),
      ]);
      if (shards) {
        setCloudAttemptsMap(shards);
        setLiveConnected(true);
      }
      setLastUpdatedAt(new Date().toISOString());
    } finally {
      setLoadingLive(false);
    }
  }, [fetchServerAttempts]);

  useEffect(() => {
    void fetchServerAttempts();
    const unsub = subscribeExamAttemptShardsFromCloud((entries) => {
      setCloudAttemptsMap(entries);
      setLiveConnected(true);
      setLastUpdatedAt(new Date().toISOString());
    });
    const pollId = window.setInterval(() => {
      void fetchServerAttempts();
    }, 15000);
    return () => {
      unsub();
      window.clearInterval(pollId);
    };
  }, [fetchServerAttempts]);

  // Clear local optimistic deletions when fresh cloud/server updates arrive with a different version
  useEffect(() => {
    if (deletedStudentIds.size === 0) return;
    setDeletedStudentIds((prev) => {
      const next = new Set(prev);
      let changed = false;
      Object.values(cloudAttemptsMap).forEach((att) => {
        if (next.has(att.studentId)) {
          next.delete(att.studentId);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [cloudAttemptsMap]); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge cloud shards + server attempts keyed by studentId
  const mergedAttemptByStudentId = useMemo(() => {
    const merged = new Map<string, ExamAttemptRecord>();
    const consider = (raw: ExamAttemptRecord) => {
      const mappedStudent =
        raw.studentId && students.some((s) => s.id === raw.studentId)
          ? raw.studentId
          : studentByReportId.get(raw.reportId)?.id || raw.studentId;
      if (!mappedStudent) return;
      if (deletedStudentIds.has(mappedStudent)) return;
      if ((raw.examVersion ?? 1) < activeVersion) return;
      const normalized: ExamAttemptRecord = {
        ...raw,
        studentId: mappedStudent,
      };
      const picked = pickFresherAttempt(merged.get(mappedStudent), normalized);
      if (picked) merged.set(mappedStudent, picked);
    };

    serverAttemptsList.forEach(consider);
    Object.values(cloudAttemptsMap).forEach(consider);
    return merged;
  }, [
    serverAttemptsList,
    cloudAttemptsMap,
    students,
    studentByReportId,
    deletedStudentIds,
    activeVersion,
  ]);

  const targetClassSet = useMemo(() => {
    const list = (examSettings.targetClasses ?? []).filter(Boolean);
    return list.length > 0 ? new Set(list) : null;
  }, [examSettings.targetClasses]);

  const targetedStudents = useMemo(() => {
    return students.filter((s) => {
      if (targetClassSet && !targetClassSet.has(s.className)) return false;
      return true;
    });
  }, [students, targetClassSet]);

  const availableFilterClasses = useMemo(() => {
    const base = targetClassSet
      ? activeClasses.filter((c) => targetClassSet.has(c))
      : activeClasses;
    return base;
  }, [activeClasses, targetClassSet]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return targetedStudents
      .filter((s) => (classFilter === 'Semua Kelas' ? true : s.className === classFilter))
      .map((student) => {
        const attempt = mergedAttemptByStudentId.get(student.id) ?? null;
        const status: StudentRowStatus = attempt
          ? attempt.status === 'submitted'
            ? 'submitted'
            : 'in_progress'
          : 'not_started';
        return { student, attempt, status };
      })
      .filter((row) => {
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (q) {
          return (
            row.student.name.toLowerCase().includes(q) ||
            row.student.nis.toLowerCase().includes(q) ||
            row.student.className.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const rank = (s: StudentRowStatus) =>
          s === 'in_progress' ? 0 : s === 'submitted' ? 1 : 2;
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        if (a.status === 'submitted' && b.status === 'submitted') {
          return (b.attempt?.score ?? 0) - (a.attempt?.score ?? 0);
        }
        return a.student.name.localeCompare(b.student.name, 'id');
      });
  }, [targetedStudents, mergedAttemptByStudentId, classFilter, statusFilter, searchQuery]);

  // KPI calculations across filtered class (or all targeted)
  const kpiScopeStudents = useMemo(() => {
    return targetedStudents.filter((s) =>
      classFilter === 'Semua Kelas' ? true : s.className === classFilter
    );
  }, [targetedStudents, classFilter]);

  const stats = useMemo(() => {
    let inProgress = 0;
    let submitted = 0;
    let notStarted = 0;
    let tuntasCount = 0;
    let unsyncedSubmittedCount = 0;
    const scores: number[] = [];

    kpiScopeStudents.forEach((s) => {
      const att = mergedAttemptByStudentId.get(s.id);
      if (!att) {
        notStarted += 1;
        return;
      }
      if (att.status === 'submitted') {
        submitted += 1;
        scores.push(att.score);
        if (!att.syncedToPengetahuan) unsyncedSubmittedCount += 1;
        const effKkm = resolveEffectiveKkm({
          semester: effectiveSemester,
          className: s.className,
          semesterKkm,
          classKkm,
        });
        if (att.score >= effKkm) tuntasCount += 1;
      } else {
        inProgress += 1;
      }
    });

    const avg =
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) /
          10
        : 0;
    const max = scores.length > 0 ? Math.max(...scores) : 0;
    const min = scores.length > 0 ? Math.min(...scores) : 0;
    const tuntasPct =
      submitted > 0 ? Math.round((tuntasCount / submitted) * 100) : 0;

    return {
      total: kpiScopeStudents.length,
      inProgress,
      submitted,
      notStarted,
      avg,
      max,
      min,
      tuntasCount,
      tuntasPct,
      unsyncedSubmittedCount,
    };
  }, [
    kpiScopeStudents,
    mergedAttemptByStudentId,
    effectiveSemester,
    semesterKkm,
    classKkm,
  ]);

  // Score distribution chart data
  const scoreDistributionData = useMemo(() => {
    const bins = [
      { range: '0–59', count: 0, fill: '#ef4444' },
      { range: '60–69', count: 0, fill: '#f97316' },
      { range: '70–79', count: 0, fill: '#eab308' },
      { range: '80–89', count: 0, fill: '#10b981' },
      { range: '90–100', count: 0, fill: '#047857' },
    ];
    kpiScopeStudents.forEach((s) => {
      const att = mergedAttemptByStudentId.get(s.id);
      if (!att || att.status !== 'submitted') return;
      if (att.score >= 90) bins[4].count += 1;
      else if (att.score >= 80) bins[3].count += 1;
      else if (att.score >= 70) bins[2].count += 1;
      else if (att.score >= 60) bins[1].count += 1;
      else bins[0].count += 1;
    });
    return bins;
  }, [kpiScopeStudents, mergedAttemptByStudentId]);

  // Average score per class chart data
  const classAvgData = useMemo(() => {
    const map = new Map<string, { sum: number; count: number; total: number }>();
    targetedStudents.forEach((s) => {
      const bucket = map.get(s.className) ?? { sum: 0, count: 0, total: 0 };
      bucket.total += 1;
      const att = mergedAttemptByStudentId.get(s.id);
      if (att && att.status === 'submitted') {
        bucket.sum += att.score;
        bucket.count += 1;
      }
      map.set(s.className, bucket);
    });
    return Array.from(map.entries())
      .map(([className, val]) => ({
        className,
        avg: val.count > 0 ? Math.round((val.sum / val.count) * 10) / 10 : 0,
        submitted: val.count,
        total: val.total,
      }))
      .sort((a, b) => a.className.localeCompare(b.className, 'id'));
  }, [targetedStudents, mergedAttemptByStudentId]);

  // Item analysis per question sorted by lowest % correct first
  const itemAnalysis = useMemo(() => {
    const qLookup = new Map<string, ExamQuestion>();
    examQuestions.forEach((q) => qLookup.set(q.id, q));
    const agg = new Map<
      string,
      { questionId: string; topic: string; answered: number; correct: number; wrong: number }
    >();

    kpiScopeStudents.forEach((s) => {
      const att = mergedAttemptByStudentId.get(s.id);
      if (!att || att.status !== 'submitted' || !Array.isArray(att.questionStats)) {
        return;
      }
      att.questionStats.forEach((st) => {
        if (!st.questionId) return;
        const entry = agg.get(st.questionId) ?? {
          questionId: st.questionId,
          topic: qLookup.get(st.questionId)?.topic || 'Umum',
          answered: 0,
          correct: 0,
          wrong: 0,
        };
        entry.answered += 1;
        if (st.correct) entry.correct += 1;
        else entry.wrong += 1;
        agg.set(st.questionId, entry);
      });
    });

    return Array.from(agg.values())
      .map((item) => {
        const pct =
          item.answered > 0 ? Math.round((item.correct / item.answered) * 100) : 0;
        const q = qLookup.get(item.questionId);
        return {
          ...item,
          questionText: q?.question ?? `Soal ID: ${item.questionId}`,
          pct,
          diff: difficultyLabel(pct),
        };
      })
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered);
  }, [kpiScopeStudents, mergedAttemptByStudentId, examQuestions]);

  async function handleSyncScoresToPengetahuan() {
    const submittedEntries = kpiScopeStudents
      .map((student) => ({
        student,
        attempt: mergedAttemptByStudentId.get(student.id),
      }))
      .filter(
        (item): item is { student: AdminStudentSummary; attempt: ExamAttemptRecord } =>
          Boolean(item.attempt && item.attempt.status === 'submitted')
      );

    if (submittedEntries.length === 0) {
      setNotice({
        type: 'warning',
        text: 'Belum ada siswa yang selesai mengerjakan ujian untuk disinkronkan.',
      });
      return;
    }

    setBusySync(true);
    setNotice(null);
    try {
      const targetStudentIds = submittedEntries.map((x) => x.student.id);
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

      if (matCodes.length === 0) {
        setNotice({
          type: 'error',
          text: 'Tidak ada materi aktif pada semester tujuan. Cek pengaturan Materi.',
        });
        return;
      }

      // Build unified batch grade updates so Cloud & local state stay in sync
      const batchItems: Array<{
        studentId: string;
        semester: string;
        materialCode: string;
        praktikScore: number | string | null;
        pengetahuanScore: number | string | null;
        teacherNote?: string;
      }> = [];

      const existingGradeMap = new Map<string, GradeRecord>();
      payload.grades.forEach((g) => {
        existingGradeMap.set(`${g.studentId}::${g.semester}::${g.materialCode}`, g);
      });

      submittedEntries.forEach(({ student, attempt }) => {
        matCodes.forEach((code) => {
          const prev = existingGradeMap.get(
            `${student.id}::${effectiveSemester}::${code}`
          );
          batchItems.push({
            studentId: student.id,
            semester: effectiveSemester,
            materialCode: code,
            praktikScore: prev?.praktikScore ?? null,
            pengetahuanScore: attempt.score,
            teacherNote:
              prev?.teacherNote ||
              `Otomatis dari Ujian PJOK (${examSettings.title})`,
          });
        });
      });

      // Attempt backend endpoint first
      let serverHandled = false;
      if (!isCloudAdminToken(token)) {
        const apiRes = await tryJsonApiFetch<{
          ok?: boolean;
          syncedCount?: number;
          savedGrades?: GradeRecord[];
          createdNotifications?: NotificationRecord[];
          error?: string;
        }>(
          '/api/admin/exam/attempts/sync-grades',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              studentIds: targetStudentIds,
              semester: effectiveSemester,
              materialCode: effectiveMaterialCode,
            }),
          },
          false
        );
        if (apiRes.reachable && apiRes.ok && apiRes.data.savedGrades) {
          serverHandled = true;
          await onApplyGradeMutations({
            savedGrades: apiRes.data.savedGrades,
            createdNotifications: apiRes.data.createdNotifications ?? [],
          });
        }
      }

      if (!serverHandled) {
        const localRes = applyBatchGradesCloudLocal(payload, batchItems);
        if (!localRes.ok) {
          setNotice({ type: 'error', text: localRes.error });
          return;
        }
        await onApplyGradeMutations({
          savedGrades: localRes.savedGrades,
          createdNotifications: localRes.createdNotifications,
        });
      }

      // Mark each synced attempt in Cloud shard
      const nowIso = new Date().toISOString();
      if (isFirebaseAdminReady()) {
        await Promise.all(
          submittedEntries.map(async ({ student, attempt }) => {
            const rid =
              attempt.reportId ||
              reportIdByStudentId[student.id] ||
              (await getExamAttemptReportId(student.nis));
            await markExamAttemptSyncedInCloud(rid, {
              syncedAt: nowIso,
              syncedSemester: effectiveSemester,
              syncedMaterialCode: effectiveMaterialCode,
            }).catch(() => undefined);
          })
        );
      }

      setServerAttemptsList((prev) =>
        prev.map((a) =>
          targetStudentIds.includes(a.studentId)
            ? {
                ...a,
                syncedToPengetahuan: true,
                syncedAt: nowIso,
                syncedSemester: effectiveSemester,
                syncedMaterialCode: effectiveMaterialCode,
              }
            : a
        )
      );

      setNotice({
        type: 'success',
        text: `Berhasil menyinkronkan nilai ${submittedEntries.length} siswa ke Nilai Pengetahuan (${effectiveSemester}${effectiveMaterialCode === 'ALL' ? ' · Semua Materi Aktif' : ` · ${effectiveMaterialCode}`}).`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyinkronkan nilai ujian ke Nilai Pengetahuan.',
      });
    } finally {
      setBusySync(false);
    }
  }

  async function executeConfirmAction() {
    if (!confirmAction) return;
    setBusyAction(true);
    setNotice(null);
    try {
      if (confirmAction.kind === 'restart' && confirmAction.student) {
        const stu = confirmAction.student;
        const rid =
          confirmAction.attempt?.reportId ||
          reportIdByStudentId[stu.id] ||
          (await getExamAttemptReportId(stu.nis));

        if (!isCloudAdminToken(token)) {
          await tryJsonApiFetchWithRetry(
            '/api/admin/exam/attempts/restart',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ studentId: stu.id }),
            },
            false
          ).catch(() => null);
        }
        if (isFirebaseAdminReady()) {
          await deleteStudentExamAttemptFromCloud(rid);
        }
        setDeletedStudentIds((prev) => {
          const next = new Set(prev);
          next.add(stu.id);
          return next;
        });
        setServerAttemptsList((prev) => prev.filter((a) => a.studentId !== stu.id));
        setCloudAttemptsMap((prev) => {
          const next = { ...prev };
          delete next[rid];
          return next;
        });
        setNotice({
          type: 'success',
          text: `Ujian atas nama ${stu.name} (${stu.className}) berhasil di-restart. Siswa dapat mengerjakan ulang sekarang.`,
        });
      } else if (confirmAction.kind === 'delete_one' && confirmAction.student) {
        const stu = confirmAction.student;
        const rid =
          confirmAction.attempt?.reportId ||
          reportIdByStudentId[stu.id] ||
          (await getExamAttemptReportId(stu.nis));

        if (!isCloudAdminToken(token)) {
          await tryJsonApiFetchWithRetry(
            `/api/admin/exam/attempts/${encodeURIComponent(stu.id)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            },
            false
          ).catch(() => null);
        }
        if (isFirebaseAdminReady()) {
          await deleteStudentExamAttemptFromCloud(rid);
        }
        setDeletedStudentIds((prev) => {
          const next = new Set(prev);
          next.add(stu.id);
          return next;
        });
        setServerAttemptsList((prev) => prev.filter((a) => a.studentId !== stu.id));
        setCloudAttemptsMap((prev) => {
          const next = { ...prev };
          delete next[rid];
          return next;
        });
        setNotice({
          type: 'success',
          text: `Hasil ujian ${stu.name} berhasil dihapus.`,
        });
      } else if (confirmAction.kind === 'delete_all') {
        let nextSettings: ExamSettings = {
          ...examSettings,
          examVersion: activeVersion + 1,
        };
        if (!isCloudAdminToken(token)) {
          const apiRes = await tryJsonApiFetch<{
            ok?: boolean;
            settings?: ExamSettings;
          }>(
            '/api/admin/exam/attempts',
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            },
            false
          ).catch(() => null);
          if (apiRes && apiRes.reachable && apiRes.ok && apiRes.data.settings) {
            nextSettings = apiRes.data.settings;
          }
        }
        if (isFirebaseAdminReady()) {
          await deleteAllExamAttemptsFromCloud();
        }
        setServerAttemptsList([]);
        setCloudAttemptsMap({});
        setDeletedStudentIds(new Set());
        onExamSettingsUpdated?.(nextSettings);
        await onRefresh();
        setNotice({
          type: 'success',
          text: 'Seluruh hasil & progres ujian berhasil dihapus bersih. Semua siswa dapat mulai ulang.',
        });
      }
      setConfirmAction(null);
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memproses aksi ujian. Pastikan akun Google Admin terhubung.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  function handleExportExcel() {
    const excelRows = rows.map((row, idx) => {
      const a = row.attempt;
      return {
        No: idx + 1,
        NISN: row.student.nis,
        Nama: row.student.name,
        Kelas: row.student.className,
        Status:
          row.status === 'submitted'
            ? 'Selesai'
            : row.status === 'in_progress'
              ? 'Sedang Mengerjakan'
              : 'Belum Mulai',
        'Terjawab / Total': a ? `${a.answeredCount}/${a.totalQuestions}` : '-',
        Nilai: row.status === 'submitted' && a ? a.score : '-',
        Benar: row.status === 'submitted' && a ? a.correctCount : '-',
        Salah: row.status === 'submitted' && a ? a.wrongCount : '-',
        'Durasi (Detik)': a ? a.elapsedSeconds : '-',
        'Peringatan Keamanan': a ? a.shieldCount : 0,
        'Sinkron Pengetahuan': a?.syncedToPengetahuan ? 'Ya' : 'Belum',
        'Waktu Kumpul': formatDateTimeShort(a?.submittedAt),
      };
    });

    const itemRows = itemAnalysis.map((it, idx) => ({
      No: idx + 1,
      Topik: it.topic,
      Pertanyaan: it.questionText,
      Dijawab: it.answered,
      Benar: it.correct,
      Salah: it.wrong,
      'Akurasi (%)': it.pct,
      'Tingkat Kesulitan': it.diff.label,
    }));

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(excelRows);
    XLSX.utils.book_append_sheet(wb, ws1, 'Hasil Ujian Siswa');
    if (itemRows.length > 0) {
      const ws2 = XLSX.utils.json_to_sheet(itemRows);
      XLSX.utils.book_append_sheet(wb, ws2, 'Analisis Butir Soal');
    }
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Analitik_Ujian_PJOK_${stamp}.xlsx`);
  }

  const scheduleSummary = formatExamScheduleSummary(examSettings);

  return (
    <div className="space-y-6">
      {/* Live Status & Action Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                liveConnected
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  liveConnected ? 'animate-pulse bg-emerald-600' : 'bg-amber-600'
                }`}
              />
              {liveConnected ? 'Live Real-Time' : 'Sinkron Lokal'}
            </span>
            <h2 className="font-display text-base font-bold text-slate-900">
              Analitik & Hasil Ujian Siswa
            </h2>
            {lastUpdatedAt && (
              <span className="font-mono text-[11px] text-slate-400">
                · Update {formatDateTimeShort(lastUpdatedAt)}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Jadwal: <strong className="text-slate-700">{scheduleSummary}</strong> ·{' '}
            Target Nilai Pengetahuan:{' '}
            <strong className="text-slate-700">
              {effectiveSemester} (
              {effectiveMaterialCode === 'ALL'
                ? 'Semua Materi Aktif'
                : effectiveMaterialCode}
              )
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-4 items-center gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            disabled={loadingLive}
            onClick={() => void handleManualRefresh()}
            title="Refresh Live"
            aria-label="Refresh Live"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:px-3.5 sm:py-2"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh Live</span>
          </button>

          <button
            type="button"
            disabled={busySync || stats.submitted === 0}
            onClick={() => void handleSyncScoresToPengetahuan()}
            title={`Sinkron ke Pengetahuan${stats.unsyncedSubmittedCount > 0 ? ` (${stats.unsyncedSubmittedCount})` : ''}`}
            aria-label={`Sinkron ke Pengetahuan${stats.unsyncedSubmittedCount > 0 ? ` (${stats.unsyncedSubmittedCount})` : ''}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 sm:px-3.5 sm:py-2"
          >
            <Sparkles className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">
              {busySync
                ? 'Menyinkronkan...'
                : `Sinkron ke Pengetahuan${stats.unsyncedSubmittedCount > 0 ? ` (${stats.unsyncedSubmittedCount})` : ''}`}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            title="Export Excel"
            aria-label="Export Excel"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3.5 sm:py-2"
          >
            <Download className="h-4 w-4 shrink-0 text-emerald-600 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Export Excel</span>
          </button>

          <button
            type="button"
            disabled={busyAction || mergedAttemptByStudentId.size === 0}
            onClick={() => setConfirmAction({ kind: 'delete_all' })}
            title="Hapus Semua Hasil"
            aria-label="Hapus Semua Hasil"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 sm:px-3.5 sm:py-2"
          >
            <Trash2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Hapus Semua Hasil</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : notice.type === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <Users className="h-3.5 w-3.5" />
            Target Siswa
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.total}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {classFilter === 'Semua Kelas' ? 'Semua target' : `Kelas ${classFilter}`}
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-700">
            <Clock className="h-3.5 w-3.5" />
            Sedang Mengerjakan
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-sky-900 tabular-nums">
            {stats.inProgress}
          </p>
          <p className="mt-0.5 text-[10px] text-sky-700">Live aktif saat ini</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Selesai Ujian
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
            {stats.submitted}
          </p>
          <p className="mt-0.5 text-[10px] text-emerald-700">
            {stats.total > 0
              ? `${Math.round((stats.submitted / stats.total) * 100)}% partisipasi`
              : '0% partisipasi'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
          <p className="text-[11px] font-semibold text-slate-500">Belum Mulai</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-700 tabular-nums">
            {stats.notStarted}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">Menunggu login</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <BarChart3 className="h-3.5 w-3.5" />
            Rata-rata Nilai
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.submitted > 0 ? stats.avg : '-'}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-slate-500">
            Min {stats.submitted > 0 ? stats.min : '-'} · Max{' '}
            {stats.submitted > 0 ? stats.max : '-'}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-4">
          <p className="text-[11px] font-semibold text-slate-500">Tuntas KKM</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.submitted > 0 ? `${stats.tuntasPct}%` : '-'}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {stats.tuntasCount} dari {stats.submitted} selesai
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Distribusi Nilai Siswa
          </h3>
          <p className="text-[11px] text-slate-500">
            Sebaran perolehan skor siswa yang telah mengumpulkan ujian.
          </p>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreDistributionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Jumlah Siswa" radius={[6, 6, 0, 0]}>
                  {scoreDistributionData.map((bin) => (
                    <Cell key={bin.range} fill={bin.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Rata-rata Nilai per Kelas
          </h3>
          <p className="text-[11px] text-slate-500">
            Perbandingan performa antar kelas yang masuk target ujian.
          </p>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classAvgData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="className" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar
                  dataKey="avg"
                  name="Rata-rata Nilai"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filters & Live Student Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5">
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Progres & Hasil Pengerjaan Siswa (Real-Time)
            </h3>
            <p className="text-[11px] text-slate-500">
              Menampilkan {rows.length} siswa. Klik Restart agar siswa dapat
              mengulang ujian, atau Hapus untuk membersihkan hasil.
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="Semua Kelas">Semua Kelas</option>
              {availableFilterClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | StudentRowStatus)
              }
              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
            >
              <option value="all">Semua Status</option>
              <option value="in_progress">Sedang Mengerjakan</option>
              <option value="submitted">Selesai</option>
              <option value="not_started">Belum Mulai</option>
            </select>

            <div className="relative col-span-2 w-full sm:w-44">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama / NISN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-8 text-xs text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Mobile Compact Full-Width List (No Horizontal Scroll) */}
        <div className="mt-3 space-y-2 md:hidden">
          {rows.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-6 text-center text-xs text-slate-500">
              Tidak ada siswa yang sesuai dengan filter.
            </div>
          ) : (
            rows.map(({ student, attempt, status }, idx) => {
              const pct =
                attempt && attempt.totalQuestions > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (attempt.answeredCount / attempt.totalQuestions) * 100
                      )
                    )
                  : 0;
              const effKkm = resolveEffectiveKkm({
                semester: effectiveSemester,
                className: student.className,
                semesterKkm,
                classKkm,
              });
              return (
                <div
                  key={student.id}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-2.5"
                >
                  {/* Row 1: Student identity & status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        <span className="mr-1 font-mono text-[10px] font-normal text-slate-400">
                          {idx + 1}.
                        </span>
                        {student.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500">
                        <span className="font-mono">
                          {student.className} · {student.nis}
                        </span>
                        {attempt && attempt.shieldCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 font-mono text-[9px] font-bold text-amber-800">
                            <ShieldAlert className="h-2.5 w-2.5" />
                            {attempt.shieldCount}
                          </span>
                        )}
                        {status === 'submitted' &&
                          attempt &&
                          (attempt.syncedToPengetahuan ? (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Masuk
                            </span>
                          ) : (
                            <span className="font-semibold text-amber-700">
                              Belum Sinkron
                            </span>
                          ))}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {status === 'submitted' ? (
                        <span className="inline-flex items-center rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Selesai
                        </span>
                      ) : status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-600" />
                          Proses
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                          Belum
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Always-visible exam progress */}
                  <div className="mt-2 flex items-center gap-2 border-t border-slate-200/70 pt-2">
                    <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                      Progres
                    </span>
                    <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          status === 'submitted'
                            ? 'bg-emerald-500'
                            : status === 'in_progress'
                              ? 'bg-sky-500'
                              : 'bg-slate-300'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                      {attempt
                        ? `${attempt.answeredCount}/${attempt.totalQuestions} (${pct}%)`
                        : '-'}
                    </span>
                  </div>

                  {/* Row 3: Always-visible Nilai, Benar/Salah, Durasi & Aksi */}
                  <div className="mt-2 grid grid-cols-4 items-center gap-1.5 rounded-lg border border-slate-200/70 bg-white px-2 py-1.5">
                    <div className="min-w-0">
                      <p className="text-[9px] font-medium text-slate-400">
                        Nilai
                      </p>
                      <p className="font-mono text-xs font-bold tabular-nums">
                        {status === 'submitted' && attempt ? (
                          <span
                            className={
                              attempt.score >= effKkm
                                ? 'text-emerald-700'
                                : 'text-red-600'
                            }
                          >
                            {attempt.score}
                          </span>
                        ) : (
                          <span className="font-normal text-slate-400">-</span>
                        )}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-medium text-slate-400">
                        B / S
                      </p>
                      <p className="truncate font-mono text-[11px] tabular-nums">
                        {status === 'submitted' && attempt ? (
                          <>
                            <span className="font-bold text-emerald-700">
                              {attempt.correctCount}
                            </span>
                            <span className="text-slate-300">/</span>
                            <span className="font-bold text-red-600">
                              {attempt.wrongCount}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[9px] font-medium text-slate-400">
                        Durasi
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-700 tabular-nums">
                        {attempt ? formatDuration(attempt.elapsedSeconds) : '-'}
                      </p>
                    </div>

                    <div className="flex flex-col items-end">
                      <p className="text-[9px] font-medium text-slate-400">
                        Aksi
                      </p>
                      {attempt ? (
                        <div className="mt-0.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: 'restart',
                                student,
                                attempt,
                              })
                            }
                            title="Restart ujian siswa"
                            aria-label="Restart ujian siswa"
                            className="inline-flex items-center justify-center rounded-md border border-amber-200 bg-amber-50 p-1 text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: 'delete_one',
                                student,
                                attempt,
                              })
                            }
                            title="Hapus hasil ujian siswa"
                            aria-label="Hapus hasil ujian siswa"
                            className="inline-flex items-center justify-center rounded-md border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-300">
                          —
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">No</th>
                <th className="px-3 py-2.5">Siswa</th>
                <th className="px-3 py-2.5">Kelas</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Progres</th>
                <th className="px-3 py-2.5 text-center">Nilai</th>
                <th className="px-3 py-2.5 text-center">Benar / Salah</th>
                <th className="px-3 py-2.5">Durasi</th>
                <th className="px-3 py-2.5 text-center">Keamanan</th>
                <th className="px-3 py-2.5">Pengetahuan</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Tidak ada siswa yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                rows.map(({ student, attempt, status }, idx) => {
                  const pct =
                    attempt && attempt.totalQuestions > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (attempt.answeredCount / attempt.totalQuestions) * 100
                          )
                        )
                      : 0;
                  const effKkm = resolveEffectiveKkm({
                    semester: effectiveSemester,
                    className: student.className,
                    semesterKkm,
                    classKkm,
                  });
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">
                          {student.name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {student.nis}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-700">
                        {student.className}
                      </td>
                      <td className="px-3 py-2.5">
                        {status === 'submitted' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Selesai
                          </span>
                        ) : status === 'in_progress' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-600" />
                            Mengerjakan
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                            Belum Mulai
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {attempt ? (
                          <div className="w-24">
                            <div className="flex justify-between font-mono text-[10px] text-slate-600">
                              <span>
                                {attempt.answeredCount}/{attempt.totalQuestions}
                              </span>
                              <span>{pct}%</span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  status === 'submitted'
                                    ? 'bg-emerald-500'
                                    : 'bg-sky-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {status === 'submitted' && attempt ? (
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              attempt.score >= effKkm
                                ? 'text-emerald-700'
                                : 'text-red-600'
                            }`}
                          >
                            {attempt.score}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] tabular-nums">
                        {status === 'submitted' && attempt ? (
                          <span>
                            <span className="font-bold text-emerald-700">
                              {attempt.correctCount}
                            </span>
                            <span className="text-slate-400"> / </span>
                            <span className="font-bold text-red-600">
                              {attempt.wrongCount}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        {attempt ? formatDuration(attempt.elapsedSeconds) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {attempt && attempt.shieldCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                            <ShieldAlert className="h-3 w-3" />
                            {attempt.shieldCount}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {status === 'submitted' && attempt ? (
                          attempt.syncedToPengetahuan ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Masuk
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-700">
                              Belum Sinkron
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {attempt ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  kind: 'restart',
                                  student,
                                  attempt,
                                })
                              }
                              title="Restart ujian siswa"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Restart</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  kind: 'delete_one',
                                  student,
                                  attempt,
                                })
                              }
                              title="Hapus hasil ujian siswa"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Item Analysis Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Analisis Butir Soal (Urut Tersulit)
            </h3>
            <p className="text-[11px] text-slate-500">
              Mengukur persentase jawaban benar per soal dari seluruh siswa yang
              sudah mengumpulkan.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600">
            {itemAnalysis.length} Soal Teranalisis
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Topik</th>
                <th className="px-3 py-2.5">Pertanyaan</th>
                <th className="px-3 py-2.5 text-center">Dijawab</th>
                <th className="px-3 py-2.5 text-center">Benar</th>
                <th className="px-3 py-2.5 text-center">Salah</th>
                <th className="px-3 py-2.5 text-center">% Akurasi</th>
                <th className="px-3 py-2.5 text-center">Tingkat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itemAnalysis.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Belum ada data jawaban siswa untuk analisis butir soal.
                  </td>
                </tr>
              ) : (
                itemAnalysis.map((it) => (
                  <tr key={it.questionId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {it.topic}
                      </span>
                    </td>
                    <td className="max-w-md px-3 py-2.5 text-slate-800">
                      <p className="line-clamp-2">{it.questionText}</p>
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-700">
                      {it.answered}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-emerald-700">
                      {it.correct}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-red-600">
                      {it.wrong}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-slate-900">
                      {it.pct}%
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold ${it.diff.className}`}
                      >
                        {it.diff.label}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* In-App Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {confirmAction.kind === 'restart'
                    ? 'Restart Ujian Siswa?'
                    : confirmAction.kind === 'delete_one'
                      ? 'Hapus Hasil Ujian Siswa?'
                      : 'Hapus Semua Hasil Ujian?'}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {confirmAction.kind === 'restart' && confirmAction.student
                    ? `Progres dan hasil ujian ${confirmAction.student.name} (${confirmAction.student.className}) akan direset agar siswa dapat mengerjakan ulang dari awal. Nilai Pengetahuan yang sudah masuk tidak dihapus.`
                    : confirmAction.kind === 'delete_one' && confirmAction.student
                      ? `Hasil ujian ${confirmAction.student.name} (${confirmAction.student.className}) akan dihapus dari rekap & Cloud. Nilai Pengetahuan yang sudah tersinkron tetap aman.`
                      : 'Seluruh progres dan hasil ujian semua siswa akan dihapus dari server dan Cloud, serta versi sesi ujian dinaikkan agar semua siswa mulai ulang bersih.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void executeConfirmAction()}
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${
                  confirmAction.kind === 'restart'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {busyAction
                  ? 'Memproses...'
                  : confirmAction.kind === 'restart'
                    ? 'Ya, Restart Ujian'
                    : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
