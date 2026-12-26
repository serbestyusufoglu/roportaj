import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Palette,
  PencilLine,
  Printer,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { generateImage } from '../services/geminiService';
import { fetchPersonaWikiImages, type WikiImageItem } from '../services/wikipediaService';
import type { NewspaperData, Persona } from '../types';
import { downloadElementAsPng, printElement, slugify } from '../utils/helpers';
import { toCleanDataUrl, toVintageDataUrl } from '../utils/image';

interface Props {
  onBack: () => void;
  onRegenerate: () => void;
  regenerating: boolean;
}

/** Kişiliğe ve döneme göre tek tıkla seçilebilecek alternatif gazete/ek adları */
function getSuggestedNames(persona: Persona, currentName: string): string[] {
  const personaPresets: Record<string, string[]> = {
    ataturk: ['Cumhuriyet Postası', 'Ankara Tarih Eki', 'Ulus Kültür Günlüğü'],
    fatih: ['Boğaziçi Tarih Günlüğü', 'İstanbul Kültür Eki', 'Asırların İzinde'],
    sinan: ['İstanbul Sanat & Mimari', 'Kubbe ve Taş Eki', 'Mimarlık Günlüğü'],
    ibnisina: ['Bilim ve Hikmet Postası', 'Şark Bilim Eki', 'Tıp ve Felsefe Günlüğü'],
    curie: ['Bilim Dünyası Eki', 'Paris Bilim Postası', 'Keşif ve Bilim Günlüğü'],
    davinci: ['Rönesans Sanat Günlüğü', 'Floransa Kültür Eki', 'Sanat ve Keşif Postası'],
    nasreddin: ['Anadolu Sohbet Postası', 'Akşehir Kültür Eki', 'Anadolu Bilgelik Günlüğü'],
  };

  const base = personaPresets[persona.id] ?? [
    `${persona.name.split(' ').slice(-1)[0]} Dönemi Özel Eki`,
    'Tarih & Kültür Postası',
    'Zamanın İzinde Eki',
  ];

  const extras = ['Tarih Postası', 'Pazar Tarih & Kültür Eki'];
  const all = [currentName, ...base, ...extras].filter(Boolean);
  return Array.from(new Set(all)).slice(0, 5);
}

/** Alt devam paragraflarını karakter sayısına göre iki dengeli sütuna böler. */
function splitBalancedColumns(paragraphs: string[]): [string[], string[]] {
  if (paragraphs.length <= 1) return [paragraphs, []];
  const total = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const left: string[] = [];
  const right: string[] = [];
  let acc = 0;
  paragraphs.forEach((p, idx) => {
    if (idx === 0 || (acc + p.length * 0.5 <= total * 0.52 && idx < paragraphs.length - 1)) {
      left.push(p);
      acc += p.length;
    } else {
      right.push(p);
    }
  });
  return [left, right];
}

