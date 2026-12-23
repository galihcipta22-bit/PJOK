import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  PjokScheduleDay,
  PjokScheduleEntry,
  SchoolSettings,
} from '../types.ts';
import {
  PJOK_SCHEDULE_DAYS,
  compareClassNames,
  formatIndonesianDateLabel,
  formatIndonesianMonthLabel,
  getDayBadgeStyles,
  sortPjokScheduleEntries,
} from '../utils/pjokSchedule.ts';

interface PjokScheduleShowcaseProps {
  entries: PjokScheduleEntry[];
  settings: SchoolSettings;
  highlightedClass?: string;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

const JS_DAY_TO_SCHEDULE_DAY: Record<number, PjokScheduleDay | null> = {
  0: null,
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

function toLocalIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function PjokScheduleShowcase({
  entries,
  settings,
}: PjokScheduleShowcaseProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () => toLocalIsoDate(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );
  const [calendarYear, setCalendarYear] = useState(() => today.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => today.getMonth());
  const [selectedPopupDateIso, setSelectedPopupDateIso] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!selectedPopupDateIso) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelectedPopupDateIso(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPopupDateIso]);

  const availableDays = useMemo(() => {
    const daySet = new Set(entries.map((e) => e.day));
    return PJOK_SCHEDULE_DAYS.filter((d) => daySet.has(d));
  }, [entries]);

  const classList = useMemo(() => {
    return Array.from(new Set(entries.map((e) => e.className))).sort(
      compareClassNames
    );
  }, [entries]);

  const { schedulesByDay, schedulesByDate } = useMemo(() => {
    const byDay = new Map<PjokScheduleDay, PjokScheduleEntry[]>();
    const byDate = new Map<string, PjokScheduleEntry[]>();
    sortPjokScheduleEntries(entries).forEach((entry) => {
      if (entry.date) {
        const existingDate = byDate.get(entry.date);
        if (existingDate) {
          existingDate.push(entry);
        } else {
          byDate.set(entry.date, [entry]);
        }
        return;
      }
      const existing = byDay.get(entry.day);
      if (existing) {
        existing.push(entry);
      } else {
        byDay.set(entry.day, [entry]);
      }
    });
    return { schedulesByDay: byDay, schedulesByDate: byDate };
  }, [entries]);

  const calendarMonthKey = `${calendarYear}-${String(calendarMonth + 1).padStart(
    2,
    '0'
  )}`;
  const isViewingCurrentMonth =
    calendarYear === today.getFullYear() && calendarMonth === today.getMonth();

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    // Monday-first offset: Sun(0) -> 6, Mon(1) -> 0, ... Sat(6) -> 5
    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{
      key: string;
      iso: string | null;
      dayNum: number | null;
      scheduleDay: PjokScheduleDay | null;
      dayEntries: PjokScheduleEntry[];
      isToday: boolean;
    }> = [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({
        key: `blank-start-${i}`,
        iso: null,
        dayNum: null,
        scheduleDay: null,
        dayEntries: [],
        isToday: false,
      });
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
      const dt = new Date(calendarYear, calendarMonth, dayNum);
      const iso = toLocalIsoDate(calendarYear, calendarMonth, dayNum);
      const scheduleDay = JS_DAY_TO_SCHEDULE_DAY[dt.getDay()] ?? null;
      const recurringEntries = scheduleDay
        ? (schedulesByDay.get(scheduleDay) ?? [])
        : [];
      const dateEntries = schedulesByDate.get(iso) ?? [];
      const dayEntries =
        dateEntries.length > 0
          ? sortPjokScheduleEntries([...recurringEntries, ...dateEntries])
          : recurringEntries;
      cells.push({
        key: iso,
        iso,
        dayNum,
        scheduleDay,
        dayEntries,
        isToday: iso === todayIso,
      });
    }

