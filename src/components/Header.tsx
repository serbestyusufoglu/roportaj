import { Bookmark, Feather, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Header() {
  const { keyStatus, openSettings, user, openAuth, openArchive, savedStories, savedNewspapers } = useApp();

  const status =
    keyStatus === 'local'
      ? { dot: 'bg-emerald-400', text: 'Kişisel anahtar' }
      : keyStatus === 'env'
        ? { dot: 'bg-sky-400', text: 'Sunucu anahtarı' }
        : { dot: 'bg-amber-400 animate-pulse', text: 'Anahtar gerekli' };

  const totalSaved = savedStories.length + savedNewspapers.length;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-800/70 bg-stone-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between gap-3 px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 shadow-lg shadow-amber-900/40">
            <Feather className="h-5 w-5 text-stone-950" />
          </div>
          <div className="leading-tight">
            <h1 className="font-display text-xl font-bold tracking-wide text-stone-50">Zaman Kalemi</h1>
            <p className="hidden text-xs text-stone-400 sm:block">Yapay Zekâ Destekli Hikâye &amp; Tarih Stüdyosu</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Kimlik Doğrulama & Kullanıcı Profili */}
          {user ? (
            <button
              onClick={openArchive}
              className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-stone-900/90 px-3 py-1.5 text-sm text-stone-100 transition hover:border-amber-400/60 hover:bg-stone-800"
              title="Kişisel Arşivim ve Hesap Ayarları"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover ring-1 ring-amber-400/50"
                />
              ) : (
                <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 font-display text-xs font-bold text-stone-950">
                  {user.displayName.slice(0, 2).toLocaleUpperCase('tr-TR')}
                </span>
              )}
              <span className="hidden max-w-[130px] truncate font-medium sm:inline">{user.displayName}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                <Bookmark className="h-3 w-3" />
                {totalSaved}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => openAuth('login')}
                className="flex items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-2 text-sm font-medium text-stone-200 transition hover:border-amber-500/50 hover:bg-stone-800"
              >
                <LogIn className="h-4 w-4 text-amber-400" />
                <span>Giriş Yap</span>
              </button>
              <button
                onClick={() => openAuth('register')}
                className="hidden items-center gap-1.5 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 px-3 py-2 text-sm font-semibold text-stone-950 shadow-md shadow-amber-950/30 transition hover:from-amber-300 hover:to-amber-500 sm:flex"
              >
                <UserPlus className="h-4 w-4" />
                <span>Kayıt Ol</span>
              </button>
            </div>
          )}

          {/* API Ayarları */}
          <button
            onClick={openSettings}
            className="group flex items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-2 text-sm text-stone-200 transition hover:border-amber-500/50 hover:bg-stone-800"
            title="API Ayarları"
          >
            <KeyRound className="h-4 w-4 text-amber-400 transition group-hover:rotate-12" />
            <span className="hidden font-medium md:inline">API Ayarları</span>
            <span className="hidden items-center gap-1.5 border-l border-stone-700 pl-2 text-xs text-stone-400 xl:flex">
              <span className={`h-2 w-2 rounded-full ${status.dot}`} />
              {status.text}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
