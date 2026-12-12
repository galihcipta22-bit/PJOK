import type {
  StudentOnlineActivity,
  StudentPresenceRecord,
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
    if (aFresh > bFresh) {
      result[studentId] = a;
    } else if (bFresh > aFresh) {
      result[studentId] = b;
    } else {
      result[studentId] = a.isOnline || !b.isOnline ? a : b;
    }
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
