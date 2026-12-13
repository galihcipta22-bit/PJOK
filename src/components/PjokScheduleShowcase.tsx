import {
  BookOpen,
  CalendarDays,
  Clock,
  GraduationCap,
  MapPin,
  Search,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  PjokScheduleDay,
  PjokScheduleEntry,
  SchoolSettings,
} from '../types.ts';
import { extractGradeLevel } from '../utils/athleteAnalytics.ts';
import {
  PJOK_SCHEDULE_DAYS,
  compareClassNames,
  getDayBadgeStyles,
  groupPjokSchedulesByClass,
} from '../utils/pjokSchedule.ts';

interface PjokScheduleShowcaseProps {
  entries: PjokScheduleEntry[];
  settings: SchoolSettings;
  highlightedClass?: string;
}

type GradeFilter = 'ALL' | '7' | '8' | '9';

export function PjokScheduleShowcase({
  entries,
  settings,
  highlightedClass = 'Semua Kelas',
}: PjokScheduleShowcaseProps) {
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('ALL');
  const [dayFilter, setDayFilter] = useState<'ALL' | PjokScheduleDay>('ALL');
  const [classSearch, setClassSearch] = useState('');

  const availableDays = useMemo(() => {
    const daySet = new Set(entries.map((e) => e.day));
    return PJOK_SCHEDULE_DAYS.filter((d) => daySet.has(d));
  }, [entries]);

  const classList = useMemo(() => {
    return Array.from(new Set(entries.map((e) => e.className))).sort(
      compareClassNames
    );
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return entries.filter((item) => {
      if (gradeFilter !== 'ALL') {
        const lvl = extractGradeLevel(item.className);
        if (lvl !== gradeFilter) return false;
      }
      if (dayFilter !== 'ALL' && item.day !== dayFilter) {
        return false;
      }
      if (q) {
        const hay = [
          item.className,
          item.day,
          item.materialTopic || '',
          item.venue || '',
          item.teacherName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, gradeFilter, dayFilter, classSearch]);

  const groupedByClass = useMemo(
    () => groupPjokSchedulesByClass(filteredEntries),
    [filteredEntries]
  );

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

      {/* Filter Bar (Mobile-optimized without horizontal page overflow) */}
      <div className="mt-4 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Grade Filter Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: '7', label: 'Kelas VII' },
                { id: '8', label: 'Kelas VIII' },
                { id: '9', label: 'Kelas IX' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGradeFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap sm:px-3.5 sm:text-xs ${
                  gradeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={classSearch}
              onChange={(e) => setClassSearch(e.target.value)}
              placeholder="Cari kelas (mis. VII A) / lokasi..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Day Quick Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDayFilter('ALL')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              dayFilter === 'ALL'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <CalendarDays className="h-3 w-3" />
            <span>Semua Hari</span>
          </button>
          {PJOK_SCHEDULE_DAYS.map((day) => {
            const active = dayFilter === day;
            const hasSlots = availableDays.includes(day);
            if (!hasSlots) return null;
            const badge = getDayBadgeStyles(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => setDayFilter(day)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? 'bg-white' : badge.dot
                  }`}
                />
                <span>{day}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Class Cards Grid */}
      {groupedByClass.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
          Tidak ada jadwal PJOK yang cocok dengan filter yang dipilih.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {groupedByClass.map((group) => {
            const isHighlighted =
              highlightedClass !== 'Semua Kelas' &&
              group.className === highlightedClass;
            return (
              <article
                key={group.className}
                className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                  isHighlighted
                    ? 'border-emerald-400 bg-emerald-50/25'
                    : 'border-slate-200 bg-white'
                }`}
              >
                {/* Class Card Header */}
                <div
                  className={`flex items-center justify-between border-b px-3.5 py-2.5 sm:px-4 sm:py-3 ${
                    isHighlighted
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-slate-100 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`inline-flex h-8 min-w-[3.1rem] shrink-0 items-center justify-center rounded-lg px-2 font-display text-xs font-bold ${
                        isHighlighted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white'
                      }`}
                    >
                      {group.className}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 truncate sm:text-sm">
                        Kelas {group.className}
                      </h3>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {group.items.length} sesi PJOK/minggu
                      </p>
                    </div>
                  </div>
                  <GraduationCap
                    className={`h-4 w-4 shrink-0 ${
                      isHighlighted ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                </div>

                {/* Sessions inside Class Card */}
                <div className="divide-y divide-slate-100 p-3.5 sm:p-4 space-y-3">
                  {group.items.map((item, idx) => {
                    const badge = getDayBadgeStyles(item.day);
                    return (
                      <div
                        key={item.id}
                        className={idx > 0 ? 'pt-3 space-y-2' : 'space-y-2'}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                            />
                            {item.day}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                            <Clock className="h-3 w-3 text-emerald-600" />
                            {item.startTime}–{item.endTime}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">
                            {item.periodLabel}
                          </span>
                          <span>WIB</span>
                        </div>

                        {item.materialTopic && (
                          <div className="flex items-start gap-1.5 text-xs text-slate-800">
                            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span className="font-semibold leading-snug">
                              {item.materialTopic}
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-600">
                          {item.venue && (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                              <span className="truncate">{item.venue}</span>
                            </div>
                          )}
                          {item.teacherName && (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate">
                                {item.teacherName}
                              </span>
                            </div>
                          )}
                        </div>

                        {item.notes && (
                          <p className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
