import {
  Activity,
  Clock,
  CreditCard,
  Download,
  Eye,
  Globe,
  LogIn,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AdminStudentSummary,
  StudentPresenceRecord,
  VisitorPageKey,
  VisitorStatsSummary,
} from '../types.ts';
import {
  describeStudentPresence,
  formatPresenceDateTime,
  formatRelativePresenceTime,
  formatSessionDuration,
  formatVisitorPageLabel,
  getActiveSessionDurationSec,
  isStudentCurrentlyOnline,
  normalizeStudentActivity,
  parsePresenceTimestamp,
} from '../utils/presence.ts';

interface AdminVisitorStatsTabProps {
  students: AdminStudentSummary[];
  onlineStudents: Record<string, StudentPresenceRecord>;
  visitorStats: VisitorStatsSummary;
  availableClasses: string[];
  liveNow: Date;
  refreshing: boolean;
  schoolName: string;
  onRefresh: () => Promise<void> | void;
  onOpenStudentDetail: (student: AdminStudentSummary) => void;
  onPreviewStudentFut: (student: AdminStudentSummary) => void;
}

type PeriodDays = 1 | 7 | 14 | 30;
type StudentLoginStatusFilter = 'ALL' | 'ONLINE' | 'EVER_LOGGED' | 'NEVER_LOGGED';
type StudentSortMode =
  | 'ONLINE_FIRST'
  | 'LAST_SEEN'
  | 'LOGIN_COUNT'
  | 'TOTAL_DURATION'
  | 'NAME_ASC'
  | 'CLASS_ASC';
type FeedFilterMode = 'ALL' | 'STUDENT' | 'PUBLIC';

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPastDateKeys(days: number, anchor = new Date()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(anchor);
    dt.setDate(anchor.getDate() - i);
    keys.push(getLocalDateKey(dt));
  }
  return keys;
}

function formatShortDayLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const dt = new Date(
    Number(parts[0]),
    Math.max(0, Number(parts[1]) - 1),
    Number(parts[2])
  );
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
}

