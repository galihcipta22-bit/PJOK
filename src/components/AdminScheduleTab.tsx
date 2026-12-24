import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import type {
  AdminStudentSummary,
  AttendanceRecord,
  MaterialCode,
  MaterialDefinition,
  PjokAgendaEntry,
  PjokScheduleDay,
  PjokScheduleEntry,
  SchoolSettings,
} from '../types.ts';
import {
  DEFAULT_CLASSES,
  resolveActiveMaterialsForSemester,
  resolveEffectiveKkm,
  resolveMaterialKktp,
} from '../utils/athleteAnalytics.ts';
import { exportManualAttendanceSheetPdf } from '../utils/attendanceSheetPdf.ts';
import {
  downloadPjokScheduleTemplate,
  exportPjokScheduleToFile,
  parsePjokScheduleSpreadsheetFile,
  type ParsedPjokScheduleImportResult,
} from '../utils/excelHelper.ts';
import { exportManualGradeSheetPdf } from '../utils/manualGradeSheetPdf.ts';
import { exportPjokAgendaToPdf } from '../utils/pdfExport.ts';
import {
  PJOK_SCHEDULE_DAYS,
  compareClassNames,
  computeClassAttendanceForDate,
  findMatchingScheduleSlots,
  formatIndonesianDateLabel,
  formatIndonesianMonthLabel,
  formatScheduleSlotShort,
  getDayBadgeStyles,
  getIndonesianDayFromDate,
  sanitizeAgendaDate,
  sortPjokScheduleEntries,
} from '../utils/pjokSchedule.ts';

