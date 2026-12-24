import JSZip from 'jszip';
import {
  CreditCard,
  Download,
  FolderArchive,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SchoolSettings, StudentRecord } from '../types.ts';
import {
  buildStudentIdCardFilename,
  renderStudentIdCardDataUrl,
  type IdCardFormat,
  type IdCardOrientation,
  type IdCardTheme,
} from '../utils/idCardCanvas.ts';

interface StudentIdCardModalProps {
  student: StudentRecord;
  studentsList: StudentRecord[];
  allStudents?: StudentRecord[];
  settings: SchoolSettings;
  onSelectStudent?: (nextStudent: StudentRecord) => void;
  onClose: () => void;
  /** When true (student portal), hides the student switcher and bulk ZIP downloads. */
  singleStudentMode?: boolean;
}

export function StudentIdCardModal({
  student,
  studentsList,
  allStudents,
  settings,
  onSelectStudent,
  onClose,
  singleStudentMode = false,
}: StudentIdCardModalProps) {
  const [orientation, setOrientation] = useState<IdCardOrientation>('vertical');
  const [theme, setTheme] = useState<IdCardTheme>('light');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [renderingPreview, setRenderingPreview] = useState<boolean>(true);
  const [downloadingFormat, setDownloadingFormat] =
    useState<IdCardFormat | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    phase: 'rendering' | 'zipping';
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const batchCancelRef = useRef(false);

  const completeStudentsList = useMemo(
    () => (allStudents && allStudents.length > 0 ? allStudents : studentsList),
    [allStudents, studentsList]
  );

  useEffect(() => {
    return () => {
      batchCancelRef.current = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setRenderingPreview(true);
    setErrorMsg(null);

    renderStudentIdCardDataUrl({
      student,
      settings,
      orientation,
      theme,
      format: 'png',
    })
      .then((url) => {
        if (!cancelled) {
          setPreviewUrl(url);
          setRenderingPreview(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal merender pratinjau ID Card.'
          );
          setRenderingPreview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [student, settings, orientation, theme]);

  async function handleDownload(format: IdCardFormat) {
    setDownloadingFormat(format);
    setErrorMsg(null);
    try {
      const dataUrl = await renderStudentIdCardDataUrl({
        student,
        settings,
        orientation,
        theme,
        format,
      });
      const filename = buildStudentIdCardFilename(student, orientation, format);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengunduh file ID Card.'
      );
    } finally {
      setDownloadingFormat(null);
    }
  }

  async function handleDownloadAllZip(
    targetList: StudentRecord[],
    scopeSlug: string
  ) {
    if (targetList.length === 0) return;
    batchCancelRef.current = false;
    setErrorMsg(null);

    const sorted = [...targetList].sort((a, b) => {
      const clsCmp = a.className.localeCompare(b.className);
      if (clsCmp !== 0) return clsCmp;
      return a.name.localeCompare(b.name);
    });

    setBatchProgress({
      current: 0,
      total: sorted.length,
      phase: 'rendering',
    });

    try {
      const zip = new JSZip();
      const usedPaths = new Set<string>();

      for (let i = 0; i < sorted.length; i++) {
        if (batchCancelRef.current) {
          setBatchProgress(null);
          return;
        }
        const stu = sorted[i];
        const dataUrl = await renderStudentIdCardDataUrl({
          student: stu,
          settings,
          orientation,
          theme,
          format: 'png',
        });
        const base64 = dataUrl.split(',')[1] || '';
        const folderName =
          stu.className.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Umum';
        const baseFilename = buildStudentIdCardFilename(
          stu,
          orientation,
          'png'
        );
        let zipEntryPath = `${folderName}/${baseFilename}`;
        if (usedPaths.has(zipEntryPath)) {
          zipEntryPath = `${folderName}/${i + 1}_${baseFilename}`;
        }
        usedPaths.add(zipEntryPath);
        zip.file(zipEntryPath, base64, { base64: true });

        setBatchProgress({
          current: i + 1,
          total: sorted.length,
          phase: 'rendering',
        });

        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      if (batchCancelRef.current) {
        setBatchProgress(null);
        return;
      }

      setBatchProgress({
        current: sorted.length,
        total: sorted.length,
        phase: 'zipping',
      });

      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      if (batchCancelRef.current) {
        setBatchProgress(null);
        return;
      }

      const orientLabel =
        orientation === 'vertical' ? 'Vertikal' : 'Horizontal';
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const zipName = `ID_Card_Siswa_${orientLabel}_PNG_${scopeSlug}_${dateStr}.zip`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal membuat arsip ZIP ID Card semua siswa.'
      );
    } finally {
      setBatchProgress(null);
    }
  }

  const isBusy =
    renderingPreview || downloadingFormat !== null || batchProgress !== null;
  const hasFilteredSubset =
    studentsList.length > 1 &&
    studentsList.length < completeStudentsList.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="id-card-modal-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 shrink-0 text-emerald-600" />
              <h3
                id="id-card-modal-title"
                className="font-display text-base font-bold text-slate-900 sm:text-lg"
              >
                Generator ID Card Siswa
              </h3>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {student.name} · {student.className} · NISN{' '}
              <span className="font-mono tabular-nums">{student.nis}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              batchCancelRef.current = true;
              onClose();
            }}
            aria-label="Tutup generator ID Card"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Control Toolbar */}
        <div className={`flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 lg:flex-row lg:items-center ${singleStudentMode ? 'lg:justify-center' : 'lg:justify-between'}`}>
          {/* Student Switcher (Admin only) */}
          {!singleStudentMode && (
            <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
              <label
                htmlFor="id-card-student-select"
                className="shrink-0 text-xs font-semibold text-slate-600"
              >
                Pilih Siswa
              </label>
              <select
                id="id-card-student-select"
                value={student.id}
                disabled={batchProgress !== null}
                onChange={(e) => {
                  const found = completeStudentsList.find(
                    (item) => item.id === e.target.value
                  );
                  if (found && onSelectStudent) onSelectStudent(found);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none disabled:opacity-60 lg:max-w-xs"
              >
                {studentsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.className} — {s.name} ({s.nis})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Orientation & Theme Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Orientation Segmented Control */}
            <div
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
              role="group"
              aria-label="Orientasi ID Card"
            >
              <button
                type="button"
                disabled={batchProgress !== null}
                onClick={() => setOrientation('vertical')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                  orientation === 'vertical'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RectangleVertical className="h-3.5 w-3.5" />
                <span>Vertikal</span>
              </button>
              <button
                type="button"
                disabled={batchProgress !== null}
                onClick={() => setOrientation('horizontal')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                  orientation === 'horizontal'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RectangleHorizontal className="h-3.5 w-3.5" />
                <span>Horizontal</span>
              </button>
            </div>

            {/* Sporty Theme Segmented Control */}
            <div
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
              role="group"
              aria-label="Tema desain ID Card"
            >
              <button
                type="button"
                disabled={batchProgress !== null}
                onClick={() => setTheme('light')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                  theme === 'light'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Putih Sporty
              </button>
              <button
                type="button"
                disabled={batchProgress !== null}
                onClick={() => setTheme('dark')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                  theme === 'dark'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Carbon Gelap
              </button>
            </div>
          </div>
        </div>

        {/* Batch ZIP Progress Banner */}
        {batchProgress && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                <span>
                  {batchProgress.phase === 'zipping'
                    ? 'Mengemas file PNG ke arsip .ZIP...'
                    : `Membuat ID Card PNG (${batchProgress.current} / ${batchProgress.total} siswa)...`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  batchCancelRef.current = true;
                }}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Batal
              </button>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200">
              <div
                className="h-full bg-emerald-600 transition-all duration-150"
                style={{
                  width: `${Math.round(
                    (batchProgress.current / Math.max(1, batchProgress.total)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Live Card Preview Stage */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex min-h-[340px] items-center justify-center">
            {renderingPreview && !previewUrl ? (
              <div className="flex flex-col items-center gap-2 text-slate-500">
                <RefreshCw className="h-6 w-6 animate-spin text-emerald-600" />
                <span className="text-xs font-medium">
                  Menyiapkan desain ID Card...
                </span>
              </div>
            ) : previewUrl ? (
              <div
                className={`relative overflow-hidden rounded-2xl border border-slate-300/80 shadow-xl transition-opacity duration-150 ${
                  renderingPreview ? 'opacity-65' : 'opacity-100'
                } ${
                  orientation === 'vertical'
                    ? 'w-full max-w-[300px] sm:max-w-[330px]'
                    : 'w-full max-w-[660px]'
                }`}
              >
                <img
                  src={previewUrl}
                  alt={`Pratinjau ID Card ${orientation} ${student.name}`}
                  className="block h-auto w-full select-none"
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Bottom Download Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-white px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
            {orientation === 'vertical'
              ? 'Resolusi 640 × 1012 px (Vertikal)'
              : 'Resolusi 1012 × 640 px (Horizontal)'}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!singleStudentMode && hasFilteredSubset && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadAllZip(studentsList, 'Sesuai_Filter')
                }
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 whitespace-nowrap shrink-0 transition-colors hover:bg-emerald-100 disabled:opacity-50"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                <span>Download Filter ({studentsList.length} PNG · .ZIP)</span>
              </button>
            )}
            {!singleStudentMode && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadAllZip(completeStudentsList, 'Semua_Siswa')
                }
                disabled={isBusy || completeStudentsList.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                <span>
                  Download Semua ({completeStudentsList.length} PNG · .ZIP)
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDownload('jpeg')}
              disabled={isBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {downloadingFormat === 'jpeg'
                  ? 'Mengunduh...'
                  : 'Download JPEG'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('png')}
              disabled={isBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {downloadingFormat === 'png' ? 'Mengunduh...' : 'Download PNG'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