    const trailingBlanks = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingBlanks; i += 1) {
      cells.push({
        key: `blank-end-${i}`,
        iso: null,
        dayNum: null,
        scheduleDay: null,
        dayEntries: [],
        isToday: false,
      });
    }

    return cells;
  }, [calendarYear, calendarMonth, schedulesByDay, schedulesByDate, todayIso]);

  const selectedPopupCell = useMemo(() => {
    if (!selectedPopupDateIso) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(selectedPopupDateIso);
    if (!match) return null;
    const dt = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );
    const scheduleDay = JS_DAY_TO_SCHEDULE_DAY[dt.getDay()] ?? null;
    const recurringEntries = scheduleDay
      ? (schedulesByDay.get(scheduleDay) ?? [])
      : [];
    const dateEntries = schedulesByDate.get(selectedPopupDateIso) ?? [];
    const dayEntries =
      dateEntries.length > 0
        ? sortPjokScheduleEntries([...recurringEntries, ...dateEntries])
        : recurringEntries;
    return {
      iso: selectedPopupDateIso,
      dateLabel: formatIndonesianDateLabel(selectedPopupDateIso),
      scheduleDay,
      dayEntries,
    };
  }, [selectedPopupDateIso, schedulesByDay, schedulesByDate]);

  function handlePrevMonth() {
    setSelectedPopupDateIso(null);
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    setSelectedPopupDateIso(null);
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  }

  function handleGoToday() {
    setSelectedPopupDateIso(null);
    setCalendarYear(today.getFullYear());
    setCalendarMonth(today.getMonth());
  }

  if (entries.length === 0) {
    return null;
  }

  return (
    <section
      id="jadwal-pjok"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6"
    >
      {/* Header Banner */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>Informasi Jadwal Pelajaran Resmi · {settings.schoolName}</span>
          </div>
          <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Jadwal Jam Pelajaran PJOK Per Kelas
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
            Cek hari, jam pelajaran, materi fokus, serta lokasi praktik lapangan
            PJOK untuk setiap rombongan belajar agar persiapan seragam dan
            perlengkapan olahraga selalu tepat waktu.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center sm:px-4">
            <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {classList.length}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Kelas
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center sm:px-4">
            <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {entries.length}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Sesi/Minggu
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center sm:px-4">
            <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
              {availableDays.length}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Hari Aktif
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Monthly Calendar with Marked Schedule Dates */}
      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/40">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-700" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Kalender Jadwal · {formatIndonesianMonthLabel(calendarMonthKey)}
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={handleGoToday}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                Hari Ini
              </button>
            )}
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              title="Bulan sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              title="Bulan berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-2 sm:p-3.5">
          {/* Legend */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-slate-500 sm:text-[11px]">
            <span>
              Klik tanggal bertanda untuk melihat detail jadwal pelajaran PJOK
              pada hari tersebut.
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Ada Jadwal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border-2 border-emerald-500 bg-white" />
                Hari Ini
              </span>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:gap-1.5 sm:text-[11px]">
            {WEEKDAY_HEADERS.map((label, idx) => (
              <div
                key={label}
                className={idx === 6 ? 'text-rose-500' : 'text-slate-600'}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Date Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell) => {
              if (!cell.iso || cell.dayNum === null) {
                return (
                  <div
                    key={cell.key}
                    aria-hidden="true"
                    className="h-11 rounded-lg bg-slate-100/40 sm:h-16 md:h-[74px]"
                  />
                );
              }

              const hasSchedule = cell.dayEntries.length > 0;
              const badge = cell.scheduleDay
                ? getDayBadgeStyles(cell.scheduleDay)
                : null;
              const isSelected = selectedPopupDateIso === cell.iso;

              return (
                <button
                  key={cell.key}
                  type="button"
                  disabled={!hasSchedule}
                  onClick={() => {
                    if (hasSchedule && cell.iso) {
                      setSelectedPopupDateIso(cell.iso);
                    }
                  }}
                  title={
                    hasSchedule
                      ? `${formatIndonesianDateLabel(cell.iso)} · ${cell.dayEntries.length} jadwal PJOK (klik untuk detail)`
                      : `${formatIndonesianDateLabel(cell.iso)} · Tidak ada jadwal PJOK`
                  }
                  className={`flex h-11 flex-col items-center justify-between rounded-lg border p-1 text-left transition-all sm:h-16 sm:items-stretch sm:p-1.5 md:h-[74px] ${
                    hasSchedule
                      ? isSelected
                        ? 'cursor-pointer border-emerald-600 bg-emerald-100/80 ring-2 ring-emerald-500/40'
                        : cell.isToday
                          ? 'cursor-pointer border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-500/35 hover:bg-emerald-100/70'
                          : 'cursor-pointer border-emerald-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/70'
                      : cell.isToday
                        ? 'cursor-default border-emerald-400 bg-white ring-1 ring-emerald-400/50'
                        : 'cursor-default border-slate-200/70 bg-white/70 opacity-65'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5">
                    <span
                      className={`font-mono text-[11px] font-bold leading-none tabular-nums sm:text-xs ${
                        cell.isToday
                          ? 'text-emerald-700'
                          : hasSchedule
                            ? 'text-slate-900'
                            : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {hasSchedule && badge && (
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${badge.dot}`}
                      />
                    )}
                  </div>

                  {hasSchedule && (
                    <div className="mt-auto w-full">
                      {/* Mobile compact indicator */}
                      <div className="flex justify-center sm:hidden">
                        <span className="rounded bg-emerald-600 px-1 py-px font-mono text-[9px] font-bold leading-tight text-white tabular-nums">
                          {cell.dayEntries.length}
                        </span>
                      </div>

                      {/* Desktop / Tablet preview */}
                      <div className="hidden space-y-0.5 sm:block">
                        <div className="flex flex-wrap gap-0.5">
                          {cell.dayEntries.slice(0, 2).map((entry) => (
                            <span
                              key={`${cell.iso}-${entry.id}`}
                              className="truncate rounded bg-slate-900 px-1 py-px font-mono text-[9px] font-bold leading-tight text-white"
                            >
                              {entry.className}
                            </span>
                          ))}
                          {cell.dayEntries.length > 2 && (
                            <span className="rounded bg-emerald-100 px-1 py-px font-mono text-[9px] font-bold leading-tight text-emerald-800">
                              +{cell.dayEntries.length - 2}
                            </span>
                          )}
                        </div>
                        <p className="hidden truncate text-[9px] font-semibold text-emerald-700 md:block">
                          {cell.dayEntries.length} jadwal
                        </p>
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Popup Modal: Daily Schedule Detail */}
      {selectedPopupCell && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Jadwal PJOK ${selectedPopupCell.dateLabel}`}
          onClick={() => setSelectedPopupDateIso(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedPopupCell.scheduleDay &&
                    (() => {
                      const badge = getDayBadgeStyles(
                        selectedPopupCell.scheduleDay
                      );
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                          />
                          {selectedPopupCell.scheduleDay}
                        </span>
                      );
                    })()}
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 tabular-nums">
                    {selectedPopupCell.dayEntries.length} jadwal pelajaran
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 sm:text-lg">
                  {selectedPopupCell.dateLabel}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPopupDateIso(null)}
                aria-label="Tutup popup jadwal"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="max-h-[65vh] space-y-2.5 overflow-y-auto p-4 sm:p-5">
              {selectedPopupCell.dayEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                  Tidak ada jadwal pelajaran PJOK pada tanggal ini.
                </div>
              ) : (
                selectedPopupCell.dayEntries.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex h-7 min-w-[3.25rem] items-center justify-center rounded-lg bg-slate-900 px-2.5 font-display text-xs font-bold text-white">
                        Kelas {item.className}
                      </span>
                      <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          {item.startTime} – {item.endTime} WIB
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-700">
                        {item.periodLabel}
                      </span>
                      {item.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-sky-600" />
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

                    {item.materialTopic && (
                      <div className="flex items-start gap-1.5 text-xs text-slate-900">
                        <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="font-semibold leading-snug">
                          {item.materialTopic}
                        </span>
                      </div>
                    )}

                    {item.notes && (
                      <p className="rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-amber-100/95 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-amber-950">
                        <span className="mr-1 font-bold uppercase tracking-wide text-amber-800">
                          Catatan:
                        </span>
                        {item.notes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setSelectedPopupDateIso(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