interface AdminScheduleTabProps {
  settings: SchoolSettings;
  schedules: PjokScheduleEntry[];
  agendas: PjokAgendaEntry[];
  students: AdminStudentSummary[];
  attendance: AttendanceRecord[];
  availableClasses: string[];
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  semesterKkm?: Record<string, number>;
  classKkm?: Record<string, number>;
  availableSemesters: string[];
  scheduleMenuEnabled: boolean;
  savingSchedule: boolean;
  savingAgenda: boolean;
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
  onSaveAgenda: (
    input: Partial<PjokAgendaEntry> & {
      date: string;
      className: string;
      materialTaught: string;
      presentCount: number;
      teachingNotes?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAgenda: (id: string) => Promise<{ ok: boolean; error?: string }>;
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

const DAY_TO_JS_INDEX: Record<PjokScheduleDay, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveRecentDateForDay(day: PjokScheduleDay): string {
  const now = new Date();
  const targetDow = DAY_TO_JS_INDEX[day];
  const currentDow = now.getDay();
  const diff = (currentDow - targetDow + 7) % 7;
  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveCurrentWeekIsoDateForDay(
  day: PjokScheduleDay,
  baseDate = new Date()
): string {
  const currentDow = baseDate.getDay();
  const diffToMonday = currentDow === 0 ? 1 : 1 - currentDow;
  const dayOffset = DAY_TO_JS_INDEX[day] - 1;
  const dt = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + diffToMonday + dayOffset
  );
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveCurrentWeekDateForDay(
  day: PjokScheduleDay,
  baseDate = new Date()
): string {
  const currentDow = baseDate.getDay();
  const diffToMonday = currentDow === 0 ? 1 : 1 - currentDow;
  const dayOffset = DAY_TO_JS_INDEX[day] - 1;
  const dt = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + diffToMonday + dayOffset
  );
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agt',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${dt.getDate()} ${months[dt.getMonth()] ?? ''} ${dt.getFullYear()}`;
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

type ScheduleRealtimeState =
  | 'live'
  | 'upcoming_soon'
  | 'today_later'
  | 'today_past'
  | 'other_day';

function formatShortIndonesianDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return isoDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agt',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

function getScheduleRealtimeStatus(
  item: PjokScheduleEntry,
  now: Date
): {
  state: ScheduleRealtimeState;
  minutesUntilStart: number | null;
  minutesLeft: number | null;
} {
  if (item.date) {
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (item.date !== todayIso) {
      return { state: 'other_day', minutesUntilStart: null, minutesLeft: null };
    }
  } else {
    const targetDow = DAY_TO_JS_INDEX[item.day];
    if (now.getDay() !== targetDow) {
      return { state: 'other_day', minutesUntilStart: null, minutesLeft: null };
    }
  }
  const startMins = parseTimeToMinutes(item.startTime);
  const endMins = parseTimeToMinutes(item.endTime);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  if (startMins === null || endMins === null) {
    return { state: 'today_later', minutesUntilStart: null, minutesLeft: null };
  }
  if (nowMins >= startMins && nowMins <= endMins) {
    return {
      state: 'live',
      minutesUntilStart: 0,
      minutesLeft: Math.max(0, endMins - nowMins),
    };
  }
  if (nowMins < startMins) {
    const diff = startMins - nowMins;
    if (diff <= 30) {
      return {
        state: 'upcoming_soon',
        minutesUntilStart: diff,
        minutesLeft: null,
      };
    }
    return {
      state: 'today_later',
      minutesUntilStart: diff,
      minutesLeft: null,
    };
  }
  return { state: 'today_past', minutesUntilStart: null, minutesLeft: null };
}

function formatRealtimeClockLabel(now: Date): string {
  const dayNames = [
    'Minggu',
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
  ];
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${dayNames[now.getDay()] ?? ''}, ${hh}:${mm} WIB`;
}

export function AdminScheduleTab({
  settings,
  schedules,
  agendas,
  students,
  attendance,
  availableClasses,
  availableMaterials,
  semesterMaterials,
  semesterKkm,
  classKkm,
  availableSemesters,
  scheduleMenuEnabled,
  savingSchedule,
  savingAgenda,
  savingVisibility,
  refreshing,
  onToggleVisibility,
  onRefresh,
  onSaveEntry,
  onDeleteEntry,
  onImportEntries,
  onSaveAgenda,
  onDeleteAgenda,
}: AdminScheduleTabProps) {
  const [subTab, setSubTab] = useState<'schedule' | 'agenda'>('schedule');

  // Schedule state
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
  const [formDate, setFormDate] = useState('');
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

  // Schedule PDF print controls (blank date vs auto-filled date)
  const [pdfDateMode, setPdfDateMode] = useState<'blank' | 'auto'>('blank');
  const [pdfCustomDate, setPdfCustomDate] = useState<string>(() =>
    getTodayLocalIso()
  );
  const [exportingSchedulePdfKey, setExportingSchedulePdfKey] = useState<
    string | null
  >(null);
  const [schedulePdfFeedback, setSchedulePdfFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Real-time reminder clock + schedule completion/note sync state
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [syncingScheduleId, setSyncingScheduleId] = useState<string | null>(
    null
  );
  const [confirmUnmarkId, setConfirmUnmarkId] = useState<string | null>(null);
  const [editingNoteScheduleId, setEditingNoteScheduleId] = useState<
    string | null
  >(null);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Agenda Pembelajaran state
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const [agendaPeriodMode, setAgendaPeriodMode] = useState<
    'daily' | 'monthly' | 'semester'
  >('monthly');
  const [agendaDailyDate, setAgendaDailyDate] = useState(todayIso);
  const [agendaMonthKey, setAgendaMonthKey] = useState(todayIso.slice(0, 7));
  const [agendaSemesterFilter, setAgendaSemesterFilter] = useState(
    settings.activeSemester || availableSemesters[0] || 'ALL'
  );
  const [agendaClassFilter, setAgendaClassFilter] = useState('Semua Kelas');
  const [agendaSearch, setAgendaSearch] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [confirmDeleteAgendaId, setConfirmDeleteAgendaId] = useState<
    string | null
  >(null);

  // Agenda modal state
  const [agendaModalOpen, setAgendaModalOpen] = useState(false);
  const [editingAgendaId, setEditingAgendaId] = useState<string | undefined>(
    undefined
  );
  const [agendaFormDate, setAgendaFormDate] = useState(todayIso);
  const [agendaFormSemester, setAgendaFormSemester] = useState(
    settings.activeSemester || availableSemesters[0] || 'Ganjil 2026/2027'
  );
  const [agendaFormClass, setAgendaFormClass] = useState(
    availableClasses[0] || DEFAULT_CLASSES[0] || 'VII A'
  );
  const [agendaFormScheduleId, setAgendaFormScheduleId] = useState('');
  const [agendaFormSlotLabel, setAgendaFormSlotLabel] = useState('');
  const [agendaFormMaterial, setAgendaFormMaterial] = useState('');
  const [agendaFormPresentCount, setAgendaFormPresentCount] = useState('0');
  const [agendaFormTotalStudents, setAgendaFormTotalStudents] = useState<
    number | undefined
  >(undefined);
  const [agendaFormAttendanceSummary, setAgendaFormAttendanceSummary] =
    useState('');
  const [agendaFormNotes, setAgendaFormNotes] = useState('');
  const [agendaFormTeacher, setAgendaFormTeacher] = useState(
    settings.teacherName
  );
  const [agendaFormError, setAgendaFormError] = useState<string | null>(null);

  const classOptions = useMemo(() => {
    const merged = new Set<string>([
      ...DEFAULT_CLASSES,
      ...availableClasses,
      ...schedules.map((s) => s.className),
      ...agendas.map((a) => a.className),
    ]);
    return Array.from(merged).filter(Boolean).sort(compareClassNames);
  }, [availableClasses, schedules, agendas]);

  const semesterOptions = useMemo(() => {
    const set = new Set<string>([
      ...(availableSemesters ?? []),
      settings.activeSemester,
      ...agendas.map((a) => a.semester),
    ]);
    return Array.from(set).filter(Boolean);
  }, [availableSemesters, settings.activeSemester, agendas]);

  const activeSemesterMaterialsForSchedule = useMemo(
    () =>
      resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        settings.activeSemester
      ),
    [availableMaterials, semesterMaterials, settings.activeSemester]
  );

  const activeSemesterMaterialsForAgenda = useMemo(
    () =>
      resolveActiveMaterialsForSemester(
        availableMaterials,
        semesterMaterials,
        agendaFormSemester
      ),
    [availableMaterials, semesterMaterials, agendaFormSemester]
  );

  // Schedule filters & grouping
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

  const sortedFilteredEntries = useMemo(
    () =>
      sortPjokScheduleEntries(filteredEntries).sort((a, b) => {
        if (a.day !== b.day) {
          return DAY_TO_JS_INDEX[a.day] - DAY_TO_JS_INDEX[b.day];
        }
        const startDiff = a.startTime.localeCompare(b.startTime);
        if (startDiff !== 0) return startDiff;
        const endDiff = a.endTime.localeCompare(b.endTime);
        if (endDiff !== 0) return endDiff;
        return compareClassNames(a.className, b.className);
      }),
    [filteredEntries]
  );

  const weekDateByDay = useMemo(() => {
    const map = {} as Record<PjokScheduleDay, string>;
    PJOK_SCHEDULE_DAYS.forEach((day) => {
      map[day] = resolveCurrentWeekIsoDateForDay(day, nowTick);
    });
    return map;
  }, [nowTick]);

  const weekAgendaByScheduleId = useMemo(() => {
    const map = new Map<string, PjokAgendaEntry>();
    schedules.forEach((sch) => {
      const targetDate = sch.date || weekDateByDay[sch.day];
      const exactMatch = agendas.find(
        (a) => a.date === targetDate && a.scheduleId === sch.id
      );
      if (exactMatch) {
        map.set(sch.id, exactMatch);
        return;
      }
      const fallbackMatch = agendas.find(
        (a) =>
          a.date === targetDate &&
          a.className === sch.className &&
          !a.scheduleId
      );
      if (fallbackMatch) {
        map.set(sch.id, fallbackMatch);
      }
    });
    return map;
  }, [schedules, agendas, weekDateByDay]);

  const realtimeScheduleStats = useMemo(() => {
    let liveItems: PjokScheduleEntry[] = [];
    let soonItems: PjokScheduleEntry[] = [];
    let doneCount = 0;

    sortedFilteredEntries.forEach((item) => {
      if (weekAgendaByScheduleId.has(item.id)) doneCount += 1;
      const rt = getScheduleRealtimeStatus(item, nowTick);
      if (rt.state === 'live') liveItems.push(item);
      else if (rt.state === 'upcoming_soon') soonItems.push(item);
    });

    return {
      liveItems,
      soonItems,
      doneCount,
    };
  }, [sortedFilteredEntries, weekAgendaByScheduleId, nowTick]);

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

  async function saveScheduleEntryToAgenda(
    item: PjokScheduleEntry,
    manualNotes?: string
  ): Promise<{ ok: boolean; error?: string }> {
    const targetDate = item.date || weekDateByDay[item.day];
    const existing = weekAgendaByScheduleId.get(item.id);
    const liveAtt = computeClassAttendanceForDate(
      item.className,
      targetDate,
      students,
      attendance
    );
    const nextMaterial =
      existing?.materialTaught ||
      item.materialTopic ||
      activeSemesterMaterialsForSchedule[0]?.name ||
      availableMaterials[0]?.name ||
      'Pembelajaran PJOK';
    const nextNotes =
      manualNotes !== undefined ? manualNotes.trim() : existing?.teachingNotes || '';

    return onSaveAgenda({
      id: existing?.id,
      date: existing?.date || targetDate,
      semester:
        existing?.semester ||
        settings.activeSemester ||
        semesterOptions[0] ||
        'Ganjil 2026/2027',
      className: item.className,
      scheduleId: item.id,
      scheduleSlotLabel: formatScheduleSlotShort(item),
      materialTaught: nextMaterial,
      presentCount:
        liveAtt.recordedCount > 0
          ? liveAtt.presentCount
          : (existing?.presentCount ?? liveAtt.presentCount),
      totalStudentsCount:
        liveAtt.totalStudents > 0
          ? liveAtt.totalStudents
          : existing?.totalStudentsCount,
      attendanceSummaryText:
        liveAtt.recordedCount > 0
          ? liveAtt.summaryText
          : existing?.attendanceSummaryText || liveAtt.summaryText,
      teachingNotes: nextNotes,
      teacherName:
        existing?.teacherName || item.teacherName || settings.teacherName,
    });
  }

  async function handleToggleScheduleDone(item: PjokScheduleEntry) {
    const existing = weekAgendaByScheduleId.get(item.id);
    if (existing) {
      if (existing.teachingNotes?.trim()) {
        setConfirmUnmarkId(item.id);
        return;
      }
      setSyncingScheduleId(item.id);
      setSchedulePdfFeedback(null);
      try {
        const res = await onDeleteAgenda(existing.id);
        if (!res.ok) {
          setSchedulePdfFeedback({
            type: 'error',
            text: res.error || 'Gagal membatalkan tanda terlaksana.',
          });
        } else {
          setSchedulePdfFeedback({
            type: 'success',
            text: `Tanda terlaksana Kelas ${item.className} (${item.day}) dibatalkan & dihapus dari Agenda minggu ini.`,
          });
        }
      } finally {
        setSyncingScheduleId(null);
      }
      return;
    }

    setSyncingScheduleId(item.id);
    setSchedulePdfFeedback(null);
    try {
      const res = await saveScheduleEntryToAgenda(item);
      if (!res.ok) {
        setSchedulePdfFeedback({
          type: 'error',
          text: res.error || 'Gagal menandai jadwal & sinkron ke Agenda.',
        });
      } else {
        setSchedulePdfFeedback({
          type: 'success',
          text: `Kelas ${item.className} (${item.day}, ${item.startTime}–${item.endTime}) ditandai TERLAKSANA & disinkronkan ke Agenda.`,
        });
      }
    } finally {
      setSyncingScheduleId(null);
    }
  }

  async function handleConfirmUnmarkDone(item: PjokScheduleEntry) {
    const existing = weekAgendaByScheduleId.get(item.id);
    setConfirmUnmarkId(null);
    if (!existing) return;
    setSyncingScheduleId(item.id);
    setSchedulePdfFeedback(null);
    try {
      const res = await onDeleteAgenda(existing.id);
      if (!res.ok) {
        setSchedulePdfFeedback({
          type: 'error',
          text: res.error || 'Gagal membatalkan tanda terlaksana.',
        });
      } else {
        setSchedulePdfFeedback({
          type: 'success',
          text: `Tanda terlaksana & catatan Kelas ${item.className} (${item.day}) dibatalkan dari Agenda minggu ini.`,
        });
      }
    } finally {
      setSyncingScheduleId(null);
    }
  }

  function handleOpenInlineNote(item: PjokScheduleEntry) {
    const existing = weekAgendaByScheduleId.get(item.id);
    setConfirmUnmarkId(null);
    setEditingNoteScheduleId(item.id);
    setNoteDraft(existing?.teachingNotes || '');
  }

  async function handleSaveInlineNote(item: PjokScheduleEntry) {
    setSyncingScheduleId(item.id);
    setSchedulePdfFeedback(null);
    try {
      const res = await saveScheduleEntryToAgenda(item, noteDraft);
      if (!res.ok) {
        setSchedulePdfFeedback({
          type: 'error',
          text: res.error || 'Gagal menyimpan catatan & sinkron ke Agenda.',
        });
        return;
      }
      setEditingNoteScheduleId(null);
      setNoteDraft('');
      setSchedulePdfFeedback({
        type: 'success',
        text: `Catatan Kelas ${item.className} (${item.day}) tersimpan, ditandai terlaksana & tersinkron ke Agenda.`,
      });
    } finally {
      setSyncingScheduleId(null);
    }
  }

  // Live attendance & schedule matcher for Agenda modal
  const liveModalAttendance = useMemo(
    () =>
      computeClassAttendanceForDate(
        agendaFormClass,
        agendaFormDate,
        students,
        attendance
      ),
    [agendaFormClass, agendaFormDate, students, attendance]
  );

  const modalScheduleMatch = useMemo(
    () => findMatchingScheduleSlots(schedules, agendaFormClass, agendaFormDate),
    [schedules, agendaFormClass, agendaFormDate]
  );

  // Filtered Agendas by Period + Class + Search
  const filteredAgendas = useMemo(() => {
    const q = agendaSearch.trim().toLowerCase();
    return agendas.filter((item) => {
      if (agendaPeriodMode === 'daily') {
        if (item.date !== agendaDailyDate) return false;
      } else if (agendaPeriodMode === 'monthly') {
        if (!item.date.startsWith(agendaMonthKey)) return false;
      } else if (agendaPeriodMode === 'semester') {
        if (
          agendaSemesterFilter !== 'ALL' &&
          item.semester !== agendaSemesterFilter
        ) {
          return false;
        }
      }
      if (
        agendaClassFilter !== 'Semua Kelas' &&
        item.className !== agendaClassFilter
      ) {
        return false;
      }
      if (q) {
        const hay = [
          item.date,
          item.className,
          item.materialTaught,
          item.teachingNotes,
          item.scheduleSlotLabel || '',
          item.teacherName || '',
          item.semester,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    agendas,
    agendaPeriodMode,
    agendaDailyDate,
    agendaMonthKey,
    agendaSemesterFilter,
    agendaClassFilter,
    agendaSearch,
  ]);

  const agendaPeriodLabel = useMemo(() => {
    if (agendaPeriodMode === 'daily') {
      return formatIndonesianDateLabel(agendaDailyDate);
    }
    if (agendaPeriodMode === 'monthly') {
      return formatIndonesianMonthLabel(agendaMonthKey);
    }
    return agendaSemesterFilter === 'ALL'
      ? 'Semua Semester'
      : `Semester ${agendaSemesterFilter}`;
  }, [
    agendaPeriodMode,
    agendaDailyDate,
    agendaMonthKey,
    agendaSemesterFilter,
  ]);

  const agendaStats = useMemo(() => {
    const count = filteredAgendas.length;
    const totalPresent = filteredAgendas.reduce(
      (sum, item) => sum + item.presentCount,
      0
    );
    const avgPresent = count > 0 ? String(Math.round(totalPresent / count)) : '0';
    const uniqueClasses = new Set(filteredAgendas.map((a) => a.className)).size;
    return {
      totalAll: agendas.length,
      count,
      avgPresent,
      uniqueClasses,
    };
  }, [agendas.length, filteredAgendas]);

  // Schedule handlers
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
    setFormDate('');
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
    setFormDate(entry.date || '');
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
      date: formDate.trim() || undefined,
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

  // Agenda handlers
  function applyAutoPopulateForAgenda(
    targetClass: string,
    targetDate: string,
    preferredSlot?: PjokScheduleEntry
  ) {
    const cleanDate = sanitizeAgendaDate(targetDate);
    const match = findMatchingScheduleSlots(schedules, targetClass, cleanDate);
    const chosenSlot =
      preferredSlot ?? match.exactDaySlots[0] ?? match.classSlots[0];
    if (chosenSlot) {
      setAgendaFormScheduleId(chosenSlot.id);
      setAgendaFormSlotLabel(formatScheduleSlotShort(chosenSlot));
      setAgendaFormMaterial(
        chosenSlot.materialTopic ||
          activeSemesterMaterialsForAgenda[0]?.name ||
          availableMaterials[0]?.name ||
          'Pembelajaran PJOK'
      );
      if (chosenSlot.teacherName) {
        setAgendaFormTeacher(chosenSlot.teacherName);
      }
    } else {
      setAgendaFormScheduleId('');
      setAgendaFormSlotLabel('');
    }

    const attStats = computeClassAttendanceForDate(
      targetClass,
      cleanDate,
      students,
      attendance
    );
    setAgendaFormPresentCount(String(attStats.presentCount));
    setAgendaFormTotalStudents(attStats.totalStudents);
    setAgendaFormAttendanceSummary(attStats.summaryText);
  }

  function openAddAgendaModal(preset?: {
    className?: string;
    date?: string;
    slot?: PjokScheduleEntry;
  }) {
    const initialClass =
      preset?.className ||
      (agendaClassFilter !== 'Semua Kelas'
        ? agendaClassFilter
        : classFilter !== 'Semua Kelas'
          ? classFilter
          : classOptions[0] || 'VII A');
    const initialDate =
      preset?.date ||
      (preset?.slot ? resolveRecentDateForDay(preset.slot.day) : undefined) ||
      (agendaPeriodMode === 'daily' ? agendaDailyDate : todayIso);

    setSubTab('agenda');
    setEditingAgendaId(undefined);
    setAgendaFormClass(initialClass);
    setAgendaFormDate(initialDate);
    setAgendaFormSemester(
      agendaPeriodMode === 'semester' && agendaSemesterFilter !== 'ALL'
        ? agendaSemesterFilter
        : settings.activeSemester || semesterOptions[0] || 'Ganjil 2026/2027'
    );
    setAgendaFormMaterial('');
    setAgendaFormNotes('');
    setAgendaFormTeacher(settings.teacherName);
    setAgendaFormError(null);
    applyAutoPopulateForAgenda(initialClass, initialDate, preset?.slot);
    setAgendaModalOpen(true);
  }

  function openEditAgendaModal(entry: PjokAgendaEntry) {
    setEditingAgendaId(entry.id);
    setAgendaFormDate(entry.date);
    setAgendaFormSemester(entry.semester);
    setAgendaFormClass(entry.className);
    setAgendaFormScheduleId(entry.scheduleId || '');
    setAgendaFormSlotLabel(entry.scheduleSlotLabel || '');
    setAgendaFormMaterial(entry.materialTaught);
    setAgendaFormPresentCount(String(entry.presentCount));
    setAgendaFormTotalStudents(entry.totalStudentsCount);
    setAgendaFormAttendanceSummary(entry.attendanceSummaryText || '');
    setAgendaFormNotes(entry.teachingNotes || '');
    setAgendaFormTeacher(entry.teacherName || settings.teacherName);
    setAgendaFormError(null);
    setAgendaModalOpen(true);
  }

  function handleAgendaModalDateChange(nextDate: string) {
    setAgendaFormDate(nextDate);
    if (!editingAgendaId) {
      applyAutoPopulateForAgenda(agendaFormClass, nextDate);
    }
  }

  function handleAgendaModalClassChange(nextClass: string) {
    setAgendaFormClass(nextClass);
    if (!editingAgendaId) {
      applyAutoPopulateForAgenda(nextClass, agendaFormDate);
    }
  }

  function handleSyncAttendanceIntoForm() {
    setAgendaFormPresentCount(String(liveModalAttendance.presentCount));
    setAgendaFormTotalStudents(liveModalAttendance.totalStudents);
    setAgendaFormAttendanceSummary(liveModalAttendance.summaryText);
  }

  function handleSelectScheduleSlotForForm(slot: PjokScheduleEntry) {
    setAgendaFormScheduleId(slot.id);
    setAgendaFormSlotLabel(formatScheduleSlotShort(slot));
    setAgendaFormMaterial(
      slot.materialTopic ||
        activeSemesterMaterialsForAgenda[0]?.name ||
        availableMaterials[0]?.name ||
        'Pembelajaran PJOK'
    );
    if (slot.teacherName) {
      setAgendaFormTeacher(slot.teacherName);
    }
  }

  async function handleSubmitAgendaForm(e: FormEvent) {
    e.preventDefault();
    setAgendaFormError(null);
    if (!agendaFormClass.trim()) {
      setAgendaFormError('Kelas wajib dipilih.');
      return;
    }
    if (!agendaFormDate.trim()) {
      setAgendaFormError('Tanggal pembelajaran wajib diisi.');
      return;
    }
    if (!agendaFormMaterial.trim()) {
      setAgendaFormError('Materi yang diajarkan wajib diisi.');
      return;
    }
    const parsedPresent = Number(agendaFormPresentCount);
    if (
      !Number.isFinite(parsedPresent) ||
      parsedPresent < 0 ||
      parsedPresent > 500
    ) {
      setAgendaFormError('Jumlah siswa hadir tidak valid (0–500).');
      return;
    }

    const res = await onSaveAgenda({
      id: editingAgendaId,
      date: agendaFormDate.trim(),
      semester: agendaFormSemester.trim() || settings.activeSemester,
      className: agendaFormClass.trim(),
      scheduleId: agendaFormScheduleId.trim() || undefined,
      scheduleSlotLabel: agendaFormSlotLabel.trim() || undefined,
      materialTaught: agendaFormMaterial.trim(),
      presentCount: Math.round(parsedPresent),
      totalStudentsCount:
        agendaFormTotalStudents ??
        (liveModalAttendance.totalStudents > 0
          ? liveModalAttendance.totalStudents
          : undefined),
      attendanceSummaryText:
        agendaFormAttendanceSummary.trim() || liveModalAttendance.summaryText,
      teachingNotes: agendaFormNotes.trim(),
      teacherName: agendaFormTeacher.trim() || settings.teacherName,
    });
    if (!res.ok) {
      setAgendaFormError(res.error || 'Gagal menyimpan agenda pembelajaran.');
      return;
    }
    setAgendaModalOpen(false);
  }

  async function handleQuickSyncAgendaAttendance(item: PjokAgendaEntry) {
    const live = computeClassAttendanceForDate(
      item.className,
      item.date,
      students,
      attendance
    );
    await onSaveAgenda({
      ...item,
      presentCount: live.presentCount,
      totalStudentsCount: live.totalStudents,
      attendanceSummaryText: live.summaryText,
    });
  }

  async function handleExportAgendaPdf() {
    setExportingPdf(true);
    try {
      await exportPjokAgendaToPdf({
        settings,
        entries: filteredAgendas,
        periodMode: agendaPeriodMode,
        periodLabel: agendaPeriodLabel,
        classFilter: agendaClassFilter,
      });
    } finally {
      setExportingPdf(false);
    }
  }

  function resolvePdfDateForSchedule(item: PjokScheduleEntry): string {
    if (pdfDateMode === 'blank') return '';
    return pdfCustomDate.trim() || resolveRecentDateForDay(item.day);
  }

  async function handlePrintScheduleAttendancePdf(item: PjokScheduleEntry) {
    const classStudents = students.filter((s) => s.className === item.className);
    if (classStudents.length === 0) {
      setSchedulePdfFeedback({
        type: 'error',
        text: `Belum ada data siswa pada Kelas ${item.className} untuk dicetak.`,
      });
      return;
    }
    const key = `att-${item.id}`;
    setExportingSchedulePdfKey(key);
    setSchedulePdfFeedback(null);
    try {
      const targetDate = resolvePdfDateForSchedule(item);
      const scheduleLabel = `${item.day} | ${item.periodLabel} (${item.startTime}-${item.endTime} WIB)`;
      const fileName = await exportManualAttendanceSheetPdf({
        settings,
        className: item.className,
        date: targetDate,
        students: classStudents,
        scheduleLabel,
        materialTopic: item.materialTopic || '',
      });
      setSchedulePdfFeedback({
        type: 'success',
        text: `PDF Absen Kelas ${item.className} berhasil diunduh (${fileName}).`,
      });
    } catch {
      setSchedulePdfFeedback({
        type: 'error',
        text: `Gagal mencetak PDF absen untuk Kelas ${item.className}.`,
      });
    } finally {
      setExportingSchedulePdfKey(null);
    }
  }

  async function handlePrintScheduleGradePdf(item: PjokScheduleEntry) {
    const classStudents = students.filter((s) => s.className === item.className);
    if (classStudents.length === 0) {
      setSchedulePdfFeedback({
        type: 'error',
        text: `Belum ada data siswa pada Kelas ${item.className} untuk dicetak.`,
      });
      return;
    }
    const key = `grd-${item.id}`;
    setExportingSchedulePdfKey(key);
    setSchedulePdfFeedback(null);
    try {
      const targetDate = resolvePdfDateForSchedule(item);
      const scheduleLabel = `${item.day} | ${item.periodLabel} (${item.startTime}-${item.endTime} WIB)`;
      const effectiveKkm = resolveEffectiveKkm({
        className: item.className,
        semester: settings.activeSemester,
        semesterKkm,
        classKkm,
      });
      const topicLower = (item.materialTopic || '').trim().toLowerCase();
      const matchedMat = topicLower
        ? availableMaterials.find(
            (m) =>
              m.name.trim().toLowerCase() === topicLower ||
              m.code.trim().toLowerCase() === topicLower ||
              m.name.trim().toLowerCase().includes(topicLower)
          )
        : undefined;
      const kktp = matchedMat
        ? resolveMaterialKktp(matchedMat, effectiveKkm)
        : undefined;

      const fileName = await exportManualGradeSheetPdf({
        settings,
        className: item.className,
        date: targetDate,
        students: classStudents,
        scheduleLabel,
        materialTopic: item.materialTopic || '',
        kktp,
        kkm: effectiveKkm,
      });
      setSchedulePdfFeedback({
        type: 'success',
        text: `PDF Input Nilai Manual Kelas ${item.className} berhasil diunduh (${fileName}).`,
      });
    } catch {
      setSchedulePdfFeedback({
        type: 'error',
        text: `Gagal mencetak PDF input nilai manual untuk Kelas ${item.className}.`,
      });
    } finally {
      setExportingSchedulePdfKey(null);
    }
  }

  return (
    <section className="mt-6 space-y-5 overflow-x-hidden">
      {/* Hidden Excel/CSV file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleImportFileSelected}
      />

      {/* Top Sub-Tab Switcher: Jadwal Pelajaran vs Agenda Pembelajaran */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            title={`Jadwal Pelajaran (${schedules.length})`}
            aria-label={`Jadwal Pelajaran (${schedules.length})`}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap sm:h-auto sm:px-3.5 sm:py-2 ${
              subTab === 'schedule'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Jadwal Pelajaran</span>
            <span
              className={`hidden rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums sm:inline-block ${
                subTab === 'schedule'
                  ? 'bg-slate-700 text-slate-100'
                  : 'bg-white text-slate-600'
              }`}
            >
              {schedules.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('agenda')}
            title={`Agenda Pembelajaran (${agendas.length})`}
            aria-label={`Agenda Pembelajaran (${agendas.length})`}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap sm:h-auto sm:px-3.5 sm:py-2 ${
              subTab === 'agenda'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <NotebookPen className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Agenda Pembelajaran</span>
            <span
              className={`hidden rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums sm:inline-block ${
                subTab === 'agenda'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600'
              }`}
            >
              {agendas.length}
            </span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          {subTab === 'schedule'
            ? 'Kelola jam pelajaran per kelas, ekspor/impor Excel & publikasi dashboard.'
            : 'Catat agenda mengajar harian, kehadiran absen kelas, catatan & ekspor PDF A4.'}
        </p>
      </div>

      {subTab === 'schedule' ? (
        <>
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
                  Atur jadwal jam pelajaran per kelas, ekspor &amp; impor Excel,
                  serta kontrol visibilitas jadwal pada halaman publik.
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

            {/* Compact PDF Print Date Setting for Schedule Cards */}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <Printer className="h-3.5 w-3.5 text-emerald-700" />
                  Tanggal Cetak PDF Jadwal:
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPdfDateMode('blank')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      pdfDateMode === 'blank'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Kosongkan (Tulis Tangan)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfDateMode('auto')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      pdfDateMode === 'auto'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Isi Otomatis
                  </button>
                </div>
                {pdfDateMode === 'auto' && (
                  <input
                    type="date"
                    value={pdfCustomDate}
                    onChange={(e) => setPdfCustomDate(e.target.value)}
                    aria-label="Tanggal otomatis cetak PDF jadwal"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-900"
                  />
                )}
              </div>

              {schedulePdfFeedback && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                    schedulePdfFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  <span>{schedulePdfFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setSchedulePdfFeedback(null)}
                    className="shrink-0 opacity-70 hover:opacity-100"
                    aria-label="Tutup pesan PDF"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Sorted Schedule Table (Ordered by Day/Date & Lesson Time) */}
          {sortedFilteredEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
              <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Belum ada jadwal pelajaran PJOK yang sesuai filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Klik &ldquo;Tambah Jadwal&rdquo; atau impor jadwal dari file
                Excel (.xlsx).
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
            <>
              {/* Desktop Structured Table */}
              <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-800">
                    <CalendarDays className="h-4 w-4 text-emerald-700" />
                    <span>Tabel Jadwal Pelajaran PJOK</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                      <Clock className="h-3 w-3 text-slate-500" />
                      {formatRealtimeClockLabel(nowTick)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                    {realtimeScheduleStats.liveItems.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-600" />
                        {realtimeScheduleStats.liveItems.length} Masuk Sekarang
                      </span>
                    )}
                    {realtimeScheduleStats.soonItems.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                        <BellRing className="h-3 w-3" />
                        {realtimeScheduleStats.soonItems.length} Segera Mulai
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 tabular-nums">
                      <CheckCircle2 className="h-3 w-3" />
                      {realtimeScheduleStats.doneCount}/
                      {sortedFilteredEntries.length} Terlaksana
                    </span>
                    <span className="hidden lg:inline">
                      Urut: Senin–Sabtu &amp; Jam
                    </span>
                  </div>
                </div>

                {(realtimeScheduleStats.liveItems.length > 0 ||
                  realtimeScheduleStats.soonItems.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
                    <BellRing className="h-4 w-4 shrink-0 text-amber-600" />
                    <span className="font-bold">Pengingat Jam Mengajar:</span>
                    {realtimeScheduleStats.liveItems.map((s) => (
                      <span
                        key={`live-${s.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900"
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-600" />
                        Kelas {s.className} · {s.startTime}–{s.endTime} WIB
                        (Berlangsung)
                      </span>
                    ))}
                    {realtimeScheduleStats.soonItems.map((s) => {
                      const rt = getScheduleRealtimeStatus(s, nowTick);
                      return (
                        <span
                          key={`soon-${s.id}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-900"
                        >
                          Kelas {s.className} · {s.startTime} WIB (
                          {rt.minutesUntilStart} mnt lagi)
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="w-10 px-3 py-3 text-center">No</th>
                        <th className="px-3 py-3">Hari / Tanggal</th>
                        <th className="px-3 py-3">Jam Pelajaran</th>
                        <th className="px-3 py-3">Kelas</th>
                        <th className="px-3 py-3">Materi &amp; Tempat</th>
                        <th className="min-w-[230px] px-3 py-3">
                          Status &amp; Catatan (Agenda)
                        </th>
                        <th className="px-3 py-3 text-center">Cetak PDF</th>
                        <th className="px-3 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedFilteredEntries.map((item, idx) => {
                        const badge = getDayBadgeStyles(item.day);
                        const isConfirmDelete = confirmDeleteId === item.id;
                        const prevDay =
                          idx > 0 ? sortedFilteredEntries[idx - 1].day : null;
                        const isNewDay = prevDay !== null && prevDay !== item.day;
                        const linkedAgenda = weekAgendaByScheduleId.get(item.id);
                        const isDone = Boolean(linkedAgenda);
                        const isSyncing = syncingScheduleId === item.id;
                        const isEditingNote = editingNoteScheduleId === item.id;
                        const isConfirmUnmark = confirmUnmarkId === item.id;
                        const rt = getScheduleRealtimeStatus(item, nowTick);

                        const rowHighlightClass =
                          rt.state === 'live'
                            ? 'bg-amber-50/90 hover:bg-amber-50 border-l-4 border-l-amber-500'
                            : rt.state === 'upcoming_soon'
                              ? 'bg-sky-50/80 hover:bg-sky-50 border-l-4 border-l-sky-500'
                              : isDone
                                ? 'bg-emerald-50/40 hover:bg-emerald-50/60 border-l-4 border-l-emerald-500'
                                : rt.state === 'today_later' ||
                                    rt.state === 'today_past'
                                  ? 'bg-indigo-50/25 hover:bg-slate-50/90 border-l-4 border-l-indigo-300'
                                  : 'hover:bg-slate-50/80 border-l-4 border-l-transparent';

                        return (
                          <tr
                            key={item.id}
                            className={`align-top transition-colors ${rowHighlightClass} ${
                              isNewDay ? 'border-t-2 border-t-slate-200' : ''
                            }`}
                          >
                            <td className="px-3 py-3 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                                  />
                                  {item.day}
                                </span>
                                <span
                                  title={
                                    item.date
                                      ? `Tanggal khusus: ${formatIndonesianDateLabel(item.date)}`
                                      : 'Tanggal minggu ini (jadwal rutin mingguan)'
                                  }
                                  className={`font-mono text-[10px] tabular-nums ${
                                    item.date
                                      ? 'font-semibold text-emerald-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {item.date
                                    ? formatShortIndonesianDate(item.date)
                                    : resolveCurrentWeekDateForDay(
                                        item.day,
                                        nowTick
                                      )}
                                </span>
                                {rt.state === 'live' && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                                    Masuk Sekarang
                                  </span>
                                )}
                                {rt.state === 'upcoming_soon' && (
                                  <span className="inline-flex items-center gap-1 rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                    <BellRing className="h-2.5 w-2.5" />
                                    {rt.minutesUntilStart} mnt lagi
                                  </span>
                                )}
                                {(rt.state === 'today_later' ||
                                  rt.state === 'today_past') && (
                                  <span className="inline-flex items-center rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">
                                    Hari Ini
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                                <Clock
                                  className={`h-3.5 w-3.5 shrink-0 ${
                                    rt.state === 'live'
                                      ? 'text-amber-600'
                                      : rt.state === 'upcoming_soon'
                                        ? 'text-sky-600'
                                        : 'text-emerald-600'
                                  }`}
                                />
                                <span>
                                  {item.startTime} – {item.endTime} WIB
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] font-semibold text-slate-500">
                                {item.periodLabel}
                              </p>
                            </td>

                            <td className="px-3 py-3 whitespace-nowrap">
                              <span className="inline-flex h-7 min-w-[3.25rem] items-center justify-center rounded-md bg-slate-900 px-2 font-display text-[11px] font-bold text-white">
                                {item.className}
                              </span>
                            </td>

                            <td className="max-w-[210px] px-3 py-3">
                              {item.materialTopic ? (
                                <p className="font-semibold leading-snug text-slate-900">
                                  {item.materialTopic}
                                </p>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                              <div className="mt-1 space-y-0.5 text-[10px] text-slate-500">
                                {item.venue && (
                                  <div className="flex items-start gap-1">
                                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                    <span>{item.venue}</span>
                                  </div>
                                )}
                                {item.teacherName && (
                                  <div className="flex items-start gap-1">
                                    <UserCheck className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                    <span>{item.teacherName}</span>
                                  </div>
                                )}
                              </div>
                              {item.notes && (
                                <p className="mt-1 text-[10px] italic text-slate-500">
                                  {item.notes}
                                </p>
                              )}
                            </td>

                            <td className="max-w-[280px] px-3 py-3">
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isSyncing || savingAgenda}
                                    onClick={() =>
                                      void handleToggleScheduleDone(item)
                                    }
                                    title={
                                      isDone
                                        ? 'Sudah terlaksana & tersinkron ke Agenda (klik untuk batal)'
                                        : 'Tandai jam pelajaran sudah terlaksana & sinkron ke Agenda'
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                                      isDone
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200/80'
                                        : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800'
                                    }`}
                                  >
                                    {isDone ? (
                                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                    ) : (
                                      <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    )}
                                    <span>
                                      {isSyncing
                                        ? 'Menyimpan...'
                                        : isDone
                                          ? 'Terlaksana'
                                          : 'Tandai Selesai'}
                                    </span>
                                  </button>

                                  {isDone && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Agenda
                                    </span>
                                  )}
                                </div>

                                {isConfirmUnmark && (
                                  <div className="flex flex-wrap items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] text-amber-900">
                                    <span>Hapus tanda &amp; catatan Agenda?</span>
                                    <button
                                      type="button"
                                      disabled={isSyncing || savingAgenda}
                                      onClick={() =>
                                        void handleConfirmUnmarkDone(item)
                                      }
                                      className="rounded bg-red-600 px-1.5 py-0.5 font-bold text-white hover:bg-red-700"
                                    >
                                      Ya
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmUnmarkId(null)}
                                      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                )}

                                {isEditingNote ? (
                                  <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-white p-2">
                                    <textarea
                                      rows={2}
                                      value={noteDraft}
                                      onChange={(e) =>
                                        setNoteDraft(e.target.value)
                                      }
                                      placeholder="Tulis catatan mengajar manual..."
                                      className="w-full resize-none rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900 focus:border-emerald-600 focus:outline-none"
                                    />
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingNoteScheduleId(null);
                                          setNoteDraft('');
                                        }}
                                        className="rounded border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                      >
                                        Batal
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSyncing || savingAgenda}
                                        onClick={() =>
                                          void handleSaveInlineNote(item)
                                        }
                                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                      >
                                        <Save className="h-3 w-3" />
                                        Simpan &amp; Sinkron
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    {linkedAgenda?.teachingNotes && (
                                      <p className="rounded-md border border-emerald-100 bg-white/90 px-2 py-1 text-[11px] leading-snug text-slate-700">
                                        {linkedAgenda.teachingNotes}
                                      </p>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleOpenInlineNote(item)}
                                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-emerald-700"
                                    >
                                      <Pencil className="h-2.5 w-2.5" />
                                      <span>
                                        {linkedAgenda?.teachingNotes
                                          ? 'Edit catatan manual'
                                          : '+ Tambah catatan (sinkron Agenda)'}
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePrintScheduleAttendancePdf(item)
                                  }
                                  disabled={
                                    exportingSchedulePdfKey === `att-${item.id}`
                                  }
                                  title={`Cetak Absen Manual PDF Kelas ${item.className}`}
                                  aria-label={`Cetak Absen Manual PDF Kelas ${item.className}`}
                                  className="inline-flex h-7 w-16 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-[10px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  <Printer className="h-3 w-3 shrink-0" />
                                  <span>
                                    {exportingSchedulePdfKey === `att-${item.id}`
                                      ? '...'
                                      : 'Absen'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePrintScheduleGradePdf(item)
                                  }
                                  disabled={
                                    exportingSchedulePdfKey === `grd-${item.id}`
                                  }
                                  title={`Cetak Input Nilai Manual PDF Kelas ${item.className}`}
                                  aria-label={`Cetak Input Nilai Manual PDF Kelas ${item.className}`}
                                  className="inline-flex h-7 w-16 items-center justify-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 text-[10px] font-bold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-50"
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span>
                                    {exportingSchedulePdfKey === `grd-${item.id}`
                                      ? '...'
                                      : 'Nilai'}
                                  </span>
                                </button>
                              </div>
                            </td>

                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAddAgendaModal({
                                      className: item.className,
                                      slot: item,
                                    })
                                  }
                                  title="Buka formulir lengkap Agenda Pembelajaran"
                                  aria-label="Buka formulir lengkap Agenda Pembelajaran"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100"
                                >
                                  <NotebookPen className="h-3.5 w-3.5" />
                                </button>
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Compact Sorted List (No Horizontal Scroll) */}
              <div className="space-y-2.5 md:hidden">
                <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-slate-700">
                    <Clock className="h-3 w-3 text-slate-500" />
                    {formatRealtimeClockLabel(nowTick)}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-emerald-700 tabular-nums">
                    {realtimeScheduleStats.doneCount}/
                    {sortedFilteredEntries.length} Terlaksana
                  </span>
                </div>

                {sortedFilteredEntries.map((item, idx) => {
                  const badge = getDayBadgeStyles(item.day);
                  const isConfirmDelete = confirmDeleteId === item.id;
                  const linkedAgenda = weekAgendaByScheduleId.get(item.id);
                  const isDone = Boolean(linkedAgenda);
                  const isSyncing = syncingScheduleId === item.id;
                  const isEditingNote = editingNoteScheduleId === item.id;
                  const isConfirmUnmark = confirmUnmarkId === item.id;
                  const rt = getScheduleRealtimeStatus(item, nowTick);

                  const cardHighlightClass =
                    rt.state === 'live'
                      ? 'border-amber-400 bg-amber-50/90 ring-1 ring-amber-300'
                      : rt.state === 'upcoming_soon'
                        ? 'border-sky-400 bg-sky-50/80 ring-1 ring-sky-200'
                        : isDone
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : rt.state === 'today_later' ||
                              rt.state === 'today_past'
                            ? 'border-indigo-200 bg-indigo-50/30'
                            : 'border-slate-200 bg-white';

                  return (
                    <article
                      key={item.id}
                      className={`w-full space-y-2 rounded-xl border p-3 ${cardHighlightClass}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-400">
                              {idx + 1}.
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                              />
                              {item.day}
                            </span>
                            <span
                              className={`font-mono text-[10px] tabular-nums ${
                                item.date
                                  ? 'font-semibold text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {item.date
                                ? formatShortIndonesianDate(item.date)
                                : resolveCurrentWeekDateForDay(
                                    item.day,
                                    nowTick
                                  )}
                            </span>
                            {rt.state === 'live' && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                                Masuk
                              </span>
                            )}
                            {rt.state === 'upcoming_soon' && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                {rt.minutesUntilStart}m lagi
                              </span>
                            )}
                            {(rt.state === 'today_later' ||
                              rt.state === 'today_past') && (
                              <span className="inline-flex rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">
                                Hari Ini
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-900 tabular-nums">
                              <Clock
                                className={`h-3 w-3 shrink-0 ${
                                  rt.state === 'live'
                                    ? 'text-amber-600'
                                    : rt.state === 'upcoming_soon'
                                      ? 'text-sky-600'
                                      : 'text-emerald-600'
                                }`}
                              />
                              {item.startTime}–{item.endTime} WIB
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {item.periodLabel}
                            </span>
                          </div>
                        </div>

                        <span className="inline-flex h-7 shrink-0 items-center justify-center rounded-md bg-slate-900 px-2 font-display text-[11px] font-bold text-white">
                          {item.className}
                        </span>
                      </div>

                      {(item.materialTopic || item.venue || item.teacherName) && (
                        <div className="space-y-1 border-t border-slate-200/60 pt-2 text-[11px]">
                          {item.materialTopic && (
                            <div className="flex items-start gap-1.5 text-slate-800">
                              <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="font-medium leading-snug">
                                {item.materialTopic}
                              </span>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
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
                        </div>
                      )}

                      {/* Completion Mark & Manual Note Synced to Agenda */}
                      <div className="space-y-1.5 border-t border-slate-200/60 pt-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={isSyncing || savingAgenda}
                            onClick={() => void handleToggleScheduleDone(item)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-bold disabled:opacity-50 ${
                              isDone
                                ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {isDone ? (
                              <CheckSquare className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Square className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span>
                              {isSyncing
                                ? 'Menyimpan...'
                                : isDone
                                  ? 'Terlaksana (Agenda)'
                                  : 'Tandai Terlaksana'}
                            </span>
                          </button>

                          {!isEditingNote && (
                            <button
                              type="button"
                              onClick={() => handleOpenInlineNote(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              <span>
                                {linkedAgenda?.teachingNotes
                                  ? 'Edit Catatan'
                                  : 'Catatan'}
                              </span>
                            </button>
                          )}
                        </div>

                        {isConfirmUnmark && (
                          <div className="flex flex-wrap items-center justify-between gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] text-amber-900">
                            <span>Hapus tanda &amp; catatan Agenda?</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isSyncing || savingAgenda}
                                onClick={() =>
                                  void handleConfirmUnmarkDone(item)
                                }
                                className="rounded bg-red-600 px-1.5 py-0.5 font-bold text-white"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnmarkId(null)}
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-700"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}

                        {isEditingNote ? (
                          <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-white p-2">
                            <textarea
                              rows={2}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Tulis catatan mengajar manual..."
                              className="w-full resize-none rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900 focus:border-emerald-600 focus:outline-none"
                            />
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteScheduleId(null);
                                  setNoteDraft('');
                                }}
                                className="rounded border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={isSyncing || savingAgenda}
                                onClick={() => void handleSaveInlineNote(item)}
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50"
                              >
                                <Save className="h-3 w-3" />
                                Simpan
                              </button>
                            </div>
                          </div>
                        ) : (
                          linkedAgenda?.teachingNotes && (
                            <p className="rounded-md border border-emerald-100 bg-white/90 px-2 py-1 text-[10px] text-slate-700">
                              {linkedAgenda.teachingNotes}
                            </p>
                          )
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1.5 border-t border-slate-200/60 pt-2">
                        <div className="grid flex-1 grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handlePrintScheduleAttendancePdf(item)
                            }
                            disabled={
                              exportingSchedulePdfKey === `att-${item.id}`
                            }
                            title={`Cetak Absen Manual PDF Kelas ${item.className}`}
                            className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 text-[10px] font-bold text-emerald-800 disabled:opacity-50"
                          >
                            <Printer className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {exportingSchedulePdfKey === `att-${item.id}`
                                ? '...'
                                : 'Absen PDF'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handlePrintScheduleGradePdf(item)
                            }
                            disabled={
                              exportingSchedulePdfKey === `grd-${item.id}`
                            }
                            title={`Cetak Input Nilai Manual PDF Kelas ${item.className}`}
                            className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 text-[10px] font-bold text-indigo-800 disabled:opacity-50"
                          >
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {exportingSchedulePdfKey === `grd-${item.id}`
                                ? '...'
                                : 'Nilai PDF'}
                            </span>
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              openAddAgendaModal({
                                className: item.className,
                                slot: item,
                              })
                            }
                            title="Buka formulir lengkap Agenda Pembelajaran"
                            aria-label="Buka formulir lengkap Agenda Pembelajaran"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700"
                          >
                            <NotebookPen className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit jadwal"
                            aria-label="Edit jadwal"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600"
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
                                className="h-7 rounded bg-red-600 px-2 text-[10px] font-bold text-white"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 rounded border border-slate-200 px-1.5 text-[10px] font-semibold text-slate-600"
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        /* ==================== AGENDA PEMBELAJARAN SUB-TAB ==================== */
        <>
          {/* Header & Primary Action Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <NotebookPen className="h-4 w-4 shrink-0" />
                  <span>Jurnal Mengajar &amp; Agenda Pembelajaran PJOK</span>
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
                  Agenda Pembelajaran Per Pertemuan
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Catat tanggal mengajar, materi sesuai jadwal kelas, jumlah
                  siswa hadir otomatis dari absen, serta catatan pembelajaran.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void onRefresh()}
                  title="Refresh Data Agenda"
                  aria-label="Refresh Data Agenda"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                  type="button"
                  disabled={exportingPdf || filteredAgendas.length === 0}
                  onClick={() => void handleExportAgendaPdf()}
                  title="Export PDF Agenda Pembelajaran (A4)"
                  aria-label="Export PDF Agenda Pembelajaran"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">
                    {exportingPdf ? 'Membuat PDF...' : 'Export PDF A4'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openAddAgendaModal()}
                  title="Catat Agenda Pembelajaran Baru"
                  aria-label="Catat Agenda Pembelajaran Baru"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 sm:h-auto sm:px-3.5 sm:py-2 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Catat Agenda</span>
                </button>
              </div>
            </div>

            {/* Period Filter & Export PDF Controls */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Periode Tampilan &amp; Export PDF
                    </label>
                    <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-white p-1 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setAgendaPeriodMode('daily')}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          agendaPeriodMode === 'daily'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Per Hari
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgendaPeriodMode('monthly')}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          agendaPeriodMode === 'monthly'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Per Bulan
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgendaPeriodMode('semester')}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          agendaPeriodMode === 'semester'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Per Semester
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      {agendaPeriodMode === 'daily'
                        ? 'Pilih Tanggal'
                        : agendaPeriodMode === 'monthly'
                          ? 'Pilih Bulan'
                          : 'Pilih Semester'}
                    </label>
                    {agendaPeriodMode === 'daily' ? (
                      <input
                        type="date"
                        value={agendaDailyDate}
                        onChange={(e) => setAgendaDailyDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none sm:w-44"
                      />
                    ) : agendaPeriodMode === 'monthly' ? (
                      <input
                        type="month"
                        value={agendaMonthKey}
                        onChange={(e) => setAgendaMonthKey(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none sm:w-44"
                      />
                    ) : (
                      <select
                        value={agendaSemesterFilter}
                        onChange={(e) => setAgendaSemesterFilter(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none sm:w-48"
                      >
                        <option value="ALL">Semua Semester</option>
                        {semesterOptions.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Filter Kelas
                    </label>
                    <select
                      value={agendaClassFilter}
                      onChange={(e) => setAgendaClassFilter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none sm:w-40"
                    >
                      <option value="Semua Kelas">Semua Kelas</option>
                      {classOptions.map((cls) => (
                        <option key={cls} value={cls}>
                          Kelas {cls}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2 lg:w-56">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Cari Materi / Catatan
                    </label>
                    <div className="relative mt-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={agendaSearch}
                        onChange={(e) => setAgendaSearch(e.target.value)}
                        placeholder="Materi atau catatan..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 lg:border-t-0 lg:pt-0">
                  <div className="text-[11px] text-slate-600">
                    Periode: <span className="font-bold text-slate-900">{agendaPeriodLabel}</span> ·{' '}
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {filteredAgendas.length}
                    </span>{' '}
                    agenda
                  </div>
                  <button
                    type="button"
                    disabled={exportingPdf || filteredAgendas.length === 0}
                    onClick={() => void handleExportAgendaPdf()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5 text-rose-400" />
                    <span>
                      {exportingPdf
                        ? 'Menyusun PDF...'
                        : `Export PDF (${
                            agendaPeriodMode === 'daily'
                              ? 'Harian'
                              : agendaPeriodMode === 'monthly'
                                ? 'Bulanan'
                                : 'Semester'
                          })`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Agenda KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Agenda Sesuai Filter</span>
                <NotebookPen className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {agendaStats.count}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Total Seluruh Agenda</span>
                <CalendarDays className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {agendaStats.totalAll}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Rata-rata Siswa Hadir</span>
                <Users className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {agendaStats.avgPresent}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Kelas Tercatat</span>
                <ClipboardCheck className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {agendaStats.uniqueClasses}
              </p>
            </div>
          </div>

          {/* Agenda List / Empty State */}
          {filteredAgendas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
              <NotebookPen className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Belum ada agenda pembelajaran pada periode {agendaPeriodLabel}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Klik &ldquo;Catat Agenda&rdquo; untuk mencatat materi sesuai jadwal
                dan kehadiran siswa dari absen, atau ubah periode filter.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openAddAgendaModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Catat Agenda Sekarang</span>
                </button>
                {agendas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAgendaPeriodMode('semester');
                      setAgendaSemesterFilter('ALL');
                      setAgendaClassFilter('Semua Kelas');
                      setAgendaSearch('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Tampilkan Semua ({agendas.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Structured Table */}
              <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3">Kelas &amp; Jadwal</th>
                        <th className="px-4 py-3">Materi Diajarkan</th>
                        <th className="px-4 py-3">Hadir (Absen)</th>
                        <th className="px-4 py-3">Catatan Pembelajaran</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAgendas.map((item) => {
                        const liveAtt = computeClassAttendanceForDate(
                          item.className,
                          item.date,
                          students,
                          attendance
                        );
                        const hasLiveDiff =
                          liveAtt.recordedCount > 0 &&
                          (liveAtt.presentCount !== item.presentCount ||
                            liveAtt.summaryText !==
                              (item.attendanceSummaryText || ''));
                        const isConfirmDel = confirmDeleteAgendaId === item.id;

                        return (
                          <tr
                            key={item.id}
                            className="align-top transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-semibold text-slate-900">
                                {formatIndonesianDateLabel(item.date)}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {item.semester}
                              </div>
                            </td>

                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 font-display text-[11px] font-bold text-white">
                                {item.className}
                              </span>
                              {item.scheduleSlotLabel && (
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {item.scheduleSlotLabel}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 max-w-xs">
                              <p className="font-semibold text-slate-900 leading-snug">
                                {item.materialTaught}
                              </p>
                              {item.teacherName && (
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {item.teacherName}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                                {item.presentCount}
                                {typeof item.totalStudentsCount === 'number' &&
                                  item.totalStudentsCount > 0 && (
                                    <span className="text-xs font-normal text-slate-500">
                                      {' '}
                                      / {item.totalStudentsCount}
                                    </span>
                                  )}{' '}
                                <span className="font-sans text-[11px] font-semibold text-slate-600">
                                  siswa
                                </span>
                              </div>
                              {item.attendanceSummaryText && (
                                <p className="mt-0.5 max-w-[190px] whitespace-normal text-[10px] leading-snug text-slate-500">
                                  {item.attendanceSummaryText}
                                </p>
                              )}
                              {hasLiveDiff && (
                                <button
                                  type="button"
                                  disabled={savingAgenda}
                                  onClick={() =>
                                    void handleQuickSyncAgendaAttendance(item)
                                  }
                                  className="mt-1.5 inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100"
                                >
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  <span>
                                    Sinkronkan Absen ({liveAtt.presentCount})
                                  </span>
                                </button>
                              )}
                            </td>

                            <td className="px-4 py-3.5 max-w-sm">
                              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                                {item.teachingNotes || (
                                  <span className="italic text-slate-400">
                                    Tidak ada catatan tambahan
                                  </span>
                                )}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditAgendaModal(item)}
                                  title="Edit agenda"
                                  aria-label="Edit agenda"
                                  className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {isConfirmDel ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={savingAgenda}
                                      onClick={async () => {
                                        await onDeleteAgenda(item.id);
                                        setConfirmDeleteAgendaId(null);
                                      }}
                                      className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                                    >
                                      Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeleteAgendaId(null)
                                      }
                                      className="rounded border border-slate-200 px-1.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeleteAgendaId(item.id)
                                    }
                                    title="Hapus agenda"
                                    aria-label="Hapus agenda"
                                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Compact Cards */}
              <div className="space-y-3 md:hidden">
                {filteredAgendas.map((item) => {
                  const liveAtt = computeClassAttendanceForDate(
                    item.className,
                    item.date,
                    students,
                    attendance
                  );
                  const hasLiveDiff =
                    liveAtt.recordedCount > 0 &&
                    liveAtt.presentCount !== item.presentCount;
                  const isConfirmDel = confirmDeleteAgendaId === item.id;

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 font-display text-[11px] font-bold text-white">
                              {item.className}
                            </span>
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {formatIndonesianDateLabel(item.date)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {item.scheduleSlotLabel
                              ? `${item.scheduleSlotLabel} · ${item.semester}`
                              : item.semester}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditAgendaModal(item)}
                            aria-label="Edit agenda"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {isConfirmDel ? (
                            <button
                              type="button"
                              disabled={savingAgenda}
                              onClick={async () => {
                                await onDeleteAgenda(item.id);
                                setConfirmDeleteAgendaId(null);
                              }}
                              className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Hapus
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAgendaId(item.id)}
                              aria-label="Hapus agenda"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Materi Sesuai Jadwal
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-900">
                          {item.materialTaught}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2">
                        <div>
                          <p className="text-[10px] font-semibold text-emerald-800">
                            Siswa Hadir (Sesuai Absen)
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {item.attendanceSummaryText || 'Rekap kehadiran kelas'}
                          </p>
                        </div>
                        <div className="text-right font-mono text-sm font-bold text-emerald-700 tabular-nums">
                          {item.presentCount}
                          {typeof item.totalStudentsCount === 'number' &&
                            item.totalStudentsCount > 0 &&
                            `/${item.totalStudentsCount}`}
                        </div>
                      </div>

                      {hasLiveDiff && (
                        <button
                          type="button"
                          disabled={savingAgenda}
                          onClick={() =>
                            void handleQuickSyncAgendaAttendance(item)
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-700"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>
                            Perbarui dari Absen Terbaru ({liveAtt.presentCount}{' '}
                            hadir)
                          </span>
                        </button>
                      )}

                      {item.teachingNotes && (
                        <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Catatan:{' '}
                          </span>
                          {item.teachingNotes}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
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

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tanggal Pelajaran (Opsional)
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setFormDate(nextDate);
                      if (nextDate) {
                        const detectedDay = getIndonesianDayFromDate(nextDate);
                        if (detectedDay && detectedDay !== 'Minggu') {
                          setFormDay(detectedDay);
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setFormDate('')}
                    disabled={!formDate}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Kosongkan
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {formDate
                    ? `Jadwal khusus tanggal ${formatIndonesianDateLabel(formDate)}.`
                    : 'Kosongkan jika jadwal berulang setiap minggu sesuai hari pelajaran.'}
                </p>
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
                  {activeSemesterMaterialsForSchedule.map((m) => (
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

      {/* Add / Edit Agenda Pembelajaran Modal */}
      {agendaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingAgendaId
              ? 'Edit Agenda Pembelajaran PJOK'
              : 'Catat Agenda Pembelajaran PJOK'
          }
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <NotebookPen className="h-4 w-4 text-emerald-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingAgendaId
                    ? 'Edit Agenda Pembelajaran PJOK'
                    : 'Catat Agenda Pembelajaran PJOK'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAgendaModalOpen(false)}
                aria-label="Tutup modal agenda"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAgendaForm} className="mt-4 space-y-3.5">
              {agendaFormError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {agendaFormError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tanggal Pembelajaran
                  </label>
                  <input
                    type="date"
                    required
                    value={agendaFormDate}
                    onChange={(e) => handleAgendaModalDateChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas
                  </label>
                  <select
                    value={agendaFormClass}
                    onChange={(e) =>
                      handleAgendaModalClassChange(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {classOptions.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Semester
                  </label>
                  <select
                    value={agendaFormSemester}
                    onChange={(e) => setAgendaFormSemester(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {semesterOptions.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Matching Schedule Slot Selector */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[11px] font-bold text-slate-700">
                    Jadwal Kelas {agendaFormClass} (
                    {modalScheduleMatch.dayName || '-'})
                  </p>
                  {agendaFormSlotLabel && (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Dipilih: {agendaFormSlotLabel}
                    </span>
                  )}
                </div>

                {modalScheduleMatch.classSlots.length === 0 ? (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Belum ada jadwal terdaftar untuk kelas {agendaFormClass}. Isi
                    materi pembelajaran secara manual di bawah.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {modalScheduleMatch.classSlots.map((slot) => {
                      const isExactDay = modalScheduleMatch.exactDaySlots.some(
                        (s) => s.id === slot.id
                      );
                      const isSelected = agendaFormScheduleId === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => handleSelectScheduleSlotForForm(slot)}
                          className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : isExactDay
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="font-bold">
                            {slot.day} · {slot.startTime}–{slot.endTime}
                            {isExactDay ? ' (Sesuai Tanggal)' : ''}
                          </div>
                          {slot.materialTopic && (
                            <div className="line-clamp-1 text-[10px] opacity-90">
                              {slot.materialTopic}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Materi yang Diajarkan Sesuai Jadwal
                </label>
                <input
                  type="text"
                  required
                  list="agenda-material-presets"
                  value={agendaFormMaterial}
                  onChange={(e) => setAgendaFormMaterial(e.target.value)}
                  placeholder="Contoh: Atletik & Kebugaran Jasmani"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
                <datalist id="agenda-material-presets">
                  {modalScheduleMatch.classSlots
                    .map((s) => s.materialTopic)
                    .filter((t): t is string => Boolean(t))
                    .map((topic, i) => (
                      <option key={`slot-mat-${i}`} value={topic} />
                    ))}
                  {activeSemesterMaterialsForAgenda.map((m) => (
                    <option key={m.code} value={m.name} />
                  ))}
                </datalist>
              </div>

              {/* Attendance Auto-Sync Box */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Jumlah Siswa yang Hadir (Sesuai Absen)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Data absen Kelas {agendaFormClass} tanggal{' '}
                      {agendaFormDate}:{' '}
                      <span className="font-semibold text-emerald-800">
                        {liveModalAttendance.summaryText}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncAttendanceIntoForm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>
                      Sinkronkan ({liveModalAttendance.presentCount} Hadir)
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Jumlah Siswa Hadir
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={500}
                        required
                        value={agendaFormPresentCount}
                        onChange={(e) =>
                          setAgendaFormPresentCount(e.target.value)
                        }
                        className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                      />
                      <span className="text-xs text-slate-600">
                        dari{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {agendaFormTotalStudents ??
                            liveModalAttendance.totalStudents}
                        </span>{' '}
                        siswa
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Guru Pengajar
                    </label>
                    <input
                      type="text"
                      value={agendaFormTeacher}
                      onChange={(e) => setAgendaFormTeacher(e.target.value)}
                      placeholder={settings.teacherName}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Catatan Pembelajaran
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={agendaFormNotes}
                  onChange={(e) => setAgendaFormNotes(e.target.value)}
                  placeholder="Contoh: Siswa antusias mengikuti latihan passing bawah, 2 siswa izin ke UKS, perlu pengulangan pemanasan dinamis pertemuan depan."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAgendaModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAgenda}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingAgenda ? 'Menyimpan...' : 'Simpan Agenda'}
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
                  File: <span className="font-semibold">{importFileName}</span>{' '}
                  · {importPreview.entries.length} baris valid dari{' '}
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
                  {importPreview.invalidRows.length} baris dilewati karena tidak
                  valid:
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
