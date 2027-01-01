import {
  Award,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartPulse,
  Image as ImageIcon,
  Library,
  MessageCircle,
  ScanFace,
  Search,
  Share2,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { subscribeFaceProfilesCloud } from '../lib/faceProfileStore.ts';
import type {
  AdminStudentSummary,
  AttendanceRecord,
  ExamQuestion,
  ExamSettings,
  GradeRecord,
  LessonPlanRecord,
  LmsModule,
  LmsModuleProgress,
  MaterialDefinition,
  PjokAgendaEntry,
  SchoolSettings,
  StudentFaceProfileRecord,
  TeachingResourceItem,
  TkjAssessmentRecord,
  TkjConfig,
} from '../types.ts';
import { downloadAchievementGuideJpg } from '../utils/achievements.ts';
import { resolveEffectiveKkm } from '../utils/athleteAnalytics.ts';
import { exportManualAttendanceSheetPdf } from '../utils/attendanceSheetPdf.ts';
import {
  resolveHomeroomName,
  resolveHomeroomWhatsapp,
} from '../utils/homeroomTeachers.ts';
import {
  exportLessonPlanToDocx,
  exportLessonPlanToPdf,
} from '../utils/lessonPlanExport.ts';
import { computeStudentLmsSummary } from '../utils/lmsDefaults.ts';
import { exportManualGradeSheetPdf } from '../utils/manualGradeSheetPdf.ts';
import {
  buildAllOfflineExamPackets,
  exportOfflineAnswerKeyMatrixPdf,
  exportOfflineAnswerSheetBlankPdf,
  exportOfflineExamQuestionSheetPdf,
} from '../utils/offlineExamPdf.ts';
import {
  exportLmsResultsToPdf,
  exportPjokAgendaToPdf,
  exportStudentRecapToPdf,
  exportTeachingResourcesToPdf,
  generateMonthlyPdfReport,
  type StudentRecapPdfRow,
} from '../utils/pdfExport.ts';
import {
  buildDailyAttendanceRecapSummary,
  buildDailyAttendanceWaMessage,
  buildWhatsappShareUrl,
  copyTextToClipboard,
  downloadClassGradeRecapJpg,
  downloadDailyAttendanceRecapJpg,
  downloadDailyAttendanceRecapPdf,
  downloadFaceEnrollGuideJpg,
  downloadFaceRosterJpg,
  downloadHomeroomDirectoryJpg,
  downloadStudentReportCardJpg,
  normalizeWaPhone,
} from '../utils/shareDownloadExports.ts';
import { exportStudentReportCardPdf } from '../utils/studentReportCardPdf.ts';
import { exportTkjSelfAssessmentPdf } from '../utils/tkjPdfExport.ts';

type ShareCategory =
  | 'all'
  | 'nilai'
  | 'absensi'
  | 'ujian_lms'
  | 'tkj_agenda'
  | 'modul_prestasi'
  | 'wali_kelas';

type ShareFormat = 'all' | 'PDF' | 'JPEG' | 'DOCX';

interface ShareDocumentItem {
  id: string;
  title: string;
  feature: string;
  category: Exclude<ShareCategory, 'all'>;
  format: 'PDF' | 'JPEG' | 'DOCX';
  description: string;
  icon: ComponentType<{ className?: string }>;
  requiresStudent?: boolean;
  shareText: string;
  onDownload: () => Promise<void> | void;
}

interface AdminShareDownloadTabProps {
  settings: SchoolSettings;
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  availableClasses: string[];
  availableSemesters: string[];
  semesterKkm: Record<string, number>;
  classKkm?: Record<string, number>;
  availableMaterials: MaterialDefinition[];
  semesterMaterials?: Record<string, string[]>;
  lmsModules: LmsModule[];
  studentLmsProgress: Record<string, Record<string, LmsModuleProgress>>;
  examSettings: ExamSettings;
  examQuestions: ExamQuestion[];
  tkjConfig?: TkjConfig;
  tkjRecords?: TkjAssessmentRecord[];
  pjokAgendas: PjokAgendaEntry[];
  teachingResources: TeachingResourceItem[];
  lessonPlans: LessonPlanRecord[];
  getMaterialsForSemester: (semester: string) => MaterialDefinition[];
}

export function AdminShareDownloadTab({
  settings,
  students,
  grades,
  attendance,
  availableClasses,
  availableSemesters,
  semesterKkm,
  classKkm,
  availableMaterials,
  semesterMaterials,
  lmsModules,
  studentLmsProgress,
  examSettings,
  examQuestions,
  tkjConfig,
  tkjRecords,
  pjokAgendas,
  teachingResources,
  lessonPlans,
  getMaterialsForSemester,
}: AdminShareDownloadTabProps) {
  const [selectedClass, setSelectedClass] = useState<string>(
    availableClasses[0] || 'VII A'
  );
  const [selectedSemester, setSelectedSemester] = useState<string>(
    settings.activeSemester
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedLessonPlanId, setSelectedLessonPlanId] = useState<string>(
    lessonPlans[0]?.id ?? ''
  );

  const [categoryFilter, setCategoryFilter] = useState<ShareCategory>('all');
  const [formatFilter, setFormatFilter] = useState<ShareFormat>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [faceProfiles, setFaceProfiles] = useState<
    Map<string, StudentFaceProfileRecord>
  >(() => new Map());

  useEffect(() => {
    const unsub = subscribeFaceProfilesCloud((map) => setFaceProfiles(map));
    return () => unsub();
  }, []);

  const classStudents = useMemo(() => {
    if (!selectedClass || selectedClass === 'Semua Kelas') return students;
    return students.filter((s) => s.className === selectedClass);
  }, [students, selectedClass]);

  useEffect(() => {
    if (
      selectedStudentId &&
      !classStudents.some((s) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(classStudents[0]?.id ?? '');
    } else if (!selectedStudentId && classStudents.length > 0) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [classStudents, selectedStudentId]);

  useEffect(() => {
    if (!selectedLessonPlanId && lessonPlans.length > 0) {
      setSelectedLessonPlanId(lessonPlans[0].id);
    }
  }, [lessonPlans, selectedLessonPlanId]);

  const activeStudent = useMemo(
    () => classStudents.find((s) => s.id === selectedStudentId) ?? null,
    [classStudents, selectedStudentId]
  );

  const activeLessonPlan = useMemo(
    () => lessonPlans.find((lp) => lp.id === selectedLessonPlanId) ?? lessonPlans[0] ?? null,
    [lessonPlans, selectedLessonPlanId]
  );

  const activeMaterials = useMemo(
    () => getMaterialsForSemester(selectedSemester),
    [getMaterialsForSemester, selectedSemester]
  );

  const activeKkm = useMemo(
    () =>
      resolveEffectiveKkm({
        semester: selectedSemester,
        className: selectedClass === 'Semua Kelas' ? undefined : selectedClass,
        semesterKkm,
        classKkm,
        fallbackKkm: 75,
      }),
    [selectedSemester, selectedClass, semesterKkm, classKkm]
  );

  const homeroomName = useMemo(
    () =>
      selectedClass === 'Semua Kelas'
        ? ''
        : resolveHomeroomName(
            selectedClass,
            classStudents[0]?.primarySportInterest
          ),
    [selectedClass, classStudents]
  );

  const homeroomWa = useMemo(
    () =>
      selectedClass === 'Semua Kelas'
        ? ''
        : resolveHomeroomWhatsapp(
            selectedClass,
            classStudents[0]?.nonAcademicActivity
          ),
    [selectedClass, classStudents]
  );

  const parentWa = normalizeWaPhone(activeStudent?.parentWhatsapp);
  const portalUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const dailyAttendanceSummary = useMemo(
    () =>
      buildDailyAttendanceRecapSummary({
        students,
        attendance,
        className: selectedClass,
        date: selectedDate,
      }),
    [students, attendance, selectedClass, selectedDate]
  );

  const dailyAttendanceWaText = useMemo(
    () =>
      buildDailyAttendanceWaMessage({
        settings,
        summary: dailyAttendanceSummary,
        portalUrl,
      }),
    [settings, dailyAttendanceSummary, portalUrl]
  );

  const [customShareMessage, setCustomShareMessage] = useState<string>('');

  useEffect(() => {
    const classLabel =
      selectedClass === 'Semua Kelas' ? 'Seluruh Kelas' : `Kelas ${selectedClass}`;
    const studentLine = activeStudent
      ? `\nSiswa: ${activeStudent.name} (NISN ${activeStudent.nis})`
      : '';
    const wkLine = homeroomName ? `\nWali Kelas: ${homeroomName}` : '';
    setCustomShareMessage(
      `Assalamu'alaikum Wr. Wb.\n\nBerikut dokumen / laporan PJOK ${settings.schoolName} (${selectedSemester}) untuk ${classLabel}.${studentLine}${wkLine}\n\nAkses Portal PJOK: ${portalUrl}\nTerima kasih.\n— ${settings.teacherName} (Guru PJOK)`
    );
  }, [
    selectedClass,
    selectedSemester,
    activeStudent,
    homeroomName,
    settings.schoolName,
    settings.teacherName,
    portalUrl,
  ]);

  const recapRows: StudentRecapPdfRow[] = useMemo(() => {
    return classStudents.map((stu) => {
      const stuGrades = grades.filter(
        (g) => g.studentId === stu.id && g.semester === selectedSemester
      );
      const perMaterialPraktik: Record<string, number | null> = {};
      const prakVals: number[] = [];
      const penVals: number[] = [];
      activeMaterials.forEach((mat) => {
        const g = stuGrades.find(
          (item) => item.materialCode.toUpperCase() === mat.code.toUpperCase()
        );
        const pr = typeof g?.praktikScore === 'number' ? g.praktikScore : null;
        perMaterialPraktik[mat.code] = pr;
        if (pr !== null) prakVals.push(pr);
        if (typeof g?.pengetahuanScore === 'number') {
          penVals.push(g.pengetahuanScore);
        }
      });
      const avgKeterampilan =
        prakVals.length > 0
          ? Math.round(
              (prakVals.reduce((a, b) => a + b, 0) / prakVals.length) * 10
            ) / 10
          : null;
      const pengetahuanScore =
        penVals.length > 0
          ? Math.round(
              (penVals.reduce((a, b) => a + b, 0) / penVals.length) * 10
            ) / 10
          : null;
      const avgCombined =
        avgKeterampilan !== null && pengetahuanScore !== null
          ? Math.round(((avgKeterampilan + pengetahuanScore) / 2) * 10) / 10
          : avgKeterampilan ?? pengetahuanScore;
      const status =
        avgCombined === null
          ? 'BELUM_DINILAI'
          : avgCombined >= activeKkm
            ? 'TUNTAS'
            : 'BELUM_TUNTAS';
      return {
        nis: stu.nis,
        name: stu.name,
        className: stu.className,
        pengetahuanScore,
        avgKeterampilan,
        filledPraktikCount: prakVals.length,
        avgCombined,
        focusScore: avgCombined,
        activeKkm,
        status,
        statusLabel:
          status === 'TUNTAS'
            ? 'Tuntas'
            : status === 'BELUM_TUNTAS'
              ? 'Remedial'
              : 'Belum Dinilai',
        perMaterialPraktik,
      };
    });
  }, [classStudents, grades, selectedSemester, activeMaterials, activeKkm]);

  const lmsRecapRows = useMemo(() => {
    return classStudents.map((stu) => ({
      student: stu,
      summary: computeStudentLmsSummary(
        lmsModules,
        studentLmsProgress[stu.id] ?? {}
      ),
    }));
  }, [classStudents, lmsModules, studentLmsProgress]);

  const documents: ShareDocumentItem[] = useMemo(() => {
    const classLabel =
      selectedClass === 'Semua Kelas' ? 'Semua Kelas' : `Kelas ${selectedClass}`;
    const baseMsg = (docTitle: string, extra?: string) =>
      `Assalamu'alaikum Wr. Wb.\n\n*${docTitle}*\n${settings.schoolName} • ${classLabel} • ${selectedSemester}${
        extra ? `\n${extra}` : ''
      }\n\nFile PDF/JPEG telah disiapkan oleh Guru PJOK (${settings.teacherName}).${
        portalUrl ? `\nPortal PJOK: ${portalUrl}` : ''
      }`;

    return [
      {
        id: 'rapor-siswa-pdf',
        title: 'Rapor Nilai & Bakat Siswa',
        feature: 'Rapor Siswa',
        category: 'nilai',
        format: 'PDF',
        icon: FileText,
        requiresStudent: true,
        description:
          'Rapor lengkap PJOK (pengetahuan, keterampilan, kehadiran, perilaku, TKJ & tanda tangan digital QR).',
        shareText: baseMsg(
          `Rapor Nilai PJOK — ${activeStudent?.name || 'Siswa'}`,
          activeStudent
            ? `NISN: ${activeStudent.nis} • Orang Tua/Wali: ${activeStudent.parentName || '-'}`
            : ''
        ),
        onDownload: async () => {
          if (!activeStudent) {
            throw new Error('Pilih siswa terlebih dahulu.');
          }
          await exportStudentReportCardPdf({
            student: activeStudent,
            settings,
            semester: selectedSemester,
            grades,
            attendance,
            availableMaterials,
            semesterMaterials: semesterMaterials as Record<string, any> | undefined,
            semesterKkm,
            classKkm,
            tkjRecords,
            tkjConfig,
          });
        },
      },
      {
        id: 'rapor-siswa-jpg',
        title: 'Kartu Rapor Ringkas Siswa',
        feature: 'Rapor Siswa',
        category: 'nilai',
        format: 'JPEG',
        icon: ImageIcon,
        requiresStudent: true,
        description:
          'Ringkasan nilai per materi inti & kehadiran berbentuk gambar JPEG praktis dikirim lewat WhatsApp.',
        shareText: baseMsg(
          `Kartu Rapor Ringkas PJOK — ${activeStudent?.name || 'Siswa'}`,
          activeStudent ? `NISN: ${activeStudent.nis}` : ''
        ),
        onDownload: () => {
          if (!activeStudent) {
            throw new Error('Pilih siswa terlebih dahulu.');
          }
          downloadStudentReportCardJpg({
            settings,
            student: activeStudent,
            grades,
            attendance,
            semester: selectedSemester,
            kkm: activeKkm,
            materials: activeMaterials,
          });
        },
      },
      {
        id: 'rekap-nilai-pdf',
        title: 'Rekap Nilai PJOK Kelas',
        feature: 'Penilaian',
        category: 'nilai',
        format: 'PDF',
        icon: FileSpreadsheet,
        description:
          'Tabel rekapitulasi nilai praktik, pengetahuan, rata-rata, dan ketuntasan KKM per kelas.',
        shareText: baseMsg(
          `Rekap Nilai PJOK ${classLabel}`,
          homeroomName ? `Wali Kelas: ${homeroomName} • KKM: ${activeKkm}` : `KKM: ${activeKkm}`
        ),
        onDownload: async () => {
          await exportStudentRecapToPdf({
            settings,
            rows: recapRows,
            materials: activeMaterials,
            classFilter: selectedClass,
            semesterFilter: selectedSemester,
            materialFilter: 'ALL',
            scoreFocus: 'ALL',
            includeMaterialBreakdown: true,
            kkmLabel: `KKM ${activeKkm}`,
          });
        },
      },
      {
        id: 'rekap-nilai-jpg',
        title: 'Kartu Rekap Nilai & Kehadiran Kelas',
        feature: 'Penilaian',
        category: 'nilai',
        format: 'JPEG',
        icon: ImageIcon,
        description:
          'Ringkasan visual nilai praktik, pengetahuan, nilai akhir & % hadir kelas siap kirim ke grup WA.',
        shareText: baseMsg(
          `Rekap Nilai & Kehadiran PJOK ${classLabel}`,
          homeroomName ? `Wali Kelas: ${homeroomName}` : ''
        ),
        onDownload: () => {
          downloadClassGradeRecapJpg({
            settings,
            students,
            grades,
            attendance,
            className: selectedClass,
            semester: selectedSemester,
            kkm: activeKkm,
          });
        },
      },
      {
        id: 'nilai-manual-pdf',
        title: 'Lembar Penilaian Praktik Manual',
        feature: 'Penilaian',
        category: 'nilai',
        format: 'PDF',
        icon: ClipboardList,
        description:
          'Formulir cetak lapangan untuk mencatat skor praktik siswa secara manual.',
        shareText: baseMsg(`Lembar Penilaian Praktik Manual ${classLabel}`),
        onDownload: async () => {
          await exportManualGradeSheetPdf({
            settings,
            className: selectedClass,
            students: classStudents,
            kkm: activeKkm,
          });
        },
      },
      {
        id: 'laporan-bulanan-pdf',
        title: 'Laporan Eksekutif Bulanan',
        feature: 'Analitik & Laporan',
        category: 'nilai',
        format: 'PDF',
        icon: FileText,
        description:
          `Laporan ringkasan nilai & kehadiran bulan ${selectedMonth} untuk kepala sekolah & wali kelas.`,
        shareText: baseMsg(
          `Laporan Bulanan PJOK (${selectedMonth}) — ${classLabel}`
        ),
        onDownload: async () => {
          await generateMonthlyPdfReport({
            settings,
            students: classStudents,
            grades,
            attendance,
            monthLabel: selectedMonth,
            classFilter: selectedClass,
            semesterFilter: selectedSemester,
            kkm: activeKkm,
            semesterKkm,
            classKkm,
          });
        },
      },
      {
        id: 'rekap-absensi-harian-pdf',
        title: 'Rekap Absensi Harian Kelas',
        feature: 'Absensi Harian',
        category: 'absensi',
        format: 'PDF',
        icon: CalendarDays,
        description: `Rekap kehadiran harian tanggal ${dailyAttendanceSummary.dateLabel} (H:${dailyAttendanceSummary.hadir} • T:${dailyAttendanceSummary.terlambat} • I:${dailyAttendanceSummary.izin} • S:${dailyAttendanceSummary.sakit} • A:${dailyAttendanceSummary.alpa}) siap kirim ke WA Wali Kelas.`,
        shareText: dailyAttendanceWaText,
        onDownload: () => {
          downloadDailyAttendanceRecapPdf({
            settings,
            summary: dailyAttendanceSummary,
          });
        },
      },
      {
        id: 'rekap-absensi-harian-jpg',
        title: 'Kartu Rekap Absensi Harian',
        feature: 'Absensi Harian',
        category: 'absensi',
        format: 'JPEG',
        icon: ImageIcon,
        description: `Ringkasan visual absensi harian ${classLabel} (${dailyAttendanceSummary.dateLabel}) siap langsung dilampirkan ke WA Wali Kelas.`,
        shareText: dailyAttendanceWaText,
        onDownload: () => {
          downloadDailyAttendanceRecapJpg({
            settings,
            summary: dailyAttendanceSummary,
          });
        },
      },
      {
        id: 'absensi-manual-pdf',
        title: 'Daftar Hadir Manual / Kosong',
        feature: 'Absensi',
        category: 'absensi',
        format: 'PDF',
        icon: ClipboardList,
        description:
          'Format cetak absensi manual per kelas lengkap dengan kolom H/S/I/A dan tanda tangan.',
        shareText: baseMsg(`Daftar Hadir Manual PJOK ${classLabel}`),
        onDownload: async () => {
          await exportManualAttendanceSheetPdf({
            settings,
            className: selectedClass,
            students: classStudents,
          });
        },
      },
      {
        id: 'daftar-wajah-jpg',
        title: 'Daftar Status Perekaman Wajah',
        feature: 'Face Scan',
        category: 'absensi',
        format: 'JPEG',
        icon: ScanFace,
        description:
          'Gambar daftar siswa yang sudah terdaftar dan belum terdaftar wajahnya untuk ditindaklanjuti wali kelas.',
        shareText: baseMsg(
          `Status Perekaman Wajah Siswa (${classLabel})`,
          'Mohon bantuan wali kelas untuk mengingatkan siswa yang belum merekam wajah.'
        ),
        onDownload: () => {
          downloadFaceRosterJpg({
            settings,
            students,
            faceProfilesByStudentId: faceProfiles,
            classFilter: selectedClass,
          });
        },
      },
      {
        id: 'panduan-wajah-jpg',
        title: 'Panduan Perekaman Wajah yang Benar',
        feature: 'Face Scan',
        category: 'absensi',
        format: 'JPEG',
        icon: ImageIcon,
        description:
          'Infografis Benar vs Hindari dan 4 langkah cepat agar siswa dapat merekam wajah dengan benar.',
        shareText: baseMsg(
          'Panduan Perekaman Wajah Face Scan PJOK',
          'Silakan bagikan gambar panduan ini ke grup kelas agar perekaman wajah berhasil.'
        ),
        onDownload: () => {
          downloadFaceEnrollGuideJpg({ settings });
        },
      },
      {
        id: 'rekap-lms-pdf',
        title: 'Rekap Hasil LMS & Poin LK',
        feature: 'LMS & LK Materi',
        category: 'ujian_lms',
        format: 'PDF',
        icon: GraduationCap,
        description:
          'Daftar poin pengerjaan LK 1 materi & LK 2 latihan LMS setiap siswa per kelas.',
        shareText: baseMsg(`Rekap Hasil LMS & Poin LK — ${classLabel}`),
        onDownload: async () => {
          await exportLmsResultsToPdf({
            settings,
            rows: lmsRecapRows,
            lmsModules,
            classFilter: selectedClass,
            pointsStatusFilter: 'ALL',
          });
        },
      },
      {
        id: 'ujian-soal-pdf',
        title: 'Naskah Soal Ujian Offline (Paket A)',
        feature: 'Bank Soal Ujian',
        category: 'ujian_lms',
        format: 'PDF',
        icon: FileText,
        description:
          'Naskah soal ujian cetak siap diperbanyak untuk ujian tertulis di kelas.',
        shareText: baseMsg(`Naskah Soal Ujian Offline PJOK — ${classLabel}`),
        onDownload: async () => {
          const allPackets = buildAllOfflineExamPackets({
            questions: examQuestions,
            questionCount: Math.min(
              examQuestions.length,
              examSettings.questionCount || 20
            ),
            examVersion: examSettings.examVersion ?? 1,
          });
          await exportOfflineExamQuestionSheetPdf({
            settings,
            examSettings,
            packets: [allPackets.A],
            classLabel: selectedClass === 'Semua Kelas' ? '' : selectedClass,
          });
        },
      },
      {
        id: 'ujian-ljk-pdf',
        title: 'LJK Kosong Ujian Offline',
        feature: 'Bank Soal Ujian',
        category: 'ujian_lms',
        format: 'PDF',
        icon: ClipboardList,
        description:
          'Lembar Jawaban Komputer (LJK) universal 1 halaman dengan bulatan NISN, kelas & paket.',
        shareText: baseMsg(`LJK Kosong Ujian Offline PJOK — ${classLabel}`),
        onDownload: async () => {
          await exportOfflineAnswerSheetBlankPdf({
            settings,
            examSettings,
            totalQuestions: Math.min(
              examQuestions.length || 20,
              examSettings.questionCount || 20
            ),
            examVersion: examSettings.examVersion ?? 1,
            classLabel: selectedClass === 'Semua Kelas' ? '' : selectedClass,
            activeClasses: availableClasses,
          });
        },
      },
      {
        id: 'ujian-kunci-pdf',
        title: 'Kunci Jawaban Ujian (Paket A–D)',
        feature: 'Bank Soal Ujian',
        category: 'ujian_lms',
        format: 'PDF',
        icon: FileText,
        description:
          'Matriks kunci jawaban guru 1 halaman untuk Paket A, B, C, dan D (khusus guru).',
        shareText: baseMsg('Kunci Jawaban Ujian Offline PJOK (Paket A–D)'),
        onDownload: async () => {
          const allPackets = buildAllOfflineExamPackets({
            questions: examQuestions,
            questionCount: Math.min(
              examQuestions.length,
              examSettings.questionCount || 20
            ),
            examVersion: examSettings.examVersion ?? 1,
          });
          await exportOfflineAnswerKeyMatrixPdf({
            settings,
            examSettings,
            allPackets,
          });
        },
      },
      {
        id: 'tkj-pdf',
        title: 'Format Penilaian Mandiri TKJ',
        feature: 'TKJ Kebugaran',
        category: 'tkj_agenda',
        format: 'PDF',
        icon: HeartPulse,
        description:
          'Formulir Tes Kebugaran Jasmani SMP usia 13–15 lengkap dengan norma Putra/Putri.',
        shareText: baseMsg(
          `Format Penilaian Mandiri TKJ — ${activeStudent?.name || classLabel}`
        ),
        onDownload: async () => {
          await exportTkjSelfAssessmentPdf({
            settings,
            tkjConfig,
            semester: selectedSemester,
            studentName: activeStudent?.name,
            className: activeStudent?.className || (selectedClass === 'Semua Kelas' ? '' : selectedClass),
            nis: activeStudent?.nis,
            gender: activeStudent?.gender,
          });
        },
      },
      {
        id: 'agenda-pdf',
        title: 'Agenda Pembelajaran PJOK',
        feature: 'Jadwal & Agenda',
        category: 'tkj_agenda',
        format: 'PDF',
        icon: CalendarDays,
        description:
          'Rekap catatan mengajar, materi pertemuan, dan jumlah kehadiran sesuai filter kelas.',
        shareText: baseMsg(`Agenda Pembelajaran PJOK — ${classLabel}`),
        onDownload: async () => {
          const entries =
            selectedClass === 'Semua Kelas'
              ? pjokAgendas
              : pjokAgendas.filter((a) => a.className === selectedClass);
          await exportPjokAgendaToPdf({
            settings,
            entries,
            periodMode: 'semester',
            periodLabel: selectedSemester,
            classFilter: selectedClass,
          });
        },
      },
      {
        id: 'sumber-ajar-pdf',
        title: 'Daftar Sumber & Buku Ajar',
        feature: 'Sumber & Modul Ajar',
        category: 'modul_prestasi',
        format: 'PDF',
        icon: Library,
        description:
          'Katalog lengkap Buku Guru, Buku Siswa, dan referensi tautan pembelajaran PJOK.',
        shareText: baseMsg('Katalog Sumber & Buku Ajar PJOK'),
        onDownload: async () => {
          await exportTeachingResourcesToPdf({
            settings,
            resources: teachingResources,
            availableMaterials: availableMaterials.map((m) => ({
              code: m.code,
              name: m.name,
            })),
          });
        },
      },
      {
        id: 'rpp-pdf',
        title: 'RPP / Modul Ajar PJOK (PDF)',
        feature: 'Sumber & Modul Ajar',
        category: 'modul_prestasi',
        format: 'PDF',
        icon: BookOpen,
        description: activeLessonPlan
          ? `Modul aktif: ${activeLessonPlan.title}`
          : 'Buat RPP/Modul Ajar terlebih dahulu di menu Sumber & Modul Ajar.',
        shareText: baseMsg(
          `RPP / Modul Ajar PJOK: ${activeLessonPlan?.title || '-'}`
        ),
        onDownload: async () => {
          if (!activeLessonPlan) {
            throw new Error(
              'Belum ada RPP / Modul Ajar tersimpan. Buat dulu di menu Sumber & Modul Ajar.'
            );
          }
          await exportLessonPlanToPdf(activeLessonPlan, settings);
        },
      },
      {
        id: 'rpp-docx',
        title: 'RPP / Modul Ajar PJOK (Word)',
        feature: 'Sumber & Modul Ajar',
        category: 'modul_prestasi',
        format: 'DOCX',
        icon: FileText,
        description: activeLessonPlan
          ? `Versi Microsoft Word (.docx) dari: ${activeLessonPlan.title}`
          : 'Belum ada RPP tersimpan untuk diekspor ke Word.',
        shareText: baseMsg(
          `Dokumen Word RPP / Modul Ajar: ${activeLessonPlan?.title || '-'}`
        ),
        onDownload: async () => {
          if (!activeLessonPlan) {
            throw new Error('Belum ada RPP / Modul Ajar tersimpan.');
          }
          await exportLessonPlanToDocx(activeLessonPlan, settings);
        },
      },
      {
        id: 'panduan-prestasi-jpg',
        title: 'Panduan Upload Prestasi Siswa',
        feature: 'Prestasi',
        category: 'modul_prestasi',
        format: 'JPEG',
        icon: Award,
        description:
          'Infografis syarat 2 foto bukti, aturan penggantian, dan tabel poin juara 1–10 (2–20 poin).',
        shareText: baseMsg(
          'Panduan Upload Prestasi & Kejuaraan Siswa PJOK',
          'Siswa dapat mengunggah sertifikat/medali/piala & foto kejuaraan di Portal Siswa untuk tambahan nilai keterampilan.'
        ),
        onDownload: () => {
          downloadAchievementGuideJpg({
            schoolName: settings.schoolName,
            activeSemester: selectedSemester,
          });
        },
      },
      {
        id: 'daftar-wali-kelas-jpg',
        title: 'Daftar Wali Kelas & Kontak WA',
        feature: 'Data Siswa & Wali Kelas',
        category: 'wali_kelas',
        format: 'JPEG',
        icon: Users,
        description:
          'Tabel gambar lengkap nama Wali Kelas (VII A–VII G & kelas aktif) beserta nomor WhatsApp dan jumlah siswa.',
        shareText: baseMsg(
          'Daftar Wali Kelas & Kontak WhatsApp',
          `Total ${students.length} siswa aktif.`
        ),
        onDownload: () => {
          downloadHomeroomDirectoryJpg({
            settings,
            students,
            classes: availableClasses,
          });
        },
      },
    ];
  }, [
    selectedClass,
    selectedSemester,
    selectedMonth,
    selectedDate,
    dailyAttendanceSummary,
    dailyAttendanceWaText,
    activeStudent,
    activeMaterials,
    activeKkm,
    activeLessonPlan,
    settings,
    students,
    classStudents,
    grades,
    attendance,
    availableClasses,
    availableMaterials,
    semesterMaterials,
    semesterKkm,
    classKkm,
    recapRows,
    lmsRecapRows,
    lmsModules,
    examSettings,
    examQuestions,
    tkjConfig,
    tkjRecords,
    pjokAgendas,
    teachingResources,
    faceProfiles,
    homeroomName,
    portalUrl,
  ]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((docItem) => {
      if (categoryFilter !== 'all' && docItem.category !== categoryFilter) {
        return false;
      }
      if (formatFilter !== 'all' && docItem.format !== formatFilter) {
        return false;
      }
      if (q) {
        const hay = `${docItem.title} ${docItem.feature} ${docItem.description} ${docItem.format}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, categoryFilter, formatFilter, searchQuery]);

  async function handleDownload(docItem: ShareDocumentItem) {
    setBusyId(docItem.id);
    setStatusBanner(null);
    try {
      await docItem.onDownload();
      setStatusBanner({
        type: 'success',
        text: `Dokumen "${docItem.title}" (${docItem.format}) berhasil dibuat dan diunduh.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Gagal mengunduh "${docItem.title}".`,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopy(id: string, text: string, label: string) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setStatusBanner({
        type: 'success',
        text: `Pesan untuk "${label}" berhasil disalin ke clipboard.`,
      });
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } else {
      setStatusBanner({
        type: 'error',
        text: 'Tidak dapat menyalin teks di browser ini.',
      });
    }
  }

  function openWaLink(phone: string | undefined, text: string, targetLabel: string) {
    const url = buildWhatsappShareUrl({ phone, text });
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    setStatusBanner({
      type: 'success',
      text: `Membuka WhatsApp untuk ${targetLabel}. Lampirkan file PDF/JPEG yang sudah diunduh bila diperlukan.`,
    });
  }

  async function handleNativeShare(title: string, text: string) {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url: portalUrl || undefined });
        return;
      } catch {
        // user cancelled or unavailable -> fall through to WA
      }
    }
    openWaLink(undefined, text, 'WhatsApp / Berbagi');
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              <Share2 className="h-3.5 w-3.5" />
              <span>Pusat Dokumen, Unduhan & WhatsApp</span>
            </div>
            <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900">
              Share & Download (PDF / JPEG / Word)
            </h2>
            <p className="text-xs text-slate-600">
              Unduh seluruh dokumen dari semua fitur dalam satu tempat, salin pesan
              ringkas, dan bagikan langsung ke WhatsApp Orang Tua/Wali atau Wali Kelas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              Total: {documents.length} Dokumen
            </span>
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">
              {documents.filter((d) => d.format === 'PDF').length} PDF
            </span>
            <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-sky-700">
              {documents.filter((d) => d.format === 'JPEG').length} JPEG
            </span>
          </div>
        </div>

        {/* Context Selector Bar */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">
              Kelas Tujuan
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
            >
              <option value="Semua Kelas">Semua Kelas ({students.length} siswa)</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls} ({students.filter((s) => s.className === cls).length} siswa)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">
              Semester
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
            >
              {availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">
              Siswa (Rapor / TKJ / WA Ortu)
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
            >
              {classStudents.length === 0 ? (
                <option value="">Tidak ada siswa</option>
              ) : (
                classStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.name} ({stu.className})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">
              Tanggal Absensi Harian
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">
              Bulan Laporan
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* RPP selector when available */}
        {lessonPlans.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <span className="font-bold text-slate-700">RPP / Modul Ajar Aktif:</span>
            <select
              value={selectedLessonPlanId}
              onChange={(e) => setSelectedLessonPlanId(e.target.value)}
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium outline-none"
            >
              {lessonPlans.map((lp) => (
                <option key={lp.id} value={lp.id}>
                  {lp.title} ({lp.gradeLevel})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Quick Linked WhatsApp Contacts & Editable Broadcast Message */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <span>Kontak WhatsApp Terhubung</span>
            </h3>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
              <div className="text-[11px] font-semibold text-emerald-800">
                Wali Kelas ({selectedClass})
              </div>
              <div className="mt-0.5 font-bold text-slate-900">
                {homeroomName || 'Belum dipilih / Semua Kelas'}
              </div>
              <div className="font-mono text-[11px] text-emerald-700">
                WA: {homeroomWa || '-'}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedClass !== 'Semua Kelas' ? (
                  <button
                    type="button"
                    disabled={!homeroomWa}
                    onClick={() =>
                      openWaLink(
                        homeroomWa,
                        customShareMessage,
                        `Wali Kelas ${selectedClass}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-45"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Kirim WA Wali Kelas</span>
                  </button>
                ) : (
                  availableClasses.map((cls) => {
                    const clsSummary = buildDailyAttendanceRecapSummary({
                      students,
                      attendance,
                      className: cls,
                      date: selectedDate,
                    });
                    const clsWaText = buildDailyAttendanceWaMessage({
                      settings,
                      summary: clsSummary,
                      portalUrl,
                    });
                    return (
                      <button
                        key={cls}
                        type="button"
                        disabled={!clsSummary.homeroomWhatsapp}
                        onClick={() =>
                          openWaLink(
                            clsSummary.homeroomWhatsapp,
                            clsWaText,
                            `Wali Kelas ${cls}`
                          )
                        }
                        title={`Kirim rekap absensi harian ${cls} ke ${clsSummary.homeroomName || 'Wali Kelas'}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>WA {cls}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
              <div className="text-[11px] font-semibold text-sky-800">
                Orang Tua / Wali ({activeStudent?.name || 'Siswa'})
              </div>
              <div className="mt-0.5 font-bold text-slate-900">
                {activeStudent?.parentName || '-'}
              </div>
              <div className="font-mono text-[11px] text-sky-700">
                WA: {activeStudent?.parentWhatsapp || '-'}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!parentWa}
                  onClick={() =>
                    openWaLink(
                      parentWa,
                      customShareMessage,
                      `Orang Tua/Wali ${activeStudent?.name || ''}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-700 disabled:opacity-45"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Kirim WA Orang Tua</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">
                Pesan Cepat untuk Disalin / Dibagikan
              </label>
              <span className="text-[11px] text-slate-500">
                Dapat diedit sebelum dikirim
              </span>
            </div>
            <textarea
              rows={6}
              value={customShareMessage}
              onChange={(e) => setCustomShareMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleCopy('quick-msg', customShareMessage, 'Pesan Cepat')
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                {copiedId === 'quick-msg' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'quick-msg' ? 'Tersalin!' : 'Salin Pesan'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openWaLink(undefined, customShareMessage, 'Grup / Kontak WhatsApp')
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>Bagikan ke WA Grup / Lainnya</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleNativeShare(
                    `Laporan PJOK ${settings.schoolName}`,
                    customShareMessage
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Bagikan Perangkat</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            statusBanner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      {/* Search & Filter */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari dokumen PDF, JPEG, Rapor, Wajah, Prestasi, RPP..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'PDF', 'JPEG', 'DOCX'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  formatFilter === fmt
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {fmt === 'all' ? 'Semua Format' : fmt}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'Semua Fitur'],
              ['nilai', 'Nilai & Rapor'],
              ['absensi', 'Absensi & Wajah'],
              ['ujian_lms', 'Ujian & LMS'],
              ['tkj_agenda', 'TKJ & Agenda'],
              ['modul_prestasi', 'Modul & Prestasi'],
              ['wali_kelas', 'Wali Kelas'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategoryFilter(id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                categoryFilter === id
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Documents Grid */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredDocs.map((docItem) => {
          const Icon = docItem.icon;
          const isBusy = busyId === docItem.id;
          const isCopied = copiedId === docItem.id;
          const badgeClass =
            docItem.format === 'PDF'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : docItem.format === 'JPEG'
                ? 'border-sky-200 bg-sky-50 text-sky-700'
                : 'border-indigo-200 bg-indigo-50 text-indigo-700';

          return (
            <article
              key={docItem.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        {docItem.feature}
                      </span>
                      <h3 className="font-display text-sm font-bold leading-snug text-slate-900">
                        {docItem.title}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
                  >
                    {docItem.format}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                  {docItem.description}
                </p>

                {docItem.requiresStudent && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200">
                    Target: {activeStudent ? `${activeStudent.name} (${activeStudent.className})` : 'Pilih siswa di atas'}
                  </p>
                )}
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDownload(docItem)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isBusy ? 'Membuat...' : `Unduh ${docItem.format}`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(docItem.id, docItem.shareText, docItem.title)
                    }
                    title="Salin info dokumen untuk WhatsApp"
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{isCopied ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!homeroomWa}
                    onClick={() =>
                      openWaLink(
                        homeroomWa,
                        docItem.shareText,
                        `Wali Kelas ${selectedClass}`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>WA Wali Kelas</span>
                  </button>
                  {docItem.requiresStudent ? (
                    <button
                      type="button"
                      disabled={!parentWa}
                      onClick={() =>
                        openWaLink(
                          parentWa,
                          docItem.shareText,
                          `Orang Tua/Wali ${activeStudent?.name || ''}`
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-45"
                    >
                      <MessageCircle className="h-3 w-3" />
                      <span>WA Ortu/Wali</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openWaLink(
                          undefined,
                          docItem.shareText,
                          'Grup / Kontak WA'
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Share2 className="h-3 w-3" />
                      <span>WA Bebas/Grup</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
