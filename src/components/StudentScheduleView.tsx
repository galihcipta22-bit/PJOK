import {
  BellRing,
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { PjokScheduleDay, PjokScheduleEntry } from '../types.ts';
import {
  formatIndonesianDateLabel,
  getDayBadgeStyles,
} from '../utils/pjokSchedule.ts';

interface StudentScheduleViewProps {
  className: string;
  teacherName?: string;
  schedules: PjokScheduleEntry[];
}

const DAY_TO_JS_INDEX: Record<PjokScheduleDay, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

function parseTimeToMinutes(timeStr: string, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim());
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return fallback;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return hh * 60 + mm;
}

function toLocalIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatRealtimeClock(now: Date): string {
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

export interface UpcomingStudentScheduleItem {
  entry: PjokScheduleEntry;
  occurrenceIso: string;
  occurrenceDateLabel: string;
  daysAhead: number;
  minutesUntilStart: number;
  minutesLeft: number;
  state: 'live' | 'upcoming_soon' | 'today' | 'tomorrow' | 'upcoming';
  countdownLabel: string;
  sortTimestamp: number;
}

function buildUpcomingScheduleItem(
  entry: PjokScheduleEntry,
  now: Date
): UpcomingStudentScheduleItem | null {
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const startMins = parseTimeToMinutes(entry.startTime, 7 * 60);
  const endMins = parseTimeToMinutes(entry.endTime, startMins + 80);

  let daysAhead: number;
  let occurrenceDate: Date;

  const specificMatch = entry.date
    ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry.date.trim())
    : null;
  if (specificMatch) {
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const targetDayStart = new Date(
      Number(specificMatch[1]),
      Number(specificMatch[2]) - 1,
      Number(specificMatch[3])
    );
    daysAhead = Math.round(
      (targetDayStart.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000)
    );
    if (daysAhead < 0 || (daysAhead === 0 && nowMins > endMins)) {
      return null;
    }
    occurrenceDate = new Date(
      targetDayStart.getFullYear(),
      targetDayStart.getMonth(),
      targetDayStart.getDate(),
      Math.floor(startMins / 60),
      startMins % 60,
      0,
      0
    );
  } else {
    const targetDow = DAY_TO_JS_INDEX[entry.day];
    const currentDow = now.getDay();

    daysAhead = (targetDow - currentDow + 7) % 7;
    // If today's session has already ended, show only the next upcoming occurrence (next week).
    if (daysAhead === 0 && nowMins > endMins) {
      daysAhead = 7;
    }

    occurrenceDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + daysAhead,
      Math.floor(startMins / 60),
      startMins % 60,
      0,
      0
    );
  }
  const occurrenceIso = toLocalIsoDate(occurrenceDate);
  const occurrenceDateLabel = formatIndonesianDateLabel(occurrenceIso);

  const isLive = daysAhead === 0 && nowMins >= startMins && nowMins <= endMins;
  const minutesUntilStart =
    daysAhead === 0
      ? Math.max(0, startMins - nowMins)
      : daysAhead * 24 * 60 + (startMins - nowMins);
  const minutesLeft = isLive ? Math.max(0, endMins - nowMins) : 0;

  let state: UpcomingStudentScheduleItem['state'] = 'upcoming';
  let countdownLabel = `${daysAhead} hari lagi`;

  if (isLive) {
    state = 'live';
    countdownLabel =
      minutesLeft > 0
        ? `Sedang berlangsung · ${minutesLeft} mnt tersisa`
        : 'Sedang berlangsung';
  } else if (daysAhead === 0 && minutesUntilStart <= 30) {
    state = 'upcoming_soon';
    countdownLabel = `Segera · ${minutesUntilStart} mnt lagi`;
  } else if (daysAhead === 0) {
    state = 'today';
    const hrs = Math.floor(minutesUntilStart / 60);
    const rem = minutesUntilStart % 60;
    countdownLabel =
      hrs > 0
        ? `Hari ini · ${hrs}j ${rem}m lagi`
        : `Hari ini · ${minutesUntilStart} mnt lagi`;
  } else if (daysAhead === 1) {
    state = 'tomorrow';
    countdownLabel = 'Besok';
  }

  return {
    entry,
    occurrenceIso,
    occurrenceDateLabel,
    daysAhead,
    minutesUntilStart,
    minutesLeft,
    state,
    countdownLabel,
    sortTimestamp: occurrenceDate.getTime(),
  };
}

