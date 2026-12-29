import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  GraduationCap,
  Lightbulb,
  Loader2,
  Lock,
  LogIn,
  Mic,
  MicOff,
  Newspaper,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Square,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createCustomPersona,
  PERSONA_CATEGORIES,
  PERSONAS,
  pickRandomPersonas,
} from '../data/personas';
import {
  friendlyError,
  generateNewspaper,
  generateStudyCard,
  interviewReply,
  suggestFollowUpQuestions,
} from '../services/geminiService';
import { fetchPersonaWikiImages } from '../services/wikipediaService';
import type { ChatMessage, InterviewTone, Persona, PersonaCategory, StudyCardData } from '../types';
import { uid } from '../utils/helpers';
import {
  GUEST_MAX_INTERVIEWS,
  GUEST_MAX_QUESTIONS_PER_INTERVIEW,
  getGuestUsage,
  recordGuestInterview,
} from '../utils/guestLimits';
import NewspaperPreview from './NewspaperPreview';
import PanelDebate from './PanelDebate';
import StudyCardModal from './StudyCardModal';

const TONE_OPTIONS: { id: InterviewTone; label: string; hint: string }[] = [
  { id: 'gazeteci', label: 'Gazeteci', hint: 'Derin ve sorgulayıcı' },
  { id: 'ogrenci', label: 'Öğrenci', hint: 'Sade ve öğretici' },
  { id: 'samimi', label: 'Samimi', hint: 'Sıcak ve sohbet havasında' },
];

function Avatar({
  persona,
  photoUrl,
  size = 'md',
}: {
  persona: Persona;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls = size === 'lg' ? 'h-16 w-16 text-xl' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-12 w-12 text-sm';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={persona.name}
        crossOrigin="anonymous"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${cls} shrink-0 rounded-full object-cover object-[center_18%] shadow-lg ring-2 ring-amber-300/30`}
      />
    );
  }

  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br ${persona.gradient} ${cls} font-display font-bold text-amber-50 shadow-lg ring-2 ring-amber-200/20`}
    >
      {persona.initials}
    </div>
  );
}

const STAGES = [
  { n: 1, label: 'Kişilik Seçimi' },
  { n: 2, label: 'Röportaj Stüdyosu' },
  { n: 3, label: 'Gazete Baskısı' },
];

