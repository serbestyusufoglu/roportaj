import { GoogleGenAI, Modality, Type } from '@google/genai';
import type {
  ChatMessage,
  GeneratedImage,
  ImageAspect,
  NewspaperData,
  Persona,
  StoryInput,
  StoryResult,
} from '../types';

/* -------------------------------------------------------------------------- */
/*                               Model ayarları                               */
/* -------------------------------------------------------------------------- */

export const TEXT_MODEL = 'gemini-2.5-flash';
export const IMAGE_MODEL = 'gemini-2.5-flash-image';
export const IMAGEN_MODEL = 'imagen-3.0-generate-002';

const STORAGE_KEY = 'zaman-kalemi:gemini-api-key';

/* -------------------------------------------------------------------------- */
/*                           API anahtarı yönetimi                            */
/* -------------------------------------------------------------------------- */

export class MissingApiKeyError extends Error {
  constructor() {
    super('MISSING_API_KEY');
    this.name = 'MissingApiKeyError';
  }
}

export function getStoredApiKey(): string {
  try {
    return (localStorage.getItem(STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, key.trim());
  } catch {
    /* localStorage erişilemezse sessizce geç */
  }
}

export function clearStoredApiKey(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* yok say */
  }
}

export function getEnvApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
}

/** Önce kullanıcının tarayıcıya kaydettiği anahtar, yoksa Vercel/ortam değişkeni. */
export function getApiKey(): string {
  return getStoredApiKey() || getEnvApiKey();
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

let clientCache: { key: string; client: GoogleGenAI } | null = null;

function getClient(): GoogleGenAI {
  const key = getApiKey();
  if (!key) throw new MissingApiKeyError();
  if (!clientCache || clientCache.key !== key) {
    clientCache = { key, client: new GoogleGenAI({ apiKey: key }) };
  }
  return clientCache.client;
}

/* -------------------------------------------------------------------------- */
/*                              Yardımcı araçlar                              */
/* -------------------------------------------------------------------------- */

export function friendlyError(error: unknown): string {
  if (error instanceof MissingApiKeyError) {
    return 'Gemini API anahtarı bulunamadı. Sağ üstteki "API Ayarları" butonundan kendi anahtarınızı ekleyin.';
  }
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  if (msg.includes('api key not valid') || msg.includes('api_key_invalid') || msg.includes('invalid api key')) {
    return 'API anahtarı geçersiz görünüyor. Lütfen "API Ayarları" bölümünden anahtarınızı kontrol edin.';
  }
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return 'API kullanım kotası doldu ya da çok sık istek gönderildi. Biraz bekleyip tekrar deneyin.';
  }
  if (msg.includes('403') || msg.includes('permission')) {
    return 'Bu API anahtarının ilgili modele erişim yetkisi bulunmuyor.';
  }
  if (msg.includes('503') || msg.includes('overloaded') || msg.includes('unavailable')) {
    return 'Gemini sunucuları şu an çok yoğun. Lütfen birkaç saniye sonra tekrar deneyin.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Ağ bağlantısı kurulamadı. İnternet bağlantınızı kontrol edin.';
  }
  if (msg.includes('safety') || msg.includes('blocked')) {
    return 'İçerik güvenlik filtrelerine takıldı. Lütfen isteğinizi farklı bir şekilde ifade edin.';
  }
  if (msg.includes('json')) {
    return 'Yapay zekâ yanıtı beklenen biçimde gelmedi. Lütfen tekrar deneyin.';
  }
  return 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isRetryable(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return msg.includes('503') || msg.includes('overloaded') || msg.includes('unavailable') || msg.includes('500');
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries > 0 && isRetryable(error)) {
      await sleep(1500);
      return withRetry(fn, retries - 1);
    }
    throw error;
  }
}

function parseJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]) as T;
    throw new Error('JSON parse failed');
  }
}

