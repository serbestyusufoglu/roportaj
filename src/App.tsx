import { BookOpen, Newspaper } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import ApiSettingsModal from './components/ApiSettingsModal';
import AuthModal from './components/AuthModal';
import UserArchiveModal from './components/UserArchiveModal';
import Toasts from './components/Toasts';
import StoryGenerator from './components/StoryGenerator';
import HistoricalInterview from './components/HistoricalInterview';
import RightAiAssistant from './components/RightAiAssistant';
import type { TabId } from './types';

const TABS: { id: TabId; label: string; hint: string; icon: typeof BookOpen }[] = [
  { id: 'story', label: 'Hikâye Oluşturucu', hint: 'Özgün ve edebi hikâyeler', icon: BookOpen },
  { id: 'interview', label: 'Tarihi Röportaj & Gazete', hint: 'Geçmişle söyleşi, kültür eki baskısı', icon: Newspaper },
];

function Shell() {
  const { activeTab, setActiveTab } = useApp();

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto grid max-w-[1800px] grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-10 lg:px-6">
        {/* SOL & ORTA ANA PANEL — %70 */}
        <section className="min-w-0 lg:col-span-7">
          <nav className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border border-stone-800/80 bg-stone-900/50 p-1.5">
            {TABS.map(({ id, label, hint, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left transition ${
                    active
                      ? 'bg-gradient-to-br from-amber-400/20 to-amber-600/10 text-amber-100 ring-1 ring-amber-500/40'
                      : 'text-stone-400 hover:bg-stone-800/60 hover:text-stone-200'
                  }`}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                      active ? 'bg-amber-400 text-stone-950' : 'bg-stone-800 text-stone-400'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{label}</span>
                    <span className="hidden truncate text-xs text-stone-500 sm:block">{hint}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* İki modül de bağlı kalır; sekme değişince durum kaybolmaz */}
          <div className={activeTab === 'story' ? 'block' : 'hidden'}>
            <StoryGenerator />
          </div>
          <div className={activeTab === 'interview' ? 'block' : 'hidden'}>
            <HistoricalInterview />
          </div>
        </section>

        {/* SAĞ YAN PANEL — %30, sabit AI asistanı */}
        <aside className="min-w-0 lg:col-span-3">
          <div className="h-[80vh] lg:sticky lg:top-[84px] lg:h-[calc(100vh-104px)]">
            <RightAiAssistant />
          </div>
        </aside>
      </main>

      <footer className="mx-auto max-w-[1800px] px-6 pb-6 pt-2 text-center text-xs text-stone-600">
        Zaman Kalemi · Google Gemini &amp; Wikimedia açık arşiviyle güçlendirilmiştir · Yapay zekâ çıktıları hata içerebilir.
      </footer>

      <ApiSettingsModal />
      <AuthModal />
      <UserArchiveModal />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