export default function HistoricalInterview() {
  const {
    persona,
    setPersona,
    interviewMessages: messages,
    setInterviewMessages: setMessages,
    interviewView: view,
    setInterviewView: setView,
    newspaper,
    setNewspaper,
    setNewspaperImage,
    setNewspaperImageCredit,
    user,
    openAuth,
    sendToAssistant,
    notify,
    homeNonce,
  } = useApp();

  // Mod: Birebir Röportaj vs 2 Konuklu Münazara / Panel
  const [studioMode, setStudioMode] = useState<'solo' | 'panel'>('solo');

  // Kategori filtresi ve arama
  const [selectedCategory, setSelectedCategory] = useState<'all' | PersonaCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllArchive, setShowAllArchive] = useState(false);

  // Röportaj tonu, takip soruları, sesli okuma, mikrofon, eğitim kartı
  const [tone, setTone] = useState<InterviewTone>('gazeteci');
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [studyData, setStudyData] = useState<StudyCardData | null>(null);

  const [customName, setCustomName] = useState('');
  const [customInfo, setCustomInfo] = useState('');
  const [input, setInput] = useState('');
  const [replying, setReplying] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [pressing, setPressing] = useState(false);
  const [visiblePersonas, setVisiblePersonas] = useState<Persona[]>(() => pickRandomPersonas(7));
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const [guestInterviewedIds, setGuestInterviewedIds] = useState<string[]>(() => getGuestUsage().interviewedIds);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const userCount = messages.filter((m) => m.role === 'user').length;
  const guestQuestionLimitReached = !user && userCount >= GUEST_MAX_QUESTIONS_PER_INTERVIEW;
  const canPress = userCount >= 1 && messages[messages.length - 1]?.role === 'model' && !replying && !pressing;
  const stage = view === 'select' || !persona ? 1 : view === 'studio' ? 2 : 3;

  const isFiltered = selectedCategory !== 'all' || searchQuery.trim().length > 0 || showAllArchive;

  const displayedPersonas = useMemo(() => {
    if (!isFiltered) return visiblePersonas;
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return PERSONAS.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLocaleLowerCase('tr-TR').includes(q) ||
        p.title.toLocaleLowerCase('tr-TR').includes(q) ||
        p.years.toLocaleLowerCase('tr-TR').includes(q) ||
        p.description.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [isFiltered, visiblePersonas, selectedCategory, searchQuery]);

  const shuffleVisiblePersonas = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setShowAllArchive(false);
    const prevIds = new Set(visiblePersonas.map((p) => p.id));
    setVisiblePersonas(pickRandomPersonas(7, prevIds));
  };

  // Ana sayfaya dönüldüğünde münazara/filtre/modal durumlarını sıfırla
  useEffect(() => {
    if (homeNonce === 0) return;
    setStudioMode('solo');
    setFollowUps([]);
    setStudyOpen(false);
    setStudyData(null);
    setChatError(null);
    setInput('');
  }, [homeNonce]);

  // Ekranda gösterilen konukların orijinal Vikipedi portrelerini arka planda yükle (ilk 18 kart)
  useEffect(() => {
    let cancelled = false;
    displayedPersonas.slice(0, 18).forEach((p) => {
      if (portraits[p.id]) return;
      fetchPersonaWikiImages(p).then((imgs) => {
        if (!cancelled && imgs[0]?.thumbUrl) {
          setPortraits((prev) => (prev[p.id] ? prev : { ...prev, [p.id]: imgs[0].thumbUrl }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedPersonas]);

  // Özel eklenen tarihi şahsiyetin Vikipedi portresini de getir
  useEffect(() => {
    if (!persona || portraits[persona.id]) return;
    let cancelled = false;
    fetchPersonaWikiImages(persona).then((imgs) => {
      if (!cancelled && imgs[0]?.thumbUrl) {
        setPortraits((prev) => ({ ...prev, [persona.id]: imgs[0].thumbUrl }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [persona, portraits]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, replying]);

  // Çıkış yapılırsa sesli okumayı ve mikrofonu durdur
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
  }, []);

  // Kullanıcı çıkış yaparsa üyelere özel alanları (özel kişilik / gazete baskısı) kapat
  useEffect(() => {
    if (!user) {
      if (persona?.isCustom) {
        setPersona(null);
        setMessages([]);
        setView('select');
      } else if (view === 'newspaper') {
        setView('studio');
      }
    }
  }, [user, persona, view, setPersona, setMessages, setView]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingMsgId(null);
  };

  const toggleSpeakMessage = (id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('Tarayıcınız sesli okuma özelliğini desteklemiyor.', 'info');
      return;
    }
    if (playingMsgId === id) {
      stopSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'tr-TR';
    utterance.rate = 1.02;
    utterance.onend = () => setPlayingMsgId(null);
    utterance.onerror = () => setPlayingMsgId(null);
    setPlayingMsgId(id);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      notify('Tarayıcınız mikrofonla dikte özelliğini desteklemiyor. Chrome veya Edge deneyebilirsiniz.', 'info');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'tr-TR';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        notify('Mikrofon erişimi alınamadı veya ses algılanamadı.', 'error');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      notify('Mikrofon başlatılamadı.', 'error');
    }
  };

  const startWith = (p: Persona) => {
    const isAlreadyActive = persona?.id === p.id;
    const isAlreadyCounted = guestInterviewedIds.includes(p.id);
    if (!user && !isAlreadyActive && !isAlreadyCounted && guestInterviewedIds.length >= GUEST_MAX_INTERVIEWS) {
      notify(
        `Misafir olarak en fazla ${GUEST_MAX_INTERVIEWS} farklı kişiyle röportaj yapabilirsiniz. Daha fazla röportaj için ücretsiz üye olun veya giriş yapın.`,
        'info',
      );
      openAuth('register');
      return;
    }

    if (persona && persona.id !== p.id && userCount > 0) {
      const ok = window.confirm(`${persona.name} ile yaptığınız röportaj silinecek. Devam edilsin mi?`);
      if (!ok) return;
    }
    stopSpeech();
    if (!persona || persona.id !== p.id) {
      setPersona(p);
      setMessages([{ id: uid(), role: 'model', text: p.greeting }]);
      setNewspaper(null);
      setNewspaperImage(null);
      setNewspaperImageCredit(null);
      setChatError(null);
      setFollowUps([]);
      setStudyData(null);
    }
    setView('studio');
  };

  const addCustom = () => {
    if (!user) {
      notify('Özel tarihi kişilik eklemek için lütfen giriş yapın veya kayıt olun.', 'info');
      openAuth('login');
      return;
    }
    if (customName.trim().length < 2) return;
    startWith(createCustomPersona(customName, customInfo));
    setCustomName('');
    setCustomInfo('');
  };

  const requestReply = async (history: ChatMessage[], question: string) => {
    if (!persona) return;
    const activePersona = persona;
    setReplying(true);
    setChatError(null);
    setFollowUps([]);
    const replyId = uid();
    let inserted = false;
    try {
      const reply = await interviewReply(
        activePersona,
        history,
        question,
        (partial) => {
          if (!partial) return;
          if (!inserted) {
            inserted = true;
            setMessages((prev) => [...prev, { id: replyId, role: 'model', text: partial }]);
          } else {
            setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, text: partial } : m)));
          }
        },
        tone,
      );
      if (!inserted) {
        setMessages((prev) => [...prev, { id: replyId, role: 'model', text: reply }]);
      } else {
        setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, text: reply } : m)));
      }
      // Arka planda bu cevaba özel 3 takip sorusu üret
      void suggestFollowUpQuestions(activePersona, question, reply).then((qs) => {
        if (qs.length > 0) setFollowUps(qs);
      });
    } catch (err) {
      if (inserted) {
        setMessages((prev) => prev.filter((m) => m.id !== replyId));
      }
      setChatError(friendlyError(err));
    } finally {
      setReplying(false);
    }
  };

  const ask = (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || replying || !persona) return;
    if (!user && userCount >= GUEST_MAX_QUESTIONS_PER_INTERVIEW) {
      notify(
        `Misafir olarak bir konuğa en fazla ${GUEST_MAX_QUESTIONS_PER_INTERVIEW} soru sorabilirsiniz. Devam etmek için ücretsiz üye olun veya giriş yapın.`,
        'info',
      );
      openAuth('register');
      return;
    }
    if (!user && !guestInterviewedIds.includes(persona.id)) {
      const updated = recordGuestInterview(persona.id);
      setGuestInterviewedIds(updated.interviewedIds);
    }
    stopSpeech();
    const history = messages;
    setMessages((prev) => [...prev, { id: uid(), role: 'user', text: q }]);
    setInput('');
    void requestReply(history, q);
  };

  const retry = () => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'user') return;
    void requestReply(messages.slice(0, -1), last.text);
  };

  const resetInterview = () => {
    if (!persona) return;
    if (userCount > 0 && !window.confirm('Röportaj sıfırlansın mı?')) return;
    stopSpeech();
    setMessages([{ id: uid(), role: 'model', text: persona.greeting }]);
    setNewspaper(null);
    setNewspaperImage(null);
    setNewspaperImageCredit(null);
    setChatError(null);
    setFollowUps([]);
    setStudyData(null);
  };

  const pressNewspaper = async () => {
    if (!persona || !canPress) return;
    if (!user) {
      notify('Röportajı gazetede baskıya vermek ve indirmek için lütfen giriş yapın veya kayıt olun.', 'info');
      openAuth('login');
      return;
    }
    setPressing(true);
    try {
      const data = await generateNewspaper(persona, messages);
      setNewspaper(data);
      setView('newspaper');
      notify('Gazete eki hazırlandı!', 'success');
    } catch (err) {
      notify(friendlyError(err), 'error');
    } finally {
      setPressing(false);
    }
  };

  const openStudyCard = async (forceRefresh = false) => {
    if (!persona || userCount < 1) return;
    setStudyOpen(true);
    if (studyData && !forceRefresh) return;
    setStudyLoading(true);
    setStudyError(null);
    try {
      const card = await generateStudyCard(persona, messages);
      setStudyData(card);
    } catch (err) {
      setStudyError(friendlyError(err));
    } finally {
      setStudyLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst mod seçici + aşama göstergesi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-stone-800 bg-stone-900/70 p-1">
          <button
            type="button"
            onClick={() => setStudioMode('solo')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              studioMode === 'solo'
                ? 'bg-amber-400 text-stone-950 shadow'
                : 'text-stone-300 hover:text-stone-100'
            }`}
          >
            <Mic className="h-4 w-4" /> Birebir Röportaj
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('panel')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              studioMode === 'panel'
                ? 'bg-amber-400 text-stone-950 shadow'
                : 'text-stone-300 hover:text-stone-100'
            }`}
          >
            <Users className="h-4 w-4" /> Münazara / Panel
          </button>
        </div>

        {studioMode === 'solo' && (
          <div className="panel flex items-center gap-2 overflow-x-auto px-3.5 py-2 thin-scroll">
            {STAGES.map((s, i) => {
              const active = stage === s.n;
              const done = stage > s.n;
              const clickable = s.n === 1 || (s.n === 2 && persona) || (s.n === 3 && Boolean(newspaper && user));
              return (
                <div key={s.n} className="flex items-center gap-2">
                  <button
                    disabled={!clickable}
                    onClick={() => setView(s.n === 1 ? 'select' : s.n === 2 ? 'studio' : 'newspaper')}
                    className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1 text-xs transition disabled:cursor-default sm:text-sm ${
                      active ? 'text-amber-200' : done ? 'text-stone-300 hover:text-stone-100' : 'text-stone-500'
                    }`}
                  >
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${
                        active
                          ? 'bg-amber-400 text-stone-950'
                          : done
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'bg-stone-800 text-stone-500'
                      }`}
                    >
                      {s.n}
                    </span>
                    {s.label}
                  </button>
                  {i < STAGES.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-stone-600" />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ------------------------- MÜNAZARA / PANEL MODU ------------------------- */}
      {studioMode === 'panel' && <PanelDebate />}

      {/* ------------------------- 1. AŞAMA: KİŞİLİK SEÇİMİ ------------------------- */}
      {studioMode === 'solo' && (view === 'select' || !persona) && (
        <div className="animate-fade-in space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-stone-50">Kiminle söyleşmek istersiniz?</h2>
              {!user && (
                <p className="mt-1 text-sm text-amber-300/90">
                  Misafir hakkı: {Math.min(guestInterviewedIds.length, GUEST_MAX_INTERVIEWS)}/{GUEST_MAX_INTERVIEWS} röportaj
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllArchive((v) => !v)}
                className={`btn-ghost px-3 py-2 text-xs ${showAllArchive ? 'border-amber-500/50 text-amber-200' : ''}`}
              >
                {showAllArchive ? 'Rastgele 7 Görünümü' : `Tüm Arşiv (${PERSONAS.length})`}
              </button>
              <button
                onClick={shuffleVisiblePersonas}
                className="btn-ghost h-10 w-10 shrink-0 p-0"
                title="Listeyi karıştır"
                aria-label="Listeyi karıştır"
              >
                <Shuffle className="h-4 w-4 text-amber-400" />
              </button>
            </div>
          </div>

          {/* Arama + Kategori Filtreleri */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="İsim, unvan veya dönem ara…"
                className="field py-2 pl-9 pr-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PERSONA_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-stone-700 hover:text-stone-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {displayedPersonas.length === 0 ? (
            <div className="panel py-10 text-center text-sm text-stone-400">
              Aramanızla eşleşen konuk bulunamadı. Farklı bir anahtar kelime deneyebilir veya sağdaki karttan özel konuk ekleyebilirsiniz.
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {displayedPersonas.map((p) => (
              <button
                key={p.id}
                onClick={() => startWith(p)}
                className={`group relative overflow-hidden rounded-2xl border bg-stone-900/60 p-4 text-left transition hover:-translate-y-0.5 hover:border-amber-500/50 hover:shadow-xl hover:shadow-amber-950/30 ${
                  persona?.id === p.id ? 'border-amber-500/60' : 'border-stone-800'
                }`}
              >
                <div className={`absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${p.gradient} opacity-20 blur-2xl transition group-hover:opacity-40`} />
                <div className="relative flex items-start gap-3">
                  <Avatar persona={p} photoUrl={portraits[p.id]} />
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold leading-tight text-stone-50">{p.name}</h3>
                    <p className="mt-0.5 text-xs text-amber-300/80">{p.years}</p>
                    <p className="mt-0.5 text-xs font-medium text-stone-400">{p.title}</p>
                  </div>
                </div>
                <p className="relative mt-3 line-clamp-2 text-xs leading-relaxed text-stone-400">{p.description}</p>
                <span className="relative mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-400 opacity-0 transition group-hover:opacity-100">
                  <Mic className="h-3.5 w-3.5" /> Röportaja başla
                </span>
              </button>
            ))}

            {/* Özel tarihi kişilik — yalnızca giriş yapan üyelere açık */}
            {user ? (
              <div className="rounded-2xl border border-dashed border-stone-700 bg-stone-900/30 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-stone-800 ring-1 ring-stone-700">
                    <UserPlus className="h-5 w-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-stone-50">Özel Kişilik / Konuk Ekle</h3>
                    <p className="text-xs text-stone-500">Tarihi veya yaşayan isim</p>
                  </div>
                </div>
                <input
                  className="field mb-2"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustom()}
                  placeholder="Örn: Aziz Sancar, Piri Reis, İlber Ortaylı"
                />
                <input
                  className="field mb-3"
                  value={customInfo}
                  onChange={(e) => setCustomInfo(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustom()}
                  placeholder="Kısa bilgi (isteğe bağlı): Nobel ödüllü bilim insanı"
                />
                <button onClick={addCustom} disabled={customName.trim().length < 2} className="btn-primary w-full">
                  <Mic className="h-4 w-4" /> Röportaja Başla
                </button>
              </div>
            ) : (
              <div className="flex flex-col justify-between rounded-2xl border border-dashed border-amber-500/30 bg-stone-900/40 p-4">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-500/10 ring-1 ring-amber-500/30">
                        <Lock className="h-5 w-5 text-amber-400" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-stone-50">Özel Kişilik / Konuk Ekle</h3>
                        <span className="inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                          Üyelere Özel
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-stone-400">
                    Hazır isimler dışında dilediğiniz tarihi şahsiyeti ekleyip özel söyleşi başlatmak için giriş yapın veya ücretsiz kayıt olun.
                  </p>
                </div>
                <button onClick={() => openAuth('login')} className="btn-primary mt-4 w-full">
                  <LogIn className="h-4 w-4" /> Giriş Yap / Kayıt Ol
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------- 2. AŞAMA: RÖPORTAJ STÜDYOSU ------------------------- */}
      {studioMode === 'solo' && view === 'studio' && persona && (
        <div className="panel flex h-[calc(100vh-220px)] min-h-[560px] animate-fade-in flex-col overflow-hidden">
          {/* Başlık + Söyleşi Tonu */}
          <div className="flex flex-wrap items-center gap-3 border-b border-stone-800 bg-stone-900/80 px-4 py-3">
            <Avatar persona={persona} photoUrl={portraits[persona.id]} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="truncate font-display text-lg font-semibold text-stone-50">{persona.name}</h3>
                <span className="flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> Canlı
                </span>
              </div>
              <p className="truncate text-xs text-stone-400">
                {persona.title}
                {persona.years && ` · ${persona.years}`}
              </p>
            </div>

            {/* Söyleşi Tonu Seçici */}
            <div className="flex items-center gap-1 rounded-lg border border-stone-800 bg-stone-950/70 p-0.5">
              {TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTone(opt.id)}
                  title={opt.hint}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    tone === opt.id ? 'bg-amber-400 text-stone-950' : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              <button onClick={() => setView('select')} className="btn-ghost px-2.5 py-1.5 text-xs" title="Kişiyi değiştir">
                <Users className="h-3.5 w-3.5" /> Değiştir
              </button>
              <button onClick={resetInterview} className="btn-ghost px-2.5 py-1.5 text-xs" title="Röportajı sıfırla">
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Mesajlar */}
          <div ref={scrollRef} className="thin-scroll flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.map((m) =>
              m.role === 'model' ? (
                <div key={m.id} className="flex animate-fade-in gap-3">
                  <Avatar persona={persona} photoUrl={portraits[persona.id]} size="sm" />
                  <div className="max-w-[85%]">
                    <div className="mb-1 flex items-center gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400/80">{persona.name}</p>
                      <button
                        type="button"
                        onClick={() => toggleSpeakMessage(m.id, m.text)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-stone-400 transition hover:bg-stone-800 hover:text-amber-300"
                        title={playingMsgId === m.id ? 'Sesli okumayı durdur' : 'Sesli dinle'}
                      >
                        {playingMsgId === m.id ? (
                          <>
                            <Square className="h-3 w-3 text-amber-400" /> Durdur
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" /> Dinle
                          </>
                        )}
                      </button>
                    </div>
                    <div className="whitespace-pre-wrap rounded-2xl rounded-tl-sm border border-amber-900/30 bg-gradient-to-br from-amber-950/40 to-stone-900/60 px-4 py-3 font-serif text-[15px] leading-relaxed text-stone-100">
                      {m.text}
                    </div>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex animate-fade-in justify-end">
                  <div className="max-w-[80%]">
                    <p className="mb-1 text-right text-[11px] font-semibold uppercase tracking-wider text-stone-500">Muhabir</p>
                    <div className="whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-stone-700/70 px-4 py-2.5 text-sm leading-relaxed text-stone-50">
                      {m.text}
                    </div>
                  </div>
                </div>
              ),
            )}

            {replying && messages[messages.length - 1]?.role !== 'model' && (
              <div className="flex items-center gap-3 text-sm text-stone-400">
                <Avatar persona={persona} photoUrl={portraits[persona.id]} size="sm" />
                <span className="animate-quill">🪶</span>
                <span className="italic">{persona.name} düşünüyor…</span>
              </div>
            )}

            {chatError && (
              <div className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="flex-1">{chatError}</span>
                {messages[messages.length - 1]?.role === 'user' && (
                  <button onClick={retry} className="btn-ghost px-2.5 py-1 text-xs">
                    <RefreshCw className="h-3.5 w-3.5" /> Tekrar dene
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Akıllı Takip Soruları veya Başlangıç Önerileri */}
          {!replying && !guestQuestionLimitReached && (
            <div className="flex items-center gap-2 overflow-x-auto border-t border-stone-800/60 px-4 py-2.5 thin-scroll">
              {followUps.length > 0 ? (
                <>
                  <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-amber-300/90">
                    <Sparkles className="h-3 w-3" /> Takip:
                  </span>
                  {followUps.map((q) => (
                    <button key={q} onClick={() => ask(q)} className="chip shrink-0 border-amber-500/30 text-amber-100">
                      {q}
                    </button>
                  ))}
                </>
              ) : userCount < 3 ? (
                <>
                  {persona.starterQuestions.map((q) => (
                    <button key={q} onClick={() => ask(q)} className="chip shrink-0">
                      {q}
                    </button>
                  ))}
                  <button
                    onClick={() => sendToAssistant('Bu röportaj için 3 ilginç ve özgün soru öner.')}
                    className="chip shrink-0 border-amber-500/40 text-amber-300"
                  >
                    <Lightbulb className="h-3.5 w-3.5" /> Asistandan soru iste
                  </button>
                </>
              ) : null}
            </div>
          )}

          {/* Giriş */}
          <div className="border-t border-stone-800 bg-stone-900/80 p-3">
            {guestQuestionLimitReached ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Misafir olarak <strong>{GUEST_MAX_QUESTIONS_PER_INTERVIEW} soru</strong> limitine ulaştınız. Söyleşiye sınırsız devam etmek için üye olun veya giriş yapın.
                  </span>
                </div>
                <button onClick={() => openAuth('register')} className="btn-primary px-3 py-1.5 text-xs">
                  <LogIn className="h-3.5 w-3.5" /> Üye Ol / Giriş Yap
                </button>
              </div>
            ) : (
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      ask();
                    }
                  }}
                  rows={1}
                  placeholder={listening ? 'Sizi dinliyorum, sorunuzu söyleyin…' : `${persona.name}'a bir soru sorun…`}
                  className="field max-h-32 min-h-[44px] flex-1 resize-none"
                />
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  disabled={replying}
                  className={`btn-ghost h-11 w-11 shrink-0 p-0 ${
                    listening ? 'border-red-500/70 bg-red-500/15 text-red-300' : ''
                  }`}
                  title={listening ? 'Dinlemeyi durdur' : 'Mikrofonla soru sor'}
                  aria-label="Mikrofonla soru sor"
                >
                  {listening ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4 text-amber-400" />}
                </button>
                <button onClick={() => ask()} disabled={!input.trim() || replying} className="btn-primary h-11 w-11 shrink-0 p-0" title="Gönder">
                  <Send className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-stone-500">
                {userCount === 0
                  ? 'En az bir soru sorduktan sonra gazete baskısı ve bilgi kartı oluşturabilirsiniz.'
                  : !user
                    ? `${userCount}/${GUEST_MAX_QUESTIONS_PER_INTERVIEW} misafir sorusu soruldu.`
                    : `${userCount} soru soruldu.`}
              </p>
              <div className="flex flex-wrap gap-2">
                {userCount >= 1 && (
                  <button
                    type="button"
                    onClick={() => void openStudyCard()}
                    disabled={replying}
                    className="btn-ghost border-emerald-500/30 text-xs text-emerald-200 hover:border-emerald-400/60"
                    title="Söyleşi özeti, zaman çizelgesi ve değerlendirme soruları"
                  >
                    <GraduationCap className="h-4 w-4 text-emerald-400" /> Bilgi Kartı
                  </button>
                )}
                {newspaper && user && (
                  <button onClick={() => setView('newspaper')} className="btn-ghost text-xs">
                    <ArrowLeft className="h-3.5 w-3.5 rotate-180" /> Gazeteyi Gör
                  </button>
                )}
                <button
                  onClick={pressNewspaper}
                  disabled={!canPress}
                  title={!user ? 'Gazete baskısı oluşturmak için giriş yapın' : undefined}
                  className="btn bg-[#faf7f0] font-display font-semibold text-stone-900 shadow-lg hover:bg-[#efe9dc]"
                >
                  {pressing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : !user ? (
                    <Lock className="h-4 w-4 text-amber-700" />
                  ) : (
                    <Newspaper className="h-4 w-4" />
                  )}
                  {pressing ? 'Sayfa hazırlanıyor…' : newspaper && user ? 'Yeniden Bas' : 'Gazete Baskısı Oluştur'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------- 3. AŞAMA: GAZETE (ÜYELERE ÖZEL) ------------------------- */}
      {studioMode === 'solo' && view === 'newspaper' && persona && newspaper && user && (
        <NewspaperPreview onBack={() => setView('studio')} onRegenerate={pressNewspaper} regenerating={pressing} />
      )}

      {/* Eğitim Modu: Söyleşi Özeti & Bilgi Kartı */}
      {persona && (
        <StudyCardModal
          open={studyOpen}
          loading={studyLoading}
          error={studyError}
          persona={persona}
          data={studyData}
          onClose={() => setStudyOpen(false)}
          onRetry={() => void openStudyCard(true)}
        />
      )}
    </div>
  );
}
