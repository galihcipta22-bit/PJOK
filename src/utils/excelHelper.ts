import * as XLSX from 'xlsx';
import type {
  AdminStudentSummary,
  ExamQuestion,
  FutsalGenderCategory,
  FutsalRegistrationRecord,
  GradeRecord,
  LmsModule,
  LmsModuleProgress,
  MaterialDefinition,
  PjokScheduleDay,
  PjokScheduleEntry,
  TkjAssessmentRecord,
  TkjCardioMethod,
  TkjConfig,
} from '../types.ts';
import {
  normalizePjokScheduleDay,
  normalizeScheduleTime,
  sortPjokScheduleEntries,
} from './pjokSchedule.ts';
import { PJOK_MATERIALS } from './athleteAnalytics.ts';
import {
  getDefaultHomeroomTeacher,
  resolveHomeroomName,
  resolveHomeroomWhatsapp,
} from './homeroomTeachers.ts';
import {
  getPengetahuanDescription,
  getPraktikDescription,
  resolveUnifiedPengetahuanScore,
} from './gradeDescription.ts';
import {
  computeStudentLmsSummary,
  normalizeLmsModuleList,
} from './lmsDefaults.ts';
import {
  buildTkjRecordId,
  computeTkjOverallScore,
  formatSecondsToMmSs,
  getTkjClassification,
  hasAnyTkjMeasurement,
  parseMmSsToSeconds,
  recomputeTkjRecordScores,
} from './tkjAssessment.ts';

export interface GradeExportRow {
  NISN: string;
  Nama_Siswa: string;
  Kelas: string;
  Semester: string;
  Kode_Materi: string;
  Nama_Materi: string;
  Nilai_Praktik: number | '';
  Nilai_Pengetahuan: number | '';
  Rata_Rata: number | '';
  Deskripsi_Praktik: string;
  Deskripsi_Pengetahuan: string;
  Catatan_Guru: string;
}

export interface BuildGradeExportParams {
  students: AdminStudentSummary[];
  grades: GradeRecord[];
  classFilter: string;
  semesterFilter: string;
  availableMaterials?: MaterialDefinition[];
  materialFilter?: string;
  availableSemesters?: string[];
}

export function buildGradeExportRows({
  students,
  grades,
  classFilter,
  semesterFilter,
  availableMaterials,
  materialFilter = 'ALL',
  availableSemesters,
}: BuildGradeExportParams): GradeExportRow[] {
  const targetStudents = (
    classFilter === 'Semua Kelas'
      ? [...students]
      : students.filter((s) => s.className === classFilter)
  ).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id', {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  const targetSemesters: string[] =
    semesterFilter === 'Semua Semester'
      ? availableSemesters && availableSemesters.length > 0
        ? availableSemesters
        : Array.from(new Set(grades.map((g) => g.semester))).filter(Boolean)
      : [semesterFilter];

  const effectiveSemesters =
    targetSemesters.length > 0 ? targetSemesters : ['Ganjil 2026/2027'];

  const materialMap = new Map<string, MaterialDefinition>();
  const baseMaterials =
    availableMaterials && availableMaterials.length > 0
      ? availableMaterials
      : [...PJOK_MATERIALS];
  baseMaterials.forEach((m) => {
    materialMap.set(m.code, m);
  });
  if (!availableMaterials || availableMaterials.length === 0) {
    grades.forEach((g) => {
      if (g.materialCode && !materialMap.has(g.materialCode)) {
        materialMap.set(g.materialCode, {
          code: g.materialCode,
          name: g.materialName || g.materialCode,
        });
      }
    });
  }
  const allMaterials = Array.from(materialMap.values());
  const targetMaterials =
    materialFilter && materialFilter !== 'ALL'
      ? allMaterials.filter((m) => m.code === materialFilter)
      : allMaterials;
  const effectiveMaterials =
    targetMaterials.length > 0 ? targetMaterials : allMaterials;

  const gradeLookup = new Map<string, GradeRecord>();
  const gradesByStudentSem = new Map<string, GradeRecord[]>();
  grades.forEach((g) => {
    gradeLookup.set(`${g.studentId}::${g.semester}::${g.materialCode}`, g);
    const key = `${g.studentId}::${g.semester}`;
    const list = gradesByStudentSem.get(key);
    if (list) list.push(g);
    else gradesByStudentSem.set(key, [g]);
  });
  const unifiedKByStudentSem = new Map<string, number | null>();
  gradesByStudentSem.forEach((list, key) => {
    unifiedKByStudentSem.set(key, resolveUnifiedPengetahuanScore(list));
  });

  const rows: GradeExportRow[] = [];

  effectiveSemesters.forEach((semester) => {
    effectiveMaterials.forEach((mat) => {
      targetStudents.forEach((stu) => {
        const g = gradeLookup.get(`${stu.id}::${semester}::${mat.code}`);
        const p = g && typeof g.praktikScore === 'number' ? g.praktikScore : '';
        const k =
          g && typeof g.pengetahuanScore === 'number'
            ? g.pengetahuanScore
            : '';
        const avg =
          typeof p === 'number' && typeof k === 'number'
            ? Math.round((p + k) / 2)
            : typeof p === 'number'
              ? p
              : typeof k === 'number'
                ? k
                : '';
        const unifiedK =
          unifiedKByStudentSem.get(`${stu.id}::${semester}`) ??
          g?.pengetahuanScore ??
          null;

        rows.push({
          NISN: stu.nis,
          Nama_Siswa: stu.name,
          Kelas: stu.className,
          Semester: semester,
          Kode_Materi: mat.code,
          Nama_Materi: mat.name,
          Nilai_Praktik: p,
          Nilai_Pengetahuan: k,
          Rata_Rata: avg,
          Deskripsi_Praktik: g
            ? getPraktikDescription(g.praktikScore, mat.name)
            : '',
          Deskripsi_Pengetahuan: getPengetahuanDescription(unifiedK),
          Catatan_Guru: g
            ? g.remedialDetail
              ? `${g.teacherNote} | Detail: ${g.remedialDetail}`
              : g.teacherNote
            : '',
        });
      });
    });
  });

  return rows;
}

