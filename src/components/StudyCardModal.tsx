import { useState } from 'react';
import {
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Clock,
  GraduationCap,
  HelpCircle,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import type { Persona, StudyCardData } from '../types';
import { copyToClipboard } from '../utils/helpers';

interface Props {
  open: boolean;
  loading: boolean;
  error: string | null;
  persona: Persona;
  data: StudyCardData | null;
  onClose: () => void;
  onRetry: () => void;
}

export default function StudyCardModal({ open, loading, error, persona, data, onClose, onRetry }: Props) {
  const [openHints, setOpenHints] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const toggleHint = (idx: number) => {
    setOpenHints((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleCopy = async () => {
    if (!data) return;
    const text = [
      `${persona.name} — Söyleşi Özeti & Bilgi Kartı`,
      '',
      'ÖZET:',
      data.summary,
      '',
      'ZAMAN ÇİZELGESİ:',
      ...data.timeline.map((t) => `• ${t.year}: ${t.event}`),
      '',
      '3 TEMEL GERÇEK:',
      ...data.keyFacts.map((f, i) => `${i + 1}. ${f}`),
      '',
      'DEĞERLENDİRME SORULARI:',
      ...data.questions.map((q, i) => `${i + 1}. ${q.question}\n   İpucu: ${q.hint}`),
    ].join('\n');

    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl animate-fade-in flex-col overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-900 shadow-2xl shadow-black/75">
        <div className="h-1 bg-gradient-to-r from-emerald-400 via-amber-400 to-amber-600" />

        {/* Üst başlık */}
        <div className="flex items-center justify-between gap-3 border-b border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-500/40">
              <GraduationCap className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-stone-50">{persona.name} · Bilgi Kartı</h2>
              <p className="text-xs text-stone-400">Eğitim Modu · Söyleşi Özeti, Zaman Çizelgesi ve Değerlendirme</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {data && (
              <>
                <button onClick={() => void handleCopy()} className="btn-ghost px-2.5 py-1.5 text-xs">
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Clipboard className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{copied ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>
                <button onClick={handlePrint} className="btn-ghost px-2.5 py-1.5 text-xs">
                  <Printer className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Yazdır</span>
                </button>
              </>
            )}
            <button onClick={onClose} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* İçerik */}
        <div className="thin-scroll flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-stone-300">
              <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
              <p className="text-sm">Bilgi kartı ve değerlendirme soruları hazırlanıyor…</p>
            </div>
          ) : error ? (
            <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-center">
              <p className="text-sm text-red-200">{error}</p>
              <button onClick={onRetry} className="btn-primary px-4 py-2 text-xs">
                Tekrar Dene
              </button>
            </div>
          ) : data ? (
            <div className="space-y-6">
              {/* Özet */}
              <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <BookOpenCheck className="h-4 w-4" /> Söyleşi Özeti
                </h3>
                <p className="font-serif text-sm leading-relaxed text-stone-200">{data.summary}</p>
              </section>

              {/* Zaman Çizelgesi */}
              {data.timeline.length > 0 && (
                <section>
                  <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-300">
                    <Clock className="h-4 w-4 text-amber-400" /> Kısa Zaman Çizelgesi
                  </h3>
                  <div className="space-y-2.5 border-l-2 border-amber-500/30 pl-4">
                    {data.timeline.map((item, idx) => (
                      <div key={idx} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-stone-900" />
                        <span className="inline-block rounded bg-stone-800 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                          {item.year}
                        </span>
                        <p className="mt-1 text-sm text-stone-200">{item.event}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 3 Temel Gerçek */}
              {data.keyFacts.length > 0 && (
                <section>
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-300">
                    <Sparkles className="h-4 w-4 text-emerald-400" /> Akılda Kalacak 3 Temel Gerçek
                  </h3>
                  <ul className="space-y-2">
                    {data.keyFacts.map((fact, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-stone-800 bg-stone-950/60 px-3.5 py-2.5 text-sm text-stone-200"
                      >
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-300">
                          {idx + 1}
                        </span>
                        <span>{fact}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* 3 Değerlendirme Sorusu */}
              {data.questions.length > 0 && (
                <section>
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-300">
                    <HelpCircle className="h-4 w-4 text-sky-400" /> Söyleşiden 3 Değerlendirme Sorusu
                  </h3>
                  <div className="space-y-2.5">
                    {data.questions.map((q, idx) => {
                      const shown = Boolean(openHints[idx]);
                      return (
                        <div key={idx} className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5">
                          <p className="text-sm font-medium text-stone-100">
                            {idx + 1}. {q.question}
                          </p>
                          {q.hint && (
                            <div className="mt-2">
                              <button
                                type="button"
                                onClick={() => toggleHint(idx)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200"
                              >
                                {shown ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                {shown ? 'Örnek cevabı gizle' : 'Örnek cevap ipucunu göster'}
                              </button>
                              {shown && (
                                <p className="mt-1.5 rounded-lg border border-stone-800 bg-stone-900/90 px-3 py-2 text-xs leading-relaxed text-stone-300">
                                  {q.hint}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
