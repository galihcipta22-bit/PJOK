import type {
  DeviceCategory,
  StudentOnlineActivity,
  StudentPresenceRecord,
  VisitorDailyStats,
  VisitorLogEvent,
  VisitorPageKey,
  VisitorStatsSummary,
} from '../types.ts';

export const STUDENT_PRESENCE_ONLINE_TTL_MS = 3 * 60 * 1000;

export function parsePresenceTimestamp(iso?: string | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeStudentActivity(
  raw?: string | null
): StudentOnlineActivity {
  if (raw === 'LMS') return 'LMS';
  if (raw === 'Rapor') return 'Rapor';
  if (raw === 'Ekskul Futsal') return 'Ekskul Futsal';
  return 'Portal';
}

export function normalizeDeviceCategory(raw?: string | null): DeviceCategory {
  return raw === 'Mobile' ? 'Mobile' : 'Desktop';
}

export function detectClientDeviceType(): DeviceCategory {
  if (typeof window === 'undefined') return 'Desktop';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      ua
    );
  return isMobileUa || window.innerWidth < 768 ? 'Mobile' : 'Desktop';
}

export function normalizeVisitorPageKey(raw?: string | null): VisitorPageKey {
  if (raw === 'exam') return 'exam';
  if (raw === 'futsal') return 'futsal';
  if (raw === 'student_portal') return 'student_portal';
  return 'dashboard';
}

export function formatVisitorPageLabel(page?: string | null): string {
  switch (page) {
    case 'exam':
      return 'Latihan Soal Ujian';
    case 'futsal':
      return 'Ekskul Futsal';
    case 'student_portal':
      return 'Portal Siswa';
    case 'dashboard':
      return 'Beranda Publik';
    default:
      return page || 'Portal PJOK';
  }
}

export function isStudentCurrentlyOnline(
  record?: StudentPresenceRecord | null,
  nowMs = Date.now()
): boolean {
  if (!record || !record.isOnline) return false;
  const lastSeenMs = parsePresenceTimestamp(record.lastSeenAt);
  if (lastSeenMs <= 0) return false;
  if (nowMs - lastSeenMs > STUDENT_PRESENCE_ONLINE_TTL_MS) return false;
  const loggedOutMs = parsePresenceTimestamp(record.loggedOutAt);
  if (loggedOutMs > lastSeenMs) return false;
  return true;
}

function getPresenceFreshnessMs(record?: StudentPresenceRecord | null): number {
  if (!record) return 0;
  return Math.max(
    parsePresenceTimestamp(record.lastSeenAt),
    parsePresenceTimestamp(record.loggedOutAt),
    parsePresenceTimestamp(record.loggedInAt)
  );
}

export function mergeStudentPresenceMaps(
  primary?: Record<string, StudentPresenceRecord> | null,
  secondary?: Record<string, StudentPresenceRecord> | null
): Record<string, StudentPresenceRecord> {
  const result: Record<string, StudentPresenceRecord> = {};
  const allIds = new Set([
    ...Object.keys(secondary ?? {}),
    ...Object.keys(primary ?? {}),
  ]);

  allIds.forEach((studentId) => {
    const a = primary?.[studentId];
    const b = secondary?.[studentId];
    if (a && !b) {
      result[studentId] = a;
      return;
    }
    if (b && !a) {
      result[studentId] = b;
      return;
    }
    if (!a || !b) return;
    const aFresh = getPresenceFreshnessMs(a);
    const bFresh = getPresenceFreshnessMs(b);
    const winner =
      aFresh > bFresh
        ? a
        : bFresh > aFresh
          ? b
          : a.isOnline || !b.isOnline
            ? a
            : b;
    const loser = winner === a ? b : a;
    const mergedLoginCount = Math.max(a.loginCount ?? 0, b.loginCount ?? 0);
    const mergedTotalSec = Math.max(
      a.totalOnlineSeconds ?? 0,
      b.totalOnlineSeconds ?? 0
    );

    result[studentId] = {
      ...winner,
      loggedInAt: winner.loggedInAt || loser.loggedInAt,
      deviceType: winner.deviceType || loser.deviceType,
      ...(mergedLoginCount > 0 ? { loginCount: mergedLoginCount } : {}),
      ...(winner.lastDurationSec !== undefined
        ? { lastDurationSec: winner.lastDurationSec }
        : loser.lastDurationSec !== undefined
          ? { lastDurationSec: loser.lastDurationSec }
          : {}),
      ...(mergedTotalSec > 0 ? { totalOnlineSeconds: mergedTotalSec } : {}),
    };
  });

  return result;
}

