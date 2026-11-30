import { EyeOff, Maximize2 } from 'lucide-react';

interface LockdownPrivacyCurtainProps {
  visible: boolean;
  title?: string;
  reason?: string;
  buttonLabel?: string;
  onResume: () => void;
}

export function LockdownPrivacyCurtain({
  visible,
  title = 'Layar Konten Dikunci',
  reason,
  buttonLabel = 'Masuk Full Screen & Lanjutkan',
  onResume,
}: LockdownPrivacyCurtainProps) {
  if (!visible) return null;

  return (
    <div
      className="exam-no-print fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 p-6 text-white"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
          <EyeOff className="h-6 w-6" />
        </div>
        <h3 className="mt-4 font-display text-lg font-bold">{title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {reason ||
            'Aktivitas berpindah tab, keluar layar penuh, atau percobaan tangkapan layar terdeteksi.'}
        </p>
        <button
          type="button"
          onClick={onResume}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400"
        >
          <Maximize2 className="h-4 w-4" />
          <span>{buttonLabel}</span>
        </button>
      </div>
    </div>
  );
}