export function exportGradesToFile(
  students: AdminStudentSummary[],
  grades: GradeRecord[],
  format: 'xlsx' | 'csv',
  classFilter: string,
  semesterFilter: string,
  availableMaterials?: MaterialDefinition[],
  materialFilter = 'ALL',
  availableSemesters?: string[]
) {
  const rows = buildGradeExportRows({
    students,
    grades,
    classFilter,
    semesterFilter,
    availableMaterials,
    materialFilter,
    availableSemesters,
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 13 },
    { wch: 28 },
    { wch: 10 },
    { wch: 20 },
    { wch: 18 },
    { wch: 26 },
    { wch: 14 },
    { wch: 17 },
    { wch: 11 },
    { wch: 44 },
    { wch: 48 },
    { wch: 42 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Nilai PJOK');

  const safeClass = classFilter.replace(/\s+/g, '_');
  const safeSem = semesterFilter.replace(/[\s/]+/g, '_');
  const safeMat =
    materialFilter && materialFilter !== 'ALL'
      ? `_${materialFilter.replace(/[^A-Za-z0-9_-]+/g, '_')}`
      : '_Semua_Materi';
  const filename = `Nilai_PJOK_SMPN2Ciamis_${safeClass}_${safeSem}${safeMat}.${format}`;

  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export function downloadImportTemplate(
  students?: AdminStudentSummary[],
  classFilter = 'Semua Kelas',
  semesterFilter = 'Ganjil 2026/2027',
  availableMaterials?: MaterialDefinition[],
  materialFilter = 'ALL'
) {
  if (students && students.length > 0) {
    const templateRows = buildGradeExportRows({
      students,
      grades: [],
      classFilter,
      semesterFilter,
      availableMaterials,
      materialFilter,
    }).map((row) => ({
      NISN: row.NISN,
      Nama_Siswa: row.Nama_Siswa,
      Kelas: row.Kelas,
      Semester: row.Semester,
      Kode_Materi: row.Kode_Materi,
      Nama_Materi: row.Nama_Materi,
      Nilai_Praktik: '',
      Nilai_Pengetahuan: '',
      Catatan_Guru: '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(templateRows);
    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 28 },
      { wch: 10 },
      { wch: 20 },
      { wch: 18 },
      { wch: 26 },
      { wch: 14 },
      { wch: 17 },
      { wch: 36 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Import Nilai');
    const safeClass = classFilter.replace(/\s+/g, '_');
    const safeMat =
      materialFilter && materialFilter !== 'ALL'
        ? `_${materialFilter.replace(/[^A-Za-z0-9_-]+/g, '_')}`
        : '';
    XLSX.writeFile(
      workbook,
      `Template_Import_Nilai_PJOK_SMPN2Ciamis_${safeClass}${safeMat}.xlsx`
    );
    return;
  }

  const sampleRows = [
    {
      NISN: '242507001',
      Nama_Siswa: 'Raka Pratama Nugraha',
      Kelas: 'VII A',
      Semester: 'Ganjil 2026/2027',
      Kode_Materi: 'ATLETIK',
      Nama_Materi: 'Atletik & Lari Sprint',
      Nilai_Praktik: '',
      Nilai_Pengetahuan: '',
      Catatan_Guru: '',
    },
    {
      NISN: '242507002',
      Nama_Siswa: 'Nadia Putri Ramadhani',
      Kelas: 'VII A',
      Semester: 'Ganjil 2026/2027',
      Kode_Materi: 'BULU_TANGKIS',
      Nama_Materi: 'Bulu Tangkis',
      Nilai_Praktik: '',
      Nilai_Pengetahuan: '',
      Catatan_Guru: '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Import Nilai');
  XLSX.writeFile(workbook, 'Template_Import_Nilai_PJOK_SMPN2Ciamis.xlsx');
}

function normalizeExcelHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function buildNormalizedRowLookup(
  row: Record<string, unknown>
): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  Object.entries(row).forEach(([k, v]) => {
    const nk = normalizeExcelHeaderKey(k);
    if (nk && !(nk in normalized)) {
      normalized[nk] = v;
    }
  });
  return normalized;
}

function pickLookupValue(
  lookup: Record<string, unknown>,
  keys: string[]
): unknown {
  for (const key of keys) {
    const val = lookup[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return undefined;
}

function cleanNisCell(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  let str = String(raw).trim();
  if (/^\d+\.0+$/.test(str)) {
    str = str.replace(/\.0+$/, '');
  }
  return str;
}

function parseOptionalImportedScore(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed.toLowerCase() === 'kosong' ||
    trimmed.toLowerCase() === 'null'
  ) {
    return null;
  }
  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (Number.isNaN(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function readWorkbookFromBuffer(buffer: ArrayBuffer, fileName: string) {
  const isCsvOrText = /\.(csv|tsv|txt)$/i.test(fileName);
  if (isCsvOrText) {
    const rawText = new TextDecoder('utf-8')
      .decode(buffer)
      .replace(/^\uFEFF/, '');
    const firstNonEmptyLine =
      rawText.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
    const semiCount = (firstNonEmptyLine.match(/;/g) || []).length;
    const commaCount = (firstNonEmptyLine.match(/,/g) || []).length;
    const tabCount = (firstNonEmptyLine.match(/\t/g) || []).length;
    const fsChar =
      tabCount > semiCount && tabCount > commaCount
        ? '\t'
        : semiCount > commaCount
          ? ';'
          : ',';
    return XLSX.read(rawText, { type: 'string', FS: fsChar, raw: true });
  }
  return XLSX.read(buffer, { type: 'array' });
}

function extractRowsDetectingHeader(
  sheet: XLSX.WorkSheet
): Array<Record<string, unknown>> {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });
  let headerRowIdx = 0;
  const maxScan = Math.min(12, matrix.length);
  for (let i = 0; i < maxScan; i++) {
    const rowCells = Array.isArray(matrix[i]) ? matrix[i] : [];
    const normalizedCells = rowCells.map((c) =>
      normalizeExcelHeaderKey(String(c ?? ''))
    );
    const hasNisOrName = normalizedCells.some(
      (c) =>
        c === 'nisn' ||
        c === 'nis' ||
        c === 'noinduk' ||
        c === 'nomorinduksiswanasional' ||
        c === 'nomorinduksiswa' ||
        c === 'namasiswa'
    );
    const hasScoreOrClass = normalizedCells.some(
      (c) =>
        c === 'kelas' ||
        c === 'nilaipraktik' ||
        c === 'praktik' ||
        c === 'nilaipengetahuan' ||
        c === 'pengetahuan' ||
        c === 'kodemateri' ||
        c === 'modul' ||
        c === 'idmodul' ||
        c === 'poinlk1' ||
        c === 'skorlk2' ||
        c === 'statuslk1'
    );
    if (hasNisOrName && (hasScoreOrClass || i === 0)) {
      headerRowIdx = i;
      break;
    }
  }
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    range: headerRowIdx,
    defval: '',
  });
}

export async function parseSpreadsheetFile(
  file: File,
  defaultSemester = 'Ganjil 2026/2027'
) {
  const buffer = await file.arrayBuffer();
  const workbook = readWorkbookFromBuffer(buffer, file.name);
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = extractRowsDetectingHeader(sheet);

  return rawRows.map((row) => {
    const lookup = buildNormalizedRowLookup(row);
    const rawP = pickLookupValue(lookup, [
      'nilaipraktik',
      'praktik',
      'praktikscore',
      'nilaiketerampilan',
      'keterampilan',
      'skorpraktik',
    ]);
    const rawK = pickLookupValue(lookup, [
      'nilaipengetahuan',
      'pengetahuan',
      'pengetahuanscore',
      'nilaiteori',
      'teori',
      'skorpengetahuan',
    ]);
    const nis = cleanNisCell(
      pickLookupValue(lookup, [
        'nisn',
        'nomorinduksiswanasional',
        'nis',
        'noinduk',
        'nomorinduk',
        'nomorinduksiswa',
      ])
    );
    const name = String(
      pickLookupValue(lookup, [
        'namasiswa',
        'nama',
        'name',
        'namalengkap',
        'siswa',
      ]) ?? ''
    ).trim();
    const className = String(
      pickLookupValue(lookup, ['kelas', 'classname', 'class', 'rombel']) ?? ''
    ).trim();
    const semester = String(
      pickLookupValue(lookup, ['semester', 'periode', 'smt']) ?? defaultSemester
    ).trim();
    const materialCode = String(
      pickLookupValue(lookup, [
        'kodemateri',
        'materialcode',
        'namamateri',
        'materi',
        'materiinti',
      ]) ?? 'ATLETIK'
    ).trim();
    const teacherNote = String(
      pickLookupValue(lookup, [
        'catatanguru',
        'catatan',
        'teachernote',
        'keterangan',
      ]) ?? ''
    ).trim();

    return {
      nis,
      name,
      className,
      semester,
      materialCode,
      praktikScore: parseOptionalImportedScore(rawP),
      pengetahuanScore: parseOptionalImportedScore(rawK),
      teacherNote,
    };
  });
}

export interface StudentExportRow {
  NISN: string;
  Nama_Siswa: string;
  Kelas: string;
  Jenis_Kelamin: string;
  UID_RFID: string;
  Kode_QR: string;
  Nama_Orang_Tua: string;
  No_WA_Orang_Tua: string;
  Nama_Wali_Kelas: string;
  No_WA_Wali_Kelas: string;
}

export function exportStudentsToFile(
  students: AdminStudentSummary[],
  format: 'xlsx' | 'csv',
  classFilter = 'Semua Kelas'
) {
  const filtered =
    classFilter === 'Semua Kelas'
      ? students
      : students.filter((s) => s.className === classFilter);

  const rows: StudentExportRow[] = filtered.map((s) => ({
    NISN: s.nis,
    Nama_Siswa: s.name,
    Kelas: s.className,
    Jenis_Kelamin: s.gender,
    UID_RFID: s.rfidUid,
    Kode_QR: s.qrCodeValue || `SMPN2PJOK:${s.nis}`,
    Nama_Orang_Tua: s.parentName,
    No_WA_Orang_Tua: s.parentWhatsapp,
    Nama_Wali_Kelas: resolveHomeroomName(s.className, s.primarySportInterest),
    No_WA_Wali_Kelas: resolveHomeroomWhatsapp(
      s.className,
      s.nonAcademicActivity
    ),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Siswa');

  const safeClass = classFilter.replace(/\s+/g, '_');
  const filename = `Data_Siswa_PJOK_SMPN2Ciamis_${safeClass}.${format}`;

  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export function downloadStudentImportTemplate() {
  const sampleRows: StudentExportRow[] = [
    {
      NISN: '262707001',
      Nama_Siswa: 'Bima Sakti Nugroho',
      Kelas: 'VII A',
      Jenis_Kelamin: 'L',
      UID_RFID: 'RF-2627-001',
      Kode_QR: 'SMPN2PJOK:262707001',
      Nama_Orang_Tua: 'Bpk. Hendra Nugroho',
      No_WA_Orang_Tua: '6281234567801',
      Nama_Wali_Kelas: getDefaultHomeroomTeacher('VII A')?.name ?? '',
      No_WA_Wali_Kelas: getDefaultHomeroomTeacher('VII A')?.whatsapp ?? '',
    },
    {
      NISN: '262707002',
      Nama_Siswa: 'Citra Kirana Dewi',
      Kelas: 'VII B',
      Jenis_Kelamin: 'P',
      UID_RFID: 'RF-2627-002',
      Kode_QR: 'SMPN2PJOK:262707002',
      Nama_Orang_Tua: 'Ibu Ratna Dewi',
      No_WA_Orang_Tua: '6281234567802',
      Nama_Wali_Kelas: getDefaultHomeroomTeacher('VII B')?.name ?? '',
      No_WA_Wali_Kelas: getDefaultHomeroomTeacher('VII B')?.whatsapp ?? '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Data Siswa');
  XLSX.writeFile(workbook, 'Template_Import_Siswa_PJOK_SMPN2Ciamis.xlsx');
}

export async function parseStudentSpreadsheetFile(file: File) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return rawRows
    .map((row) => {
      const lookup = buildNormalizedRowLookup(row);
      const nis = cleanNisCell(
        pickLookupValue(lookup, [
          'nisn',
          'nomorinduksiswanasional',
          'nis',
          'noinduk',
          'nomorinduk',
          'nomorinduksiswa',
        ])
      );
      const name = String(
        row.Nama_Siswa ?? row.Nama ?? row.name ?? ''
      ).trim();
      const rawGender = String(
        row.Jenis_Kelamin ?? row.JK ?? row.Gender ?? row.gender ?? 'L'
      )
        .trim()
        .toUpperCase();

      const className = String(row.Kelas ?? row.className ?? 'VII A').trim();

      return {
        nis,
        name,
        className,
        gender: (rawGender.startsWith('P') ? 'P' : 'L') as 'L' | 'P',
        rfidUid: String(
          row.UID_RFID ?? row.RFID ?? row.rfidUid ?? ''
        ).trim(),
        qrCodeValue: String(
          row.Kode_QR ?? row.QR ?? row.qrCodeValue ?? ''
        ).trim(),
        parentName: String(
          row.Nama_Orang_Tua ?? row.Wali ?? row.parentName ?? ''
        ).trim(),
        parentWhatsapp: String(
          row.No_WA_Orang_Tua ??
            row.WA_Orang_Tua ??
            row.Whatsapp ??
            row.parentWhatsapp ??
            ''
        ).trim(),
        primarySportInterest: resolveHomeroomName(
          className,
          String(
            row.Nama_Wali_Kelas ??
              row.Wali_Kelas ??
              row.Minat_Olahraga ??
              row.Olahraga ??
              row.primarySportInterest ??
              ''
          ).trim()
        ),
        nonAcademicActivity: resolveHomeroomWhatsapp(
          className,
          String(
            row.No_WA_Wali_Kelas ??
              row.WA_Wali_Kelas ??
              row.Aktivitas_Non_Akademik ??
              row.Ekstrakurikuler ??
              row.nonAcademicActivity ??
              ''
          ).trim()
        ),
      };
    })
    .filter((r) => r.nis && r.name);
}

export interface StudentRecapExportRowInput {
  nis: string;
  name: string;
  className: string;
  pengetahuanScore: number | null;
  avgKeterampilan: number | null;
  avgCombined: number | null;
  activeKkm: number;
  statusLabel: string;
  perMaterialPraktik: Record<string, number | null>;
}

export function exportStudentRecapToFile({
  rows,
  materials,
  classFilter,
  semesterFilter,
  materialFilter = 'ALL',
  materialName,
  format = 'xlsx',
}: {
  rows: StudentRecapExportRowInput[];
  materials: MaterialDefinition[];
  classFilter: string;
  semesterFilter: string;
  materialFilter?: string;
  materialName?: string;
  format?: 'xlsx' | 'csv';
}) {
  const isSingleMaterial = materialFilter !== 'ALL';
  const targetMaterials = isSingleMaterial
    ? materials.filter((m) => m.code === materialFilter)
    : materials;

  const sheetRows = rows.map((row, idx) => {
    const record: Record<string, string | number> = {
      No: idx + 1,
      NISN: row.nis,
      Nama_Siswa: row.name,
      Kelas: row.className,
      Semester: semesterFilter,
      Materi_Inti: isSingleMaterial
        ? materialName || materialFilter
        : 'Semua Materi Inti',
      Nilai_Pengetahuan: row.pengetahuanScore ?? '',
      [isSingleMaterial
        ? 'Nilai_Keterampilan'
        : 'Rata_Rata_Keterampilan']: row.avgKeterampilan ?? '',
      Nilai_Gabungan: row.avgCombined ?? '',
      KKM: row.activeKkm,
      Status_Ketuntasan: row.statusLabel,
    };
    if (!isSingleMaterial) {
      targetMaterials.forEach((mat) => {
        const score = row.perMaterialPraktik[mat.code];
        record[`Keterampilan_${mat.name.replace(/\s+/g, '_')}`] =
          score !== null && score !== undefined ? score : '';
      });
    }
    return record;
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Nilai PJOK');

  const safeClass = classFilter.replace(/\s+/g, '_');
  const safeMat = isSingleMaterial
    ? `_${(materialName || materialFilter).replace(/\s+/g, '_')}`
    : '';
  const safeSem = semesterFilter.replace(/\s+/g, '_');
  const filename = `Rekap_Nilai_Pengetahuan_Keterampilan_${safeClass}${safeMat}_${safeSem}.${format}`;

  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export interface ExamQuestionExportRow {
  No: number;
  Materi_Topik: string;
  Pertanyaan: string;
  Opsi_A: string;
  Opsi_B: string;
  Opsi_C: string;
  Opsi_D: string;
  Jawaban_Benar: 'A' | 'B' | 'C' | 'D';
  Pembahasan: string;
}

const EXAM_ANSWER_LETTERS: readonly ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

export function exportExamQuestionsToFile(
  questions: ExamQuestion[],
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const rows: ExamQuestionExportRow[] = questions.map((q, idx) => ({
    No: idx + 1,
    Materi_Topik: q.topic || 'Umum PJOK',
    Pertanyaan: q.question,
    Opsi_A: q.options[0] ?? '',
    Opsi_B: q.options[1] ?? '',
    Opsi_C: q.options[2] ?? '',
    Opsi_D: q.options[3] ?? '',
    Jawaban_Benar: EXAM_ANSWER_LETTERS[q.correctIndex] ?? 'A',
    Pembahasan: q.explanation || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 52 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 15 },
    { wch: 38 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank Soal Ujian');
  const filename = `Bank_Soal_Ujian_PJOK_SMPN2Ciamis.${format}`;
  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export function downloadExamImportTemplate() {
  const sampleRows: ExamQuestionExportRow[] = [
    {
      No: 1,
      Materi_Topik: 'Sepak Bola',
      Pertanyaan:
        'Jumlah pemain inti dalam satu regu pada pertandingan sepak bola resmi adalah...',
      Opsi_A: '11 orang',
      Opsi_B: '10 orang',
      Opsi_C: '9 orang',
      Opsi_D: '7 orang',
      Jawaban_Benar: 'A',
      Pembahasan: 'Setiap regu memainkan 11 pemain inti termasuk kiper.',
    },
    {
      No: 2,
      Materi_Topik: 'Atletik & Lari Sprint',
      Pertanyaan:
        'Jenis start yang digunakan pada nomor lari jarak pendek 100 meter adalah...',
      Opsi_A: 'Start berdiri',
      Opsi_B: 'Start jongkok',
      Opsi_C: 'Start melayang',
      Opsi_D: 'Start duduk',
      Jawaban_Benar: 'B',
      Pembahasan: 'Lari jarak pendek menggunakan start jongkok.',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 52 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 15 },
    { wch: 38 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Bank Soal');
  XLSX.writeFile(workbook, 'Template_Import_Bank_Soal_PJOK_SMPN2Ciamis.xlsx');
}

function resolveImportedCorrectIndex(
  rawAnswer: unknown,
  options: [string, string, string, string]
): 0 | 1 | 2 | 3 {
  const raw = String(rawAnswer ?? '').trim();
  const upper = raw.toUpperCase();
  if (upper === 'A' || upper === '1' || upper === 'OPSI_A' || upper === 'OPSIA') {
    return 0;
  }
  if (upper === 'B' || upper === '2' || upper === 'OPSI_B' || upper === 'OPSIB') {
    return 1;
  }
  if (upper === 'C' || upper === '3' || upper === 'OPSI_C' || upper === 'OPSIC') {
    return 2;
  }
  if (upper === 'D' || upper === '4' || upper === 'OPSI_D' || upper === 'OPSID') {
    return 3;
  }
  if (/^[ABCD][\.\)]/.test(upper)) {
    const ch = upper[0];
    if (ch === 'B') return 1;
    if (ch === 'C') return 2;
    if (ch === 'D') return 3;
    return 0;
  }
  const lower = raw.toLowerCase();
  if (lower) {
    const matchedIdx = options.findIndex((o) => o.toLowerCase() === lower);
    if (matchedIdx === 1 || matchedIdx === 2 || matchedIdx === 3) {
      return matchedIdx;
    }
  }
  return 0;
}

export interface ParsedExamImportRow {
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export async function parseExamSpreadsheetFile(
  file: File
): Promise<ParsedExamImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = readWorkbookFromBuffer(buffer, file.name);
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  const parsed: ParsedExamImportRow[] = [];
  rawRows.forEach((row) => {
    const lookup = buildNormalizedRowLookup(row);
    const question = String(
      pickLookupValue(lookup, [
        'pertanyaan',
        'soal',
        'question',
        'butirsoal',
        'isisoal',
        'tekssoal',
      ]) ?? ''
    ).trim();
    const optA = String(
      pickLookupValue(lookup, ['opsia', 'pilihan_a', 'pilihana', 'a', 'jawabana', 'optiona']) ??
        ''
    ).trim();
    const optB = String(
      pickLookupValue(lookup, ['opsib', 'pilihan_b', 'pilihanb', 'b', 'jawabanb', 'optionb']) ??
        ''
    ).trim();
    const optC = String(
      pickLookupValue(lookup, ['opsic', 'pilihan_c', 'pilihanc', 'c', 'jawabanc', 'optionc']) ??
        ''
    ).trim();
    const optD = String(
      pickLookupValue(lookup, ['opsid', 'pilihan_d', 'pilihand', 'd', 'jawaband', 'optiond']) ??
        ''
    ).trim();

    if (!question || !optA || !optB || !optC || !optD) return;

    const options: [string, string, string, string] = [optA, optB, optC, optD];
    const rawCorrect = pickLookupValue(lookup, [
      'jawabanbenar',
      'kuncijawaban',
      'kunci',
      'jawaban',
      'correctanswer',
      'correct',
      'answer',
    ]);
    const topic = String(
      pickLookupValue(lookup, ['materitopik', 'materi', 'topik', 'topic', 'bab']) ??
        'Umum PJOK'
    ).trim();
    const explanation = String(
      pickLookupValue(lookup, ['pembahasan', 'penjelasan', 'explanation', 'ket']) ?? ''
    ).trim();

    parsed.push({
      topic: topic || 'Umum PJOK',
      question,
      options,
      correctIndex: resolveImportedCorrectIndex(rawCorrect, options),
      explanation,
    });
  });

  return parsed;
}

export interface ExportLmsResultsParams {
  students: AdminStudentSummary[];
  lmsModules: LmsModule[];
  studentLmsProgress: Record<string, Record<string, LmsModuleProgress>>;
  classFilter?: string;
  format?: 'xlsx' | 'csv';
}

export function exportLmsResultsToExcel({
  students,
  lmsModules,
  studentLmsProgress,
  classFilter = 'Semua Kelas',
  format = 'xlsx',
}: ExportLmsResultsParams) {
  const publishedModules = normalizeLmsModuleList(lmsModules).filter(
    (m) => m.isPublished
  );
  const sortedStudents = (
    classFilter && classFilter !== 'Semua Kelas'
      ? students.filter((s) => s.className === classFilter)
      : [...students]
  ).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id', {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  const recapRows = sortedStudents.map((stu, idx) => {
    const stuProgress = studentLmsProgress[stu.id] ?? {};
    const summary = computeStudentLmsSummary(publishedModules, stuProgress);
    const pct =
      summary.maxPoints > 0
        ? Math.round((summary.totalPoints / summary.maxPoints) * 100)
        : 0;
    return {
      No: idx + 1,
      NISN: stu.nis,
      Nama_Siswa: stu.name,
      Kelas: stu.className,
      LK1_Selesai: `${summary.completedLk1Count} / ${summary.totalModules}`,
      LK2_Selesai: `${summary.completedLk2Count} / ${summary.totalModules}`,
      Total_Poin_LMS: summary.totalPoints,
      Maksimal_Poin: summary.maxPoints,
      Persentase_Poin: `${pct}%`,
    };
  });

  const detailRows: Array<Record<string, string | number>> = [];
  let detailNo = 1;
  sortedStudents.forEach((stu) => {
    const stuProgress = studentLmsProgress[stu.id] ?? {};
    publishedModules.forEach((mod) => {
      const p = stuProgress[mod.id];
      const lk1Done = Boolean(p?.lk1Completed);
      const lk2Done = Boolean(p?.lk2Completed);
      const lk1Pts = lk1Done ? p?.lk1PointsEarned ?? 0 : 0;
      const lk2Pts = lk2Done ? p?.lk2PointsEarned ?? 0 : 0;
      detailRows.push({
        No: detailNo++,
        NISN: stu.nis,
        Nama_Siswa: stu.name,
        Kelas: stu.className,
        Modul: `Modul ${mod.order} - ${mod.title}`,
        Topik: mod.topic,
        Status_LK1: lk1Done ? 'Selesai' : 'Belum',
        Poin_LK1: lk1Pts,
        Status_LK2: lk2Done ? 'Selesai' : 'Belum',
        Skor_LK2: lk2Done ? p?.lk2Score ?? 0 : '',
        Benar_LK2: lk2Done ? p?.lk2CorrectCount ?? 0 : '',
        Total_Soal_LK2: lk2Done ? p?.lk2TotalQuestions ?? 0 : '',
        Poin_LK2: lk2Pts,
        Total_Poin_Modul: lk1Pts + lk2Pts,
        Terakhir_Diperbarui: p?.updatedAt
          ? p.updatedAt.slice(0, 19).replace('T', ' ')
          : '-',
      });
    });
  });

  const recapSheet = XLSX.utils.json_to_sheet(
    recapRows.length > 0
      ? recapRows
      : [
          {
            No: '',
            NISN: '',
            Nama_Siswa: 'Belum ada data siswa',
            Kelas: '',
            LK1_Selesai: '',
            LK2_Selesai: '',
            Total_Poin_LMS: '',
            Maksimal_Poin: '',
            Persentase_Poin: '',
          },
        ]
  );
  recapSheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
  ];

  const detailSheet = XLSX.utils.json_to_sheet(
    detailRows.length > 0
      ? detailRows
      : [
          {
            No: '',
            NISN: '',
            Nama_Siswa: 'Belum ada modul LMS dipublikasikan',
            Kelas: '',
            Modul: '',
            Topik: '',
            Status_LK1: '',
            Poin_LK1: '',
            Status_LK2: '',
            Skor_LK2: '',
            Benar_LK2: '',
            Total_Soal_LK2: '',
            Poin_LK2: '',
            Total_Poin_Modul: '',
            Terakhir_Diperbarui: '',
          },
        ]
  );
  detailSheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 30 },
    { wch: 18 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 11 },
    { wch: 14 },
    { wch: 10 },
    { wch: 17 },
    { wch: 21 },
  ];

  const safeClass = (classFilter || 'Semua_Kelas').replace(/[^A-Za-z0-9_-]+/g, '_');
  const today = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const csvWorkbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(csvWorkbook, detailSheet, 'Rincian Per Modul');
    XLSX.writeFile(
      csvWorkbook,
      `Hasil_LMS_PJOK_SMPN2Ciamis_${safeClass}_${today}.csv`,
      { bookType: 'csv' }
    );
    return;
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, recapSheet, 'Rekap Poin LMS');
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Rincian Per Modul');

  XLSX.writeFile(
    workbook,
    `Hasil_LMS_PJOK_SMPN2Ciamis_${safeClass}_${today}.xlsx`,
    { bookType: 'xlsx' }
  );
}

export function downloadLmsImportTemplate({
  students,
  lmsModules,
  classFilter = 'Semua Kelas',
}: {
  students: AdminStudentSummary[];
  lmsModules: LmsModule[];
  classFilter?: string;
}) {
  const normalizedModules = normalizeLmsModuleList(lmsModules);
  const published = normalizedModules.filter((m) => m.isPublished);
  const targetModules = published.length > 0 ? published : normalizedModules;

  const sortedStudents = (
    classFilter && classFilter !== 'Semua Kelas'
      ? students.filter((s) => s.className === classFilter)
      : [...students]
  ).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id', {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  const rows: Array<Record<string, string | number>> = [];
  if (sortedStudents.length > 0 && targetModules.length > 0) {
    sortedStudents.forEach((stu) => {
      targetModules.forEach((mod) => {
        rows.push({
          NISN: stu.nis,
          Nama_Siswa: stu.name,
          Kelas: stu.className,
          Modul: `Modul ${mod.order} - ${mod.title}`,
          Topik: mod.topic,
          Status_LK1: '',
          Poin_LK1: '',
          Status_LK2: '',
          Skor_LK2: '',
          Poin_LK2: '',
        });
      });
    });
  } else {
    const fallbackMod = targetModules[0];
    rows.push({
      NISN: '242507001',
      Nama_Siswa: 'Raka Pratama Nugraha',
      Kelas: 'VII A',
      Modul: fallbackMod
        ? `Modul ${fallbackMod.order} - ${fallbackMod.title}`
        : 'Modul 1',
      Topik: fallbackMod?.topic || 'Atletik',
      Status_LK1: 'Selesai',
      Poin_LK1: fallbackMod?.lk1Points ?? 50,
      Status_LK2: 'Selesai',
      Skor_LK2: 85,
      Poin_LK2: fallbackMod?.lk2Points ?? 50,
    });
  }

  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 30 },
    { wch: 20 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Rincian Per Modul');
  const safeClass = (classFilter || 'Semua_Kelas').replace(/[^A-Za-z0-9_-]+/g, '_');
  XLSX.writeFile(
    workbook,
    `Template_Import_Nilai_LMS_SMPN2Ciamis_${safeClass}.xlsx`,
    { bookType: 'xlsx' }
  );
}

export interface ParsedLmsImportRow {
  nis: string;
  name: string;
  className: string;
  moduleRef: string;
  topic: string;
  lk1Status: 'selesai' | 'belum' | 'auto';
  lk1Points: number | null;
  lk2Status: 'selesai' | 'belum' | 'auto';
  lk2Score: number | null;
  lk2CorrectCount: number | null;
  lk2TotalQuestions: number | null;
  lk2Points: number | null;
}

function parseOptionalNonNegativeInt(
  raw: unknown,
  maxVal = 10000
): number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed.toLowerCase() === 'kosong' ||
    trimmed.toLowerCase() === 'null'
  ) {
    return null;
  }
  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num) || Number.isNaN(num)) return null;
  return Math.max(0, Math.min(maxVal, Math.round(num)));
}

function parseLmsStatusCell(raw: unknown): 'selesai' | 'belum' | 'auto' {
  if (raw === undefined || raw === null) return 'auto';
  const normalized = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!normalized || normalized === 'auto') return 'auto';
  if (
    normalized === 'selesai' ||
    normalized === 'sudah' ||
    normalized === 'ya' ||
    normalized === 'yes' ||
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'v' ||
    normalized === 'lulus' ||
    normalized === 'done' ||
    normalized === 'completed' ||
    normalized === 'tuntas'
  ) {
    return 'selesai';
  }
  if (
    normalized === 'belum' ||
    normalized === 'belumselesai' ||
    normalized === 'tidak' ||
    normalized === 'no' ||
    normalized === 'false' ||
    normalized === '0' ||
    normalized === 'kosong' ||
    normalized === 'reset'
  ) {
    return 'belum';
  }
  return 'auto';
}

export async function parseLmsSpreadsheetFile(
  file: File
): Promise<ParsedLmsImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = readWorkbookFromBuffer(buffer, file.name);
  const preferredSheetName =
    workbook.SheetNames.find(
      (n) => n.trim().toLowerCase() === 'rincian per modul'
    ) ||
    workbook.SheetNames.find((n) => n.toLowerCase().includes('rincian')) ||
    workbook.SheetNames[0];
  if (!preferredSheetName) return [];
  const sheet = workbook.Sheets[preferredSheetName];
  if (!sheet) return [];

  const rawRows = extractRowsDetectingHeader(sheet);
  const parsed: ParsedLmsImportRow[] = [];

  rawRows.forEach((row) => {
    const lookup = buildNormalizedRowLookup(row);
    const nis = cleanNisCell(
      pickLookupValue(lookup, [
        'nisn',
        'nomorinduksiswanasional',
        'nis',
        'noinduk',
        'nomorinduk',
        'nomorinduksiswa',
      ])
    );
    const name = String(
      pickLookupValue(lookup, [
        'namasiswa',
        'nama',
        'name',
        'namalengkap',
        'siswa',
      ]) ?? ''
    ).trim();
    const className = String(
      pickLookupValue(lookup, ['kelas', 'classname', 'class', 'rombel']) ?? ''
    ).trim();
    const moduleRef = String(
      pickLookupValue(lookup, [
        'idmodul',
        'moduleid',
        'modul',
        'module',
        'namamodul',
        'judulmodul',
      ]) ?? ''
    ).trim();
    const topic = String(
      pickLookupValue(lookup, ['topik', 'topic', 'materi', 'namamateri']) ?? ''
    ).trim();

    if (
      !nis &&
      (!name ||
        name.toLowerCase().includes('belum ada data') ||
        name.toLowerCase().includes('belum ada modul'))
    ) {
      return;
    }

    const lk1Status = parseLmsStatusCell(
      pickLookupValue(lookup, ['statuslk1', 'lk1status', 'lk1selesai', 'lk1'])
    );
    const lk1Points = parseOptionalNonNegativeInt(
      pickLookupValue(lookup, ['poinlk1', 'lk1points', 'lk1poin', 'nilailk1'])
    );
    const lk2Status = parseLmsStatusCell(
      pickLookupValue(lookup, ['statuslk2', 'lk2status', 'lk2selesai', 'lk2'])
    );
    const lk2Score = parseOptionalImportedScore(
      pickLookupValue(lookup, ['skorlk2', 'lk2score', 'nilailk2', 'skor'])
    );
    const lk2CorrectCount = parseOptionalNonNegativeInt(
      pickLookupValue(lookup, ['benarlk2', 'lk2correct', 'jumlahbenar']),
      500
    );
    const lk2TotalQuestions = parseOptionalNonNegativeInt(
      pickLookupValue(lookup, ['totalsoallk2', 'lk2totalquestions', 'jumlahsoal']),
      500
    );
    const lk2Points = parseOptionalNonNegativeInt(
      pickLookupValue(lookup, ['poinlk2', 'lk2points', 'lk2poin'])
    );

    parsed.push({
      nis,
      name,
      className,
      moduleRef,
      topic,
      lk1Status,
      lk1Points,
      lk2Status,
      lk2Score,
      lk2CorrectCount,
      lk2TotalQuestions,
      lk2Points,
    });
  });

  return parsed;
}

export interface FutsalExportRow {
  No: number | string;
  Nama_Lengkap: string;
  Kelas: string;
  Putra_Putri: string;
  Tanggal_Daftar: string;
  Sumber_Data: string;
}

export function exportFutsalRegistrationsToFile(params: {
  registrations: FutsalRegistrationRecord[];
  classFilter?: string;
  categoryFilter?: 'ALL' | FutsalGenderCategory;
  format?: 'xlsx' | 'csv';
}) {
  const {
    registrations,
    classFilter = 'Semua Kelas',
    categoryFilter = 'ALL',
    format = 'xlsx',
  } = params;

  const filtered = registrations
    .filter((item) => {
      if (classFilter !== 'Semua Kelas' && item.className !== classFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) =>
      a.className === b.className
        ? a.fullName.localeCompare(b.fullName)
        : a.className.localeCompare(b.className)
    );

  const rows: FutsalExportRow[] =
    filtered.length > 0
      ? filtered.map((item, idx) => ({
          No: idx + 1,
          Nama_Lengkap: item.fullName,
          Kelas: item.className,
          Putra_Putri: item.category,
          Tanggal_Daftar: item.createdAt
            ? item.createdAt.slice(0, 19).replace('T', ' ')
            : '-',
          Sumber_Data:
            item.source === 'admin' ? 'Input Admin' : 'Formulir Publik',
        }))
      : [
          {
            No: '',
            Nama_Lengkap: 'Belum ada peserta terdaftar',
            Kelas: '',
            Putra_Putri: '',
            Tanggal_Daftar: '',
            Sumber_Data: '',
          },
        ];

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 32 },
    { wch: 12 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Pendataan Ekskul Futsal');

  const safeClass = (classFilter || 'Semua_Kelas').replace(
    /[^A-Za-z0-9_-]+/g,
    '_'
  );
  const safeCat =
    categoryFilter === 'ALL' ? 'Putra_Putri' : String(categoryFilter);
  const today = new Date().toISOString().slice(0, 10);
  const filename = `Pendataan_Ekskul_Futsal_SMPN2Ciamis_${safeClass}_${safeCat}_${today}.${format}`;

  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export function exportTkjRecapToFile(params: {
  students: AdminStudentSummary[];
  tkjRecords: TkjAssessmentRecord[];
  tkjConfig?: TkjConfig;
  semester: string;
  classFilter?: string;
  format?: 'xlsx' | 'csv';
}) {
  const {
    students,
    tkjRecords,
    tkjConfig,
    semester,
    classFilter = 'Semua Kelas',
    format = 'xlsx',
  } = params;

  const sortedStudents = (
    classFilter && classFilter !== 'Semua Kelas'
      ? students.filter((s) => s.className === classFilter)
      : [...students]
  ).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, 'id', {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.name.localeCompare(b.name, 'id');
  });

  const recordByStudent = new Map<string, TkjAssessmentRecord>();
  tkjRecords.forEach((rec) => {
    if (rec.semester === semester) {
      recordByStudent.set(rec.studentId, rec);
    }
  });

  const recapRows = sortedStudents.map((stu, idx) => {
    const rawRec = recordByStudent.get(stu.id);
    const computed = rawRec
      ? recomputeTkjRecordScores(rawRec, stu.gender, tkjConfig)
      : null;
    const overall = computeTkjOverallScore(computed);
    return {
      No: idx + 1,
      NISN: stu.nis,
      Nama_Siswa: stu.name,
      Kelas: stu.className,
      JK: stu.gender,
      Semester: semester,
      EDC_Daya_Tahan: computed?.edcScore ?? '',
      STG_Kekuatan: computed?.stgScore ?? '',
      SPD_Kecepatan: computed?.spdScore ?? '',
      AGT_Kelincahan: computed?.agtScore ?? '',
      FLX_Fleksibilitas: computed?.flxScore ?? '',
      EXP_Daya_Ledak: computed?.expScore ?? '',
      Skor_Rata_TKJ: overall ?? '',
      Predikat_TKJI:
        overall !== null
          ? getTkjClassification(overall).label
          : 'Belum Diuji',
      Metode_Kardio:
        computed?.edcMethod === 'beep_test' ? 'Beep Test' : 'Lari 1,2 km',
      Lari_1200m:
        computed?.edcRunSeconds !== null && computed?.edcRunSeconds !== undefined
          ? formatSecondsToMmSs(computed.edcRunSeconds)
          : '',
      Beep_Test: computed?.edcBeepLevel ?? '',
      Push_Up_60s: computed?.stgPushUpReps ?? '',
      Sit_Up_60s: computed?.stgSitUpReps ?? '',
      Sprint_60m_Detik: computed?.spdSprintSeconds ?? '',
      Shuttle_Run_Balikan: computed?.agtShuttleReps ?? '',
      V_Sit_Cm: computed?.flxVsitCm ?? '',
      Vertical_Jump_Cm: computed?.expJumpCm ?? '',
      Catatan: computed?.notes ?? '',
    };
  });

  const sheet = XLSX.utils.json_to_sheet(
    recapRows.length > 0
      ? recapRows
      : [
          {
            No: '',
            NISN: '',
            Nama_Siswa: 'Belum ada data siswa',
            Kelas: '',
            JK: '',
            Semester: semester,
            EDC_Daya_Tahan: '',
            STG_Kekuatan: '',
            SPD_Kecepatan: '',
            AGT_Kelincahan: '',
            FLX_Fleksibilitas: '',
            EXP_Daya_Ledak: '',
            Skor_Rata_TKJ: '',
            Predikat_TKJI: '',
            Metode_Kardio: '',
            Lari_1200m: '',
            Beep_Test: '',
            Push_Up_60s: '',
            Sit_Up_60s: '',
            Sprint_60m_Detik: '',
            Shuttle_Run_Balikan: '',
            V_Sit_Cm: '',
            Vertical_Jump_Cm: '',
            Catatan: '',
          },
        ]
  );
  sheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 10 },
    { wch: 5 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 11 },
    { wch: 12 },
    { wch: 11 },
    { wch: 15 },
    { wch: 18 },
    { wch: 11 },
    { wch: 16 },
    { wch: 24 },
  ];

  const safeClass = (classFilter || 'Semua_Kelas').replace(/[^A-Za-z0-9_-]+/g, '_');
  const safeSem = (semester || 'Semester').replace(/[^A-Za-z0-9_-]+/g, '_');
  const today = new Date().toISOString().slice(0, 10);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Rekap TKJ');

  const filename = `Rekap_TKJ_PJOK_SMPN2Ciamis_${safeClass}_${safeSem}_${today}.${format}`;
  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

function parseOptionalTkjFloat(
  raw: unknown,
  allowNegative = false
): number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed.toLowerCase() === 'kosong' ||
    trimmed.toLowerCase() === 'null'
  ) {
    return null;
  }
  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num) || Number.isNaN(num)) return null;
  if (!allowNegative && num < 0) return null;
  return Math.round(num * 100) / 100;
}

function parseOptionalTkjRunSeconds(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw < 0) return null;
    // Excel serial time fraction (0 < raw < 1)
    if (raw > 0 && raw < 1) {
      const asSec = Math.round(raw * 86400);
      if (asSec >= 60 && asSec <= 1800) {
        return asSec;
      }
      // Excel often parses "05:20" as 05 hours 20 minutes -> raw * 1440 = 320 minutes => treat as 320s (05:20)
      const asHmToMs = Math.round(raw * 1440);
      if (asHmToMs >= 60 && asHmToMs <= 1800) {
        return asHmToMs;
      }
    }
    return Math.round(raw);
  }

  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed.toLowerCase() === 'kosong' ||
    trimmed.toLowerCase() === 'null'
  ) {
    return null;
  }

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p.trim()));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
      const [h, m, s] = parts;
      if (h === 0) return Math.round(m * 60 + s);
      if (s === 0 && h >= 2 && h <= 25) return Math.round(h * 60 + m);
      return Math.round(h * 3600 + m * 60 + s);
    }
    return parseMmSsToSeconds(trimmed);
  }

  return parseMmSsToSeconds(trimmed);
}

