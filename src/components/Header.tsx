import { Feather, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Header() {
  const { keyStatus, openSettings } = useApp();

  const status =
    keyStatus === 'local'
      ? { dot: 'bg-emerald-400', text: 'Kişisel anahtar' }
      : keyStatus === 'env'
        ? { dot: 'bg-sky-400', text: 'Sunucu anahtarı' }
        : { dot: 'bg-amber-400 animate-pulse', text: 'Anahtar gerekli' };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-800/70 bg-stone-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 shadow-lg shadow-amber-900/40">
            <Feather className="h-5 w-5 text-stone-950" />
          </div>
          <div className="leading-tight">
            <h1 className="font-display text-xl font-bold tracking-wide text-stone-50">Zaman Kalemi</h1>
            <p className="hidden text-xs text-stone-400 sm:block">Yapay Zekâ Destekli Hikâye &amp; Tarih Stüdyosu</p>
          </div>
        </div>

        <button
          onClick={openSettings}
          className="group flex items-center gap-2.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-2 text-sm text-stone-200 transition hover:border-amber-500/50 hover:bg-stone-800"
          title="API Ayarları"
        >
          <KeyRound className="h-4 w-4 text-amber-400 transition group-hover:rotate-12" />
          <span className="font-medium">API Ayarları</span>
          <span className="hidden items-center gap-1.5 border-l border-stone-700 pl-2.5 text-xs text-stone-400 md:flex">
            <span className={`h-2 w-2 rounded-full ${status.dot}`} />
            {status.text}
          </span>
        </button>
      </div>
    </header>
  );
}
