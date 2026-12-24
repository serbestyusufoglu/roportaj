import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, ImagePlus, Loader2, Printer, RefreshCw, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { generateImage } from '../services/geminiService';
import { downloadElementAsPng, printElement, slugify } from '../utils/helpers';
import { toVintageDataUrl } from '../utils/image';

interface Props {
  onBack: () => void;
  onRegenerate: () => void;
  regenerating: boolean;
}

const upper = (s: string) => s.toLocaleUpperCase('tr-TR');

/** Paragrafları iki sütuna, karakter uzunluğuna göre dengeli dağıtır (sol sütunda görsel olduğu için daha az metin). */
function splitColumns(paragraphs: string[], leftShare = 0.4): [string[], string[]] {
  const total = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const left: string[] = [];
  const right: string[] = [];
  let acc = 0;
  paragraphs.forEach((p, i) => {
    if (i === 0 || acc + p.length / 2 <= total * leftShare) {
      left.push(p);
      acc += p.length;
    } else right.push(p);
  });
  if (right.length === 0 && left.length > 1) right.push(left.pop()!);
  return [left, right];
}

export default function NewspaperPreview({ onBack, onRegenerate, regenerating }: Props) {
  const { newspaper, newspaperImage, setNewspaperImage, persona, sendToAssistant, notify } = useApp();
  const [processed, setProcessed] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const autoRef = useRef<unknown>(null);

  // Görseli sepya gravür efektine dönüştür (PNG çıktısında da görünsün diye piksellere uygulanır)
  useEffect(() => {
    let cancelled = false;
    setProcessed(null);
    if (newspaperImage) {
      toVintageDataUrl(newspaperImage).then((res) => {
        if (!cancelled) setProcessed(res);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [newspaperImage]);

  const generatePortrait = async () => {
    if (!persona) return;
    setImgLoading(true);
    try {
      const prompt = `${persona.portraitPrompt}, vintage newspaper engraving, black and white etching, fine cross-hatching, 19th century print illustration, no text, no letters`;
      const img = await generateImage(prompt, 'portrait');
      setNewspaperImage(img.url);
    } catch {
      notify('Gravür oluşturulamadı.', 'error');
    } finally {
      setImgLoading(false);
    }
  };

  // Gazete ilk kez basıldığında görsel yoksa otomatik gravür üret
  useEffect(() => {
    if (newspaper && !newspaperImage && autoRef.current !== newspaper) {
      autoRef.current = newspaper;
      void generatePortrait();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newspaper]);

  const [leftCol, rightCol] = useMemo(() => splitColumns(newspaper?.paragraphs ?? []), [newspaper]);

  if (!newspaper || !persona) return null;

  const handlePng = async () => {
    if (!areaRef.current) return;
    setDownloading(true);
    try {
      await downloadElementAsPng(areaRef.current, `${slugify(newspaper.newspaperName)}-${slugify(persona.name)}.png`);
      notify('Gazete sayfası PNG olarak indirildi.', 'success');
    } catch (err) {
      console.error(err);
      notify('PNG oluşturulamadı. Lütfen tekrar deneyin.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (areaRef.current) printElement(areaRef.current, newspaper.newspaperName);
  };

  const displayImage = processed ?? newspaperImage;
  const rule = 'border-t border-[#1f1a14]';

  return (
    <div className="animate-fade-in space-y-4">
      {/* Araç çubuğu */}
      <div className="panel flex flex-wrap items-center gap-2 px-4 py-3">
        <button onClick={onBack} className="btn-ghost">
          <ArrowLeft className="h-4 w-4" /> Stüdyoya Dön
        </button>
        <button onClick={onRegenerate} disabled={regenerating} className="btn-ghost">
          {regenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Yeniden Bas
        </button>
        <button onClick={generatePortrait} disabled={imgLoading} className="btn-ghost">
          {imgLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Gravürü Yenile
        </button>
        <button onClick={() => sendToAssistant('Bu gazete haberine uygun bir manşet görseli çiz', 'image')} className="btn-ghost">
          <Sparkles className="h-4 w-4 text-amber-400" /> Asistanla Görsel
        </button>
        <div className="flex-1" />
        <button onClick={handlePrint} className="btn-ghost">
          <Printer className="h-4 w-4" /> Yazdır
        </button>
        <button onClick={handlePng} disabled={downloading} className="btn-primary">
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PNG İndir
        </button>
      </div>

      {/* Gazete sayfası */}
      <div className="thin-scroll overflow-x-auto rounded-2xl bg-stone-950/40 p-3 sm:p-6">
        <div
          id="newspaper-print-area"
          ref={areaRef}
          lang="tr"
          className="newspaper-paper mx-auto font-news shadow-2xl shadow-black/60"
          style={{ width: 860, padding: '34px 38px 28px' }}
        >
          {/* Üst şerit */}
          <div className="flex items-center justify-between text-[11px] tracking-[0.12em]">
            <span>{upper(newspaper.issueNumber)}</span>
            <span className="italic tracking-normal">Günlük Siyasi, İlmi ve Edebi Türkçe Gazetedir</span>
            <span>{upper(newspaper.price)}</span>
          </div>
          <div className={`${rule} mt-2`} />

          {/* Gazete adı */}
          <h1
            className="py-3 text-center font-display font-black leading-none text-[#14110d]"
            style={{ fontSize: newspaper.newspaperName.length > 22 ? 50 : 62, letterSpacing: '0.01em' }}
          >
            {upper(newspaper.newspaperName)}
          </h1>
          <p className="-mt-1 mb-2 text-center text-[11px] italic">
            Sahib-i İmtiyaz ve Müdür-i Mesul: Zaman Kalemi Matbaası · Her gün neşrolunur
          </p>

          {/* Çift çizgi + tarih damgası */}
          <div className="border-t-[3px] border-[#1f1a14]" />
          <div className={`${rule} mt-[3px]`} />
          <div className="flex items-center justify-between py-1.5 text-[12px] font-bold tracking-[0.08em]">
            <span>{upper(newspaper.city)}</span>
            <span className="rounded-sm border border-[#1f1a14] px-3 py-0.5">{newspaper.dateLine}</span>
            <span>RÖPORTAJ NÜSHASI</span>
          </div>
          <div className={rule} />
          <div className={`border-t-[3px] border-[#1f1a14] mt-[3px]`} />

          {/* Manşet */}
          <div className="mt-5 text-center">
            <span className="inline-block border border-[#1f1a14] px-3 py-0.5 text-[11px] font-bold tracking-[0.3em]">
              {upper(newspaper.kicker)}
            </span>
            <h2
              className="mx-auto mt-3 font-display font-black leading-[1.04] text-[#14110d]"
              style={{ fontSize: newspaper.headline.length > 55 ? 36 : 44 }}
            >
              {upper(newspaper.headline)}
            </h2>
            {newspaper.subheadline && (
              <p className="mx-auto mt-3 max-w-[680px] font-display text-[18px] italic leading-snug text-[#2b2118]">
                {newspaper.subheadline}
              </p>
            )}
            <div className="mt-4 flex items-center justify-center gap-3 text-[13px]">
              <span className="h-px w-24 bg-[#1f1a14]" />
              <span>✦ ✦ ✦</span>
              <span className="h-px w-24 bg-[#1f1a14]" />
            </div>
          </div>

          {/* İki sütunlu mizanpaj */}
          <div className="mt-4 grid grid-cols-2">
            {/* Sol sütun */}
            <div className="border-r border-[#1f1a14]/70 pr-5">
              <figure className="mb-4">
                <div className="border-2 border-[#1f1a14] bg-[#e9dfc4] p-1">
                  {displayImage ? (
                    <div
                      role="img"
                      aria-label={persona.name}
                      className="w-full bg-cover bg-center"
                      style={{
                        aspectRatio: '3 / 4',
                        backgroundImage: `url("${displayImage}")`,
                        filter: processed ? undefined : 'grayscale(1) sepia(0.6) contrast(1.15)',
                      }}
                    />
                  ) : (
                    <div
                      className="flex w-full flex-col items-center justify-center gap-3 bg-[#ddd0b0] text-[#5a4a35]"
                      style={{ aspectRatio: '3 / 4' }}
                    >
                      {imgLoading ? (
                        <>
                          <Loader2 className="h-8 w-8 animate-spin" data-html2canvas-ignore="true" />
                          <span className="text-sm italic">Gravür hakkediliyor…</span>
                        </>
                      ) : (
                        <span className="font-display text-6xl font-black opacity-60">{persona.initials}</span>
                      )}
                    </div>
                  )}
                </div>
                <figcaption className="mt-1.5 text-center text-[12px] italic leading-snug">{newspaper.imageCaption}</figcaption>
              </figure>

              <div className="space-y-3 text-justify text-[14.5px] leading-[1.6]">
                {leftCol.map((p, i) =>
                  i === 0 ? (
                    <p key={i}>
                      <span className="float-left mr-1.5 mt-[3px] font-display text-[46px] font-black leading-[0.8]">{p.charAt(0)}</span>
                      {p.slice(1)}
                    </p>
                  ) : (
                    <p key={i} className="indent-5">
                      {p}
                    </p>
                  ),
                )}
              </div>
            </div>

            {/* Sağ sütun */}
            <div className="pl-5">
              {newspaper.pullQuote && (
                <blockquote className="mb-4 border-y-2 border-[#1f1a14] px-2 py-3 text-center">
                  <span className="block font-display text-[40px] leading-[0.6]">“</span>
                  <p className="font-display text-[19px] font-semibold italic leading-snug">{newspaper.pullQuote}</p>
                  <p className="mt-2 text-[11px] font-bold tracking-[0.2em]">— {upper(persona.name)}</p>
                </blockquote>
              )}
              <div className="space-y-3 text-justify text-[14.5px] leading-[1.6]">
                {rightCol.map((p, i) => (
                  <p key={i} className="indent-5">
                    {p}
                  </p>
                ))}
              </div>

              <div className="mt-5 border-[3px] border-double border-[#1f1a14] p-3 text-center">
                <p className="text-[10px] font-bold tracking-[0.35em]">İLÂN</p>
                <p className="mt-1 font-display text-[15px] font-bold">ZAMAN KALEMİ MATBAASI</p>
                <p className="text-[11.5px] italic leading-snug">
                  Her nevi hikâye, röportaj ve hatırat itina ile tab olunur. Müracaat mahalli: Hayal Sokağı, No: 1923
                </p>
              </div>
            </div>
          </div>

          {/* Alt bilgi */}
          <div className={`${rule} mt-5`} />
          <div className="flex items-center justify-between pt-1.5 text-[10.5px] italic">
            <span>Muhabirimiz zamanda yolculuk ederek bu mülakatı bizzat icra etmiştir.</span>
            <span>Yapay zekâ ile tasavvur edilmiştir.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