export function StudentScheduleView({
  className,
  teacherName,
  schedules,
}: StudentScheduleViewProps) {
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const upcomingItems = useMemo(() => {
    const normalizedTarget = className.trim().toLowerCase();
    return schedules
      .filter((s) => s.className.trim().toLowerCase() === normalizedTarget)
      .map((s) => buildUpcomingScheduleItem(s, nowTick))
      .filter((item): item is UpcomingStudentScheduleItem => item !== null)
      .sort((a, b) => a.sortTimestamp - b.sortTimestamp);
  }, [schedules, className, nowTick]);

  const nearestItem = upcomingItems[0] ?? null;

  return (
    <div className="mt-4 space-y-4">
      {/* Header & Nearest Upcoming Schedule Highlight */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>Jadwal Pelajaran PJOK · Kelas {className}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
              Jadwal Pelajaran yang Akan Datang
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Hanya menampilkan sesi PJOK mendatang khusus untuk kelas{' '}
              <strong className="text-slate-700">{className}</strong>, diurutkan
              dari jadwal terdekat.
            </p>
          </div>

          <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            <span>{formatRealtimeClock(nowTick)}</span>
          </span>
        </div>

        {nearestItem && (
          <div
            className={`mt-4 rounded-xl border p-3.5 sm:p-4 ${
              nearestItem.state === 'live'
                ? 'border-amber-300 bg-amber-50/90'
                : nearestItem.state === 'upcoming_soon'
                  ? 'border-sky-300 bg-sky-50/80'
                  : nearestItem.state === 'today'
                    ? 'border-emerald-300 bg-emerald-50/70'
                    : 'border-slate-200 bg-slate-50/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing
                  className={`h-4 w-4 shrink-0 ${
                    nearestItem.state === 'live'
                      ? 'text-amber-600'
                      : nearestItem.state === 'upcoming_soon'
                        ? 'text-sky-600'
                        : 'text-emerald-600'
                  }`}
                />
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  {nearestItem.state === 'live'
                    ? 'Sedang Berlangsung Sekarang'
                    : 'Jadwal Terdekat Anda'}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  nearestItem.state === 'live'
                    ? 'bg-amber-500 text-white'
                    : nearestItem.state === 'upcoming_soon'
                      ? 'bg-sky-600 text-white'
                      : nearestItem.state === 'today'
                        ? 'bg-emerald-600 text-white'
                        : nearestItem.state === 'tomorrow'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-900 text-white'
                }`}
              >
                {nearestItem.state === 'live' && (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                )}
                {nearestItem.countdownLabel}
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-base font-bold text-slate-900">
                  {nearestItem.occurrenceDateLabel}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-bold text-slate-800 tabular-nums">
                  <span>
                    {nearestItem.entry.startTime} – {nearestItem.entry.endTime}{' '}
                    WIB
                  </span>
                  <span className="font-sans text-[11px] font-semibold text-slate-500">
                    · {nearestItem.entry.periodLabel}
                  </span>
                </p>
              </div>

              <div className="space-y-0.5 text-xs text-slate-700 sm:text-right">
                {nearestItem.entry.materialTopic && (
                  <p className="font-semibold text-slate-900">
                    {nearestItem.entry.materialTopic}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  {nearestItem.entry.venue || 'Lapangan Sekolah'}
                  {nearestItem.entry.teacherName || teacherName
                    ? ` · ${nearestItem.entry.teacherName || teacherName}`
                    : ''}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Upcoming Schedule List */}
      {upcomingItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
          <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            Belum ada jadwal pelajaran PJOK mendatang untuk Kelas {className}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Silakan hubungi guru PJOK jika jadwal kelas Anda belum ditambahkan.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-3 text-center">No</th>
                    <th className="px-4 py-3">Hari &amp; Tanggal</th>
                    <th className="px-4 py-3">Jam Pelajaran</th>
                    <th className="px-4 py-3">Materi PJOK</th>
                    <th className="px-4 py-3">Tempat &amp; Guru</th>
                    <th className="px-4 py-3 text-right">Status Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingItems.map((item, idx) => {
                    const badge = getDayBadgeStyles(item.entry.day);
                    const rowClass =
                      item.state === 'live'
                        ? 'bg-amber-50/90 border-l-4 border-l-amber-500'
                        : item.state === 'upcoming_soon'
                          ? 'bg-sky-50/80 border-l-4 border-l-sky-500'
                          : item.state === 'today'
                            ? 'bg-emerald-50/50 border-l-4 border-l-emerald-500'
                            : 'hover:bg-slate-50/70 border-l-4 border-l-transparent';

                    return (
                      <tr
                        key={item.entry.id}
                        className={`align-top transition-colors ${rowClass}`}
                      >
                        <td className="px-3 py-3 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                            />
                            {item.entry.day}
                          </span>
                          <p className="mt-1 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                            {item.occurrenceDateLabel.replace(/^[^,]+,\s*/, '')}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>
                              {item.entry.startTime} – {item.entry.endTime} WIB
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.entry.periodLabel}
                          </p>
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          {item.entry.materialTopic ? (
                            <p className="font-semibold text-slate-900 leading-snug">
                              {item.entry.materialTopic}
                            </p>
                          ) : (
                            <span className="text-slate-400">
                              Pembelajaran PJOK
                            </span>
                          )}
                          {item.entry.notes && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {item.entry.notes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-600">
                          <div className="space-y-1">
                            {item.entry.venue && (
                              <div className="flex items-start gap-1">
                                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                <span>{item.entry.venue}</span>
                              </div>
                            )}
                            {(item.entry.teacherName || teacherName) && (
                              <div className="flex items-start gap-1 text-slate-500">
                                <UserCheck className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                <span>
                                  {item.entry.teacherName || teacherName}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                              item.state === 'live'
                                ? 'bg-amber-500 text-white'
                                : item.state === 'upcoming_soon'
                                  ? 'bg-sky-600 text-white'
                                  : item.state === 'today'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.state === 'tomorrow'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.state === 'live' && (
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                            )}
                            {item.countdownLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Compact Cards (No Horizontal Scroll) */}
          <div className="space-y-2.5 md:hidden">
            {upcomingItems.map((item) => {
              const badge = getDayBadgeStyles(item.entry.day);
              const cardClass =
                item.state === 'live'
                  ? 'border-amber-400 bg-amber-50/90 ring-1 ring-amber-300'
                  : item.state === 'upcoming_soon'
                    ? 'border-sky-400 bg-sky-50/80 ring-1 ring-sky-200'
                    : item.state === 'today'
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 bg-white';

              return (
                <article
                  key={item.entry.id}
                  className={`w-full space-y-2 rounded-xl border p-3 ${cardClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                          />
                          {item.entry.day}
                        </span>
                        <span className="font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                          {item.occurrenceDateLabel.replace(/^[^,]+,\s*/, '')}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-900 tabular-nums">
                          <Clock className="h-3 w-3 shrink-0 text-emerald-600" />
                          {item.entry.startTime}–{item.entry.endTime} WIB
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {item.entry.periodLabel}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        item.state === 'live'
                          ? 'bg-amber-500 text-white'
                          : item.state === 'upcoming_soon'
                            ? 'bg-sky-600 text-white'
                            : item.state === 'today'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.state === 'tomorrow'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.state === 'live' ? 'Live' : item.countdownLabel}
                    </span>
                  </div>

                  <div className="space-y-1 border-t border-slate-200/60 pt-2 text-[11px]">
                    <div className="flex items-start gap-1.5 text-slate-800">
                      <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="font-medium leading-snug">
                        {item.entry.materialTopic || 'Pembelajaran PJOK'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                      {item.entry.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{item.entry.venue}</span>
                        </span>
                      )}
                      {(item.entry.teacherName || teacherName) && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{item.entry.teacherName || teacherName}</span>
                        </span>
                      )}
                    </div>
                    {item.entry.notes && (
                      <p className="rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-amber-100/95 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-amber-950">
                        <span className="mr-1 font-bold uppercase tracking-wide text-amber-800">
                          Catatan:
                        </span>
                        {item.entry.notes}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