export default function NewspaperPreview({ onBack, onRegenerate, regenerating }: Props) {
  const {
    newspaper,
    setNewspaper,
    newspaperImage,
    setNewspaperImage,
    newspaperImageCredit,
    setNewspaperImageCredit,
    saveCurrentNewspaperToArchive,
    user,
    openAuth,
    persona,
    notify,
  } = useApp();

  const [vintageMode, setVintageMode] = useState(false);
  const [processed, setProcessed] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [wikiImages, setWikiImages] = useState<WikiImageItem[]>([]);
  const areaRef = useRef<HTMLDivElement>(null);
  const loadedPersonaIdRef = useRef<string | null>(null);

  // PNG indirmede CORS sorunu yaşanmaması için harici görselleri data URL'ye hazırla (sepya modunda sepya uygula)
  useEffect(() => {
    let cancelled = false;
    setProcessed(null);
    if (newspaperImage) {
      const converter = vintageMode ? toVintageDataUrl : toCleanDataUrl;
      converter(newspaperImage).then((res) => {
        if (!cancelled) setProcessed(res);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [newspaperImage, vintageMode]);

  const generateAiFallbackPortrait = async () => {
    if (!persona) return;
    setImgLoading(true);
    try {
      const prompt = `${persona.portraitPrompt}, warm editorial portrait illustration for a modern history magazine supplement, dignified natural lighting, fine artistic detail, clean subtle background, no text, no letters`;
      const img = await generateImage(prompt, 'portrait');
      setNewspaperImage(img.url);
      setNewspaperImageCredit('Yapay Zekâ Editoryal İllüstrasyon');
    } catch {
      notify('Portre görseli oluşturulamadı.', 'error');
    } finally {
      setImgLoading(false);
    }
  };

  // Wikipedia & Wikimedia Commons orijinal telifsiz portre görsellerini otomatik yükle
  useEffect(() => {
    if (!persona) return;
    let cancelled = false;
    const shouldAutoAssign = !newspaperImage || loadedPersonaIdRef.current !== persona.id;
    loadedPersonaIdRef.current = persona.id;

    setImgLoading(true);
    fetchPersonaWikiImages(persona)
      .then(async (items) => {
        if (cancelled) return;
        setWikiImages(items);
        if (items.length > 0) {
          if (shouldAutoAssign && !newspaperImage) {
            setNewspaperImage(items[0].url);
            setNewspaperImageCredit(`${items[0].sourceLabel} · ${items[0].license}`);
          }
          setImgLoading(false);
        } else if (shouldAutoAssign && !newspaperImage) {
          // Wikipedia'da görseli bulunmayan çok nadir/kurgusal bir isimse AI illüstrasyona düş
          await generateAiFallbackPortrait();
        } else {
          setImgLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setImgLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persona]);

  const selectWikiImage = (item: WikiImageItem) => {
    setNewspaperImage(item.url);
    setNewspaperImageCredit(`${item.sourceLabel} · ${item.license}`);
    notify('Orijinal arşiv görseli gazeteye yerleştirildi.', 'success');
  };

  const heroParagraphs = useMemo(() => (newspaper?.paragraphs ?? []).slice(0, 3), [newspaper]);
  const restParagraphs = useMemo(() => (newspaper?.paragraphs ?? []).slice(3), [newspaper]);
  const [bottomLeft, bottomRight] = useMemo(() => splitBalancedColumns(restParagraphs), [restParagraphs]);

  if (!newspaper || !persona) return null;

  const updateField = <K extends keyof NewspaperData>(field: K, value: NewspaperData[K]) => {
    setNewspaper({ ...newspaper, [field]: value });
  };

  const suggestedNames = getSuggestedNames(persona, newspaper.newspaperName);

  const handlePng = async () => {
    if (!user) {
      notify('Gazeteyi indirmek için lütfen giriş yapın.', 'info');
      openAuth('login');
      return;
    }
    if (!areaRef.current) return;
    setDownloading(true);
    try {
      await downloadElementAsPng(
        areaRef.current,
        `${slugify(newspaper.newspaperName)}-${slugify(persona.name)}.png`,
        '#faf7f0',
      );
      notify('Gazete eki PNG olarak indirildi.', 'success');
    } catch (err) {
      console.error(err);
      notify('PNG oluşturulamadı. Lütfen tekrar deneyin.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (!user) {
      notify('Gazeteyi yazdırmak için lütfen giriş yapın.', 'info');
      openAuth('login');
      return;
    }
    if (areaRef.current) printElement(areaRef.current, newspaper.newspaperName);
  };

  const displayImage = processed ?? newspaperImage;
  const tagline = newspaper.tagline || 'Haftalık Tarih, Kültür ve Düşünce Eki';

  return (
    <div className="animate-fade-in space-y-4">
      {/* Üst araç çubuğu */}
      <div className="panel flex flex-wrap items-center gap-2 px-4 py-3">
        <button onClick={onBack} className="btn-ghost">
          <ArrowLeft className="h-4 w-4" /> Stüdyoya Dön
        </button>
        <button onClick={onRegenerate} disabled={regenerating} className="btn-ghost">
          {regenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Yeniden Yaz
        </button>
        <button
          onClick={() => setGalleryOpen((v) => !v)}
          className={`btn-ghost ${galleryOpen ? 'border-amber-500/60 bg-amber-500/15 text-amber-200' : ''}`}
        >
          <Globe className="h-4 w-4 text-emerald-400" />
          <span>Wikipedia Görselleri ({wikiImages.length})</span>
        </button>
        <button
          onClick={() => setEditing((v) => !v)}
          className={`btn-ghost ${editing ? 'border-amber-500/60 bg-amber-500/15 text-amber-200' : ''}`}
        >
          <PencilLine className="h-4 w-4 text-amber-400" />
          {editing ? 'Düzenlemeyi Kapat' : 'Adı & Başlığı Düzenle'}
        </button>
        <button
          onClick={() => setVintageMode((v) => !v)}
          className="btn-ghost"
          title="Portre renk tonunu değiştir"
        >
          <Palette className="h-4 w-4 text-amber-400" />
          {vintageMode ? 'Orijinal Ton' : 'Sepya Ton'}
        </button>
        <button onClick={generateAiFallbackPortrait} disabled={imgLoading} className="btn-ghost" title="İsteğe bağlı yapay zekâ illüstrasyonu üret">
          {imgLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-amber-400" />} AI Çizim
        </button>
        <div className="flex-1" />
        <button
          onClick={() => void saveCurrentNewspaperToArchive()}
          className="btn-ghost text-amber-200 hover:border-amber-500/50"
        >
          <BookmarkPlus className="h-4 w-4 text-amber-400" /> Kaydet
        </button>
        <button onClick={handlePrint} className="btn-ghost">
          <Printer className="h-4 w-4" /> Yazdır
        </button>
        <button onClick={handlePng} disabled={downloading} className="btn-primary">
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PNG İndir
        </button>
      </div>

      {/* Wikipedia / Wikimedia Commons Orijinal Telifsiz Arşiv Seçici */}
      {galleryOpen && (
        <div className="panel animate-fade-in space-y-3 border-emerald-500/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <Globe className="h-4 w-4" />
                {persona.name} — Orijinal Wikipedia &amp; Wikimedia Commons Açık Arşiv Görselleri
              </h3>
              <p className="text-xs text-stone-400">
                Tüm görseller kamu malı (Public Domain) veya özgür lisanslı Wikimedia arşivinden doğrudan çekilir. Gazeteye yerleştirmek için bir görsele tıklayın.
              </p>
            </div>
            <button onClick={() => setGalleryOpen(false)} className="btn-ghost px-3 py-1.5 text-xs">
              Kapat
            </button>
          </div>

          {wikiImages.length === 0 ? (
            <p className="py-4 text-center text-xs text-stone-400">
              {imgLoading
                ? 'Wikipedia arşivi taranıyor…'
                : 'Bu kişi için açık lisanslı Wikipedia görseli bulunamadı. "AI Çizim" butonunu kullanabilirsiniz.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {wikiImages.map((item) => {
                const selected = newspaperImage === item.url;
                return (
                  <div
                    key={item.id}
                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-stone-950/70 transition ${
                      selected
                        ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                        : 'border-stone-800 hover:border-amber-400/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectWikiImage(item)}
                      className="relative aspect-[4/5] w-full overflow-hidden bg-stone-900 text-left"
                    >
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        crossOrigin="anonymous"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-[center_18%] transition duration-200 group-hover:scale-105"
                      />
                      {selected && (
                        <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-stone-950 shadow">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[10px] text-stone-400">
                      <span className="truncate font-medium text-stone-300" title={`${item.sourceLabel} · ${item.license}`}>
                        {item.sourceLabel}
                      </span>
                      <a
                        href={item.pageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 text-amber-400 hover:text-amber-300"
                        title="Orijinal Wikimedia sayfasını aç"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Hızlı düzenleme çekmecesi */}
      {editing && (
        <div className="panel animate-fade-in space-y-3 border-amber-500/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-amber-200">Gazete Eki Bilgilerini Özelleştirin</h3>
              <p className="text-xs text-stone-400">
                Yaptığınız değişiklikler anında sayfaya ve indirilecek PNG/Yazdır çıktısına yansır.
              </p>
            </div>
            <button onClick={() => setEditing(false)} className="btn-primary px-3 py-1.5 text-xs">
              <Check className="h-3.5 w-3.5" /> Tamam
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-stone-400">Önerilen Adlar:</span>
            {suggestedNames.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => updateField('newspaperName', name)}
                className={`chip text-xs ${
                  newspaper.newspaperName === name
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                    : ''
                }`}
              >
                {name}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Gazete / Ek Adı</label>
              <input
                className="field"
                value={newspaper.newspaperName}
                onChange={(e) => updateField('newspaperName', e.target.value)}
                placeholder="Örn: Tarih Postası"
              />
            </div>
            <div>
              <label className="label">Alt Slogan</label>
              <input
                className="field"
                value={tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                placeholder="Haftalık Tarih ve Kültür Eki"
              />
            </div>
            <div>
              <label className="label">Şehir</label>
              <input
                className="field"
                value={newspaper.city}
                onChange={(e) => updateField('city', e.target.value)}
              />
            </div>
            <div>
              <label className="label">Tarih</label>
              <input
                className="field"
                value={newspaper.dateLine}
                onChange={(e) => updateField('dateLine', e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Ana Manşet</label>
              <input
                className="field"
                value={newspaper.headline}
                onChange={(e) => updateField('headline', e.target.value)}
              />
            </div>
            <div>
              <label className="label">Alt Başlık (Spot)</label>
              <input
                className="field"
                value={newspaper.subheadline}
                onChange={(e) => updateField('subheadline', e.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modern & Temiz Gazete/Dergi Eki Sayfası */}
      <div className="thin-scroll overflow-x-auto rounded-2xl bg-stone-950/40 p-3 sm:p-6">
        <div
          id="newspaper-print-area"
          ref={areaRef}
          lang="tr"
          className="newspaper-paper mx-auto shadow-2xl shadow-black/50"
          style={{ width: 880, padding: '32px 44px 30px' }}
        >
          {/* Üst editoryal vurgu çizgisi */}
          <div className="h-[4px] w-full bg-[#8b2e1f]" />

          {/* Üst yayın bilgi şeridi */}
          <div className="flex items-center justify-between border-b border-[#d8d0c3] py-2 font-sans text-[11px] font-medium tracking-[0.08em] text-[#57534e]">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 bg-[#8b2e1f]" />
              <span className="font-semibold uppercase text-[#292524]">{newspaper.price}</span>
              <span>·</span>
              <span>{newspaper.issueNumber}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#292524]">{newspaper.city}</span>
              {newspaper.dateLine && (
                <>
                  <span>·</span>
                  <span>{newspaper.dateLine}</span>
                </>
              )}
            </div>
          </div>

          {/* Gazete / Ek Serlevhası (Masthead) + Sağ Kapak Konuğu Kulakçığı */}
          <header className="grid grid-cols-12 items-center gap-6 py-5">
            <div className="col-span-8">
              <div className="group inline-flex items-start gap-2">
                <h1
                  onClick={() => setEditing(true)}
                  title="Gazete adını düzenlemek için tıklayın"
                  className="cursor-pointer font-display font-bold tracking-tight text-[#18181b]"
                  style={{
                    fontSize: newspaper.newspaperName.length > 24 ? 36 : 44,
                    lineHeight: 1.15,
                  }}
                >
                  {newspaper.newspaperName}
                </h1>
                <button
                  type="button"
                  data-html2canvas-ignore="true"
                  onClick={() => setEditing((v) => !v)}
                  className="mt-2 rounded-md p-1 text-[#78716c] opacity-0 transition hover:bg-[#ebe4d6] hover:text-[#1c1917] group-hover:opacity-100"
                  title="Gazete adını düzenle"
                >
                  <PencilLine className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 font-serif text-[13px] italic text-[#57534e]">{tagline}</p>
            </div>

            <div className="col-span-4 border-l-2 border-[#8b2e1f] pl-4">
              <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-[#8b2e1f]">
                Kapak Konuğu
              </p>
              <p className="mt-0.5 font-display text-[17px] font-bold leading-snug text-[#18181b]">
                {persona.name}
              </p>
              <p className="mt-0.5 font-sans text-[11.5px] leading-snug text-[#57534e]">
                {persona.title}
                {persona.years ? ` (${persona.years})` : ''}
              </p>
            </div>
          </header>

          {/* Editoryal çift ayırıcı çizgi */}
          <div className="border-t-2 border-[#1c1917]" />
          <div className="mt-[2px] border-t border-[#d8d0c3]" />

          {/* Manşet & Spot Alanı */}
          <div className="pt-6">
            <div className="flex items-center gap-2.5">
              <span className="bg-[#8b2e1f] px-2.5 py-0.5 font-sans text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#faf7f0]">
                {newspaper.kicker}
              </span>
              <span className="font-sans text-[11.5px] font-medium text-[#78716c]">
                Özel Tarih Söyleşisi
              </span>
            </div>

            <h2
              className="mt-3 font-display font-bold text-[#18181b]"
              style={{
                fontSize: newspaper.headline.length > 65 ? 30 : 36,
                lineHeight: 1.18,
              }}
            >
              {newspaper.headline}
            </h2>

            {newspaper.subheadline && (
              <p className="mt-3 max-w-[760px] font-serif text-[16.5px] leading-[1.58] text-[#44403c]">
                {newspaper.subheadline}
              </p>
            )}
          </div>

          {/* Ana Gövde: 12 Sütunlu Editoryal Mizanpaj */}
          <div className="mt-6 grid grid-cols-12 gap-7 border-t border-[#ded7ca] pt-6">
            {/* Sol 5 Sütun: Orijinal Arşiv Portresi + Fotoğraf Altı + Konuk Künyesi */}
            <div className="col-span-5 space-y-4">
              <figure>
                <div className="border border-[#d4cbbd] bg-[#f1ebe0] p-2">
                  {displayImage ? (
                    <div
                      role="img"
                      aria-label={persona.name}
                      className="w-full bg-cover"
                      style={{
                        aspectRatio: '4 / 5',
                        backgroundImage: `url("${displayImage}")`,
                        backgroundPosition: 'center 18%',
                      }}
                    />
                  ) : (
                    <div
                      className="flex w-full flex-col items-center justify-center gap-3 bg-[#e7dfd1] text-[#6b5e4c]"
                      style={{ aspectRatio: '4 / 5' }}
                    >
                      {imgLoading ? (
                        <>
                          <Loader2 className="h-7 w-7 animate-spin" data-html2canvas-ignore="true" />
                          <span className="font-serif text-xs italic">Wikipedia arşivinden yükleniyor…</span>
                        </>
                      ) : (
                        <span className="font-display text-5xl font-bold opacity-50">{persona.initials}</span>
                      )}
                    </div>
                  )}
                </div>
                <figcaption className="mt-2 border-b border-[#e4ddd0] pb-2">
                  <p className="font-serif text-[12px] italic leading-relaxed text-[#44403c]">
                    {newspaper.imageCaption}
                  </p>
                  {newspaperImageCredit && (
                    <p className="mt-0.5 font-sans text-[10px] tracking-wide text-[#78716c]">
                      Görsel: {newspaperImageCredit}
                    </p>
                  )}
                </figcaption>
              </figure>

              {/* Konuk Künyesi / Editoryal Bilgi Kutusu */}
              <div className="border border-[#e0d8c8] bg-[#f3ede2] p-3.5">
                <p className="font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-[#8b2e1f]">
                  Tarihten Portre
                </p>
                <p className="mt-1 font-display text-[15px] font-bold text-[#1c1917]">
                  {persona.name}
                  {persona.years ? (
                    <span className="ml-1.5 font-sans text-[11.5px] font-normal text-[#57534e]">
                      ({persona.years})
                    </span>
                  ) : null}
                </p>
                <p className="mt-1.5 font-serif text-[12.5px] leading-[1.55] text-[#44403c]">
                  {persona.description}
                </p>
              </div>
            </div>

            {/* Sağ 7 Sütun: Giriş Paragrafları + Vurgulu Alıntı */}
            <div className="col-span-7 flex flex-col justify-between space-y-4 font-serif text-[14.5px] leading-[1.74] text-[#292524]">
              <div className="space-y-4">
                {heroParagraphs.slice(0, 2).map((p, i) =>
                  i === 0 ? (
                    <p key={i} className="text-justify">
                      <span className="float-left mr-2.5 mt-1 font-display text-[48px] font-bold leading-[0.82] text-[#8b2e1f]">
                        {p.charAt(0)}
                      </span>
                      {p.slice(1)}
                    </p>
                  ) : (
                    <p key={i} className="text-justify">
                      {p}
                    </p>
                  ),
                )}

                {newspaper.pullQuote && (
                  <blockquote className="my-2 border-l-[3px] border-[#8b2e1f] bg-[#f3ede2]/85 py-3 pl-4 pr-3">
                    <p className="font-display text-[17px] font-semibold italic leading-[1.45] text-[#1c1917]">
                      “{newspaper.pullQuote}”
                    </p>
                    <footer className="mt-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b2e1f]">
                      — {persona.name}
                    </footer>
                  </blockquote>
                )}

                {heroParagraphs.slice(2).map((p, i) => (
                  <p key={`h3-${i}`} className="text-justify">
                    {p}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Alt Devam Sütunları (4. ve sonraki paragraflar için 2 sütunlu dengeli akış) */}
          {restParagraphs.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-7 border-t border-[#ded7ca] pt-5 font-serif text-[14.5px] leading-[1.74] text-[#292524]">
              <div className="space-y-3.5 text-justify">
                {bottomLeft.map((p, i) => (
                  <p key={`bl-${i}`}>{p}</p>
                ))}
              </div>
              <div className="space-y-3.5 border-l border-[#e6dfd2] pl-7 text-justify">
                {bottomRight.map((p, i) => (
                  <p key={`br-${i}`}>{p}</p>
                ))}
              </div>
            </div>
          )}

          {/* Alt Sayfa Künyesi */}
          <footer className="mt-7 flex items-center justify-between border-t border-[#cfc7b8] pt-2.5 font-sans text-[11px] text-[#78716c]">
            <span className="font-medium text-[#44403c]">{newspaper.newspaperName} · Özel Söyleşi Arşivi</span>
            <span>Zaman Kalemi Kültür &amp; Tarih Stüdyosu</span>
            <span className="font-semibold text-[#292524]">Sayfa 01</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
