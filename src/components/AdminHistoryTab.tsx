import {
  AlertTriangle,
  Clock,
  Eye,
  History,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ChangeHistoryEntry, ChangeHistoryScope } from '../types.ts';
import {
  CHANGE_HISTORY_SCOPE_LABELS,
  describeSnapshotContents,
} from '../utils/changeHistory.ts';

interface AdminHistoryTabProps {
  history: ChangeHistoryEntry[];
  restoringId: string | null;
  onRestore: (entry: ChangeHistoryEntry) => Promise<{ ok: boolean; error?: string }>;
  onDeleteEntry: (id: string) => Promise<{ ok: boolean; error?: string }>;
}

const SCOPE_BADGE_CLASSES: Record<ChangeHistoryScope, string> = {
  settings: 'bg-slate-100 text-slate-700 border-slate-200',
  curriculum: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  grades: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  students: 'bg-sky-50 text-sky-700 border-sky-200',
  attendance: 'bg-teal-50 text-teal-700 border-teal-200',
  tkj: 'bg-rose-50 text-rose-700 border-rose-200',
  schedule: 'bg-amber-50 text-amber-800 border-amber-200',
  agendas: 'bg-orange-50 text-orange-800 border-orange-200',
  resources: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  lms: 'bg-violet-50 text-violet-700 border-violet-200',
  exam: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  futsal: 'bg-lime-50 text-lime-800 border-lime-200',
  achievements: 'bg-amber-50 text-amber-800 border-amber-200',
  full: 'bg-slate-900 text-white border-slate-900',
  restore: 'bg-emerald-600 text-white border-emerald-600',
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminHistoryTab({
  history,
  restoringId,
  onRestore,
  onDeleteEntry,
}: AdminHistoryTabProps) {
  const [scopeFilter, setScopeFilter] = useState<'ALL' | ChangeHistoryScope>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewEntry, setPreviewEntry] = useState<ChangeHistoryEntry | null>(null);
  const [confirmEntry, setConfirmEntry] = useState<ChangeHistoryEntry | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (scopeFilter !== 'ALL' && item.scope !== scopeFilter) return false;
      if (q) {
        const hay = `${item.action} ${item.summary} ${item.actor} ${CHANGE_HISTORY_SCOPE_LABELS[item.scope]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, scopeFilter, searchQuery]);

  const stats = useMemo(
    () => ({
      total: history.length,
      restorable: history.filter((h) => h.restorable).length,
      restoresCount: history.filter((h) => h.scope === 'restore').length,
    }),
    [history]
  );

  async function handleConfirmRestore() {
    if (!confirmEntry) return;
    setRestoreError(null);
    const res = await onRestore(confirmEntry);
    if (!res.ok) {
      setRestoreError(res.error || 'Gagal mengembalikan data ke kondisi sebelumnya.');
      return;
    }
    setConfirmEntry(null);
    setPreviewEntry(null);
  }

  return (
    <div className="mt-6 space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
              Audit & Pemulihan Data
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
              Riwayat Semua Perubahan
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Setiap perubahan nilai, siswa, absensi, jadwal, agenda, pengaturan, dan sumber ajar dicatat otomatis beserta salinan sebelum diedit agar dapat dikembalikan kapan saja.
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Backup otomatis sebelum restore</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Total Log
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-emerald-700 uppercase">
              Dapat Dipulihkan
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-900">
              {stats.restorable}
            </p>
          </div>
          <div className="rounded-xl border border-sky-200/70 bg-sky-50/70 px-3.5 py-2.5">
            <span className="text-[10px] font-bold tracking-wider text-sky-700 uppercase">
              Riwayat Restore
            </span>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-sky-900">
              {stats.restoresCount}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari tindakan, deskripsi, atau nama guru..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value as 'ALL' | ChangeHistoryScope)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
        >
          <option value="ALL">Semua Kategori</option>
          {(Object.keys(CHANGE_HISTORY_SCOPE_LABELS) as ChangeHistoryScope[]).map((s) => (
            <option key={s} value={s}>
              {CHANGE_HISTORY_SCOPE_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {/* Timeline List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <History className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Belum ada riwayat perubahan yang tercatat
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Setiap kali Anda mengedit atau menambah data pada panel admin, riwayatnya akan otomatis muncul di sini dan dapat dipulihkan.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const isRestoringThis = restoringId === entry.id;
            return (
              <div
                key={entry.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${SCOPE_BADGE_CLASSES[entry.scope]}`}
                    >
                      {CHANGE_HISTORY_SCOPE_LABELS[entry.scope]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Clock className="h-3 w-3" />
                      {formatTimestamp(entry.timestamp)}
                    </span>
                    {typeof entry.entityCount === 'number' && entry.entityCount > 0 && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                        {entry.entityCount} item
                      </span>
                    )}
                  </div>

                  <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900">
                    {entry.action}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">{entry.summary}</p>
                  <p className="mt-1 text-[10px] text-slate-400">Oleh: {entry.actor}</p>
                  {entry.note && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{entry.note}</span>
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {entry.restorable && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewEntry(entry)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Detail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreError(null);
                          setConfirmEntry(entry);
                        }}
                        disabled={Boolean(restoringId)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {isRestoringThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        <span>Kembalikan</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDeleteEntry(entry.id)}
                    disabled={Boolean(restoringId)}
                    title="Hapus entri riwayat ini"
                    className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pratinjau Pemulihan Data
                </h3>
                <p className="text-[11px] text-slate-500">
                  {formatTimestamp(previewEntry.timestamp)} · {previewEntry.action}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <p className="text-slate-700">{previewEntry.summary}</p>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Data Yang Akan Dikembalikan ke Kondisi Sebelumnya:
                </p>
                <ul className="space-y-1 text-slate-700">
                  {describeSnapshotContents(previewEntry).map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEntry(previewEntry);
                  setRestoreError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Pulihkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Konfirmasi Pengembalian Data
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Anda akan mengembalikan data ke kondisi sebelum perubahan{' '}
                  <strong className="text-slate-900">“{confirmEntry.action}”</strong> (
                  {formatTimestamp(confirmEntry.timestamp)}).
                </p>
                <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                  Kondisi saat ini akan otomatis dicadangkan sebagai entri riwayat baru, sehingga Anda tetap bisa membatalkan pemulihan ini.
                </p>
              </div>
            </div>

            {restoreError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {restoreError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmEntry(null)}
                disabled={Boolean(restoringId)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={Boolean(restoringId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {restoringId === confirmEntry.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                <span>Ya, Kembalikan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
