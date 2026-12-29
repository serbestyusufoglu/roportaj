import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Clipboard,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GENRE_LABELS } from '../data/story';
import { assistantChat, friendlyError } from '../services/geminiService';
import { copyToClipboard, uid } from '../utils/helpers';
import RichText from './RichText';

interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

const WELCOME_MESSAGE: AssistantMessage = {
  id: 'welcome',
  role: 'model',
  text:
    'Merhaba! Ben **Zaman Kalemi AI Asistanı**.\n\n' +
    '- Ekrandaki aktif **hikâye** veya **söyleşiyi** anlık olarak takip ederim.\n' +
    '- Hikâyenizin sonunu değiştirebilir, diyalog ve başlık önerileri sunabilir ya da söyleşiniz için etkileyici sorular hazırlayabilirim.',
};

export default function RightAiAssistant() {
  const {
    activeTab,
    storyInput,
    story,
    persona,
    interviewMessages,
    interviewView,
    newspaper,
    assistantOpen,
    closeAssistant,
    assistantRequest,
    clearAssistantRequest,
  } = useApp();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (assistantOpen) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, loading, assistantOpen]);

  /** Ekrandaki aktif çalışmanın anlık bağlam özeti */
  const contextInfo = useMemo(() => {
    const parts: string[] = [
      `Aktif Sekme: ${activeTab === 'story' ? 'Modül 1 - Hikâye Oluşturucu' : 'Modül 2 - Tarihi Röportaj & Gazete Eki'}`,
    ];

    if (story) {
      parts.push(
        `\n[AKTİF HİKÂYE]\nBaşlık: ${story.title}\nTür: ${GENRE_LABELS[story.input.genre]}\nKarakterler: ${story.input.characters}\nMekân: ${story.input.place}\nZaman: ${story.input.time}\nAna Olay: ${story.input.plot}\nMetin:\n${story.paragraphs.join('\n\n')}`,
      );
    } else if (storyInput.characters || storyInput.plot) {
      parts.push(
        `\n[HİKÂYE TASLAK GİRDİLERİ]\nKarakterler: ${storyInput.characters}\nMekân: ${storyInput.place}\nZaman: ${storyInput.time}\nAna Olay: ${storyInput.plot}\nTür: ${GENRE_LABELS[storyInput.genre]}`,
      );
    }

    if (persona) {
      const transcript = interviewMessages
        .slice(-12)
        .map((m) => `${m.role === 'user' ? 'Muhabir' : persona.name}: ${m.text}`)
        .join('\n');
      parts.push(
        `\n[AKTİF SÖYLEŞİ]\nKonuk: ${persona.name} (${persona.title}${persona.years ? `, ${persona.years}` : ''})\nAşama: ${interviewView}\nSohbet Dökümü:\n${transcript}`,
      );
    }

    if (newspaper) {
      parts.push(
        `\n[AKTİF GAZETE BASKISI]\nGazete: ${newspaper.newspaperName} (${newspaper.dateLine})\nManşet: ${newspaper.headline}\nAlt Başlık: ${newspaper.subheadline}\nÖne Çıkan Söz: "${newspaper.pullQuote}"`,
      );
    }

    return parts.join('\n');
  }, [activeTab, story, storyInput, persona, interviewMessages, interviewView, newspaper]);

  /** Bağlam rozeti */
  const contextBadge = useMemo(() => {
    if (activeTab === 'story') {
      return story ? `Hikâye: ${story.title}` : 'Hikâye Stüdyosu';
    }
    if (newspaper && interviewView === 'newspaper') {
      return `Gazete: ${persona?.name ?? 'Baskı'}`;
    }
    return persona ? `Söyleşi: ${persona.name}` : 'Tarihi Röportaj';
  }, [activeTab, story, newspaper, interviewView, persona]);

  /** Yalnızca metin/kurgu/söyleşi odaklı hızlı öneri çipleri */
  const quickChips = useMemo(() => {
    if (activeTab === 'story') {
      if (story) {
        return [
          { label: 'Hikâyenin sonunu değiştir', text: 'Bu hikâyenin sonunu daha çarpıcı ve sürprizli bir şekilde yeniden yaz.' },
          { label: 'Diyalogları zenginleştir', text: 'Bu hikâyedeki karakterler arasına akıcı ve etkileyici bir diyalog sahnesi ekle.' },
          { label: '3 başlık alternatifi', text: 'Bu hikâye için 3 etkileyici alternatif başlık öner.' },
        ];
      }
      return [
        { label: 'Özgün kurgu fikri ver', text: 'Bana sıra dışı karakterler ve güçlü bir düğüm içeren 3 hikâye fikri öner.' },
        { label: 'İlginç karakter öner', text: 'Edebi bir hikâyede kullanılabilecek 3 özgün karakter ikilisi öner.' },
      ];
    }

    if (persona) {
      return [
        { label: '3 ilginç soru öner', text: `${persona.name} ile yaptığım söyleşi için 3 derin ve özgün soru öner.` },
        { label: 'Çarpıcı manşet öner', text: 'Bu söyleşiden çıkabilecek 3 çarpıcı gazete eki manşeti öner.' },
        { label: 'Konuğu kısaca özetle', text: `${persona.name} hakkında söyleşiyi derinleştirecek en önemli 3 bilgiyi özetle.` },
      ];
    }

    return [
      { label: 'Kiminle röportaj yapmalı?', text: 'Söyleşi yapmak için ilginç 3 şahsiyet ve sorulabilecek sıra dışı sorular öner.' },
      { label: 'Etkileyici soru teknikleri', text: 'Bir söyleşiyi unutulmaz kılacak 3 gazetecilik soru tekniği öner.' },
    ];
  }, [activeTab, story, persona]);

  const handleSend = useCallback(
    async (overrideText?: string) => {
      const cleanText = (overrideText ?? input).trim();
      if (!cleanText || loading) return;

      if (!overrideText) setInput('');

      const userMsg: AssistantMessage = {
        id: uid(),
        role: 'user',
        text: cleanText,
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      const replyId = uid();
      let inserted = false;
      try {
        const textHistory = messages
          .filter((m) => m.id !== 'welcome' && !m.isError)
          .map((m) => ({ role: m.role, text: m.text }));
        const reply = await assistantChat(textHistory, cleanText, contextInfo, (partial) => {
          if (!partial) return;
          if (!inserted) {
            inserted = true;
            setMessages((prev) => [...prev, { id: replyId, role: 'model', text: partial }]);
          } else {
            setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, text: partial } : m)));
          }
        });
        if (!inserted) {
          setMessages((prev) => [...prev, { id: replyId, role: 'model', text: reply }]);
        } else {
          setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, text: reply } : m)));
        }
      } catch (err) {
        if (inserted) {
          setMessages((prev) => prev.filter((m) => m.id !== replyId));
        }
        setMessages((prev) => [
          ...prev,
          {
            id: uid(),
            role: 'model',
            text: friendlyError(err),
            isError: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [input, loading, messages, contextInfo],
  );

  // Ana modüllerden gelen metin danışma komutlarını yakala
  useEffect(() => {
    if (!assistantRequest || loading) return;
    const req = assistantRequest;
    clearAssistantRequest();
    void handleSend(req.text);
  }, [assistantRequest, loading, clearAssistantRequest, handleSend]);

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  const resetChat = () => {
    setMessages([WELCOME_MESSAGE]);
  };

  return (
    <div className="panel flex h-full flex-col overflow-hidden">
      {/* Üst başlık */}
      <div className="border-b border-stone-800/90 bg-stone-900/90 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-400/15 ring-1 ring-amber-400/40">
              <Bot className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-stone-50">AI Asistan</h2>
              <p className="flex items-center gap-1.5 text-[11px] text-stone-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="max-w-[200px] truncate">{contextBadge}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={resetChat}
              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-200"
              title="Sohbeti temizle"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              onClick={closeAssistant}
              className="rounded-lg p-1.5 text-stone-300 transition hover:bg-stone-800 hover:text-white"
              title="Asistanı kapat"
              aria-label="Asistanı kapat"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mesaj akışı */}
      <div ref={scrollRef} className="thin-scroll flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex animate-fade-in justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-amber-500/20 px-3.5 py-2.5 text-sm text-amber-50 ring-1 ring-amber-500/30">
                <p className="whitespace-pre-wrap">{m.text}</p>
              </div>
            </div>
          ) : (
            <div key={m.id} className="animate-fade-in space-y-2">
              <div
                className={`rounded-2xl rounded-tl-sm border px-3.5 py-3 text-[13.5px] ${
                  m.isError
                    ? 'border-red-500/30 bg-red-950/40 text-red-200'
                    : 'border-stone-800 bg-stone-950/70 text-stone-200'
                }`}
              >
                <RichText text={m.text} />

                {!m.isError && m.id !== 'welcome' && (
                  <div className="mt-2 flex justify-end border-t border-stone-800/70 pt-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(m.id, m.text)}
                      className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-200"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" /> Kopyalandı
                        </>
                      ) : (
                        <>
                          <Clipboard className="h-3 w-3" /> Kopyala
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ),
        )}

        {loading && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-stone-800 bg-stone-950/60 px-3.5 py-3 text-xs text-stone-300">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-400" />
            <span>Yanıt hazırlanıyor…</span>
          </div>
        )}
      </div>

      {/* Bağlama duyarlı hızlı aksiyonlar */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-stone-800/70 px-3 py-2 thin-scroll">
        {quickChips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={loading}
            onClick={() => void handleSend(chip.text)}
            className="chip shrink-0 text-[11px]"
          >
            <Sparkles className="h-3 w-3 text-amber-400" />
            {chip.label}
          </button>
        ))}
      </div>

      {/* Mesaj girişi */}
      <div className="border-t border-stone-800 bg-stone-900/90 p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={2}
            placeholder="Hikâyeniz veya söyleşiniz hakkında soru sorun…"
            className="field max-h-28 min-h-[54px] flex-1 resize-none text-[13px]"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!input.trim() || loading}
            className="btn-primary h-[54px] w-11 shrink-0 p-0"
            title="Gönder"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
