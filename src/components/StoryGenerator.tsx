import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  BookOpen,
  Check,
  Clipboard,
  Clock,
  Eraser,
  FileDown,
  FileText,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  MessageSquareText,
  Pause,
  Play,
  Printer,
  Rocket,
  Search,
  Shuffle,
  Smile,
  Sparkles,
  Square,
  Users,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { friendlyError, generateStory, synthesizeStorySpeech } from '../services/geminiService';
import { EMPTY_STORY_INPUT, GENRE_DESCRIPTIONS, GENRE_LABELS, LENGTH_LABELS, STORY_TEMPLATES } from '../data/story';
import type { Story, StoryGenre, StoryInput, StoryLength } from '../types';
import { copyToClipboard, downloadElementAsPdf, downloadText, printElement, slugify, uid } from '../utils/helpers';
import { GUEST_MAX_STORIES, getGuestUsage, recordGuestStory } from '../utils/guestLimits';

const GENRE_ICONS: Record<StoryGenre, typeof Sparkles> = {
  masalsi: Sparkles,
  gizem: Search,
  tarihi: Landmark,
  bilimkurgu: Rocket,
  cocuk: Smile,
};

const SPEED_OPTIONS = [1, 1.25, 1.5, 0.9] as const;

export function storyToPlainText(story: Story): string {
  return `${story.title}\n${'='.repeat(Math.min(60, story.title.length))}\n\n${story.paragraphs.join('\n\n')}\n\n— Zaman Kalemi ile oluşturuldu —`;
}

function Field({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label">
        {icon}
        {label}
      </label>
      {children}
    </div>
  );
}

