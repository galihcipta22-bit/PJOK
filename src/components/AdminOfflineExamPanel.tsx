import {
  CheckCircle2,
  FileText,
  KeyRound,
  Printer,
  ScanLine,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AdminDashboardPayload,
  AdminStudentSummary,
  ExamQuestion,
  ExamSettings,
  GradeRecord,
  MaterialCode,
  MaterialDefinition,
  NotificationRecord,
  SchoolSettings,
} from '../types.ts';
import {
  EXAM_PACKET_CODES,
  buildAllOfflineExamPackets,
  exportOfflineAnswerKeyMatrixPdf,
  exportOfflineAnswerSheetBlankPdf,
  exportOfflineAnswerSheetPerStudentPdf,
  exportOfflineExamQuestionSheetPdf,
  type ExamPacketCode,
} from '../utils/offlineExamPdf.ts';
import {
  ExamAnswerSheetScannerModal,
  type ScannedExamSavedSummary,
} from './ExamAnswerSheetScannerModal.tsx';

interface AdminOfflineExamPanelProps {
  token: string;
  payload: AdminDashboardPayload;
  settings: SchoolSettings;
  examSettings: ExamSettings;
  examQuestions: ExamQuestion[];
  students: AdminStudentSummary[];
  activeClasses: string[];
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, MaterialCode[]>;
  onApplyGradeMutations: (mutation: {
    savedGrades: GradeRecord[];
    createdNotifications?: NotificationRecord[];
  }) => Promise<{ cloudSynced: boolean; warning?: string }>;
  onRefresh: () => Promise<void>;
}

const PACKET_STYLE: Record<
  ExamPacketCode,
  { badge: string; border: string; bg: string; text: string }
> = {
  A: {
    badge: 'bg-emerald-600 text-white',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/70',
    text: 'text-emerald-800',
  },
  B: {
    badge: 'bg-sky-600 text-white',
    border: 'border-sky-200',
    bg: 'bg-sky-50/70',
    text: 'text-sky-800',
  },
  C: {
    badge: 'bg-amber-600 text-white',
    border: 'border-amber-200',
    bg: 'bg-amber-50/70',
    text: 'text-amber-800',
  },
  D: {
    badge: 'bg-violet-600 text-white',
    border: 'border-violet-200',
    bg: 'bg-violet-50/70',
    text: 'text-violet-800',
  },
};

