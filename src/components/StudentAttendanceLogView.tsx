import {
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  FileText,
  QrCode,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  BehaviorGrade,
  SchoolSettings,
  StudentRecord,
} from '../types.ts';
import {
  BEHAVIOR_GRADES,
  BEHAVIOR_GRADE_META,
  computeBehaviorAverage,
  getAutoBehaviorDescription,
  resolveBehaviorGrade,
} from '../utils/behaviorAssessment.ts';
import { formatIndonesianDateLabel } from '../utils/pjokSchedule.ts';
import { StudentFaceEnrollCard } from './StudentFaceEnrollCard.tsx';
import { StudentIdCardModal } from './StudentIdCardModal.tsx';

interface StudentAttendanceLogViewProps {
  student: StudentRecord;
  settings: SchoolSettings;
  studentName: string;
  studentNis: string;
  className: string;
  rfidUid?: string;
  parentWhatsapp?: string;
  qrDataUrl?: string;
  attendance: AttendanceRecord[];
}

function getStatusBadgeInfo(status: AttendanceStatus): {
  label: string;
  cls: string;
} {
  if (status === 'Hadir') {
    return {
      label: 'Hadir',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (status === 'Terlambat') {
    return {
      label: 'Terlambat',
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  if (status === 'Izin') {
    return {
      label: 'Ijin/Dispen',
      cls: 'border-sky-200 bg-sky-50 text-sky-800',
    };
  }
  if (status === 'Sakit') {
    return {
      label: 'Sakit',
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'Alpa',
    cls: 'border-red-200 bg-red-50 text-red-700',
  };
}

export function StudentAttendanceLogView({
  student,
  settings,
  studentName,
  studentNis,
  className,
  rfidUid,
  parentWhatsapp,
  qrDataUrl,
  attendance,
}: StudentAttendanceLogViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>(
    'ALL'
  );
  const [behaviorFilter, setBehaviorFilter] = useState<'ALL' | BehaviorGrade>(
    'ALL'
  );
  const [showIdCardModal, setShowIdCardModal] = useState<boolean>(false);

  const sortedAttendance = useMemo(
    () =>
      [...attendance].sort((a, b) =>
        `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
      ),
    [attendance]
  );

  const statusCounts = useMemo(() => {
    const counts = {
      Hadir: 0,
      Terlambat: 0,
      Izin: 0,
      Sakit: 0,
      Alpa: 0,
    };
    sortedAttendance.forEach((item) => {
      if (item.status in counts) {
        counts[item.status] += 1;
      }
    });
    return counts;
  }, [sortedAttendance]);

  const behaviorSummary = useMemo(
    () => computeBehaviorAverage(sortedAttendance),
    [sortedAttendance]
  );

  const filteredLogs = useMemo(() => {
    return sortedAttendance.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      const grade = resolveBehaviorGrade(item.behaviorGrade);
      if (behaviorFilter !== 'ALL' && grade !== behaviorFilter) return false;
      return true;
    });
  }, [sortedAttendance, statusFilter, behaviorFilter]);

  const avgMeta = BEHAVIOR_GRADE_META[behaviorSummary.averageGrade];

  return (
    <div className="mt-4 space-y-4">
      {/* Digital QR & RFID Attendance Pass */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-emerald-600 shrink-0" />
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                Kartu Presensi QR &amp; RFID
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tunjukkan QR Code ini saat scan absensi kelas atau tempelkan kartu RFID Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowIdCardModal(true)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Unduh ID Card (JPEG / PNG)</span>
          </button>
        </div>

        <div className="mt-4 flex flex-row items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:gap-4 sm:p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code Presensi ${studentName}`}
              className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white p-1 sm:h-24 sm:w-24"
            />
          ) : (
            <div className="h-20 w-20 shrink-0 rounded-lg bg-slate-200 sm:h-24 sm:w-24" />
          )}
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            <p className="truncate text-[13px] font-semibold text-slate-900 sm:text-sm">
              {studentName}
            </p>
            <p className="font-mono text-[11px] text-slate-600 tabular-nums sm:text-xs">
              NISN: {studentNis} · Kelas {className}
            </p>
            <p className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-slate-600 sm:text-xs">
              <CreditCard className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="truncate">RFID: {rfidUid || '-'}</span>
            </p>
            <p className="truncate text-[11px] text-slate-500">
              WA Orang Tua/Wali: {parentWhatsapp || '-'}
            </p>
          </div>
        </div>
      </section>

      {/* Face Scan Enrollment Card */}
      <StudentFaceEnrollCard student={student} />

      {/* Summary Header: Accumulated Average Behavior Grade + Attendance Totals */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Log Kehadiran &amp; Nilai Prilaku · Kelas {className}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 sm:text-xl">
              Riwayat Absensi &amp; Rata-Rata Nilai Prilaku
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Catatan kehadiran dan penilaian perilaku setiap pertemuan untuk{' '}
              <strong className="text-slate-700">{studentName}</strong>.
              Pertemuan tanpa catatan nilai perilaku otomatis bernilai default{' '}
              <strong className="text-sky-700">B (Baik)</strong>.
            </p>
          </div>

          <div
            className={`flex items-center gap-3.5 rounded-xl border px-4 py-3 ${avgMeta.badgeCls}`}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/90 font-display text-2xl font-black shadow-xs">
              {behaviorSummary.averageGrade}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                Rata-Rata Nilai Prilaku
              </p>
              <p className="font-display text-base font-bold leading-tight">
                {behaviorSummary.predicate}
              </p>
              <p className="font-mono text-[11px] font-semibold tabular-nums opacity-90">
                Skor {Math.round(behaviorSummary.averagePoints)} / 4 ·{' '}
                {behaviorSummary.totalMeetings} Pertemuan
              </p>
            </div>
          </div>
        </div>

        {/* Attendance Counts + Behavior Grade Distribution */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Total Pertemuan
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {sortedAttendance.length}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
              Hadir
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-emerald-800 tabular-nums">
              {statusCounts.Hadir + statusCounts.Terlambat}
            </p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">
              Ijin / Dispen
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-sky-800 tabular-nums">
              {statusCounts.Izin}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
              Sakit
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-amber-800 tabular-nums">
              {statusCounts.Sakit}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-red-200 bg-red-50/60 p-3 sm:col-span-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700">
              Alpa
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-red-800 tabular-nums">
              {statusCounts.Alpa}
            </p>
          </div>
        </div>

        {/* Distribution Bar for A / B / C / D */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Award className="h-4 w-4 text-emerald-600" />
              <span>Rekap Akumulasi Nilai Prilaku (A–D)</span>
            </div>
            {behaviorSummary.defaultedCount > 0 && (
              <span className="text-[11px] font-medium text-sky-700">
                {behaviorSummary.defaultedCount} pertemuan menggunakan default B
              </span>
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BEHAVIOR_GRADES.map((g) => {
              const meta = BEHAVIOR_GRADE_META[g];
              const count = behaviorSummary.distribution[g];
              const pct =
                behaviorSummary.totalMeetings > 0
                  ? Math.round((count / behaviorSummary.totalMeetings) * 100)
                  : 0;
              return (
                <div
                  key={g}
                  className="rounded-lg border border-slate-200 bg-white p-2.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}
                    >
                      {g} · {meta.predicate}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {count}x
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${meta.barCls}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-slate-500 tabular-nums">
                    {pct}% dari pertemuan
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filter & Per-Meeting Log List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Catatan Absensi &amp; Nilai Prilaku Per Pertemuan
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | AttendanceStatus)
              }
              aria-label="Filter status kehadiran"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="Hadir">Hadir</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Izin">Ijin/Dispen</option>
              <option value="Sakit">Sakit</option>
              <option value="Alpa">Alpa</option>
            </select>
            <select
              value={behaviorFilter}
              onChange={(e) =>
                setBehaviorFilter(e.target.value as 'ALL' | BehaviorGrade)
              }
              aria-label="Filter nilai prilaku"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Semua Prilaku (A–D)</option>
              <option value="A">A · Sangat Baik</option>
              <option value="B">B · Baik</option>
              <option value="C">C · Cukup</option>
              <option value="D">D · Kurang Baik</option>
            </select>
          </div>
        </div>

        {sortedAttendance.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              Belum Ada Catatan Kehadiran
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Riwayat absensi dan nilai perilaku setiap pertemuan akan muncul di
              sini setelah guru melakukan pencatatan.
            </p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
            Tidak ada catatan pertemuan yang cocok dengan filter saat ini.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {filteredLogs.map((item, idx) => {
                const statusInfo = getStatusBadgeInfo(item.status);
                const bhv = resolveBehaviorGrade(item.behaviorGrade);
                const bhvMeta = BEHAVIOR_GRADE_META[bhv];
                const isDefault = !item.behaviorGrade;
                const autoDesc = getAutoBehaviorDescription(
                  bhv,
                  item.materialTopic
                );
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {idx + 1}. {formatIndonesianDateLabel(item.date)}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-slate-500 tabular-nums">
                          <Clock className="h-3 w-3" />
                          <span>
                            {item.date} · {item.time}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusInfo.cls}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold ${bhvMeta.badgeCls}`}
                        >
                          Prilaku: {bhv} ({bhvMeta.predicate})
                        </span>
                        {isDefault && (
                          <span className="text-[10px] font-medium text-sky-700">
                            Default B
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-slate-700">
                        {autoDesc}
                      </p>
                      {item.behaviorNote && (
                        <div className="flex items-start gap-1.5 rounded-md border border-amber-300 border-l-4 border-l-amber-500 bg-amber-100/90 px-2 py-1.5 text-[11px] font-semibold text-amber-950">
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                          <span>
                            <strong className="font-bold">Catatan Guru:</strong>{' '}
                            {item.behaviorNote}
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 pl-4 pr-2 w-10">No</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      Tanggal &amp; Jam
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3">Nilai Prilaku</th>
                    <th className="py-2.5 px-3">
                      Catatan Otomatis &amp; Tambahan Guru
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredLogs.map((item, idx) => {
                    const statusInfo = getStatusBadgeInfo(item.status);
                    const bhv = resolveBehaviorGrade(item.behaviorGrade);
                    const bhvMeta = BEHAVIOR_GRADE_META[bhv];
                    const isDefault = !item.behaviorGrade;
                    const autoDesc = getAutoBehaviorDescription(
                      bhv,
                      item.materialTopic
                    );
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-4 pr-2 font-mono text-[11px] text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {formatIndonesianDateLabel(item.date)}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                            {item.date} · {item.time}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusInfo.cls}`}
                          >
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-0.5">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold ${bhvMeta.badgeCls}`}
                            >
                              {bhv} · {bhvMeta.predicate}
                            </span>
                            {isDefault && (
                              <span className="text-[10px] font-medium text-sky-700">
                                Default otomatis
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-xs text-slate-700">{autoDesc}</p>
                          {item.behaviorNote && (
                            <p className="mt-1 inline-flex items-start gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-950">
                              <FileText className="mt-0.5 h-3 w-3 shrink-0 text-amber-700" />
                              <span>Catatan Guru: {item.behaviorNote}</span>
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {showIdCardModal && (
        <StudentIdCardModal
          student={student}
          studentsList={[student]}
          allStudents={[student]}
          settings={settings}
          singleStudentMode
          onClose={() => setShowIdCardModal(false)}
        />
      )}
    </div>
  );
}
