import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Send,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  readLocalFutsalRegistrations,
  tryJsonApiFetch,
  upsertLocalFutsalRegistration,
} from '../lib/cloudAdminOperations.ts';
import { submitFutsalRegistrationToCloud } from '../lib/cloudStore.ts';
import type {
  FutsalGenderCategory,
  FutsalRegistrationRecord,
} from '../types.ts';
import { DEFAULT_CLASSES } from '../utils/athleteAnalytics.ts';

interface FutsalRegistrationViewProps {
  schoolName: string;
  teacherName: string;
  availableClasses: string[];
  initialName?: string;
  initialClass?: string;
  initialCategory?: FutsalGenderCategory;
  backLabel?: string;
  onBackToDashboard: () => void;
}

export function FutsalRegistrationView({
  schoolName,
  teacherName,
  availableClasses,
  initialName = '',
  initialClass = '',
  initialCategory = 'Putra',
  backLabel = 'Kembali ke Beranda',
  onBackToDashboard,
}: FutsalRegistrationViewProps) {
  const classOptions = useMemo(() => {
    const base =
      availableClasses.length > 0 ? availableClasses : DEFAULT_CLASSES;
    return Array.from(new Set(base.map((c) => c.trim()).filter(Boolean)));
  }, [availableClasses]);

  const initialInList = Boolean(initialClass && classOptions.includes(initialClass));
  const [fullName, setFullName] = useState(initialName);
  const [selectedClassOption, setSelectedClassOption] = useState<string>(
    initialClass
      ? initialInList
        ? initialClass
        : '__CUSTOM__'
      : classOptions[0] || 'VII A'
  );
  const [customClass, setCustomClass] = useState(
    initialClass && !initialInList ? initialClass : ''
  );
  const [category, setCategory] =
    useState<FutsalGenderCategory>(initialCategory);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] =
    useState<FutsalRegistrationRecord | null>(null);

  const effectiveClassName =
    selectedClassOption === '__CUSTOM__'
      ? customClass.trim()
      : selectedClassOption.trim();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = fullName.replace(/\s+/g, ' ').trim();
    const cleanClass = effectiveClassName.replace(/\s+/g, ' ').trim();

    if (cleanName.length < 2) {
      setErrorMsg('Nama Lengkap wajib diisi minimal 2 huruf.');
      return;
    }
    if (!cleanClass) {
      setErrorMsg('Kelas wajib dipilih atau diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const candidateId = `fut_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      const apiRes = await tryJsonApiFetch<{
        ok?: boolean;
        error?: string;
        registration?: FutsalRegistrationRecord;
      }>('/api/public/futsal-registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: candidateId,
          fullName: cleanName,
          className: cleanClass,
          category,
        }),
      });

      let savedRecord: FutsalRegistrationRecord;
      if (apiRes.reachable) {
        if (!apiRes.ok || !apiRes.data?.registration) {
          setErrorMsg(
            apiRes.data?.error ||
              'Gagal menyimpan pendaftaran ekstrakurikuler Futsal.'
          );
          return;
        }
        savedRecord = apiRes.data.registration;
      } else {
        const localExisting = readLocalFutsalRegistrations();
        const duplicate = localExisting.find(
          (item) =>
            item.fullName.toLowerCase() === cleanName.toLowerCase() &&
            item.className.toLowerCase() === cleanClass.toLowerCase()
        );
        if (duplicate) {
          setErrorMsg(
            `${cleanName} (${cleanClass}) sudah terdaftar pada Ekstrakurikuler Futsal (${duplicate.category}).`
          );
          return;
        }
        const nowIso = new Date().toISOString();
        savedRecord = {
          id: candidateId,
          fullName: cleanName,
          className: cleanClass,
          category,
          source: 'public_form',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }

      upsertLocalFutsalRegistration(savedRecord);
      await submitFutsalRegistrationToCloud(savedRecord);
      setSubmittedRecord(savedRecord);
    } catch {
      setErrorMsg(
        'Terjadi kendala saat mengirim formulir. Silakan coba kembali.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForAnother() {
    setSubmittedRecord(null);
    setErrorMsg(null);
    setFullName('');
    setCustomClass('');
    setSelectedClassOption(classOptions[0] || 'VII A');
    setCategory('Putra');
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </button>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-900 px-6 py-6 text-white sm:px-8">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <Trophy className="h-4 w-4" />
            <span>Ekstrakurikuler Olahraga · {schoolName}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Formulir Pendataan Ekstrakurikuler Futsal
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
            Silakan lengkapi data di bawah ini untuk pendataan peserta
            ekstrakurikuler Futsal (Tim Putra &amp; Tim Putri). Data pengisian
            otomatis masuk ke database pembina ({teacherName}).
          </p>
        </div>

        {submittedRecord ? (
          <div className="p-6 sm:p-8">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Pendataan Berhasil Dikirim
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                    Data pendaftaran ekstrakurikuler Futsal Anda telah tercatat
                    di database Admin Guru PJOK.
                  </p>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-emerald-200/80 bg-white p-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="font-medium text-slate-500">Nama Lengkap</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {submittedRecord.fullName}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Kelas</dt>
                  <dd className="mt-1 font-mono font-semibold text-slate-900">
                    {submittedRecord.className}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Kategori Tim</dt>
                  <dd className="mt-1 font-semibold text-emerald-700">
                    Futsal {submittedRecord.category}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleResetForAnother}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <UserPlus className="h-4 w-4" />
                <span>Daftar Peserta Lain</span>
              </button>
              <button
                type="button"
                onClick={onBackToDashboard}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <span>{backLabel}</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6 p-6 sm:p-8">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="futsal-full-name"
                className="block text-xs font-semibold text-slate-800 sm:text-sm"
              >
                Nama Lengkap <span className="text-red-600">*</span>
              </label>
              <input
                id="futsal-full-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzan Pratama"
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="futsal-class-select"
                className="block text-xs font-semibold text-slate-800 sm:text-sm"
              >
                Kelas <span className="text-red-600">*</span>
              </label>
              <select
                id="futsal-class-select"
                value={selectedClassOption}
                onChange={(e) => setSelectedClassOption(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
                <option value="__CUSTOM__">Lainnya (Ketik Kelas Manual)</option>
              </select>

              {selectedClassOption === '__CUSTOM__' && (
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={customClass}
                  onChange={(e) => setCustomClass(e.target.value)}
                  placeholder="Ketik kelas, misal: VII J"
                  aria-label="Ketik kelas manual"
                  className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-800 sm:text-sm">
                Putra / Putri <span className="text-red-600">*</span>
              </span>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {(['Putra', 'Putri'] as const).map((option) => {
                  const selected = category === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setCategory(option)}
                      aria-pressed={selected}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3.5 text-sm font-semibold transition-colors ${
                        selected
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <ClipboardCheck
                        className={`h-4 w-4 ${
                          selected ? 'text-white' : 'text-slate-400'
                        }`}
                      />
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <p className="text-xs text-slate-500">
                Pastikan nama lengkap dan kelas sudah benar sebelum mengirim.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                <span>
                  {submitting ? 'Mengirim Data...' : 'Kirim Pendataan Futsal'}
                </span>
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
