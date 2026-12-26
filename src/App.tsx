import { BookOpen, Bot, Newspaper, Sparkles } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import AuthModal from './components/AuthModal';
import UserArchiveModal from './components/UserArchiveModal';
import AdminPanelModal from './components/AdminPanelModal';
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
  const { activeTab, setActiveTab, assistantOpen, openAssistant } = useApp();

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-24 lg:px-6">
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
      </main>

      {/* Sağ alt yüzen AI Asistan simgesi (kapalıyken) */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={openAssistant}
          title="AI Asistan & Görsel Stüdyosu"
          aria-label="AI Asistanı Aç"
          className="group fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 shadow-2xl shadow-black/70 ring-2 ring-amber-300/40 transition duration-200 hover:scale-105 hover:from-amber-300 hover:to-amber-500"
        >
          <Bot className="h-6 w-6 transition group-hover:scale-110" />
          <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-stone-950 text-amber-300 ring-1 ring-amber-400/50">
            <Sparkles className="h-3 w-3" />
          </span>
        </button>
      )}

      {/* Açılır AI Asistan penceresi (sohbet geçmişi korunması için bağlı kalır) */}
      <div
        className={
          assistantOpen
            ? 'fixed bottom-4 right-4 z-40 h-[min(640px,calc(100vh-88px))] w-[min(410px,calc(100vw-32px))] animate-fade-in shadow-2xl shadow-black/80'
            : 'hidden'
        }
      >
        <RightAiAssistant />
      </div>

      <footer className="mx-auto max-w-[1440px] px-6 pb-8 pt-2 text-center text-xs text-stone-600">
        Zaman Kalemi · Google Gemini &amp; Wikimedia açık arşiviyle güçlendirilmiştir · Yapay zekâ çıktıları hata içerebilir.
      </footer>

      <AuthModal />
      <UserArchiveModal />
      <AdminPanelModal />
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
