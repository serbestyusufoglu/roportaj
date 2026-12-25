import { useState } from 'react';
import { BookOpen, FolderOpen, LogOut, Newspaper, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GENRE_LABELS } from '../data/story';

export default function UserArchiveModal() {
  const {
    user,
    archiveOpen,
    closeArchive,
    logout,
    savedStories,
    savedNewspapers,
    loadStoryFromArchive,
    loadNewspaperFromArchive,
    removeStoryFromArchive,
    removeNewspaperFromArchive,
  } = useApp();

  const [tab, setTab] = useState<'stories' | 'newspapers'>('stories');

  if (!archiveOpen || !user) return null;

  const providerLabel =
    user.provider === 'google'
      ? 'Google Hesabı'
      : user.provider === 'password'
        ? 'Firebase Üyeliği'
        : 'Yerel Hesap';

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={closeArchive} />
      <div className="relative flex max-h-[88vh] w-full max-w-2xl animate-fade-in flex-col overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-900 shadow-2xl shadow-black/70">
        <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-orange-600" />

        {/* Kullanıcı üst bilgisi */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-full object-cover ring-2 ring-amber-400/50"
              />
            ) : (
              <div className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 font-display text-base font-bold text-stone-950">
                {user.displayName.slice(0, 2).toLocaleUpperCase('tr-TR')}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-stone-50">{user.displayName}</h2>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  {providerLabel}
                </span>
              </div>
              <p className="text-xs text-stone-400">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => void logout()} className="btn-ghost px-3 py-1.5 text-xs text-red-300 hover:border-red-500/40">
              <LogOut className="h-3.5 w-3.5" /> Çıkış Yap
            </button>
            <button onClick={closeArchive} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sekmeler */}
        <div className="grid grid-cols-2 gap-1 border-b border-stone-800 bg-stone-950/60 p-2">
          <button
            onClick={() => setTab('stories')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition ${
              tab === 'stories' ? 'bg-stone-800 text-amber-200 ring-1 ring-amber-500/30' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Kayıtlı Hikâyelerim ({savedStories.length})</span>
          </button>
          <button
            onClick={() => setTab('newspapers')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition ${
              tab === 'newspapers' ? 'bg-stone-800 text-amber-200 ring-1 ring-amber-500/30' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Newspaper className="h-4 w-4" />
            <span>Kayıtlı Gazetelerim ({savedNewspapers.length})</span>
          </button>
        </div>

        {/* Liste */}
        <div className="thin-scroll flex-1 overflow-y-auto p-5">
          {tab === 'stories' ? (
            savedStories.length === 0 ? (
              <div className="py-12 text-center text-sm text-stone-400">
                Henüz kayıtlı bir hikâyeniz yok. Hikâye oluşturduktan sonra <strong>"Arşivime Kaydet"</strong> butonuna basarak buraya ekleyebilirsiniz.
              </div>
            ) : (
              <div className="space-y-2.5">
                {savedStories.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 transition hover:border-amber-500/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                          {GENRE_LABELS[item.input.genre]}
                        </span>
                        <span className="text-[11px] text-stone-500">{formatDate(item.createdAt)}</span>
                      </div>
                      <h3 className="mt-1 truncate font-display text-base font-semibold text-stone-100">{item.title}</h3>
                      <p className="mt-0.5 line-clamp-1 text-xs text-stone-400">{item.paragraphs[0]}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button onClick={() => loadStoryFromArchive(item)} className="btn-primary px-3 py-1.5 text-xs">
                        <FolderOpen className="h-3.5 w-3.5" /> Aç
                      </button>
                      <button
                        onClick={() => removeStoryFromArchive(item.id)}
                        className="btn-ghost p-2 text-stone-400 hover:text-red-300"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : savedNewspapers.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">
              Henüz kayıtlı bir gazete ekiniz yok. Gazete baskısı oluşturduktan sonra <strong>"Arşivime Kaydet"</strong> butonuna basarak buraya ekleyebilirsiniz.
            </div>
          ) : (
            <div className="space-y-2.5">
              {savedNewspapers.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 transition hover:border-amber-500/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        {item.newspaper.newspaperName}
                      </span>
                      <span className="text-[11px] text-stone-400">{item.persona.name}</span>
                      <span className="text-[11px] text-stone-500">· {formatDate(item.createdAt)}</span>
                    </div>
                    <h3 className="mt-1 truncate font-display text-base font-semibold text-stone-100">
                      {item.newspaper.headline}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-stone-400">{item.newspaper.subheadline}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button onClick={() => loadNewspaperFromArchive(item)} className="btn-primary px-3 py-1.5 text-xs">
                      <FolderOpen className="h-3.5 w-3.5" /> Aç
                    </button>
                    <button
                      onClick={() => removeNewspaperFromArchive(item.id)}
                      className="btn-ghost p-2 text-stone-400 hover:text-red-300"
                      title="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