function csvEscape(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminVisitorStatsTab({
  students,
  onlineStudents,
  visitorStats,
  availableClasses,
  liveNow,
  refreshing,
  schoolName,
  onRefresh,
  onOpenStudentDetail,
  onPreviewStudentFut,
}: AdminVisitorStatsTabProps) {
  const [periodDays, setPeriodDays] = useState<PeriodDays>(7);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] =
    useState<StudentLoginStatusFilter>('ALL');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [deviceFilter, setDeviceFilter] = useState<'ALL' | 'Mobile' | 'Desktop'>(
    'ALL'
  );
  const [sortMode, setSortMode] = useState<StudentSortMode>('ONLINE_FIRST');
  const [feedFilter, setFeedFilter] = useState<FeedFilterMode>('ALL');

  const nowMs = liveNow.getTime();
  const todayKey = getLocalDateKey(liveNow);
  const todayBucket = visitorStats.dailyStats[todayKey];

  const studentById = useMemo(() => {
    const map = new Map<string, AdminStudentSummary>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const studentRows = useMemo(() => {
    return students.map((student) => {
      const presence = onlineStudents[student.id];
      const online = isStudentCurrentlyOnline(presence, nowMs);
      const info = describeStudentPresence(presence, nowMs);
      const loginCount =
        presence?.loginCount ?? (presence?.loggedInAt || presence?.lastSeenAt ? 1 : 0);
      const activeDurationSec = getActiveSessionDurationSec(presence, nowMs);
      const totalOnlineSec = Math.max(
        presence?.totalOnlineSeconds ?? 0,
        online && activeDurationSec !== null ? activeDurationSec : 0
      );
      const lastActivityMs = Math.max(
        parsePresenceTimestamp(presence?.lastSeenAt),
        parsePresenceTimestamp(presence?.loggedOutAt),
        parsePresenceTimestamp(presence?.loggedInAt)
      );
      const hasLoggedInBefore = Boolean(
        presence?.loggedInAt || presence?.lastSeenAt || loginCount > 0
      );
      const activity = presence
        ? normalizeStudentActivity(presence.activity)
        : undefined;

      return {
        student,
        presence,
        online,
        info,
        loginCount,
        activeDurationSec,
        totalOnlineSec,
        lastActivityMs,
        hasLoggedInBefore,
        activity,
        deviceType: presence?.deviceType,
      };
    });
  }, [students, onlineStudents, nowMs]);

  const summaryMetrics = useMemo(() => {
    const onlineRows = studentRows.filter((r) => r.online);
    const everLoggedCount = studentRows.filter((r) => r.hasLoggedInBefore).length;
    const onlineMobile = onlineRows.filter((r) => r.deviceType === 'Mobile').length;
    const onlineDesktop = onlineRows.filter(
      (r) => r.deviceType === 'Desktop'
    ).length;

    const periodKeys = getPastDateKeys(periodDays, liveNow);
    let periodVisits = 0;
    let periodPageViews = 0;
    let periodUnique = 0;
    let periodStudentLogins = 0;
    let periodMobile = 0;
    let periodDesktop = 0;
    const periodByPage: Record<VisitorPageKey, number> = {
      dashboard: 0,
      exam: 0,
      futsal: 0,
      student_portal: 0,
    };

    periodKeys.forEach((key) => {
      const b = visitorStats.dailyStats[key];
      if (!b) return;
      periodVisits += b.visits;
      periodPageViews += b.pageViews;
      periodUnique += b.uniqueVisitors;
      periodStudentLogins += b.studentLogins;
      periodMobile += b.mobileVisits;
      periodDesktop += b.desktopVisits;
      periodByPage.dashboard += b.byPage.dashboard;
      periodByPage.exam += b.byPage.exam;
      periodByPage.futsal += b.byPage.futsal;
      periodByPage.student_portal += b.byPage.student_portal;
    });

    return {
      onlineRows,
      onlineCount: onlineRows.length,
      offlineCount: Math.max(0, students.length - onlineRows.length),
      everLoggedCount,
      neverLoggedCount: Math.max(0, students.length - everLoggedCount),
      onlineMobile,
      onlineDesktop,
      periodVisits,
      periodPageViews,
      periodUnique,
      periodStudentLogins,
      periodMobile,
      periodDesktop,
      periodByPage,
    };
  }, [studentRows, students.length, periodDays, liveNow, visitorStats.dailyStats]);

  const dailyChartData = useMemo(() => {
    const keys = getPastDateKeys(periodDays === 1 ? 7 : periodDays, liveNow);
    return keys.map((key) => {
      const b = visitorStats.dailyStats[key];
      return {
        dateKey: key,
        label: formatShortDayLabel(key),
        Kunjungan: b?.visits ?? 0,
        Halaman: b?.pageViews ?? 0,
        'Login Siswa': b?.studentLogins ?? 0,
      };
    });
  }, [periodDays, liveNow, visitorStats.dailyStats]);

  const hourlyChartData = useMemo(() => {
    const hoursMap = todayBucket?.byHour ?? {};
    const list: Array<{ hour: string; Aktivitas: number }> = [];
    for (let h = 0; h < 24; h += 1) {
      const key = String(h).padStart(2, '0');
      list.push({
        hour: `${key}:00`,
        Aktivitas: Math.max(0, Number(hoursMap[key] ?? 0)),
      });
    }
    return list;
  }, [todayBucket]);

  const peakHourSummary = useMemo(() => {
    let bestHour = '-';
    let bestVal = 0;
    hourlyChartData.forEach((item) => {
      if (item.Aktivitas > bestVal) {
        bestVal = item.Aktivitas;
        bestHour = item.hour;
      }
    });
    return { bestHour, bestVal };
  }, [hourlyChartData]);

  const classBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { className: string; total: number; online: number; everLogged: number }
    >();
    availableClasses.forEach((cls) => {
      map.set(cls, { className: cls, total: 0, online: 0, everLogged: 0 });
    });
    studentRows.forEach((row) => {
      const cls = row.student.className || 'Lainnya';
      const entry = map.get(cls) ?? {
        className: cls,
        total: 0,
        online: 0,
        everLogged: 0,
      };
      entry.total += 1;
      if (row.online) entry.online += 1;
      if (row.hasLoggedInBefore) entry.everLogged += 1;
      map.set(cls, entry);
    });
    return Array.from(map.values()).filter((c) => c.total > 0);
  }, [availableClasses, studentRows]);

  const filteredStudentRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = studentRows.filter((row) => {
      if (classFilter !== 'ALL' && row.student.className !== classFilter) {
        return false;
      }
      if (statusFilter === 'ONLINE' && !row.online) return false;
      if (statusFilter === 'EVER_LOGGED' && !row.hasLoggedInBefore) return false;
      if (statusFilter === 'NEVER_LOGGED' && row.hasLoggedInBefore) return false;
      if (activityFilter !== 'ALL') {
        if (!row.online || row.activity !== activityFilter) return false;
      }
      if (deviceFilter !== 'ALL' && row.deviceType !== deviceFilter) {
        return false;
      }
      if (q) {
        const hay = `${row.student.name} ${row.student.nis} ${row.student.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'ONLINE_FIRST') {
        if (a.online !== b.online) return a.online ? -1 : 1;
        if (b.lastActivityMs !== a.lastActivityMs) {
          return b.lastActivityMs - a.lastActivityMs;
        }
        return a.student.name.localeCompare(b.student.name, 'id');
      }
      if (sortMode === 'LAST_SEEN') {
        if (b.lastActivityMs !== a.lastActivityMs) {
          return b.lastActivityMs - a.lastActivityMs;
        }
        return a.student.name.localeCompare(b.student.name, 'id');
      }
      if (sortMode === 'LOGIN_COUNT') {
        if (b.loginCount !== a.loginCount) return b.loginCount - a.loginCount;
        return b.lastActivityMs - a.lastActivityMs;
      }
      if (sortMode === 'TOTAL_DURATION') {
        if (b.totalOnlineSec !== a.totalOnlineSec) {
          return b.totalOnlineSec - a.totalOnlineSec;
        }
        return b.lastActivityMs - a.lastActivityMs;
      }
      if (sortMode === 'CLASS_ASC') {
        const cmp = a.student.className.localeCompare(b.student.className, 'id');
        if (cmp !== 0) return cmp;
        return a.student.name.localeCompare(b.student.name, 'id');
      }
      return a.student.name.localeCompare(b.student.name, 'id');
    });

    return list;
  }, [
    studentRows,
    searchQuery,
    classFilter,
    statusFilter,
    activityFilter,
    deviceFilter,
    sortMode,
  ]);

  const filteredEvents = useMemo(() => {
    const events = visitorStats.recentEvents ?? [];
    return events.filter((ev) => {
      if (feedFilter === 'STUDENT') {
        return (
          ev.kind === 'student_login' ||
          ev.kind === 'student_logout' ||
          ev.kind === 'student_activity'
        );
      }
      if (feedFilter === 'PUBLIC') {
        return ev.kind === 'public_visit';
      }
      return true;
    });
  }, [visitorStats.recentEvents, feedFilter]);

  const pageBreakdownList = useMemo(() => {
    const source =
      periodDays === 1
        ? {
            dashboard: todayBucket?.byPage.dashboard ?? 0,
            student_portal: todayBucket?.byPage.student_portal ?? 0,
            exam: todayBucket?.byPage.exam ?? 0,
            futsal: todayBucket?.byPage.futsal ?? 0,
          }
        : summaryMetrics.periodByPage;

    const total =
      source.dashboard +
      source.student_portal +
      source.exam +
      source.futsal;

    const items: Array<{ key: VisitorPageKey; label: string; count: number; pct: number }> = [
      {
        key: 'dashboard',
        label: 'Beranda Publik',
        count: source.dashboard,
        pct: total > 0 ? Math.round((source.dashboard / total) * 100) : 0,
      },
      {
        key: 'student_portal',
        label: 'Portal Siswa (Rapor & LMS)',
        count: source.student_portal,
        pct: total > 0 ? Math.round((source.student_portal / total) * 100) : 0,
      },
      {
        key: 'exam',
        label: 'Latihan Soal Ujian',
        count: source.exam,
        pct: total > 0 ? Math.round((source.exam / total) * 100) : 0,
      },
      {
        key: 'futsal',
        label: 'Ekskul Futsal',
        count: source.futsal,
        pct: total > 0 ? Math.round((source.futsal / total) * 100) : 0,
      },
    ];
    return items.sort((a, b) => b.count - a.count);
  }, [periodDays, todayBucket, summaryMetrics.periodByPage]);

  const deviceTotal =
    visitorStats.deviceBreakdown.mobile + visitorStats.deviceBreakdown.desktop;
  const mobilePct =
    deviceTotal > 0
      ? Math.round((visitorStats.deviceBreakdown.mobile / deviceTotal) * 100)
      : 0;
  const desktopPct = deviceTotal > 0 ? Math.max(0, 100 - mobilePct) : 0;

  function handleExportCsv() {
    const lines: string[] = [];
    lines.push(
      [
        'Laporan Statistik Pengunjung & Siswa Online',
        schoolName,
        `Diekspor: ${liveNow.toLocaleString('id-ID')}`,
      ]
        .map(csvEscape)
        .join(',')
    );
    lines.push('');
    lines.push(
      [
        'Total Kunjungan',
        'Total Halaman Dibuka',
        'Total Login Siswa',
        'Siswa Online Saat Ini',
        'Pengunjung Publik Aktif',
        'Kunjungan Mobile',
        'Kunjungan Desktop',
      ]
        .map(csvEscape)
        .join(',')
    );
    lines.push(
      [
        visitorStats.totalVisits,
        visitorStats.totalPageViews,
        visitorStats.totalStudentLogins,
        summaryMetrics.onlineCount,
        visitorStats.activePublicVisitors,
        visitorStats.deviceBreakdown.mobile,
        visitorStats.deviceBreakdown.desktop,
      ]
        .map(csvEscape)
        .join(',')
    );
    lines.push('');
    lines.push(
      [
        'NISN',
        'Nama Siswa',
        'Kelas',
        'Status',
        'Aktivitas Terakhir',
        'Perangkat',
        'Login Terakhir',
        'Aktif Terakhir',
        'Durasi Sesi (Detik)',
        'Total Akumulasi Online',
        'Jumlah Login',
      ]
        .map(csvEscape)
        .join(',')
    );
    filteredStudentRows.forEach((row) => {
      lines.push(
        [
          row.student.nis,
          row.student.name,
          row.student.className,
          row.info.label,
          row.info.activityLabel,
          row.deviceType || '-',
          row.presence?.loggedInAt
            ? formatPresenceDateTime(row.presence.loggedInAt)
            : '-',
          row.presence?.lastSeenAt
            ? formatPresenceDateTime(row.presence.lastSeenAt)
            : '-',
          row.activeDurationSec ?? 0,
          formatSessionDuration(row.totalOnlineSec),
          row.loginCount,
        ]
          .map(csvEscape)
          .join(',')
      );
    });

    const blob = new Blob(['\ufeff' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statistik-pengunjung-online-${todayKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Header Controls */}
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              Statistik Pengunjung &amp; Siswa Online
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
              <span>Real-Time</span>
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Pantau trafik kunjungan publik, halaman populer, perangkat akses, dan detail riwayat login siswa secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                { days: 1, label: 'Hari Ini' },
                { days: 7, label: '7 Hari' },
                { days: 14, label: '14 Hari' },
                { days: 30, label: '30 Hari' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setPeriodDays(opt.days)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  periodDays === opt.days
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>{refreshing ? 'Menyegarkan...' : 'Segarkan'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* 4 Primary KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Siswa Sedang Online
            </span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {summaryMetrics.onlineCount}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              / {students.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summaryMetrics.everLoggedCount} siswa pernah login ·{' '}
            {summaryMetrics.onlineMobile} HP / {summaryMetrics.onlineDesktop} Desktop
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pengunjung Publik Aktif
            </span>
            <Globe className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {visitorStats.activePublicVisitors}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              sesi aktif
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Hari ini: {todayBucket?.visits ?? 0} kunjungan ·{' '}
            {todayBucket?.uniqueVisitors ?? 0} pengunjung unik
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Trafik ({periodDays === 1 ? 'Hari Ini' : `${periodDays} Hari`})
            </span>
            <Eye className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {summaryMetrics.periodPageViews.toLocaleString('id-ID')}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              halaman
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summaryMetrics.periodVisits.toLocaleString('id-ID')} sesi kunjungan ·{' '}
            {summaryMetrics.periodStudentLogins.toLocaleString('id-ID')} login siswa
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Akumulasi Portal
            </span>
            <Activity className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {visitorStats.totalVisits.toLocaleString('id-ID')}
            <span className="ml-1.5 text-sm font-medium text-slate-400">
              kunjungan
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {visitorStats.totalPageViews.toLocaleString('id-ID')} halaman ·{' '}
            {visitorStats.totalStudentLogins.toLocaleString('id-ID')} total login
          </p>
        </div>
      </section>

      {/* Live Online Students Spotlight */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                summaryMetrics.onlineCount > 0
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-slate-300'
              }`}
            />
            <h3 className="font-display text-base font-bold text-slate-900">
              Siswa Aktif Saat Ini ({summaryMetrics.onlineCount})
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            Diperbarui otomatis setiap 15 detik
          </span>
        </div>

        {summaryMetrics.onlineRows.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Saat ini belum ada siswa yang sedang login di Portal Siswa. Siswa akan langsung muncul di sini ketika membuka rapor atau LMS.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {summaryMetrics.onlineRows.map((row) => (
              <div
                key={row.student.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        Online
                      </span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                        {row.student.className}
                      </span>
                      {row.deviceType && (
                        <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                          {row.deviceType === 'Mobile' ? (
                            <Smartphone className="h-3 w-3" />
                          ) : (
                            <Monitor className="h-3 w-3" />
                          )}
                          {row.deviceType}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate font-display text-sm font-bold text-slate-900">
                      {row.student.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      NISN {row.student.nis}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-[10px] font-medium text-slate-500">
                      Durasi Sesi
                    </p>
                    <p className="font-mono text-xs font-bold text-emerald-800 tabular-nums">
                      {formatSessionDuration(row.activeDurationSec)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-2.5 text-[11px]">
                  <div className="text-slate-700">
                    <span className="font-semibold">{row.info.activityLabel}</span>
                    <span className="mx-1 text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.info.sinceText}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenStudentDetail(row.student)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => onPreviewStudentFut(row.student)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CreditCard className="h-3 w-3" />
                      <span>FUT</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics Charts Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daily Visitor & Login Trend */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Tren Kunjungan &amp; Login Harian
              </h3>
              <p className="text-xs text-slate-500">
                Perbandingan sesi kunjungan, total halaman dibuka, dan aktivitas login siswa ({periodDays === 1 ? '7 hari terakhir' : `${periodDays} hari terakhir`}).
              </p>
            </div>
          </div>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailyChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="visitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="viewGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '0.75rem',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="Halaman"
                  stroke="#0284c7"
                  strokeWidth={2}
                  fill="url(#viewGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="Kunjungan"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#visitGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="Login Siswa"
                  stroke="#7c3aed"
                  strokeWidth={2}
                  fillOpacity={0}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Popular Pages & Device Breakdown */}
        <div className="flex flex-col justify-between gap-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Halaman Populer
            </h3>
            <p className="text-xs text-slate-500">
              Distribusi halaman dibuka ({periodDays === 1 ? 'hari ini' : `${periodDays} hari`}).
            </p>
            <div className="mt-4 space-y-3">
              {pageBreakdownList.map((item) => (
                <div key={item.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {item.label}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Perangkat Akses
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Total {deviceTotal.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-sky-600"
                style={{ width: `${mobilePct}%` }}
                title={`Mobile ${mobilePct}%`}
              />
              <div
                className="h-full bg-slate-800"
                style={{ width: `${desktopPct}%` }}
                title={`Desktop ${desktopPct}%`}
              />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                  Mobile/HP
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {mobilePct}%
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Monitor className="h-3.5 w-3.5 text-slate-800" />
                  Desktop
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {desktopPct}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hourly Traffic Distribution (Today) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Distribusi Aktivitas Per Jam (Hari Ini · {formatShortDayLabel(todayKey)})
            </h3>
            <p className="text-xs text-slate-500">
              Menampilkan jam paling ramai siswa membuka portal dan login.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            <span>
              Jam Puncak:{' '}
              {peakHourSummary.bestVal > 0
                ? `${peakHourSummary.bestHour} (${peakHourSummary.bestVal} aktivitas)`
                : 'Belum ada aktivitas hari ini'}
            </span>
          </div>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={hourlyChartData}
              margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="hour"
                interval={2}
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '0.75rem',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="Aktivitas" fill="#059669" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Per-Class Summary Strip */}
      {classBreakdown.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Partisipasi Login &amp; Status Online Per Kelas
              </h3>
              <p className="text-xs text-slate-500">
                Klik kartu kelas untuk menyaring daftar detail siswa di bawah.
              </p>
            </div>
            {classFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setClassFilter('ALL')}
                className="self-start text-xs font-semibold text-emerald-700 hover:underline sm:self-auto"
              >
                Tampilkan Semua Kelas
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {classBreakdown.map((cls) => {
              const selected = classFilter === cls.className;
              const pct =
                cls.total > 0
                  ? Math.round((cls.everLogged / cls.total) * 100)
                  : 0;
              return (
                <button
                  key={cls.className}
                  type="button"
                  onClick={() =>
                    setClassFilter(selected ? 'ALL' : cls.className)
                  }
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold">
                      {cls.className}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        selected
                          ? 'text-emerald-300'
                          : cls.online > 0
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {cls.online} online
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 font-mono text-[11px] tabular-nums ${
                      selected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {cls.everLogged}/{cls.total} pernah login ({pct}%)
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Detailed Student Login & Online Status Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Detail Status Login &amp; Kehadiran Online Siswa
              </h3>
              <p className="text-xs text-slate-500">
                Menampilkan {filteredStudentRows.length} dari {students.length} siswa · Durasi sesi dihitung otomatis sejak login.
              </p>
            </div>
            {(searchQuery ||
              classFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              activityFilter !== 'ALL' ||
              deviceFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setClassFilter('ALL');
                  setStatusFilter('ALL');
                  setActivityFilter('ALL');
                  setDeviceFilter('ALL');
                }}
                className="self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-auto"
              >
                Reset Filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau NISN siswa..."
                className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter Kelas"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
            >
              <option value="ALL">Semua Kelas</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as StudentLoginStatusFilter)
              }
              aria-label="Filter Status Online"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
            >
              <option value="ALL">Semua Status ({students.length})</option>
              <option value="ONLINE">
                Sedang Online ({summaryMetrics.onlineCount})
              </option>
              <option value="EVER_LOGGED">
                Pernah Login ({summaryMetrics.everLoggedCount})
              </option>
              <option value="NEVER_LOGGED">
                Belum Login ({summaryMetrics.neverLoggedCount})
              </option>
            </select>

            <select
              value={deviceFilter}
              onChange={(e) =>
                setDeviceFilter(
                  e.target.value as 'ALL' | 'Mobile' | 'Desktop'
                )
              }
              aria-label="Filter Perangkat"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
            >
              <option value="ALL">Semua Perangkat</option>
              <option value="Mobile">Mobile / HP</option>
              <option value="Desktop">Desktop / Laptop</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as StudentSortMode)}
              aria-label="Urutkan Daftar Siswa"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
            >
              <option value="ONLINE_FIRST">Urut: Online Teratas</option>
              <option value="LAST_SEEN">Urut: Terakhir Aktif</option>
              <option value="LOGIN_COUNT">Urut: Login Terbanyak</option>
              <option value="TOTAL_DURATION">Urut: Durasi Terlama</option>
              <option value="CLASS_ASC">Urut: Kelas &amp; Nama</option>
              <option value="NAME_ASC">Urut: Nama A-Z</option>
            </select>
          </div>

          {/* Activity Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500">
              Aktivitas Online:
            </span>
            {(['ALL', 'Portal', 'Rapor', 'LMS', 'Ekskul Futsal'] as const).map(
              (act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => setActivityFilter(act)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    activityFilter === act
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {act === 'ALL' ? 'Semua Aktivitas' : act}
                </button>
              )
            )}
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="mt-4 space-y-2.5 md:hidden">
          {filteredStudentRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Tidak ada siswa yang sesuai dengan filter saat ini.
            </div>
          ) : (
            filteredStudentRows.slice(0, 120).map((row) => (
              <div
                key={row.student.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          row.online
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            row.online
                              ? 'bg-emerald-600 animate-pulse'
                              : 'bg-slate-400'
                          }`}
                        />
                        {row.info.label}
                      </span>
                      <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {row.student.className}
                      </span>
                      {row.deviceType && (
                        <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
                          {row.deviceType === 'Mobile' ? (
                            <Smartphone className="h-3 w-3" />
                          ) : (
                            <Monitor className="h-3 w-3" />
                          )}
                          {row.deviceType}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate font-display text-sm font-bold text-slate-900">
                      {row.student.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      NISN {row.student.nis}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                    <p className="font-bold text-slate-900">
                      {row.loginCount}x login
                    </p>
                    <p className="text-slate-500">
                      Sesi: {formatSessionDuration(row.activeDurationSec)}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px]">
                  <div className="text-slate-600">
                    <span>{row.info.detailText}</span>
                    {row.totalOnlineSec > 0 && (
                      <span className="ml-1.5 font-mono text-slate-500 tabular-nums">
                        · Total {formatSessionDuration(row.totalOnlineSec)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenStudentDetail(row.student)}
                      className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => onPreviewStudentFut(row.student)}
                      className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      FUT
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-3 py-2.5">Siswa</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Aktivitas</th>
                <th className="px-3 py-2.5">Perangkat</th>
                <th className="px-3 py-2.5">Login / Aktif Terakhir</th>
                <th className="px-3 py-2.5 text-right">Durasi Sesi</th>
                <th className="px-3 py-2.5 text-right">Total Online</th>
                <th className="px-3 py-2.5 text-right">Login</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudentRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Tidak ada siswa yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredStudentRows.slice(0, 150).map((row) => (
                  <tr
                    key={row.student.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {row.student.name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {row.student.className} · {row.student.nis}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                          row.online
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            row.online
                              ? 'bg-emerald-600 animate-pulse'
                              : 'bg-slate-400'
                          }`}
                        />
                        {row.info.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      <span className="font-medium">{row.info.activityLabel}</span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {row.deviceType ? (
                        <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium">
                          {row.deviceType === 'Mobile' ? (
                            <Smartphone className="h-3 w-3 text-sky-600" />
                          ) : (
                            <Monitor className="h-3 w-3 text-slate-700" />
                          )}
                          {row.deviceType}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                      {row.lastActivityMs > 0 ? (
                        <div>
                          <p>
                            {formatPresenceDateTime(
                              row.presence?.loggedInAt || row.presence?.lastSeenAt
                            )}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {row.online
                              ? row.info.sinceText
                              : formatRelativePresenceTime(
                                  row.lastActivityMs,
                                  nowMs
                                )}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum pernah login</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatSessionDuration(row.activeDurationSec)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {formatSessionDuration(
                        row.totalOnlineSec > 0 ? row.totalOnlineSec : null
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {row.loginCount}x
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStudentDetail(row.student)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewStudentFut(row.student)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          FUT
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredStudentRows.length > 150 && (
            <p className="mt-3 text-center text-[11px] text-slate-500">
              Menampilkan 150 siswa teratas. Gunakan filter kelas atau kolom pencarian untuk melihat siswa tertentu.
            </p>
          )}
        </div>
      </section>

      {/* Recent Visitor & Login/Logout Timeline */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Log Aktivitas Pengunjung &amp; Login Terbaru
            </h3>
            <p className="text-xs text-slate-500">
              Rekaman kronologis kunjungan halaman publik serta aksi masuk/keluar siswa.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'STUDENT', label: 'Login/Logout Siswa' },
                { id: 'PUBLIC', label: 'Pengunjung Publik' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFeedFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  feedFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Belum ada log aktivitas kunjungan atau login terbaru pada riwayat ini.
          </div>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {filteredEvents.slice(0, 30).map((ev) => {
              const matchedStudent = ev.studentId
                ? studentById.get(ev.studentId)
                : undefined;
              const isLogin = ev.kind === 'student_login';
              const isLogout = ev.kind === 'student_logout';
              const isPublic = ev.kind === 'public_visit';
              return (
                <div
                  key={ev.id}
                  className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                        isLogin
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : isLogout
                            ? 'border-slate-200 bg-slate-100 text-slate-600'
                            : 'border-sky-200 bg-sky-50 text-sky-700'
                      }`}
                    >
                      {isLogin ? (
                        <LogIn className="h-3.5 w-3.5" />
                      ) : isLogout ? (
                        <LogOut className="h-3.5 w-3.5" />
                      ) : (
                        <Globe className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div>
                      <p className="font-medium text-slate-900">
                        {isLogin && (
                          <>
                            <span className="font-bold text-emerald-800">
                              {matchedStudent
                                ? `${matchedStudent.name} (${matchedStudent.className})`
                                : 'Siswa Masuk Portal'}
                            </span>{' '}
                            login ke Portal Siswa
                          </>
                        )}
                        {isLogout && (
                          <>
                            <span className="font-bold text-slate-800">
                              {matchedStudent
                                ? `${matchedStudent.name} (${matchedStudent.className})`
                                : 'Siswa'}
                            </span>{' '}
                            keluar dari Portal Siswa
                          </>
                        )}
                        {isPublic && (
                          <>
                            Pengunjung publik membuka{' '}
                            <span className="font-semibold text-slate-900">
                              {formatVisitorPageLabel(ev.page)}
                            </span>
                          </>
                        )}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          {ev.deviceType === 'Mobile' ? (
                            <Smartphone className="h-3 w-3" />
                          ) : (
                            <Monitor className="h-3 w-3" />
                          )}
                          {ev.deviceType}
                        </span>
                        <span>·</span>
                        <span>{formatVisitorPageLabel(ev.page)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 pl-8 font-mono text-[11px] text-slate-500 tabular-nums sm:pl-0 sm:text-right">
                    <p>{formatPresenceDateTime(ev.timestamp)}</p>
                    <p className="text-[10px] text-slate-400">
                      {formatRelativePresenceTime(
                        parsePresenceTimestamp(ev.timestamp),
                        nowMs
                      )}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