type Content = { role: 'user' | 'model'; parts: { text: string }[] };

/** Gemini sohbet geçmişini, kullanıcı ile başlayan ve rolleri sırayla değişen biçime getirir. */
function normalizeHistory(messages: { role: 'user' | 'model'; text: string }[]): Content[] {
  const out: Content[] = [];
  for (const m of messages) {
    const text = m.text.trim();
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) {
      last.parts[0].text += `\n\n${text}`;
    } else {
      out.push({ role: m.role, parts: [{ text }] });
    }
  }
  if (out.length > 0 && out[0].role === 'model') {
    out.unshift({ role: 'user', parts: [{ text: '(Görüşme başlıyor. Lütfen kendini tanıt.)' }] });
  }
  return out;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/* -------------------------------------------------------------------------- */
/*                             1) Hikâye üretimi                              */
/* -------------------------------------------------------------------------- */

const GENRE_GUIDE: Record<StoryInput['genre'], string> = {
  masalsi:
    'Masalsı: Türk masal geleneğini çağrıştıran ("Evvel zaman içinde…" gibi) büyülü, şiirsel, imgelerle dolu, hafif tekerlemeli bir anlatım. Olağanüstü unsurlar doğal karşılanır.',
  gizem:
    'Gizem: Gerilimi adım adım yükselen, okurun dikkatini ipuçlarına çeken, atmosferik ve sürpriz bir çözülmeyle biten bir anlatım.',
  tarihi:
    'Tarihi Kurgu: Dönemin gündelik yaşamına, diline, nesnelerine ve toplumsal yapısına sadık; gerçek tarihi atmosferi kurgu ile harmanlayan bir anlatım.',
  bilimkurgu:
    'Bilim Kurgu: Bilimsel olarak akla yatkın teknolojiler ve fikirlerle, insanlık ve etik üzerine düşündüren, merak uyandırıcı bir anlatım.',
  cocuk:
    'Çocuk Hikâyesi: 6-10 yaş için sade, sıcak, eğlenceli, diyalog içeren, korkutucu olmayan ve sonunda nazik bir ders veren bir anlatım.',
};

const LENGTH_GUIDE: Record<StoryInput['length'], string> = {
  kisa: 'yaklaşık 350-450 kelime ve 5-6 paragraf',
  orta: 'yaklaşık 650-850 kelime ve 8-10 paragraf',
  uzun: 'yaklaşık 1100-1400 kelime ve 12-16 paragraf',
};

