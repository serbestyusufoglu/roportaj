import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookPlus,
  Bot,
  Check,
  Clipboard,
  Download,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Newspaper,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GENRE_LABELS } from '../data/story';
import {
  assistantChat,
  buildImagePrompt,
  friendlyError,
  generateImage,
  type ImagePromptKind,
} from '../services/geminiService';
import type { AssistantMode, GeneratedImage, ImageAspect } from '../types';
import { copyToClipboard, downloadImage, slugify, uid } from '../utils/helpers';
import RichText from './RichText';
import SafeImage from './SafeImage';

interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  mode: AssistantMode;
  text: string;
  image?: GeneratedImage;
  isError?: boolean;
}

const SOURCE_BADGE: Record<GeneratedImage['source'], string> = {
  gemini: 'Gemini Nano Banana 2.1',
  imagen: 'Nano Banana 2 Lite',
  pollinations: 'Pollinations Flux',
};

const WELCOME_MESSAGE: AssistantMessage = {
  id: 'welcome',
  role: 'model',
  mode: 'text',
  text:
    'Merhaba! Ben **Zaman Kalemi Asistanı**.\n\n' +
    '- Ekrandaki aktif **hikâye** veya **söyleşiyi** anlık olarak takip ederim; sonunu değiştirebilir, diyalog ekleyebilir veya soru önerebilirim.\n' +
    '- **Görsel Oluştur** moduna geçerek ya da mesajınızın başına `/gorsel` yazarak hikâye kapağı ve gazete portresi üretebilirsiniz.',
};

