import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  MessageSquarePlus,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Users,
  Volume2,
} from 'lucide-react';
import { DEBATE_PRESETS, PERSONAS } from '../data/personas';
import { friendlyError, panelDebateTurn } from '../services/geminiService';
import type { Persona } from '../types';
import { uid } from '../utils/helpers';

interface DebateMessage {
  id: string;
  speaker: 'A' | 'B' | 'moderator';
  speakerName: string;
  text: string;
}

export default function PanelDebate() {
  const [personaAId, setPersonaAId] = useState<string>('einstein');
  const [personaBId, setPersonaBId] = useState<string>('newton');
  const [topic, setTopic] = useState<string>(DEBATE_PRESETS[0].topic);
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<DebateMessage[]>([]);
  const [moderatorInput, setModeratorInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [speakingSide, setSpeakingSide] = useState<'A' | 'B' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const personaA: Persona = PERSONAS.find((p) => p.id === personaAId) ?? PERSONAS[0];
  const personaB: Persona = PERSONAS.find((p) => p.id === personaBId) ?? PERSONAS[1];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeak = (id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playingId === id) {
      window.speechSynthesis.cancel();
      setPlayingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'tr-TR';
    u.rate = 1.02;
    u.onend = () => setPlayingId(null);
    u.onerror = () => setPlayingId(null);
    setPlayingId(id);
    window.speechSynthesis.speak(u);
  };

  const runExchange = async (baseMessages: DebateMessage[], activeTopic: string) => {
    setBusy(true);
    setError(null);
    let current = [...baseMessages];

    try {
      // 1) Konuk A konuşur
      setSpeakingSide('A');
      const idA = uid();
      let insertedA = false;
      const replyA = await panelDebateTurn(
        personaA,
        personaB,
        activeTopic,
        current.map((m) => ({ speakerName: m.speakerName, text: m.text })),
        (partial) => {
          if (!partial) return;
          if (!insertedA) {
            insertedA = true;
            setMessages((prev) => [...prev, { id: idA, speaker: 'A', speakerName: personaA.name, text: partial }]);
          } else {
            setMessages((prev) => prev.map((m) => (m.id === idA ? { ...m, text: partial } : m)));
          }
        },
      );
      const msgA: DebateMessage = { id: idA, speaker: 'A', speakerName: personaA.name, text: replyA };
      current = [...current, msgA];
      setMessages(current);

      // 2) Konuk B, Konuk A'nın sözlerine karşılık verir
      setSpeakingSide('B');
      const idB = uid();
      let insertedB = false;
      const replyB = await panelDebateTurn(
        personaB,
        personaA,
        activeTopic,
        current.map((m) => ({ speakerName: m.speakerName, text: m.text })),
        (partial) => {
          if (!partial) return;
          if (!insertedB) {
            insertedB = true;
            setMessages((prev) => [...prev, { id: idB, speaker: 'B', speakerName: personaB.name, text: partial }]);
          } else {
            setMessages((prev) => prev.map((m) => (m.id === idB ? { ...m, text: partial } : m)));
          }
        },
      );
      const msgB: DebateMessage = { id: idB, speaker: 'B', speakerName: personaB.name, text: replyB };
      current = [...current, msgB];
      setMessages(current);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSpeakingSide(null);
      setBusy(false);
    }
  };

  const handleStart = () => {
    const cleanTopic = topic.trim();
    if (!cleanTopic || personaA.id === personaB.id || busy) return;
    setStarted(true);
    setMessages([]);
    void runExchange([], cleanTopic);
  };

  const handleModeratorSend = () => {
    const q = moderatorInput.trim();
    if (!q || busy) return;
    const modMsg: DebateMessage = { id: uid(), speaker: 'moderator', speakerName: 'Moderatör', text: q };
    const next = [...messages, modMsg];
    setMessages(next);
    setModeratorInput('');
    void runExchange(next, topic.trim());
  };

  const handleNextRound = () => {
    if (busy) return;
    void runExchange(messages, topic.trim());
  };

  const handleReset = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingId(null);
    setStarted(false);
    setMessages([]);
    setError(null);
  };

  const applyPreset = (preset: (typeof DEBATE_PRESETS)[number]) => {
    setPersonaAId(preset.personaAId);
    setPersonaBId(preset.personaBId);
    setTopic(preset.topic);
  };

  if (!started) {
    return (
      <div className="animate-fade-in space-y-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-stone-50">Münazara &amp; Panel Stüdyosu</h2>
          <p className="mt-1 text-sm text-stone-400">
            İki tarihi şahsiyeti aynı masada buluşturun; seçtiğiniz konu üzerine birbirlerine doğrudan cevap versinler.
          </p>
        </div>

        {/* Hazır eşleşmeler */}
        <div className="flex flex-wrap gap-2">
          {DEBATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                personaAId === preset.personaAId && personaBId === preset.personaBId
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-stone-800 bg-stone-900/70 text-stone-300 hover:border-amber-500/40 hover:text-amber-100'
              }`}
            >
              <Sparkles className="mr-1.5 inline h-3 w-3 text-amber-400" />
              {preset.title}
            </button>
          ))}
        </div>

        {/* Konuk seçimi + konu */}
        <div className="panel space-y-4 p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-amber-300">
                1. Konuk
              </label>
              <select
                value={personaAId}
                onChange={(e) => setPersonaAId(e.target.value)}
                className="field"
              >
                {PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.years})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-stone-400">{personaA.description}</p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-sky-300">
                2. Konuk
              </label>
              <select
                value={personaBId}
                onChange={(e) => setPersonaBId(e.target.value)}
                className="field"
              >
                {PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.years})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-stone-400">{personaB.description}</p>
            </div>
          </div>

          {personaA.id === personaB.id && (
            <p className="text-xs text-amber-300">Lütfen iki farklı şahsiyet seçin.</p>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-400">
              Münazara Konusu / İlk Soru
            </label>
            <textarea
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Örn: Bilim mi yoksa sanat mı insanlığı daha çok ileri taşır?"
              className="field resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleStart}
              disabled={!topic.trim() || personaA.id === personaB.id || busy}
              className="btn-primary px-5 py-2.5"
            >
              <Play className="h-4 w-4" /> Münazarayı Başlat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel flex h-[calc(100vh-14.5rem)] min-h-[540px] flex-col overflow-hidden animate-fade-in">
      {/* Üst başlık */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 bg-stone-900/90 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" />
            <span className="font-display text-base font-bold text-amber-200">{personaA.name}</span>
            <span className="text-xs font-semibold text-stone-500">×</span>
            <span className="font-display text-base font-bold text-sky-200">{personaB.name}</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-stone-400">Konu: {topic}</p>
        </div>

        <button onClick={handleReset} className="btn-ghost px-3 py-1.5 text-xs">
          <RotateCcw className="h-3.5 w-3.5" /> Yeni Münazara
        </button>
      </div>

      {/* Akış */}
      <div ref={scrollRef} className="thin-scroll flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.map((m) => {
          if (m.speaker === 'moderator') {
            return (
              <div key={m.id} className="flex justify-center">
                <div className="max-w-[85%] rounded-2xl border border-stone-700 bg-stone-800/80 px-4 py-2.5 text-center text-sm text-stone-100">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-widest text-stone-400">
                    Moderatör Sorusu
                  </span>
                  {m.text}
                </div>
              </div>
            );
          }

          const isA = m.speaker === 'A';
          return (
            <div key={m.id} className={`flex animate-fade-in ${isA ? 'justify-start' : 'justify-end'}`}>
              <div className="max-w-[85%]">
                <div className={`mb-1 flex items-center gap-2 ${isA ? 'justify-start' : 'justify-end'}`}>
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider ${
                      isA ? 'text-amber-400' : 'text-sky-400'
                    }`}
                  >
                    {m.speakerName}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleSpeak(m.id, m.text)}
                    className="rounded-md p-1 text-stone-400 transition hover:bg-stone-800 hover:text-amber-300"
                    title={playingId === m.id ? 'Durdur' : 'Sesli dinle'}
                  >
                    {playingId === m.id ? <Square className="h-3 w-3 text-amber-400" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <div
                  className={`whitespace-pre-wrap rounded-2xl border px-4 py-3 font-serif text-[15px] leading-relaxed text-stone-100 ${
                    isA
                      ? 'rounded-tl-sm border-amber-900/40 bg-gradient-to-br from-amber-950/40 to-stone-900/70'
                      : 'rounded-tr-sm border-sky-900/40 bg-gradient-to-br from-sky-950/40 to-stone-900/70'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            </div>
          );
        })}

        {busy && speakingSide && (
          <div className="flex items-center gap-2 text-xs italic text-stone-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
            <span>{speakingSide === 'A' ? personaA.name : personaB.name} söz alıyor…</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Alt kontrol */}
      <div className="border-t border-stone-800 bg-stone-900/80 p-3">
        <div className="flex flex-wrap items-end gap-2">
          <textarea
            value={moderatorInput}
            onChange={(e) => setModeratorInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleModeratorSend();
              }
            }}
            rows={1}
            placeholder="Moderatör olarak yeni bir soru yöneltin…"
            className="field max-h-28 min-h-[44px] flex-1 resize-none"
          />
          <button
            type="button"
            onClick={handleModeratorSend}
            disabled={!moderatorInput.trim() || busy}
            className="btn-primary h-11 w-11 shrink-0 p-0"
            title="Gönder"
          >
            <Send className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleNextRound}
            disabled={busy || messages.length === 0}
            className="btn-ghost h-11 shrink-0 px-3 text-xs"
            title="İki konuk birbirine bir tur daha karşılık versin"
          >
            <MessageSquarePlus className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">Sonraki Tur</span>
          </button>
        </div>
      </div>
    </div>
  );
}
