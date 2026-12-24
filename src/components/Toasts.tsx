import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex animate-fade-in items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${
            t.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-950/90 text-emerald-100'
              : t.type === 'error'
                ? 'border-red-500/30 bg-red-950/90 text-red-100'
                : 'border-stone-600/50 bg-stone-900/95 text-stone-100'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
          {t.type === 'error' && <XCircle className="h-4 w-4 shrink-0 text-red-400" />}
          {t.type === 'info' && <Info className="h-4 w-4 shrink-0 text-amber-400" />}
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismissToast(t.id)} className="text-stone-400 hover:text-stone-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