function parseOptionalTkjCardioMethod(raw: unknown): TkjCardioMethod | null {
  if (raw === undefined || raw === null) return null;
  const normalized = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!normalized) return null;
  if (
    normalized.includes('beep') ||
    normalized.includes('bleep')
  ) {
    return 'beep_test';
  }
  if (
    normalized.includes('lari') ||
    normalized.includes('run') ||
    normalized.includes('1200') ||
    normalized.includes('12km')
  ) {
    return 'run_1200m';
  }
  return null;
}

export interface ParsedTkjImportItem {
  rowNumber: number;
  student: AdminStudentSummary;
  record: TkjAssessmentRecord;
  overallScore: number | null;
}

export interface ParsedTkjImportResult {
  readyItems: ParsedTkjImportItem[];
  skippedEmptyCount: number;
  unmatchedRows: Array<{
    rowNumber: number;
    nis: string;
    name: string;
    className: string;
  }>;
  totalRowsScanned: number;
}

export async function parseTkjSpreadsheetFile(params: {
  file: File;
  students: AdminStudentSummary[];
  defaultSemester: string;
  availableSemesters?: string[];
  tkjConfig?: TkjConfig;
}): Promise<ParsedTkjImportResult> {
  const { file, students, defaultSemester, availableSemesters = [], tkjConfig } =
    params;

  const buffer = await file.arrayBuffer();
  const workbook = readWorkbookFromBuffer(buffer, file.name);
  const preferredSheetName =
    workbook.SheetNames.find((n) => n.trim().toLowerCase() === 'rekap tkj') ||
    workbook.SheetNames.find((n) => n.toLowerCase().includes('tkj')) ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    return {
      readyItems: [],
      skippedEmptyCount: 0,
      unmatchedRows: [],
      totalRowsScanned: 0,
    };
  }

  const sheet = workbook.Sheets[preferredSheetName];
  if (!sheet) {
    return {
      readyItems: [],
      skippedEmptyCount: 0,
      unmatchedRows: [],
      totalRowsScanned: 0,
    };
  }

  const rawRows = extractRowsDetectingHeader(sheet);

  const studentByNis = new Map<string, AdminStudentSummary>();
  const studentsByName = new Map<string, AdminStudentSummary[]>();
  students.forEach((stu) => {
    const cleanNis = cleanNisCell(stu.nis).toLowerCase();
    if (cleanNis) studentByNis.set(cleanNis, stu);
    const normName = stu.name.trim().toLowerCase().replace(/\s+/g, ' ');
    if (normName) {
      const list = studentsByName.get(normName);
      if (list) list.push(stu);
      else studentsByName.set(normName, [stu]);
    }
  });

  const semesterLookup = new Map<string, string>();
  availableSemesters.forEach((sem) => {
    semesterLookup.set(sem.trim().toLowerCase(), sem);
  });

  const readyItems: ParsedTkjImportItem[] = [];
  const unmatchedRows: ParsedTkjImportResult['unmatchedRows'] = [];
  let skippedEmptyCount = 0;

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2;
    const lookup = buildNormalizedRowLookup(row);

    const nis = cleanNisCell(
      pickLookupValue(lookup, [
        'nisn',
        'nomorinduksiswanasional',
        'nis',
        'noinduk',
        'nomorinduk',
        'nomorinduksiswa',
      ])
    );
    const name = String(
      pickLookupValue(lookup, [
        'namasiswa',
        'nama',
        'name',
        'namalengkap',
        'peserta',
        'siswa',
      ]) ?? ''
    ).trim();
    const className = String(
      pickLookupValue(lookup, ['kelas', 'classname', 'class', 'rombel']) ?? ''
    ).trim();

    if (
      (!nis && !name) ||
      name.toLowerCase().includes('belum ada data siswa')
    ) {
      return;
    }

    const rawSemester = String(
      pickLookupValue(lookup, ['semester', 'periode', 'smt']) ?? ''
    ).trim();
    const resolvedSemester =
      (rawSemester && semesterLookup.get(rawSemester.toLowerCase())) ||
      rawSemester ||
      defaultSemester;

    const edcRunSeconds = parseOptionalTkjRunSeconds(
      pickLookupValue(lookup, [
        'lari1200m',
        'lari12km',
        'lari12',
        'lari',
        'run1200m',
        'edcrunseconds',
      ])
    );
    const edcBeepLevel = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'beeptest',
        'bleeptest',
        'beep',
        'edcbeeplevel',
        'levelbeep',
      ]),
      false
    );
    const explicitMethod = parseOptionalTkjCardioMethod(
      pickLookupValue(lookup, ['metodekardio', 'metode', 'edcmethod', 'cardio'])
    );
    let edcMethod: TkjCardioMethod = explicitMethod ?? 'run_1200m';
    if (edcBeepLevel !== null && edcRunSeconds === null) {
      edcMethod = 'beep_test';
    } else if (edcRunSeconds !== null && edcBeepLevel === null && !explicitMethod) {
      edcMethod = 'run_1200m';
    }

    const stgPushUpReps = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'pushup60s',
        'pushup60detik',
        'pushup',
        'stgpushupreps',
      ]),
      false
    );
    const stgSitUpReps = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'situp60s',
        'situp60detik',
        'situp',
        'stgsitupreps',
      ]),
      false
    );
    const spdSprintSeconds = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'sprint60mdetik',
        'sprint60m',
        'sprint60',
        'sprint',
        'laricepat60m',
        'spdsprintseconds',
      ]),
      false
    );
    const agtShuttleReps = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'shuttlerunbalikan',
        'shuttlerun',
        'shuttle',
        'balikan',
        'agtshuttlereps',
      ]),
      false
    );
    const flxVsitCm = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'vsitcm',
        'vsit',
        'vsitreach',
        'kelenturan',
        'flxvsitcm',
      ]),
      true
    );
    const expJumpCm = parseOptionalTkjFloat(
      pickLookupValue(lookup, [
        'verticaljumpcm',
        'verticaljump',
        'loncattegak',
        'expjumpcm',
      ]),
      false
    );
    const notes = String(
      pickLookupValue(lookup, ['catatan', 'catatanpenguji', 'notes', 'keterangan']) ?? ''
    ).trim();

    // Find student by NISN first, then exact Name (+ Class if ambiguous)
    let matchedStudent: AdminStudentSummary | undefined = nis
      ? studentByNis.get(nis.toLowerCase())
      : undefined;

    if (!matchedStudent && name) {
      const candidates =
        studentsByName.get(name.toLowerCase().replace(/\s+/g, ' ')) ?? [];
      if (candidates.length === 1) {
        matchedStudent = candidates[0];
      } else if (candidates.length > 1 && className) {
        matchedStudent = candidates.find(
          (c) => c.className.trim().toLowerCase() === className.toLowerCase()
        );
      }
    }

    if (!matchedStudent) {
      // Only report unmatched if row actually contains any measurement or note
      const probe: Partial<TkjAssessmentRecord> = {
        edcRunSeconds,
        edcBeepLevel,
        stgPushUpReps,
        stgSitUpReps,
        spdSprintSeconds,
        agtShuttleReps,
        flxVsitCm,
        expJumpCm,
      };
      if (hasAnyTkjMeasurement(probe) || notes) {
        unmatchedRows.push({ rowNumber, nis, name, className });
      }
      return;
    }

    const partial: Partial<TkjAssessmentRecord> & {
      studentId: string;
      semester: string;
    } = {
      id: buildTkjRecordId(matchedStudent.id, resolvedSemester),
      studentId: matchedStudent.id,
      semester: resolvedSemester,
      edcMethod,
      edcRunSeconds,
      edcBeepLevel,
      stgPushUpReps,
      stgSitUpReps,
      spdSprintSeconds,
      agtShuttleReps,
      flxVsitCm,
      expJumpCm,
      notes,
    };

    if (!hasAnyTkjMeasurement(partial) && !notes) {
      skippedEmptyCount += 1;
      return;
    }

    const computed = recomputeTkjRecordScores(
      partial,
      matchedStudent.gender,
      tkjConfig
    );
    readyItems.push({
      rowNumber,
      student: matchedStudent,
      record: computed,
      overallScore: computeTkjOverallScore(computed),
    });
  });

  return {
    readyItems,
    skippedEmptyCount,
    unmatchedRows,
    totalRowsScanned: rawRows.length,
  };
}