export function formatPresenceTimeShort(iso?: string): string {
  const ts = parsePresenceTimestamp(iso);
  if (ts <= 0) return '';
  return new Date(ts).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPresenceDateTime(iso?: string): string {
  const ts = parsePresenceTimestamp(iso);
  if (ts <= 0) return '-';
  return new Date(ts).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativePresenceTime(
  targetMs: number,
  nowMs = Date.now()
): string {
  if (targetMs <= 0) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  if (diffSec < 60) return 'baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hr lalu`;
}

export function formatSessionDuration(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '-';
  }
  const totalSec = Math.floor(seconds);
  if (totalSec < 60) return `${totalSec} dtk`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return `${totalMin} mnt ${String(remSec).padStart(2, '0')} dtk`;
  }
  const hours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  return `${hours} jam ${remMin} mnt`;
}

export function getActiveSessionDurationSec(
  record?: StudentPresenceRecord | null,
  nowMs = Date.now()
): number | null {
  if (!record) return null;
  if (isStudentCurrentlyOnline(record, nowMs)) {
    const startMs =
      parsePresenceTimestamp(record.loggedInAt) ||
      parsePresenceTimestamp(record.lastSeenAt);
    if (startMs > 0) {
      return Math.max(0, Math.floor((nowMs - startMs) / 1000));
    }
  }
  if (
    typeof record.lastDurationSec === 'number' &&
    Number.isFinite(record.lastDurationSec)
  ) {
    return Math.max(0, Math.floor(record.lastDurationSec));
  }
  const loginMs = parsePresenceTimestamp(record.loggedInAt);
  const endMs = Math.max(
    parsePresenceTimestamp(record.loggedOutAt),
    parsePresenceTimestamp(record.lastSeenAt)
  );
  if (loginMs > 0 && endMs >= loginMs) {
    return Math.max(0, Math.floor((endMs - loginMs) / 1000));
  }
  return null;
}

export function describeStudentPresence(
  record?: StudentPresenceRecord | null,
  nowMs = Date.now()
): {
  online: boolean;
  label: string;
  activityLabel: string;
  detailText: string;
  sinceText: string;
} {
  const online = isStudentCurrentlyOnline(record, nowMs);
  if (online && record) {
    const act = normalizeStudentActivity(record.activity);
    const activityLabel =
      act === 'LMS'
        ? 'Membuka LMS'
        : act === 'Rapor'
          ? 'Melihat Rapor'
          : act === 'Ekskul Futsal'
            ? 'Menu Futsal'
            : 'Aktif di Portal';
    const loginTimeStr = formatPresenceTimeShort(
      record.loggedInAt || record.lastSeenAt
    );
    return {
      online: true,
      label: 'Online',
      activityLabel,
      detailText: loginTimeStr
        ? `${activityLabel} · Login ${loginTimeStr}`
        : activityLabel,
      sinceText: loginTimeStr ? `Sejak ${loginTimeStr}` : 'Sedang aktif',
    };
  }

  const lastActivityMs = Math.max(
    parsePresenceTimestamp(record?.loggedOutAt),
    parsePresenceTimestamp(record?.lastSeenAt)
  );
  if (lastActivityMs > 0) {
    const rel = formatRelativePresenceTime(lastActivityMs, nowMs);
    const hadExplicitLogout =
      parsePresenceTimestamp(record?.loggedOutAt) >=
      parsePresenceTimestamp(record?.lastSeenAt);
    const timeStr = formatPresenceTimeShort(
      hadExplicitLogout ? record?.loggedOutAt : record?.lastSeenAt
    );
    return {
      online: false,
      label: 'Offline',
      activityLabel: hadExplicitLogout ? 'Sudah keluar' : 'Sesi berakhir',
      detailText: hadExplicitLogout
        ? `Keluar ${rel}${timeStr ? ` (${timeStr})` : ''}`
        : `Terakhir aktif ${rel}${timeStr ? ` (${timeStr})` : ''}`,
      sinceText: timeStr ? `Terakhir ${timeStr}` : rel,
    };
  }

  return {
    online: false,
    label: 'Offline',
    activityLabel: 'Belum login',
    detailText: 'Belum login pada sesi aktif',
    sinceText: '-',
  };
}

export function createEmptyVisitorDailyStats(date: string): VisitorDailyStats {
  return {
    date,
    visits: 0,
    pageViews: 0,
    uniqueVisitors: 0,
    studentLogins: 0,
    mobileVisits: 0,
    desktopVisits: 0,
    byPage: {
      dashboard: 0,
      exam: 0,
      futsal: 0,
      student_portal: 0,
    },
    byHour: {},
  };
}

export function createEmptyVisitorStatsSummary(): VisitorStatsSummary {
  return {
    totalVisits: 0,
    totalPageViews: 0,
    totalStudentLogins: 0,
    deviceBreakdown: { mobile: 0, desktop: 0 },
    pageBreakdown: {
      dashboard: 0,
      exam: 0,
      futsal: 0,
      student_portal: 0,
    },
    dailyStats: {},
    recentEvents: [],
    activePublicVisitors: 0,
    updatedAt: '',
  };
}

