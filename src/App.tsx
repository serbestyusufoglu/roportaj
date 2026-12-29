import { Bot, Sparkles } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import AuthModal from './components/AuthModal';
import UserArchiveModal from './components/UserArchiveModal';
import AdminPanelModal from './components/AdminPanelModal';
import Toasts from './components/Toasts';
import HistoricalInterview from './components/HistoricalInterview';
import RightAiAssistant from './components/RightAiAssistant';

function Shell() {
  const { assistantOpen, openAssistant } = useApp();

  return (
    <div className="min-h-screen">
      <Header />

      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-24 lg:px-6">
        <HistoricalInterview />
      </main>

      {/* Sağ alt yüzen AI Asistan simgesi (kapalıyken) */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={openAssistant}
          title="AI Asistan"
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
        Rodin&apos;in Zaman Kalemi · Yapay zekâ çıktıları hata içerebilir.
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