export interface PjokScheduleExportRow {
  No: number;
  Hari: PjokScheduleDay;
  Kelas: string;
  Jam_Ke: string;
  Jam_Mulai: string;
  Jam_Selesai: string;
  Materi_Fokus: string;
  Lokasi_Lapangan: string;
  Guru_Pengajar: string;
  Catatan: string;
}

export function exportPjokScheduleToFile(params: {
  entries: PjokScheduleEntry[];
  classFilter?: string;
  dayFilter?: string;
  schoolName?: string;
  format?: 'xlsx' | 'csv';
}) {
  const {
    entries,
    classFilter = 'Semua Kelas',
    dayFilter = 'ALL',
    schoolName = 'SMPN 2 Ciamis',
    format = 'xlsx',
  } = params;

  const filtered = sortPjokScheduleEntries(
    entries.filter((item) => {
      if (classFilter !== 'Semua Kelas' && item.className !== classFilter) {
        return false;
      }
      if (dayFilter !== 'ALL' && item.day !== dayFilter) {
        return false;
      }
      return true;
    })
  );

  const rows: PjokScheduleExportRow[] =
    filtered.length > 0
      ? filtered.map((item, idx) => ({
          No: idx + 1,
          Hari: item.day,
          Kelas: item.className,
          Jam_Ke: item.periodLabel || 'Jam ke-1–2',
          Jam_Mulai: item.startTime,
          Jam_Selesai: item.endTime,
          Materi_Fokus: item.materialTopic || '',
          Lokasi_Lapangan: item.venue || '',
          Guru_Pengajar: item.teacherName || '',
          Catatan: item.notes || '',
        }))
      : [
          {
            No: 1,
            Hari: 'Senin',
            Kelas: classFilter !== 'Semua Kelas' ? classFilter : 'VII A',
            Jam_Ke: 'Jam ke-1–2',
            Jam_Mulai: '07:15',
            Jam_Selesai: '08:35',
            Materi_Fokus: 'Atletik & Kebugaran Jasmani (TKJ)',
            Lokasi_Lapangan: 'Lapangan Utama Sekolah',
            Guru_Pengajar: '',
            Catatan: '',
          },
        ];

  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 5 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 11 },
    { wch: 12 },
    { wch: 32 },
    { wch: 24 },
    { wch: 24 },
    { wch: 34 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Jadwal PJOK');

  if (format !== 'csv') {
    const guideRows = [
      {
        Kolom: 'Hari',
        Wajib: 'Ya',
        Keterangan: 'Isi salah satu: Senin, Selasa, Rabu, Kamis, Jumat, Sabtu',
      },
      {
        Kolom: 'Kelas',
        Wajib: 'Ya',
        Keterangan: 'Contoh: VII A, VIII B, IX C (sesuai nama rombel kelas)',
      },
      {
        Kolom: 'Jam_Ke',
        Wajib: 'Opsional',
        Keterangan: 'Contoh: Jam ke-1–2 atau JP 3-4 (default: Jam ke-1–2)',
      },
      {
        Kolom: 'Jam_Mulai',
        Wajib: 'Ya',
        Keterangan: 'Format 24 jam HH:MM, contoh: 07:00 atau 08:20',
      },
      {
        Kolom: 'Jam_Selesai',
        Wajib: 'Ya',
        Keterangan: 'Format 24 jam HH:MM, contoh: 08:20 atau 09:40',
      },
      {
        Kolom: 'Materi_Fokus',
        Wajib: 'Opsional',
        Keterangan: 'Fokus materi pembelajaran PJOK (misal: Bola Basket, TKJ)',
      },
      {
        Kolom: 'Lokasi_Lapangan',
        Wajib: 'Opsional',
        Keterangan: 'Lokasi praktik (Lapangan Utama, GOR Sekolah, dll)',
      },
      {
        Kolom: 'Guru_Pengajar',
        Wajib: 'Opsional',
        Keterangan: 'Nama guru mapel PJOK pengampu kelas tersebut',
      },
      {
        Kolom: 'Catatan',
        Wajib: 'Opsional',
        Keterangan: 'Catatan perlengkapan/seragam olahraga untuk siswa',
      },
    ];
    const guideSheet = XLSX.utils.json_to_sheet(guideRows);
    guideSheet['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 58 }];
    XLSX.utils.book_append_sheet(workbook, guideSheet, 'Panduan Impor');
  }

  const safeSchool = schoolName.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeClass = classFilter.replace(/\s+/g, '_');
  const safeDay = dayFilter === 'ALL' ? 'SemuaHari' : dayFilter;
  const filename = `Jadwal_PJOK_${safeSchool}_${safeClass}_${safeDay}.${format}`;
  if (format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }
}

export function downloadPjokScheduleTemplate(params?: {
  availableClasses?: string[];
  teacherName?: string;
}) {
  const classes =
    params?.availableClasses && params.availableClasses.length > 0
      ? params.availableClasses.slice(0, 6)
      : ['VII A', 'VII B', 'VIII A', 'VIII B', 'IX A', 'IX B'];
  const teacher = params?.teacherName || 'Galih Cipta Setia, S.Pd.';
  const sampleDays: PjokScheduleDay[] = [
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
  ];
  const sampleRows: PjokScheduleExportRow[] = classes.map((cls, idx) => ({
    No: idx + 1,
    Hari: sampleDays[idx % sampleDays.length],
    Kelas: cls,
    Jam_Ke: idx % 2 === 0 ? 'Jam ke-1–2' : 'Jam ke-3–4',
    Jam_Mulai: idx % 2 === 0 ? '07:00' : '08:20',
    Jam_Selesai: idx % 2 === 0 ? '08:20' : '09:40',
    Materi_Fokus:
      idx % 2 === 0
        ? 'Atletik & Kebugaran Jasmani (TKJ)'
        : 'Permainan Bola Besar (Basket & Voli)',
    Lokasi_Lapangan:
      idx % 2 === 0 ? 'Lapangan Utama Sekolah' : 'GOR / Lapangan Voli',
    Guru_Pengajar: teacher,
    Catatan: 'Wajib mengenakan seragam olahraga dan sepatu kets.',
  }));

  const sheet = XLSX.utils.json_to_sheet(sampleRows);
  sheet['!cols'] = [
    { wch: 5 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 11 },
    { wch: 12 },
    { wch: 32 },
    { wch: 24 },
    { wch: 24 },
    { wch: 34 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Jadwal PJOK');
  XLSX.writeFile(workbook, 'Template_Import_Jadwal_PJOK.xlsx', {
    bookType: 'xlsx',
  });
}

export interface ParsedPjokScheduleImportResult {
  entries: PjokScheduleEntry[];
  skippedEmptyCount: number;
  invalidRows: Array<{
    rowNumber: number;
    dayRaw: string;
    className: string;
    reason: string;
  }>;
  totalRowsScanned: number;
}

function normalizeImportedClassName(
  rawClass: string,
  availableClasses: string[]
): string {
  const trimmed = rawClass.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const exact = availableClasses.find(
    (c) => c.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact;
  const compact = trimmed.replace(/[\s-]+/g, '').toLowerCase();
  const compactMatch = availableClasses.find(
    (c) => c.replace(/[\s-]+/g, '').toLowerCase() === compact
  );
  if (compactMatch) return compactMatch;
  const numericGrade = /^(7|8|9)\s*([a-z])$/i.exec(trimmed);
  if (numericGrade) {
    const roman =
      numericGrade[1] === '7'
        ? 'VII'
        : numericGrade[1] === '8'
          ? 'VIII'
          : 'IX';
    const candidate = `${roman} ${numericGrade[2].toUpperCase()}`;
    const romanMatch = availableClasses.find(
      (c) => c.trim().toLowerCase() === candidate.toLowerCase()
    );
    return romanMatch ?? candidate;
  }
  return trimmed;
}

export async function parsePjokScheduleSpreadsheetFile(
  file: File,
  options?: {
    availableClasses?: string[];
    defaultTeacherName?: string;
  }
): Promise<ParsedPjokScheduleImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = readWorkbookFromBuffer(buffer, file.name);
  const preferredSheetName =
    workbook.SheetNames.find((s) => /jadwal|schedule|pjok/i.test(s)) ||
    workbook.SheetNames[0];

  if (!preferredSheetName || !workbook.Sheets[preferredSheetName]) {
    return {
      entries: [],
      skippedEmptyCount: 0,
      invalidRows: [],
      totalRowsScanned: 0,
    };
  }

  const rawRows = extractRowsDetectingHeader(workbook.Sheets[preferredSheetName]);
  const availableClasses = options?.availableClasses ?? [];
  const defaultTeacher = options?.defaultTeacherName ?? '';
  const parsedEntries: PjokScheduleEntry[] = [];
  const invalidRows: ParsedPjokScheduleImportResult['invalidRows'] = [];
  let skippedEmptyCount = 0;
  const nowIso = new Date().toISOString();

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2;
    const lookup = buildNormalizedRowLookup(row);

    const dayRaw = String(
      pickLookupValue(lookup, ['hari', 'day', 'haripelajaran']) ?? ''
    ).trim();
    const classRaw = String(
      pickLookupValue(lookup, ['kelas', 'classname', 'class', 'rombel']) ?? ''
    ).trim();
    const periodRaw = String(
      pickLookupValue(lookup, ['jamke', 'jam', 'jp', 'period', 'sesi']) ?? ''
    ).trim();
    const startRaw = pickLookupValue(lookup, [
      'jammulai',
      'mulai',
      'starttime',
      'waktu',
      'jamawal',
    ]);
    const endRaw = pickLookupValue(lookup, [
      'jamselesai',
      'selesai',
      'endtime',
      'jamakhir',
    ]);
    const topicRaw = String(
      pickLookupValue(lookup, [
        'materifokus',
        'materi',
        'topik',
        'topic',
        'pokokbahasan',
      ]) ?? ''
    ).trim();
    const venueRaw = String(
      pickLookupValue(lookup, [
        'lokasilapangan',
        'lokasi',
        'lapangan',
        'tempat',
        'venue',
        'ruang',
      ]) ?? ''
    ).trim();
    const teacherRaw = String(
      pickLookupValue(lookup, [
        'gurupengajar',
        'guru',
        'pengajar',
        'teacher',
      ]) ?? ''
    ).trim();
    const notesRaw = String(
      pickLookupValue(lookup, ['catatan', 'keterangan', 'notes']) ?? ''
    ).trim();

    if (!dayRaw && !classRaw && startRaw === undefined && !topicRaw) {
      skippedEmptyCount += 1;
      return;
    }

    const day = normalizePjokScheduleDay(dayRaw);
    const className = normalizeImportedClassName(classRaw, availableClasses);

    if (!day) {
      invalidRows.push({
        rowNumber,
        dayRaw,
        className: classRaw,
        reason: 'Kolom Hari tidak valid (gunakan Senin–Sabtu).',
      });
      return;
    }
    if (!className) {
      invalidRows.push({
        rowNumber,
        dayRaw,
        className: classRaw,
        reason: 'Kolom Kelas masih kosong.',
      });
      return;
    }

    let startTime = normalizeScheduleTime(startRaw, '');
    let endTime = normalizeScheduleTime(endRaw, '');

    // Handle combined time range in startRaw e.g. "07:00 - 08:20"
    if (!endTime && typeof startRaw === 'string') {
      const rangeMatch =
        /(\d{1,2}[:.]\d{2})\s*[-–s/d]+\s*(\d{1,2}[:.]\d{2})/i.exec(startRaw);
      if (rangeMatch) {
        startTime = normalizeScheduleTime(rangeMatch[1], '07:00');
        endTime = normalizeScheduleTime(rangeMatch[2], '08:20');
      }
    }

    if (!startTime) startTime = '07:00';
    if (!endTime) endTime = '08:20';

    const slug = className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    parsedEntries.push({
      id: `sch-imp-${slug}-${day.toLowerCase()}-${idx}-${Date.now().toString(36)}`,
      className,
      day,
      periodLabel: periodRaw || 'Jam ke-1–2',
      startTime,
      endTime,
      ...(topicRaw ? { materialTopic: topicRaw.slice(0, 140) } : {}),
      ...(venueRaw ? { venue: venueRaw.slice(0, 80) } : {}),
      ...(teacherRaw || defaultTeacher
        ? { teacherName: (teacherRaw || defaultTeacher).slice(0, 120) }
        : {}),
      ...(notesRaw ? { notes: notesRaw.slice(0, 240) } : {}),
      updatedAt: nowIso,
    });
  });

  return {
    entries: sortPjokScheduleEntries(parsedEntries),
    skippedEmptyCount,
    invalidRows,
    totalRowsScanned: rawRows.length,
  };
}