function mergeDailyStatEntry(
  a?: VisitorDailyStats,
  b?: VisitorDailyStats,
  dateKey = ''
): VisitorDailyStats {
  const baseA = a ?? createEmptyVisitorDailyStats(dateKey);
  const baseB = b ?? createEmptyVisitorDailyStats(dateKey);
  const byHour: Record<string, number> = {};
  const allHours = new Set([
    ...Object.keys(baseA.byHour ?? {}),
    ...Object.keys(baseB.byHour ?? {}),
  ]);
  allHours.forEach((hr) => {
    byHour[hr] = Math.max(baseA.byHour?.[hr] ?? 0, baseB.byHour?.[hr] ?? 0);
  });

  return {
    date: baseA.date || baseB.date || dateKey,
    visits: Math.max(baseA.visits ?? 0, baseB.visits ?? 0),
    pageViews: Math.max(baseA.pageViews ?? 0, baseB.pageViews ?? 0),
    uniqueVisitors: Math.max(baseA.uniqueVisitors ?? 0, baseB.uniqueVisitors ?? 0),
    studentLogins: Math.max(baseA.studentLogins ?? 0, baseB.studentLogins ?? 0),
    mobileVisits: Math.max(baseA.mobileVisits ?? 0, baseB.mobileVisits ?? 0),
    desktopVisits: Math.max(baseA.desktopVisits ?? 0, baseB.desktopVisits ?? 0),
    byPage: {
      dashboard: Math.max(baseA.byPage?.dashboard ?? 0, baseB.byPage?.dashboard ?? 0),
      exam: Math.max(baseA.byPage?.exam ?? 0, baseB.byPage?.exam ?? 0),
      futsal: Math.max(baseA.byPage?.futsal ?? 0, baseB.byPage?.futsal ?? 0),
      student_portal: Math.max(
        baseA.byPage?.student_portal ?? 0,
        baseB.byPage?.student_portal ?? 0
      ),
    },
    byHour,
  };
}

export function mergeVisitorStatsSummaries(
  primary?: VisitorStatsSummary | null,
  secondary?: VisitorStatsSummary | null
): VisitorStatsSummary {
  const a = primary ?? createEmptyVisitorStatsSummary();
  const b = secondary ?? createEmptyVisitorStatsSummary();

  const dailyStats: Record<string, VisitorDailyStats> = {};
  const allDates = Array.from(
    new Set([
      ...Object.keys(a.dailyStats ?? {}),
      ...Object.keys(b.dailyStats ?? {}),
    ])
  )
    .sort((d1, d2) => d2.localeCompare(d1))
    .slice(0, 30);

  allDates.forEach((d) => {
    dailyStats[d] = mergeDailyStatEntry(a.dailyStats?.[d], b.dailyStats?.[d], d);
  });

  const eventMap = new Map<string, VisitorLogEvent>();
  [...(a.recentEvents ?? []), ...(b.recentEvents ?? [])].forEach((ev) => {
    if (!ev || !ev.id) return;
    const prev = eventMap.get(ev.id);
    if (!prev || (!prev.studentId && ev.studentId)) {
      eventMap.set(ev.id, ev);
    }
  });
  const recentEvents = Array.from(eventMap.values())
    .sort((e1, e2) => e2.timestamp.localeCompare(e1.timestamp))
    .slice(0, 60);

  const aTs = parsePresenceTimestamp(a.updatedAt);
  const bTs = parsePresenceTimestamp(b.updatedAt);

  return {
    totalVisits: Math.max(a.totalVisits ?? 0, b.totalVisits ?? 0),
    totalPageViews: Math.max(a.totalPageViews ?? 0, b.totalPageViews ?? 0),
    totalStudentLogins: Math.max(
      a.totalStudentLogins ?? 0,
      b.totalStudentLogins ?? 0
    ),
    deviceBreakdown: {
      mobile: Math.max(
        a.deviceBreakdown?.mobile ?? 0,
        b.deviceBreakdown?.mobile ?? 0
      ),
      desktop: Math.max(
        a.deviceBreakdown?.desktop ?? 0,
        b.deviceBreakdown?.desktop ?? 0
      ),
    },
    pageBreakdown: {
      dashboard: Math.max(
        a.pageBreakdown?.dashboard ?? 0,
        b.pageBreakdown?.dashboard ?? 0
      ),
      exam: Math.max(a.pageBreakdown?.exam ?? 0, b.pageBreakdown?.exam ?? 0),
      futsal: Math.max(
        a.pageBreakdown?.futsal ?? 0,
        b.pageBreakdown?.futsal ?? 0
      ),
      student_portal: Math.max(
        a.pageBreakdown?.student_portal ?? 0,
        b.pageBreakdown?.student_portal ?? 0
      ),
    },
    dailyStats,
    recentEvents,
    activePublicVisitors: Math.max(
      a.activePublicVisitors ?? 0,
      b.activePublicVisitors ?? 0
    ),
    updatedAt: aTs >= bTs ? a.updatedAt : b.updatedAt,
  };
}