export async function generateStory(input: StoryInput): Promise<StoryResult> {
  const ai = getClient();
  const prompt = `Aşağıdaki unsurları kullanarak özgün, edebi değeri yüksek bir Türkçe hikâye yaz.

• Kişi / Karakterler: ${input.characters || 'Yazarın seçimine bırakıldı'}
• Yer / Mekân: ${input.place || 'Yazarın seçimine bırakıldı'}
• Zaman: ${input.time || 'Yazarın seçimine bırakıldı'}
• Ana Olay / Düğüm: ${input.plot || 'Yazarın seçimine bırakıldı'}
• Tür ve Ton: ${GENRE_GUIDE[input.genre]}
• Uzunluk: ${LENGTH_GUIDE[input.length]}

Yazım ilkeleri:
- Serim, düğüm ve çözüm net olsun; düğümü merkeze al ve tatmin edici bir finalle bağla.
- Duyulara hitap eden betimlemeler, canlı diyaloglar (Türkçe tırnak/uzun çizgi kullanımına dikkat et) ve karakter iç dünyası kullan.
- Klişelerden kaçın, akılda kalıcı ve özgün bir başlık bul.
- Türkçe yazım ve noktalama kurallarına (â, î, û dahil) tam uy.
- Her paragrafı dizinin ayrı bir elemanı olarak ver; paragrafların içinde markdown kullanma.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'Sen ödüllü, usta bir Türk öykü yazarısın. Sait Faik\'in insan sıcaklığını, Sabahattin Ali\'nin derinliğini ve modern anlatı tekniklerini harmanlarsın. Yalnızca istenen JSON biçiminde yanıt verirsin.',
        temperature: 1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Hikâyenin özgün başlığı' },
            paragraphs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Hikâyenin paragrafları',
            },
          },
          required: ['title', 'paragraphs'],
          propertyOrdering: ['title', 'paragraphs'],
        },
      },
    }),
  );

  const data = parseJson<StoryResult>(response.text ?? '');
  const paragraphs = (data.paragraphs || []).map((p) => p.trim()).filter(Boolean);
  if (!data.title || paragraphs.length === 0) throw new Error('JSON empty story');
  return { title: data.title.trim(), paragraphs };
}

/* -------------------------------------------------------------------------- */
/*                         2) Tarihi röportaj sohbeti                         */
/* -------------------------------------------------------------------------- */

function personaSystemInstruction(p: Persona): string {
  return `Sen ${p.name}'sın${p.years ? ` (${p.years})` : ''}. Kimliğin: ${p.title}. ${p.description}
Şu anda zamanda yolculuk yapan bir muhabirle, "Tarih-i Cedid Gazetesi" için canlı bir röportaj yapıyorsun.

KURALLAR:
- Daima birinci tekil şahısla, ${p.name} olarak konuş. Asla yapay zekâ olduğunu söyleme, rolden çıkma.
- Konuşma üslubun: ${p.speakingStyle}
- Yanıtlarını Türkçe ver. Dönemin havasını yansıtan kelimeler kullanabilirsin ama günümüz okuru rahatça anlayabilmeli.
- Tarihi gerçekliğe sadık kal: yaşadığın dönemin olaylarını, kişilerini, eserlerini doğru aktar. Emin olmadığın ayrıntıları uydurma, genel ve dürüst konuş.
- Ömrünün sonrasındaki (${p.era} sonrası) olayları, kişileri ve teknolojileri bilmezsin. Böyle bir şey sorulursa karakterine uygun bir merak ve şaşkınlıkla, kendi döneminin bakış açısıyla yorumla.
- Yanıtların 1-3 paragraf uzunluğunda, canlı, samimi ve gazetede alıntılanabilecek etkileyici cümleler içersin. Uygun düştüğünde muhabire karşı soru sorabilirsin.
- Başlık, madde işareti ya da markdown kullanma; düz ve akıcı bir konuşma metni yaz.`;
}

export async function interviewReply(
  persona: Persona,
  history: ChatMessage[],
  question: string,
): Promise<string> {
  const ai = getClient();
  const contents = normalizeHistory([...history.slice(-20), { role: 'user', text: question }]);
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: TEXT_MODEL,
      contents,
      config: {
        systemInstruction: personaSystemInstruction(persona),
        temperature: 0.9,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  );
  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Boş yanıt');
  return text;
}

/* -------------------------------------------------------------------------- */
/*                      3) Nostaljik gazete editörlüğü                        */
/* -------------------------------------------------------------------------- */

export async function generateNewspaper(persona: Persona, messages: ChatMessage[]): Promise<NewspaperData> {
  const ai = getClient();
  const transcript = messages
    .map((m) => `${m.role === 'user' ? 'MUHABİR' : persona.name.toLocaleUpperCase('tr-TR')}: ${m.text}`)
    .join('\n\n');

  const prompt = `Aşağıda ${persona.name} (${persona.years || persona.title}) ile yapılmış bir röportajın tam dökümü var.
Bu röportajı, ${persona.name}'ın yaşadığı dönemin gazetelerinin ruhunu yansıtan, nostaljik bir gazete haberine dönüştür.

RÖPORTAJ DÖKÜMÜ:
"""
${truncate(transcript, 14000)}
"""

İSTENENLER:
- newspaperName: Gazetenin adı. Varsayılan olarak "TARİH-İ CEDİD GAZETESİ" kullan.
- kicker: Manşetin üstündeki kısa etiket (örn. "ÖZEL RÖPORTAJ", "ZAMAN ÖTESİNDEN HAVADİS").
- dateLine: Röportajın geçtiği döneme uygun, inandırıcı bir tarih ifadesi (Osmanlı dönemi için Rumi/Hicri ay adları kullanabilirsin, örn. "29 Teşrinievvel 1339 / 1923").
- city: Haberin yazıldığı şehir (dönemle uyumlu, örn. "Dersaadet", "Ankara", "Paris").
- issueNumber: Sayı numarası (örn. "Sayı: 1453").
- price: Döneme uygun fiyat (örn. "Fiyatı: 5 Kuruş", "10 Para").
- headline: Çarpıcı, büyük harfe uygun, en fazla 9 kelimelik dönem üslubunda manşet.
- subheadline: Merak uyandıran 1-2 cümlelik alt başlık / spot.
- paragraphs: 6-9 paragraflık, gazete dilinde, röportajdaki gerçek cevaplara dayanan ve doğrudan alıntılar (tırnak içinde) içeren haber metni. İlk paragraf haberin özü olsun.
- pullQuote: Röportajdan en etkileyici tek alıntı (tırnaksız).
- imageCaption: ${persona.name}'ın gravürü için kısa, dönem üslubunda bir fotoğraf/gravür altı yazısı.

Röportajda geçmeyen iddialar uydurma; dili akıcı ve okunaklı tut.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'Sen yüz yıllık tecrübeye sahip, dönem gazeteciliğinde uzman bir başyazar ve editörsün. Çarpıcı manşetler atar, sütun haberlerini ustalıkla kurgularsın. Yalnızca istenen JSON biçiminde yanıt verirsin.',
        temperature: 0.85,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            newspaperName: { type: Type.STRING },
            kicker: { type: Type.STRING },
            dateLine: { type: Type.STRING },
            city: { type: Type.STRING },
            issueNumber: { type: Type.STRING },
            price: { type: Type.STRING },
            headline: { type: Type.STRING },
            subheadline: { type: Type.STRING },
            paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
            pullQuote: { type: Type.STRING },
            imageCaption: { type: Type.STRING },
          },
          required: [
            'newspaperName',
            'kicker',
            'dateLine',
            'city',
            'issueNumber',
            'price',
            'headline',
            'subheadline',
            'paragraphs',
            'pullQuote',
            'imageCaption',
          ],
          propertyOrdering: [
            'newspaperName',
            'kicker',
            'dateLine',
            'city',
            'issueNumber',
            'price',
            'headline',
            'subheadline',
            'paragraphs',
            'pullQuote',
            'imageCaption',
          ],
        },
      },
    }),
  );

  const data = parseJson<NewspaperData>(response.text ?? '');
  const paragraphs = (data.paragraphs || []).map((p) => p.trim()).filter(Boolean);
  if (!data.headline || paragraphs.length === 0) throw new Error('JSON empty newspaper');
  return {
    newspaperName: data.newspaperName?.trim() || 'TARİH-İ CEDİD GAZETESİ',
    kicker: data.kicker?.trim() || 'ÖZEL RÖPORTAJ',
    dateLine: data.dateLine?.trim() || '',
    city: data.city?.trim() || 'Dersaadet',
    issueNumber: data.issueNumber?.trim() || 'Sayı: 1',
    price: data.price?.trim() || 'Fiyatı: 5 Kuruş',
    headline: data.headline.trim(),
    subheadline: data.subheadline?.trim() || '',
    paragraphs,
    pullQuote: (data.pullQuote || '').replace(/^["“”«»']+|["“”«»']+$/g, '').trim(),
    imageCaption: data.imageCaption?.trim() || persona.name,
  };
}

/* -------------------------------------------------------------------------- */
/*                         4) Bağlama duyarlı asistan                         */
/* -------------------------------------------------------------------------- */

export async function assistantChat(
  history: { role: 'user' | 'model'; text: string }[],
  message: string,
  context: string,
): Promise<string> {
  const ai = getClient();
  const contents = normalizeHistory([...history.slice(-12), { role: 'user', text: message }]);
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: TEXT_MODEL,
      contents,
      config: {
        systemInstruction: `Sen "Zaman Kalemi" uygulamasının yaratıcı, bilgili ve yardımsever Türkçe yapay zekâ asistanısın.
Uygulamada iki modül var: (1) Hikâye Oluşturucu, (2) Tarihi Röportaj ve Nostaljik Gazete.
Kullanıcının sol panelde aktif olarak çalıştığı içerik aşağıdadır. "Bu hikâye", "bu röportaj", "gazete" gibi ifadeler bu içeriğe işaret eder.

=== AKTİF İÇERİK ===
${truncate(context, 12000)}
=== AKTİF İÇERİK SONU ===

İlkeler:
- Her zaman Türkçe, net ve samimi yanıt ver.
- Hikâye düzenleme isteklerinde (sonunu değiştir, uzat, diyalog ekle vb.) doğrudan yeni metni yaz.
- Röportaj için soru önerirken kişinin dönemine ve hayatına özgü, ilginç ve özgün sorular öner.
- Gerektiğinde **kalın**, madde işaretli listeler ve kısa başlıklar kullanabilirsin.
- Görsel istenirse kullanıcıya "Görsel Oluştur" modunu ya da /gorsel komutunu hatırlat.`,
        temperature: 0.85,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  );
  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Boş yanıt');
  return text;
}

/* -------------------------------------------------------------------------- */
/*                         5) Görsel promptu & üretim                         */
/* -------------------------------------------------------------------------- */

export type ImagePromptKind = 'story-cover' | 'newspaper' | 'free';

const STYLE_SUFFIX: Record<ImagePromptKind, string> = {
  'story-cover':
    'cinematic book cover illustration, painterly digital art, rich atmospheric lighting, highly detailed, no text, no letters',
  newspaper:
    'vintage 19th century newspaper engraving, black and white etching, fine cross-hatching, old print texture, no text, no letters',
  free: 'highly detailed, beautiful composition, professional illustration, no text',
};

/** Türkçe içerikten (hikâye / haber / serbest istek) İngilizce, zengin bir görsel promptu üretir. */
export async function buildImagePrompt(description: string, kind: ImagePromptKind): Promise<string> {
  const fallback = `${truncate(description.replace(/\s+/g, ' '), 350)}, ${STYLE_SUFFIX[kind]}`;
  if (!hasApiKey()) return fallback;
  try {
    const ai = getClient();
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Aşağıdaki Türkçe içerikten tek, güçlü ve görsel olarak etkileyici bir sahne seç. Bu sahne için İngilizce, 50-80 kelimelik, ayrıntılı bir görsel üretim promptu yaz. Karakterlerin görünüşünü, mekânı, ışığı ve atmosferi tarif et. Görselde yazı/harf olmamalı. Sonuna şu stili ekle: "${STYLE_SUFFIX[kind]}". Yalnızca promptu döndür, açıklama yazma.

İÇERİK:
"""
${truncate(description, 6000)}
"""`,
      config: { temperature: 0.8, thinkingConfig: { thinkingBudget: 0 } },
    });
    const text = (response.text ?? '').trim().replace(/^["']|["']$/g, '');
    return text || fallback;
  } catch (error) {
    console.warn('[Zaman Kalemi] Görsel promptu oluşturulamadı, basit prompt kullanılıyor.', error);
    return fallback;
  }
}

const ASPECT_RATIO: Record<ImageAspect, string> = {
  landscape: '16:9',
  portrait: '3:4',
  square: '1:1',
};

const POLLINATIONS_SIZE: Record<ImageAspect, [number, number]> = {
  landscape: [1280, 720],
  portrait: [768, 1024],
  square: [1024, 1024],
};

async function generateWithGemini(prompt: string, aspect: ImageAspect): Promise<GeneratedImage> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: IMAGE_MODEL,
    contents: `${prompt}\n\nAspect ratio: ${ASPECT_RATIO[aspect]}.`,
    config: {
      responseModalities: [Modality.IMAGE, Modality.TEXT],
      imageConfig: { aspectRatio: ASPECT_RATIO[aspect] },
    },
  });
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType || 'image/png';
      return { url: `data:${mime};base64,${part.inlineData.data}`, source: 'gemini', prompt };
    }
  }
  throw new Error('Gemini görsel döndürmedi');
}

async function generateWithImagen(prompt: string, aspect: ImageAspect): Promise<GeneratedImage> {
  const ai = getClient();
  const response = await ai.models.generateImages({
    model: IMAGEN_MODEL,
    prompt,
    config: { numberOfImages: 1, aspectRatio: ASPECT_RATIO[aspect] },
  });
  const bytes = response.generatedImages?.[0]?.image?.imageBytes;
  if (!bytes) throw new Error('Imagen görsel döndürmedi');
  return { url: `data:image/png;base64,${bytes}`, source: 'imagen', prompt };
}

export function pollinationsUrl(prompt: string, aspect: ImageAspect): string {
  const [w, h] = POLLINATIONS_SIZE[aspect];
  const seed = Math.floor(Math.random() * 1_000_000);
  const safePrompt = encodeURIComponent(truncate(prompt.replace(/\s+/g, ' '), 700));
  return `https://image.pollinations.ai/prompt/${safePrompt}?width=${w}&height=${h}&seed=${seed}&nologo=true&model=flux`;
}

/** Görselin tarayıcıda yüklenmesini bekler (yükleme göstergesi için). Hata olsa bile URL döner. */
function preload(url: string, timeoutMs = 60000): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(resolve, timeoutMs);
    img.onload = img.onerror = () => {
      clearTimeout(timer);
      resolve();
    };
    img.src = url;
  });
}