export default function RightAiAssistant() {
  const {
    activeTab,
    setActiveTab,
    storyInput,
    story,
    setStory,
    persona,
    interviewMessages,
    interviewView,
    setInterviewView,
    newspaper,
    setNewspaperImage,
    setNewspaperImageCredit,
    assistantOpen,
    closeAssistant,
    assistantRequest,
    clearAssistantRequest,
    notify,
  } = useApp();

  const [mode, setMode] = useState<AssistantMode>('text');
  const [aspect, setAspect] = useState<ImageAspect>('landscape');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [loadingHint, setLoadingHint] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<GeneratedImage | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (assistantOpen) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, loading, assistantOpen]);

  /** Sol panelin anlık bağlam özeti */
  const contextInfo = useMemo(() => {
    const parts: string[] = [
      `Aktif Sekme: ${activeTab === 'story' ? 'Modül 1 - Hikâye Oluşturucu' : 'Modül 2 - Tarihi Röportaj & Nostaljik Gazete'}`,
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
        `\n[AKTİF RÖPORTAJ]\nKonuk: ${persona.name} (${persona.title}${persona.years ? `, ${persona.years}` : ''})\nAşama: ${interviewView}\nSohbet Dökümü:\n${transcript}`,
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
    return persona ? `Röportaj: ${persona.name}` : 'Tarihi Röportaj';
  }, [activeTab, story, newspaper, interviewView, persona]);

  /** Hızlı öneri çipleri */
  const quickChips = useMemo(() => {
    if (activeTab === 'story') {
      if (story) {
        return [
          { label: 'Hikâyenin sonunu değiştir', text: 'Bu hikâyenin sonunu daha çarpıcı ve sürprizli bir şekilde yeniden yaz.', mode: 'text' as AssistantMode },
          { label: 'Kapak görseli çiz', text: 'Bu hikâyeye kapak görseli çiz', mode: 'image' as AssistantMode },
          { label: '3 başlık alternatifi', text: 'Bu hikâye için 3 etkileyici alternatif başlık öner.', mode: 'text' as AssistantMode },
        ];
      }
      return [
        { label: 'Özgün kurgu fikri ver', text: 'Bana sıra dışı karakterler ve güçlü bir düğüm içeren 3 hikâye fikri öner.', mode: 'text' as AssistantMode },
        { label: 'Masalsı sahne çiz', text: 'Sisli bir kasabada gece yarısı ışıldayan eski bir saat kulesi', mode: 'image' as AssistantMode },
      ];
    }

    if (persona) {
      return [
        { label: '3 ilginç soru öner', text: `${persona.name} ile yaptığım söyleşi için dönemine uygun 3 derin ve ilginç soru öner.`, mode: 'text' as AssistantMode },
        { label: 'Editoryal portre çiz', text: `${persona.name} için gazete eki portresi çiz`, mode: 'image' as AssistantMode },
        { label: 'Çarpıcı manşet öner', text: 'Bu söyleşiden çıkabilecek 3 çarpıcı tarih eki manşeti öner.', mode: 'text' as AssistantMode },
      ];
    }

    return [
      { label: 'Kiminle röportaj yapmalı?', text: 'Tarihi röportaj için ilginç 3 şahsiyet ve sorulabilecek sıra dışı sorular öner.', mode: 'text' as AssistantMode },
      { label: 'Gravür tarzı görsel', text: '19. yüzyıl İstanbul Boğazı gravürü, eski gazete illüstrasyonu', mode: 'image' as AssistantMode },
    ];
  }, [activeTab, story, persona]);

  const runImageFlow = useCallback(
    async (userText: string) => {
      const lower = userText.toLocaleLowerCase('tr-TR');
      let kind: ImagePromptKind = 'free';
      let chosenAspect: ImageAspect = aspect;
      let seedDescription = userText;

      const refersNewspaper =
        lower.includes('gazete') ||
        lower.includes('manşet') ||
        lower.includes('manset') ||
        lower.includes('portre') ||
        lower.includes('söyleşi') ||
        lower.includes('soylesi') ||
        lower.includes('gravür') ||
        lower.includes('gravur') ||
        (activeTab === 'interview' && Boolean(persona));

      const refersStory =
        !refersNewspaper &&
        (lower.includes('hikâye') ||
          lower.includes('hikaye') ||
          lower.includes('kapak') ||
          (activeTab === 'story' && story && (lower.includes('bu ') || lower.length < 28)));

      if (refersNewspaper && (newspaper || persona)) {
        kind = 'newspaper';
        chosenAspect = 'portrait';
        seedDescription = `${persona ? `${persona.name} (${persona.title}, ${persona.portraitPrompt})` : ''}\n${newspaper ? `Manşet: ${newspaper.headline} - ${newspaper.subheadline}` : ''}\nKullanıcı İsteği: ${userText}`;
      } else if (refersStory && story) {
        kind = 'story-cover';
        chosenAspect = 'landscape';
        seedDescription = `Hikâye Başlığı: ${story.title}\nTür: ${GENRE_LABELS[story.input.genre]}\nKarakterler: ${story.input.characters}\nMekân: ${story.input.place}\nZaman: ${story.input.time}\nOlay: ${story.input.plot}\nÖzet: ${story.paragraphs.slice(0, 3).join(' ')}\nKullanıcı İsteği: ${userText}`;
      }

      setLoadingHint('Sahne kurgulanıyor ve görsel çiziliyor…');
      const finalPrompt = await buildImagePrompt(seedDescription, kind);
      const generated = await generateImage(finalPrompt, chosenAspect);

      const label =
        kind === 'story-cover'
          ? 'Hikâyeniz için kapak görseli hazır! Tek tıkla hikâyeye ekleyebilir ya da gazete manşetine yerleştirebilirsiniz.'
          : kind === 'newspaper'
            ? 'Editoryal portre görseli hazır! Tek tıkla gazete manşetine yerleştirebilirsiniz.'
            : 'Görsel oluşturuldu! Aşağıdaki butonlarla çalışmanıza ekleyebilirsiniz.';

      setMessages((prev) => [
        ...prev,
        {
          id: uid(),
          role: 'model',
          mode: 'image',
          text: label,
          image: generated,
        },
      ]);
    },
    [aspect, activeTab, story, persona, newspaper],
  );

  const handleSend = useCallback(
    async (overrideText?: string, overrideMode?: AssistantMode) => {
      const raw = (overrideText ?? input).trim();
      if (!raw || loading) return;

      const slashMatch = raw.match(/^\/(?:gorsel|görsel|resim|img)\b\s*(.*)$/i);
      const effectiveMode: AssistantMode = slashMatch ? 'image' : (overrideMode ?? mode);
      const cleanText = slashMatch
        ? slashMatch[1].trim() ||
          (activeTab === 'story' && story
            ? 'Bu hikâyeye kapak görseli çiz'
            : persona
              ? `${persona.name} için dönem gazetesi gravürü çiz`
              : 'Eski bir kütüphanede mum ışığında yazı yazan bir tüy kalem')
        : raw;

      if (!overrideText) setInput('');
      if (slashMatch) setMode('image');

      const userMsg: AssistantMessage = {
        id: uid(),
        role: 'user',
        mode: effectiveMode,
        text: raw,
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        if (effectiveMode === 'image') {
          await runImageFlow(cleanText);
        } else {
          setLoadingHint('Yanıt hazırlanıyor…');
          const textHistory = messages
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .map((m) => ({ role: m.role, text: m.text }));
          const reply = await assistantChat(textHistory, cleanText, contextInfo);
          setMessages((prev) => [
            ...prev,
            {
              id: uid(),
              role: 'model',
              mode: 'text',
              text: reply,
            },
          ]);
        }
      } catch (err) {
        const msg = friendlyError(err);
        setMessages((prev) => [
          ...prev,
          {
            id: uid(),
            role: 'model',
            mode: effectiveMode,
            text: msg,
            isError: true,
          },
        ]);
      } finally {
        setLoading(false);
        setLoadingHint('');
      }
    },
    [input, loading, mode, activeTab, story, persona, runImageFlow, messages, contextInfo],
  );

  // Sol panelden gelen tek tık komutlarını ("Bu hikâyeye kapak görseli çiz" vb.) yakala
  useEffect(() => {
    if (!assistantRequest || loading) return;
    const req = assistantRequest;
    clearAssistantRequest();
    setMode(req.mode);
    void handleSend(req.text, req.mode);
  }, [assistantRequest, loading, clearAssistantRequest, handleSend]);

  const applyToStory = (url: string) => {
    if (!story) {
      notify('Önce sol panelde bir hikâye oluşturun; ardından görseli kapağa ekleyebilirsiniz.', 'info');
      setActiveTab('story');
      return;
    }
    setStory((prev) => (prev ? { ...prev, coverImage: url } : prev));
    setActiveTab('story');
    notify('Görsel hikâye kapağına eklendi!', 'success');
  };

  const applyToNewspaper = (url: string) => {
    setNewspaperImage(url);
    setNewspaperImageCredit('Zaman Kalemi AI Görsel Stüdyosu');
    setActiveTab('interview');
    if (newspaper) {
      setInterviewView('newspaper');
      notify('Görsel gazete manşetine yerleştirildi!', 'success');
    } else {
      notify('Görsel kaydedildi! Röportajı tamamlayıp "Gazete Baskısı Oluştur" dediğinizde manşette yer alacak.', 'info');
    }
  };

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

  const isSlashImage = /^\/(?:gorsel|görsel|resim|img)\b/i.test(input.trim());

  return (
    <div className="panel flex h-full flex-col overflow-hidden">
      {/* Üst başlık */}
      <div className="border-b border-stone-800/90 bg-stone-900/90 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400/20 to-fuchsia-500/20 ring-1 ring-amber-400/40">
              <Bot className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-stone-50">AI Asistan &amp; Görsel Stüdyosu</h2>
              <p className="flex items-center gap-1.5 text-[11px] text-stone-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="truncate max-w-[190px]">{contextBadge}</span>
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

        {/* Çift Modlu Anahtar */}
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-stone-800 bg-stone-950/70 p-1">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
              mode === 'text' && !isSlashImage
                ? 'bg-stone-800 text-amber-200 shadow-sm ring-1 ring-amber-500/30'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Soru &amp; Metin
          </button>
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
              mode === 'image' || isSlashImage
                ? 'bg-gradient-to-r from-amber-500/25 to-fuchsia-500/25 text-amber-100 shadow-sm ring-1 ring-amber-400/40'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Görsel Oluştur
          </button>
        </div>

        {(mode === 'image' || isSlashImage) && (
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-stone-400">
            <span>En-Boy Oranı:</span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'landscape', label: '16:9 Kapak' },
                  { id: 'portrait', label: '3:4 Gravür' },
                  { id: 'square', label: '1:1 Kare' },
                ] as { id: ImageAspect; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspect(opt.id)}
                  className={`rounded-md px-2 py-0.5 transition ${
                    aspect === opt.id
                      ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                      : 'bg-stone-800/60 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mesaj akışı */}
      <div ref={scrollRef} className="thin-scroll flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex animate-fade-in justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-amber-500/20 px-3.5 py-2.5 text-sm text-amber-50 ring-1 ring-amber-500/30">
                {m.mode === 'image' && (
                  <span className="mb-1 inline-flex items-center gap-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                    <Sparkles className="h-2.5 w-2.5" /> Görsel İsteği
                  </span>
                )}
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

                {m.image && (
                  <div className="mt-3 space-y-2.5">
                    <div className="group relative overflow-hidden rounded-xl border border-stone-700/80 bg-stone-900">
                      <SafeImage
                        src={m.image.url}
                        alt={m.image.prompt}
                        onClick={() => setLightbox(m.image!)}
                        className="max-h-64 w-full cursor-zoom-in object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                      <div className="flex items-center justify-between bg-stone-950/85 px-2.5 py-1.5 text-[10px] text-stone-400">
                        <span>Motor: {SOURCE_BADGE[m.image.source]}</span>
                        <button
                          onClick={() => downloadImage(m.image!.url, `zaman-kalemi-${slugify(m.text)}.png`)}
                          className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
                          title="Görseli indir"
                        >
                          <Download className="h-3 w-3" /> İndir
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => applyToStory(m.image!.url)}
                        className="btn-ghost justify-center px-2.5 py-2 text-xs text-amber-200 hover:border-amber-500/50"
                      >
                        <BookPlus className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>Hikâyeye Ekle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyToNewspaper(m.image!.url)}
                        className="btn-ghost justify-center px-2.5 py-2 text-xs text-amber-200 hover:border-amber-500/50"
                      >
                        <Newspaper className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>Gazete Manşetine Yerleştir</span>
                      </button>
                    </div>
                  </div>
                )}

                {!m.image && !m.isError && m.id !== 'welcome' && (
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
            <span>{loadingHint || 'İşleniyor…'}</span>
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
            onClick={() => {
              setMode(chip.mode);
              void handleSend(chip.text, chip.mode);
            }}
            className="chip shrink-0 text-[11px]"
          >
            {chip.mode === 'image' ? (
              <Wand2 className="h-3 w-3 text-fuchsia-400" />
            ) : (
              <Sparkles className="h-3 w-3 text-amber-400" />
            )}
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
            placeholder={
              mode === 'image' || isSlashImage
                ? 'Çizilecek sahneyi tarif edin (ör. "Bu hikâyeye kapak görseli çiz")…'
                : 'Soru sorun veya "/gorsel ..." yazarak görsel üretin…'
            }
            className="field max-h-28 min-h-[54px] flex-1 resize-none text-[13px]"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!input.trim() || loading}
            className="btn-primary h-[54px] w-11 shrink-0 p-0"
            title={mode === 'image' || isSlashImage ? 'Görsel Oluştur' : 'Gönder'}
          >
            {mode === 'image' || isSlashImage ? <Wand2 className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Büyük görsel önizleme (Lightbox) */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-stone-700 bg-stone-900 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightbox(null)}
              className="absolute right-5 top-5 rounded-full bg-black/70 p-2 text-stone-200 hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            <SafeImage src={lightbox.url} alt={lightbox.prompt} className="max-h-[75vh] w-auto rounded-xl object-contain" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs text-stone-400">Kaynak: {SOURCE_BADGE[lightbox.source]}</span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    applyToStory(lightbox.url);
                    setLightbox(null);
                  }}
                  className="btn-ghost text-xs"
                >
                  <BookPlus className="h-3.5 w-3.5 text-amber-400" /> Hikâyeye Ekle
                </button>
                <button
                  onClick={() => {
                    applyToNewspaper(lightbox.url);
                    setLightbox(null);
                  }}
                  className="btn-ghost text-xs"
                >
                  <Newspaper className="h-3.5 w-3.5 text-amber-400" /> Gazete Manşetine Yerleştir
                </button>
                <button
                  onClick={() => downloadImage(lightbox.url, 'zaman-kalemi-gorsel.png')}
                  className="btn-primary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> İndir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