function Ornament({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 text-amber-800/50 ${className}`}>
      <span className="h-px w-16 bg-gradient-to-r from-transparent to-amber-800/40" />
      <span className="font-display text-lg">❦</span>
      <span className="h-px w-16 bg-gradient-to-l from-transparent to-amber-800/40" />
    </div>
  );
}

export default function StoryGenerator() {
  const { storyInput, setStoryInput, story, setStory, user, openAuth, saveCurrentStoryToArchive, sendToAssistant, notify } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [guestStoriesUsed, setGuestStoriesUsed] = useState<number>(() => getGuestUsage().storiesCount);

  // Sesli Okuma (TTS) durumu
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [activeParagraph, setActiveParagraph] = useState<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  const pageRef = useRef<HTMLDivElement>(null);
  const ttsSessionRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const rateRef = useRef<number>(1);
  const usingBrowserSpeechRef = useRef(false);
  const lastTemplateIndexRef = useRef<Partial<Record<StoryGenre, number>>>({});

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    usingBrowserSpeechRef.current = false;
  }, []);

  const stopReading = useCallback(() => {
    ttsSessionRef.current += 1;
    cleanupAudio();
    setTtsState('idle');
    setActiveParagraph(null);
  }, [cleanupAudio]);

  // Hikâye değiştiğinde veya bileşenden çıkıldığında sesi temizle
  useEffect(() => {
    stopReading();
  }, [story?.id, stopReading]);

  useEffect(() => {
    return () => {
      ttsSessionRef.current += 1;
      cleanupAudio();
    };
  }, [cleanupAudio]);

  const speakWithBrowserFallback = (text: string, sessionId: number): Promise<void> =>
    new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      usingBrowserSpeechRef.current = true;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'tr-TR';
      utterance.rate = rateRef.current;
      const voices = window.speechSynthesis.getVoices();
      const trVoice = voices.find((v) => v.lang.toLowerCase().startsWith('tr'));
      if (trVoice) utterance.voice = trVoice;

      utterance.onend = () => {
        usingBrowserSpeechRef.current = false;
        resolve();
      };
      utterance.onerror = () => {
        usingBrowserSpeechRef.current = false;
        resolve();
      };

      if (ttsSessionRef.current !== sessionId) {
        resolve();
        return;
      }
      setTtsState('playing');
      window.speechSynthesis.speak(utterance);
    });

  const playBlobSegment = (blob: Blob, sessionId: number): Promise<void> =>
    new Promise((resolve, reject) => {
      if (ttsSessionRef.current !== sessionId) {
        resolve();
        return;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = rateRef.current;
      audioRef.current = audio;

      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Ses oynatılamadı'));

      setTtsState('playing');
      audio.play().catch(reject);
    });

  const startReading = async () => {
    if (!story) return;
    stopReading();
    const sessionId = ttsSessionRef.current;
    const genre = story.input.genre;
    const segments = story.paragraphs.map((p, idx) => (idx === 0 ? `${story.title}. ${p}` : p));
    const prefetched = new Map<number, Promise<Blob>>();

    const getSegment = (index: number): Promise<Blob> => {
      let existing = prefetched.get(index);
      if (!existing) {
        existing = synthesizeStorySpeech(segments[index], genre);
        prefetched.set(index, existing);
      }
      return existing;
    };

    for (let i = 0; i < segments.length; i++) {
      if (ttsSessionRef.current !== sessionId) return;
      setActiveParagraph(i);
      setTtsState('loading');

      try {
        const blobPromise = getSegment(i);
        // Bir sonraki paragrafı şimdiden arka planda hazırla (kesintisiz geçiş)
        if (i + 1 < segments.length) {
          void getSegment(i + 1).catch(() => {});
        }
        const blob = await blobPromise;
        if (ttsSessionRef.current !== sessionId) return;
        await playBlobSegment(blob, sessionId);
      } catch {
        if (ttsSessionRef.current !== sessionId) return;
        await speakWithBrowserFallback(segments[i], sessionId);
      }
    }

    if (ttsSessionRef.current === sessionId) {
      cleanupAudio();
      setTtsState('idle');
      setActiveParagraph(null);
    }
  };

  const togglePauseResume = () => {
    if (ttsState === 'playing') {
      if (audioRef.current) {
        audioRef.current.pause();
        setTtsState('paused');
      } else if (usingBrowserSpeechRef.current && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
        setTtsState('paused');
      }
    } else if (ttsState === 'paused') {
      if (audioRef.current) {
        void audioRef.current.play();
        setTtsState('playing');
      } else if (usingBrowserSpeechRef.current && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
        setTtsState('playing');
      }
    }
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
    rateRef.current = next;
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const requireMember = (actionName: string): boolean => {
    if (user) return true;
    notify(`Hikâyeyi ${actionName} işlemi giriş yapan üyelere özeldir. Lütfen giriş yapın veya kayıt olun.`, 'info');
    openAuth('login');
    return false;
  };

  const update = <K extends keyof StoryInput>(key: K, value: StoryInput[K]) =>
    setStoryInput((prev) => ({ ...prev, [key]: value }));

  const canSubmit = storyInput.characters.trim().length > 1 && storyInput.plot.trim().length > 1 && !loading;

  const fillSample = () => {
    const genre = storyInput.genre;
    const pool = STORY_TEMPLATES[genre];
    const prevIdx = lastTemplateIndexRef.current[genre];

    let nextIdx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && nextIdx === prevIdx) {
      nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    lastTemplateIndexRef.current[genre] = nextIdx;

    const chosen = pool[nextIdx];
    setStoryInput((prev) => ({
      ...prev,
      characters: chosen.characters,
      place: chosen.place,
      time: chosen.time,
      plot: chosen.plot,
    }));
  };

  const guestStoryLimitReached = !user && guestStoriesUsed >= GUEST_MAX_STORIES;

  const handleGenerate = async () => {
    if (guestStoryLimitReached) {
      notify(
        `Misafir olarak en fazla ${GUEST_MAX_STORIES} hikâye oluşturabilirsiniz. Yeni hikâyeler oluşturmak için ücretsiz üye olun veya giriş yapın.`,
        'info',
      );
      openAuth('register');
      return;
    }
    if (!canSubmit) return;
    stopReading();
    setLoading(true);
    setError(null);
    try {
      const result = await generateStory(storyInput);
      setStory({ ...result, id: uid(), input: { ...storyInput }, createdAt: Date.now() });
      if (!user) {
        const updated = recordGuestStory();
        setGuestStoriesUsed(updated.storiesCount);
      }
      notify('Hikâyeniz hazır!', 'success');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!story || !requireMember('kopyalama')) return;
    const ok = await copyToClipboard(storyToPlainText(story));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else notify('Kopyalanamadı.', 'error');
  };

  const handleTxt = () => {
    if (!story || !requireMember('TXT olarak dışa aktarma')) return;
    downloadText(storyToPlainText(story), `${slugify(story.title)}.txt`);
  };

  const handlePdf = async () => {
    if (!story || !pageRef.current || !requireMember('PDF olarak dışa aktarma')) return;
    stopReading();
    setPdfLoading(true);
    try {
      await downloadElementAsPdf(pageRef.current, `${slugify(story.title)}.pdf`);
      notify('PDF indirildi.', 'success');
    } catch (err) {
      console.error(err);
      notify('PDF oluşturulamadı. Lütfen tekrar deneyin.', 'error');
    } finally {
      setPdfLoading(false);
    }
  };

  const handlePrint = () => {
    if (!story || !pageRef.current || !requireMember('yazdırma (basma)')) return;
    stopReading();
    printElement(pageRef.current, story.title);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(320px,380px)_1fr]">
      {/* ------------------------------ GİRDİ FORMU ------------------------------ */}
      <div className="panel h-fit p-5">
        <div className="mb-5 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-stone-50">Hikâye Unsurları</h2>
            <p className="text-xs text-stone-400">Temel taşları koyun, gerisini kaleme bırakın.</p>
          </div>
          <div className="flex gap-1">
            <button
              onClick={fillSample}
              className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-amber-300"
              title={`${GENRE_LABELS[storyInput.genre]} için fikir ver`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              onClick={() => setStoryInput(EMPTY_STORY_INPUT)}
              className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-red-300"
              title="Formu temizle"
            >
              <Eraser className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <Field icon={<Users className="h-3.5 w-3.5" />} label="Kişi / Karakterler *">
            <input
              className="field"
              value={storyInput.characters}
              onChange={(e) => update('characters', e.target.value)}
              placeholder="Örn: Meraklı bir saat tamircisi ve konuşan bir karga"
            />
          </Field>
          <Field icon={<MapPin className="h-3.5 w-3.5" />} label="Yer / Mekân">
            <input
              className="field"
              value={storyInput.place}
              onChange={(e) => update('place', e.target.value)}
              placeholder="Örn: Sisli bir kasabadaki terk edilmiş tren istasyonu"
            />
          </Field>
          <Field icon={<Clock className="h-3.5 w-3.5" />} label="Zaman">
            <input
              className="field"
              value={storyInput.time}
              onChange={(e) => update('time', e.target.value)}
              placeholder="Örn: 1920'lerin sonbaharı / Uzak bir gelecek"
            />
          </Field>
          <Field icon={<Zap className="h-3.5 w-3.5" />} label="Ana Olay / Düğüm *">
            <textarea
              className="field min-h-[84px] resize-y"
              value={storyInput.plot}
              onChange={(e) => update('plot', e.target.value)}
              placeholder="Örn: Durmuş olan dev saatin gece yarısı geri geri çalışmaya başlaması"
            />
          </Field>

          <div>
            <span className="label">Tür ve Ton</span>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(GENRE_LABELS) as StoryGenre[]).map((g) => {
                const Icon = GENRE_ICONS[g];
                const active = storyInput.genre === g;
                return (
                  <button
                    key={g}
                    onClick={() => update('genre', g)}
                    title={GENRE_DESCRIPTIONS[g]}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-100'
                        : 'border-stone-700/80 bg-stone-950/40 text-stone-300 hover:border-stone-600'
                    } ${g === 'cocuk' ? 'col-span-2' : ''}`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-amber-400' : 'text-stone-500'}`} />
                    <span className="truncate">{GENRE_LABELS[g]}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs italic text-stone-500">{GENRE_DESCRIPTIONS[storyInput.genre]}</p>
          </div>

          <div>
            <span className="label">Uzunluk</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-stone-700/80 bg-stone-950/40 p-1">
              {(Object.keys(LENGTH_LABELS) as StoryLength[]).map((l) => (
                <button
                  key={l}
                  onClick={() => update('length', l)}
                  className={`rounded-lg py-1.5 text-sm transition ${
                    storyInput.length === l ? 'bg-stone-700 text-stone-50' : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {LENGTH_LABELS[l]}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {guestStoryLimitReached && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Misafir olarak <strong>{GUEST_MAX_STORIES} hikâye</strong> hakkınızı doldurdunuz. Sınırsız hikâye oluşturmak için ücretsiz üye olun veya giriş yapın.
              </span>
            </div>
          )}

          <button
            onClick={handleGenerate}
            disabled={!guestStoryLimitReached && !canSubmit}
            className="btn-primary w-full py-3 text-base"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" /> Kalem kâğıda değiyor…
              </>
            ) : guestStoryLimitReached ? (
              <>
                <Lock className="h-5 w-5" /> Devam Etmek İçin Üye Ol / Giriş Yap
              </>
            ) : (
              <>
                <Wand2 className="h-5 w-5" /> {story ? 'Yeni Hikâye Yaz' : 'Hikâyeyi Yaz'}
              </>
            )}
          </button>
          <p className="text-center text-[11px] text-stone-500">
            {!user
              ? `Misafir hikâye hakkı: ${Math.min(guestStoriesUsed, GUEST_MAX_STORIES)}/${GUEST_MAX_STORIES} · * işaretli alanlar zorunludur`
              : '* işaretli alanlar zorunludur'}
          </p>
        </div>
      </div>

      {/* ------------------------------ ÇIKTI ALANI ------------------------------ */}
      <div className="min-w-0">
        {story && !loading && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {/* Sesli Okuma Kontrolleri (Üst Bar) */}
            {ttsState === 'idle' ? (
              <button
                type="button"
                onClick={() => void startReading()}
                className="btn bg-gradient-to-br from-amber-400 to-amber-600 font-semibold text-stone-950 shadow-md shadow-amber-950/30 hover:from-amber-300 hover:to-amber-500"
                title="Hikâyeyi doğal Türkçe sesle dinle"
              >
                <Volume2 className="h-4 w-4" />
                <span>Sesli Oku</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-1">
                {ttsState === 'loading' ? (
                  <span className="inline-flex items-center gap-2 px-2.5 py-1 text-xs font-medium text-amber-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    Seslendiriliyor…
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={togglePauseResume}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-semibold text-stone-950 transition hover:bg-amber-300"
                  >
                    {ttsState === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" /> Devam Et
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" /> Duraklat
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="rounded-lg bg-stone-900/80 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-stone-800"
                  title="Okuma hızını değiştir"
                >
                  {playbackRate}x
                </button>

                {activeParagraph !== null && (
                  <span className="hidden px-1.5 text-[11px] text-amber-200/80 sm:inline">
                    {activeParagraph + 1}/{story.paragraphs.length}
                  </span>
                )}

                <button
                  type="button"
                  onClick={stopReading}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2 py-1 text-xs font-medium text-red-200 transition hover:bg-red-500/30"
                  title="Okumayı durdur"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Durdur</span>
                </button>
              </div>
            )}

            <button onClick={handleCopy} className="btn-ghost" title={!user ? 'Üyelere özel — Giriş yapın' : undefined}>
              {!user ? (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              ) : copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Clipboard className="h-4 w-4" />
              )}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
            <button onClick={handleTxt} className="btn-ghost" title={!user ? 'Üyelere özel — Giriş yapın' : undefined}>
              {!user ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <FileText className="h-4 w-4" />} TXT
            </button>
            <button onClick={handlePdf} disabled={pdfLoading} className="btn-ghost" title={!user ? 'Üyelere özel — Giriş yapın' : undefined}>
              {pdfLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : !user ? (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}{' '}
              PDF
            </button>
            <button onClick={handlePrint} className="btn-ghost" title={!user ? 'Üyelere özel — Giriş yapın' : undefined}>
              {!user ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Printer className="h-4 w-4" />} Yazdır
            </button>
            <button
              onClick={() => void saveCurrentStoryToArchive()}
              className="btn-ghost text-amber-200 hover:border-amber-500/50"
              title={!user ? 'Üyelere özel — Giriş yapın' : undefined}
            >
              {!user ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <BookmarkPlus className="h-4 w-4 text-amber-400" />} Arşivime Kaydet
            </button>
            <div className="flex-1" />
            <button onClick={() => sendToAssistant('Bu hikâyeyi kısaca eleştir ve geliştirmek için 3 somut öneri ver.')} className="btn-ghost">
              <MessageSquareText className="h-4 w-4" /> Asistana Danış
            </button>
          </div>
        )}

        {loading ? (
          <div className="paper-page min-h-[600px] rounded-sm px-8 py-12 shadow-2xl sm:px-14">
            <div className="mx-auto mb-8 flex w-fit items-center gap-3 text-amber-900/60">
              <span className="animate-quill text-3xl">🪶</span>
              <span className="font-display italic">Hikâyeniz yazılıyor…</span>
            </div>
            <div className="skeleton-line mx-auto mb-8 h-8 w-2/3" />
            <div className="space-y-3">
              {Array.from({ length: 14 }).map((_, i) => (
                <div key={i} className="skeleton-line h-4" style={{ width: `${i % 5 === 4 ? 60 : 92 + (i % 3) * 3}%` }} />
              ))}
            </div>
          </div>
        ) : story ? (
          <article
            ref={pageRef}
            className="paper-page animate-fade-in rounded-sm px-7 py-10 shadow-2xl shadow-black/50 sm:px-14 sm:py-14"
          >
            {story.coverImage && (
              <figure className="group relative mb-9">
                <div
                  role="img"
                  aria-label={`${story.title} kapak görseli`}
                  className="aspect-[16/9] w-full rounded-sm bg-stone-300 bg-cover bg-center shadow-lg"
                  style={{ backgroundImage: `url("${story.coverImage}")` }}
                />
                <button
                  data-html2canvas-ignore="true"
                  onClick={() => setStory((s) => (s ? { ...s, coverImage: undefined } : s))}
                  className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white opacity-0 transition group-hover:opacity-100"
                  title="Kapak görselini kaldır"
                >
                  <X className="h-4 w-4" />
                </button>
              </figure>
            )}

            <p className="text-center font-sans text-[11px] font-semibold uppercase tracking-[0.35em] text-amber-800/70">
              {GENRE_LABELS[story.input.genre]}
            </p>
            <h2 className="mt-3 text-center font-display text-3xl font-bold leading-tight text-stone-900 sm:text-[2.6rem]">
              {story.title}
            </h2>
            <Ornament className="my-7" />

            <div className="space-y-5 text-justify font-serif text-[17px] leading-[1.9] text-stone-800">
              {story.paragraphs.map((p, i) => {
                const isReadingThis = activeParagraph === i && ttsState !== 'idle';
                const highlightCls = isReadingThis
                  ? 'rounded-md bg-amber-900/[0.08] px-3 py-1 -mx-3 ring-1 ring-amber-800/25 transition-colors duration-300'
                  : 'transition-colors duration-300';
                return i === 0 ? (
                  <p key={i} className={highlightCls}>
                    <span className="float-left mr-2 mt-1 font-display text-[3.6rem] font-bold leading-[0.85] text-amber-800">
                      {p.charAt(0)}
                    </span>
                    {p.slice(1)}
                  </p>
                ) : (
                  <p key={i} className={`indent-8 ${highlightCls}`}>
                    {p}
                  </p>
                );
              })}
            </div>

            <Ornament className="mt-10" />
            <p className="mt-3 text-center font-display text-sm italic text-stone-500">~ Son ~</p>
          </article>
        ) : (
          <div className="panel flex min-h-[600px] flex-col items-center justify-center p-10 text-center">
            <div className="relative mb-6">
              <div className="absolute inset-0 rounded-full bg-amber-500/20 blur-2xl" />
              <div className="relative grid h-20 w-20 place-items-center rounded-2xl border border-amber-500/30 bg-stone-900">
                <BookOpen className="h-9 w-9 text-amber-400" />
              </div>
            </div>
            <h3 className="font-display text-2xl text-stone-100">Boş sayfa, sonsuz ihtimal</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-400">
              Soldaki formu doldurun ya da <Shuffle className="inline h-3.5 w-3.5" /> ile rastgele bir örnek seçin. Hikâyeniz burada,
              kitap sayfası zarafetinde belirecek.
            </p>
            <button onClick={fillSample} className="btn-ghost mt-6">
              <Shuffle className="h-4 w-4" /> {GENRE_LABELS[storyInput.genre]} için bana bir fikir ver
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