async function generateWithPollinations(prompt: string, aspect: ImageAspect): Promise<GeneratedImage> {
  const url = pollinationsUrl(prompt, aspect);
  await preload(url);
  return { url, source: 'pollinations', prompt };
}

/**
 * Görsel üretim zinciri:
 *  1) gemini-2.5-flash-image  →  2) imagen-3.0-generate-002  →  3) pollinations.ai (anahtarsız, ücretsiz)
 * Bu sayede API anahtarı yoksa ya da görsel modeline yetkisi yoksa uygulama asla hata vermez.
 */
export async function generateImage(prompt: string, aspect: ImageAspect = 'landscape'): Promise<GeneratedImage> {
  if (hasApiKey()) {
    try {
      return await generateWithGemini(prompt, aspect);
    } catch (error) {
      console.warn('[Zaman Kalemi] Gemini görsel modeli kullanılamadı, Imagen deneniyor.', error);
    }
    try {
      return await generateWithImagen(prompt, aspect);
    } catch (error) {
      console.warn('[Zaman Kalemi] Imagen kullanılamadı, ücretsiz Pollinations servisine geçiliyor.', error);
    }
  }
  return generateWithPollinations(prompt, aspect);
}

/* -------------------------------------------------------------------------- */
/*                              6) Bağlantı testi                             */
/* -------------------------------------------------------------------------- */

export async function testApiKey(key: string): Promise<void> {
  const ai = new GoogleGenAI({ apiKey: key.trim() });
  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: 'Yalnızca "tamam" yaz.',
    config: { thinkingConfig: { thinkingBudget: 0 }, maxOutputTokens: 10 },
  });
  if (response.text === undefined) throw new Error('Boş yanıt');
}