export function AdminOfflineExamPanel({
  token,
  payload,
  settings,
  examSettings,
  examQuestions,
  students,
  activeClasses,
  availableMaterials,
  semesterMaterials,
  onApplyGradeMutations,
  onRefresh,
}: AdminOfflineExamPanelProps) {
  const [questionCount, setQuestionCount] = useState<number>(() =>
    Math.min(
      Math.max(1, examQuestions.length),
      Math.max(1, examSettings.questionCount || 20)
    )
  );
  const [previewPacket, setPreviewPacket] = useState<ExamPacketCode>('A');
  const [selectedClass, setSelectedClass] = useState<string>(''); // '' = Kosongkan (siswa bulatkan kelas)
  const [dateStr, setDateStr] = useState<string>(
    examSettings.scheduledDate || ''
  );
  const [perStudentLeavePacketBlank, setPerStudentLeavePacketBlank] =
    useState<boolean>(true);
  const [distributePackets, setDistributePackets] = useState<boolean>(true);
  const [singleLjkPacket, setSingleLjkPacket] = useState<ExamPacketCode>('A');

  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [recentScans, setRecentScans] = useState<ScannedExamSavedSummary[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const safeCount = Math.max(
    1,
    Math.min(Math.max(1, examQuestions.length), questionCount)
  );

  const allPackets = useMemo(
    () =>
      buildAllOfflineExamPackets({
        questions: examQuestions,
        questionCount: safeCount,
        examVersion: examSettings.examVersion ?? 1,
      }),
    [examQuestions, safeCount, examSettings.examVersion]
  );

  const classStudents = useMemo(
    () =>
      !selectedClass || selectedClass === 'Semua Kelas'
        ? students
        : students.filter((s) => s.className === selectedClass),
    [students, selectedClass]
  );

  async function runExport(key: string, fn: () => Promise<void>, okText: string) {
    setBusyExport(key);
    setNotice(null);
    try {
      await fn();
      setNotice(okText);
    } finally {
      setBusyExport(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner & Primary Scan CTA */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <Shuffle className="h-3 w-3" />
              Paket A – D Acak
            </span>
            <h2 className="font-display text-base font-bold">
              Ujian Offline: Cetak Soal, LJK 1 Halaman &amp; Scan Otomatis
            </h2>
          </div>
          <p className="max-w-2xl text-xs text-slate-300">
            Cetak naskah soal teracak dalam <strong>Paket A, B, C, dan D</strong>{' '}
            (urutan soal &amp; pilihan A–D berbeda tiap paket), cetak{' '}
            <strong>Lembar Jawaban (LJK) pembulatan 1 halaman pas</strong>, lalu scan
            hasilnya dengan kamera HP/webcam atau PDF untuk koreksi &amp; input nilai
            otomatis.
          </p>
        </div>

        <button
          type="button"
          disabled={examQuestions.length === 0}
          onClick={() => setScannerOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-bold text-slate-950 shadow-lg transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          <ScanLine className="h-4 w-4" />
          <span>Scan Lembar Jawaban (LJK)</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Configuration Row */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-700">
            Jumlah Soal per Paket
          </label>
          <input
            type="number"
            min={1}
            max={Math.max(1, examQuestions.length)}
            value={safeCount}
            onChange={(e) =>
              setQuestionCount(
                Math.max(
                  1,
                  Math.min(
                    Math.max(1, examQuestions.length),
                    Math.round(Number(e.target.value) || 20)
                  )
                )
              )
            }
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-slate-900"
          />
          <p className="mt-1 text-[10px] text-slate-500">
            Dari {examQuestions.length} soal tersedia di bank soal.
          </p>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700">
            Kelas Acuan Cetak
          </label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="">Kosongkan (Siswa Bulatkan Kelas)</option>
            {activeClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
            <option value="Semua Kelas">Semua Kelas ({students.length} siswa)</option>
          </select>
          <p className="mt-1 text-[10px] text-slate-500">
            {!selectedClass
              ? 'LJK menampilkan bulatan VII/VIII/IX & huruf kelas.'
              : `${classStudents.length} siswa terdaftar di pilihan ini.`}
          </p>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700">
            Tanggal Ujian (Bisa Dikosongkan)
          </label>
          <div className="mt-1 flex gap-1.5">
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
            />
            {dateStr && (
              <button
                type="button"
                onClick={() => setDateStr('')}
                className="rounded-lg border border-slate-300 px-2 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                Kosongkan
              </button>
            )}
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            Kosongkan agar tanggal bisa diisi manual.
          </p>
        </div>

        <div className="flex flex-col justify-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={perStudentLeavePacketBlank}
              onChange={(e) => setPerStudentLeavePacketBlank(e.target.checked)}
              className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
            />
            <span>LJK per siswa: Paket dikosongkan</span>
          </label>
          {!perStudentLeavePacketBlank && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={distributePackets}
                onChange={(e) => setDistributePackets(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Sebar Paket A–D bergantian</span>
            </label>
          )}
        </div>
      </div>

      {/* 3 Print Action Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Card 1: Lembar Soal PDF */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Cetak Lembar Soal PDF
                </h3>
                <p className="text-[11px] text-slate-500">
                  Hanya naskah soal (tanpa kunci) · Acak A–D
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Dicetak murni berisi soal saja tanpa kunci jawaban. Setiap paket
              memiliki urutan nomor soal dan pilihan A–D yang berbeda secara
              deterministik.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {EXAM_PACKET_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={busyExport !== null || examQuestions.length === 0}
                  onClick={() =>
                    void runExport(
                      `soal-${code}`,
                      () =>
                        exportOfflineExamQuestionSheetPdf({
                          settings,
                          examSettings,
                          packets: [allPackets[code]],
                          classLabel:
                            !selectedClass || selectedClass === 'Semua Kelas'
                              ? ''
                              : selectedClass,
                          dateStr,
                        }),
                      `Lembar Soal PDF Paket ${code} (tanpa kunci jawaban) berhasil diunduh.`
                    )
                  }
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${PACKET_STYLE[code].border} ${PACKET_STYLE[code].bg} ${PACKET_STYLE[code].text} hover:brightness-95`}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>
                    {busyExport === `soal-${code}`
                      ? 'Membuat...'
                      : `Soal Paket ${code}`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={busyExport !== null || examQuestions.length === 0}
            onClick={() =>
              void runExport(
                'soal-all',
                () =>
                  exportOfflineExamQuestionSheetPdf({
                    settings,
                    examSettings,
                    packets: EXAM_PACKET_CODES.map((c) => allPackets[c]),
                    classLabel:
                      !selectedClass || selectedClass === 'Semua Kelas'
                        ? ''
                        : selectedClass,
                    dateStr,
                  }),
                'Gabungan Lembar Soal PDF Paket A, B, C, dan D (tanpa kunci jawaban) berhasil diunduh.'
              )
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            <span>
              {busyExport === 'soal-all'
                ? 'Menyusun Paket A–D...'
                : 'Cetak Semua Paket A–D (1 File)'}
            </span>
          </button>
        </div>

        {/* Card 2: Single Universal LJK + Per-Student Personalized LJK */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-emerald-200 bg-white p-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Cetak Lembar Jawaban (LJK)
                </h3>
                <p className="text-[11px] text-slate-500">
                  1 format universal · Bulatan A–D, Paket &amp; Kelas
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Satu template <strong>LJK 1 halaman A4</strong> untuk semua paket
              (siswa membulatkan Paket A–D sendiri{!selectedClass ? ' serta Tingkat & huruf Kelas' : ''}).
              Tersedia pula cetak <strong>per siswa</strong> dengan Nama &amp; Kelas
              sudah terisi otomatis.
            </p>

            {/* Single Universal Blank LJK Button */}
            <button
              type="button"
              disabled={busyExport !== null || examQuestions.length === 0}
              onClick={() =>
                void runExport(
                  'ljk-universal',
                  () =>
                    exportOfflineAnswerSheetBlankPdf({
                      settings,
                      examSettings,
                      totalQuestions: safeCount,
                      examVersion: examSettings.examVersion ?? 1,
                      classLabel:
                        !selectedClass || selectedClass === 'Semua Kelas'
                          ? ''
                          : selectedClass,
                      activeClasses,
                      dateStr,
                    }),
                  `LJK Universal 1 halaman${selectedClass ? ` (${selectedClass})` : ' (Kelas & Paket kosong)'} berhasil diunduh.`
                )
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              <span>
                {busyExport === 'ljk-universal'
                  ? 'Membuat LJK...'
                  : 'Cetak LJK Kosong (1 Halaman)'}
              </span>
            </button>

            {!perStudentLeavePacketBlank && !distributePackets && (
              <div className="flex items-center gap-2 pt-1 text-[11px]">
                <span className="font-semibold text-slate-600">
                  Paket seragam:
                </span>
                {EXAM_PACKET_CODES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSingleLjkPacket(c)}
                    className={`rounded-md px-2 py-0.5 font-bold ${
                      singleLjkPacket === c
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={
              busyExport !== null ||
              examQuestions.length === 0 ||
              classStudents.length === 0
            }
            onClick={() =>
              void runExport(
                'ljk-kelas',
                () =>
                  exportOfflineAnswerSheetPerStudentPdf({
                    settings,
                    examSettings,
                    allPackets,
                    students: classStudents,
                    classLabel: selectedClass || 'Semua Kelas',
                    activeClasses,
                    dateStr,
                    distributePackets,
                    leavePacketBlank: perStudentLeavePacketBlank,
                    singlePacketCode: singleLjkPacket,
                  }),
                `LJK Per Siswa (Nama & Kelas terisi) untuk ${classStudents.length} siswa berhasil diunduh.`
              )
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Users className="h-4 w-4" />
            <span>
              {busyExport === 'ljk-kelas'
                ? 'Menyusun LJK Siswa...'
                : `Cetak LJK Per Siswa (${classStudents.length} Hal)`}
            </span>
          </button>
        </div>

        {/* Card 3: Kunci Jawaban Matrix PDF */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Kunci Jawaban Paket A–D
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pegangan guru · Tabel berdampingan 1 halaman
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Kode verifikasi unik setiap paket otomatis tertera pada lembar soal,
              LJK, QR Code, dan kunci jawaban agar tidak pernah tertukar saat koreksi.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
              {EXAM_PACKET_CODES.map((code) => (
                <div
                  key={code}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${PACKET_STYLE[code].border} ${PACKET_STYLE[code].bg}`}
                >
                  <span className={`font-bold ${PACKET_STYLE[code].text}`}>
                    Paket {code}
                  </span>
                  <span className="text-slate-600">
                    {allPackets[code].seedShort}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={busyExport !== null || examQuestions.length === 0}
            onClick={() =>
              void runExport(
                'kunci-all',
                () =>
                  exportOfflineAnswerKeyMatrixPdf({
                    settings,
                    examSettings,
                    allPackets,
                  }),
                'Kunci Jawaban Tabel Paket A–D (PDF) berhasil diunduh.'
              )
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            <span>
              {busyExport === 'kunci-all'
                ? 'Membuat PDF...'
                : 'Cetak Kunci Jawaban A–D (PDF)'}
            </span>
          </button>
        </div>
      </div>

      {/* Recent Scanned LJK History in Session */}
      {recentScans.length > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Riwayat Scan LJK Sesi Ini ({recentScans.length} Lembar)
            </h3>
            <span className="text-[11px] font-semibold text-emerald-700">
              Otomatis masuk ke Analitik Ujian Real-Time
            </span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-emerald-200/70 text-xs">
              <thead className="text-left text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Siswa</th>
                  <th className="px-3 py-2">Kelas</th>
                  <th className="px-3 py-2 text-center">Paket</th>
                  <th className="px-3 py-2 text-center">B / S / K</th>
                  <th className="px-3 py-2 text-center">Nilai</th>
                  <th className="px-3 py-2">Pengetahuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-100">
                {recentScans.map((rec, idx) => (
                  <tr key={`${rec.studentNis}-${idx}`}>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {rec.studentName}{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({rec.studentNis})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{rec.className}</td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${PACKET_STYLE[rec.packetCode].badge}`}
                      >
                        {rec.packetCode}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-[11px]">
                      <span className="font-bold text-emerald-700">
                        {rec.correctCount}
                      </span>
                      /{rec.wrongCount}/{rec.unansweredCount}
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-sm font-bold text-slate-900">
                      {rec.score}
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      {rec.syncedToPengetahuan ? (
                        <span className="font-semibold text-emerald-700">
                          Tersinkron
                        </span>
                      ) : (
                        <span className="text-slate-500">Hanya Analitik</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Acakan Soal & Kunci Paket A–D */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Pratinjau Acakan Soal &amp; Kunci Benar
            </h3>
            <p className="text-[11px] text-slate-500">
              Bandingkan urutan soal dan huruf kunci jawaban antar Paket A, B, C,
              dan D ({safeCount} soal).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {EXAM_PACKET_CODES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setPreviewPacket(code)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  previewPacket === code
                    ? PACKET_STYLE[code].badge
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Paket {code}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="sticky top-0 bg-slate-50 text-left text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2 text-center">No</th>
                <th className="px-3 py-2">Topik</th>
                <th className="px-3 py-2">Soal (Paket {previewPacket})</th>
                <th className="px-3 py-2 text-center">Kunci</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allPackets[previewPacket].items.map((item) => (
                <tr key={item.number} className="hover:bg-slate-50">
                  <td className="px-3 py-2 text-center font-mono font-bold text-slate-500">
                    {item.number}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      {item.topic}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    <p className="line-clamp-1 font-medium">{item.question}</p>
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">
                      {item.correctLetter}. {item.options[item.correctDisplayIndex]}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold ${PACKET_STYLE[previewPacket].badge}`}
                    >
                      {item.correctLetter}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scanner Modal */}
      <ExamAnswerSheetScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        token={token}
        payload={payload}
        examSettings={examSettings}
        allPackets={allPackets}
        defaultPacket={previewPacket}
        students={students}
        activeClasses={activeClasses}
        availableMaterials={availableMaterials}
        semesterMaterials={semesterMaterials}
        onApplyGradeMutations={onApplyGradeMutations}
        onSaved={(summary) => {
          setRecentScans((prev) => [summary, ...prev]);
          void onRefresh();
        }}
      />
    </div>
  );
}
