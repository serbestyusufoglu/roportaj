import { GoogleGenAI } from '@google/genai';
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
/*                     Güncel Gemini Modelleri (Interactions)                 */
/* -------------------------------------------------------------------------- */

export const TEXT_MODEL = 'gemini-helium';
export const FALLBACK_TEXT_MODEL = 'gemini-3.5-flash-lite';
export const IMAGE_MODEL = 'gemini-nano-banana-2.1';
export const FALLBACK_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const FALLBACK_TTS_MODEL = 'gemini-3.8-flash-tts';

const TEXT_MODELS = [TEXT_MODEL, FALLBACK_TEXT_MODEL] as const;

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

/**
 * Yapıştırılan anahtardaki tırnakları, boşlukları veya yanlışlıkla eklenen
 * "VITE_GEMINI_API_KEY=" ön ekini temizler.
 */
export function sanitizeApiKey(raw: string): string {
  let cleaned = (raw || '').trim();
  cleaned = cleaned.replace(/^["'`]+|["'`]+$/g, '').trim();
  const eqMatch = cleaned.match(/^(?:VITE_)?GEMINI_API_KEY\s*=\s*(.+)$/i);
  if (eqMatch) {
    cleaned = eqMatch[1].trim().replace(/^["'`]+|["'`]+$/g, '');
  }
  return cleaned.replace(/\s+/g, '');
}

export function getStoredApiKey(): string {
  try {
    return sanitizeApiKey(localStorage.getItem(STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, sanitizeApiKey(key));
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
  return sanitizeApiKey(import.meta.env.VITE_GEMINI_API_KEY || '');
}

/** Önce kullanıcının tarayıcıya kaydettiği anahtar, yoksa Vercel/ortam değişkeni. */
export function getApiKey(): string {
  return getStoredApiKey() || getEnvApiKey();
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

let clientCache: { key: string; client: GoogleGenAI } | null = null;
let betaClientCache: { key: string; client: GoogleGenAI } | null = null;

function getClient(explicitKey?: string): GoogleGenAI {
  const key = explicitKey ? sanitizeApiKey(explicitKey) : getApiKey();
  if (!key) throw new MissingApiKeyError();
  if (! /^[\x20-\x7E]+$/.test(key)) {
    throw new Error('API_KEY_NON_ASCII: API anahtarında geçersiz (Türkçe/özel) karakter bulunuyor.');
  }
  if (!clientCache || clientCache.key !== key) {
    clientCache = { key, client: new GoogleGenAI({ apiKey: key }) };
  }
  return clientCache.client;
}

function getBetaClient(): GoogleGenAI {
  const key = getApiKey();
  if (!key) throw new MissingApiKeyError();
  if (!/^[\x20-\x7E]+$/.test(key)) {
    throw new Error('API_KEY_NON_ASCII');
  }
  if (!betaClientCache || betaClientCache.key !== key) {
    betaClientCache = {
      key,
      client: new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1beta' } }),
    };
  }
  return betaClientCache.client;
}

/* -------------------------------------------------------------------------- */
/*                              Yardımcı araçlar                              */
/* -------------------------------------------------------------------------- */

function extractErrorText(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error ?? '');
  }
}

export function friendlyError(error: unknown): string {
  console.error('[Zaman Kalemi Gemini Hatası]', error);

  if (error instanceof MissingApiKeyError) {
    return 'Yapay zekâ servis yapılandırması bulunamadı. Lütfen daha sonra tekrar deneyin.';
  }

  const raw = extractErrorText(error);
  const msg = raw.toLowerCase();

  if (
    msg.includes('api_key_non_ascii') ||
    msg.includes('iso-8859-1') ||
    msg.includes("failed to execute 'append' on 'headers'") ||
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid api key') ||
    msg.includes('unauthenticated') ||
    msg.includes('401') ||
    msg.includes('leaked')
  ) {
    return 'Yapay zekâ servisi kimlik doğrulaması başarısız oldu. Lütfen yöneticiyle iletişime geçin.';
  }
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota') || msg.includes('rate limit')) {
    return 'Kullanım kotası yoğunluğu nedeniyle istek bekletildi. Birkaç saniye bekleyip tekrar deneyin.';
  }
  if (msg.includes('location is not supported')) {
    return 'Bulunduğunuz bölge için yapay zekâ servis erişimi kısıtlı görünüyor.';
  }
  if (msg.includes('403') || msg.includes('permission_denied') || msg.includes('permission')) {
    return 'Yapay zekâ servisine erişim yetkisi kısıtlanmış görünüyor.';
  }
  if (msg.includes('404') || msg.includes('not_found') || msg.includes('not found')) {
    return 'İstenen yapay zekâ modeli şu an erişilebilir değil.';
  }
  if (msg.includes('503') || msg.includes('overloaded') || msg.includes('unavailable')) {
    return 'Yapay zekâ sunucuları şu an yoğun. Lütfen birkaç saniye sonra tekrar deneyin.';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
    return 'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin.';
  }
  if (msg.includes('safety') || msg.includes('blocked') || msg.includes('prohibited')) {
    return 'İçerik güvenlik filtrelerine takıldı. Lütfen isteğinizi farklı bir şekilde ifade edin.';
  }
  if (msg.includes('json')) {
    return 'Yapay zekâ yanıtı beklenen biçimde gelmedi. Lütfen tekrar deneyin.';
  }

  return 'İstek tamamlanamadı. Lütfen birkaç saniye sonra tekrar deneyin.';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isTransient(error: unknown): boolean {
  const msg = extractErrorText(error).toLowerCase();
  return msg.includes('503') || msg.includes('overloaded') || msg.includes('unavailable') || msg.includes('500');
}

function shouldFallbackModel(error: unknown): boolean {
  const msg = extractErrorText(error).toLowerCase();
  if (
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('unauthenticated') ||
    msg.includes('leaked') ||
    msg.includes('api_key_non_ascii')
  ) {
    return false;
  }
  return true;
}

/**
 * Önce birincil modeli (`gemini-helium`), model/kota kaynaklı bir hata alınırsa
 * yedek hızlı modeli (`gemini-3.5-flash-lite`) otomatik dener.
 */
async function runWithModelFallback<T>(fn: (model: string) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < TEXT_MODELS.length; i++) {
    const model = TEXT_MODELS[i];
    try {
      return await fn(model);
    } catch (error) {
      lastError = error;
      if (isTransient(error)) {
        await sleep(1200);
        try {
          return await fn(model);
        } catch (retryErr) {
          lastError = retryErr;
        }
      }
      if (i < TEXT_MODELS.length - 1 && shouldFallbackModel(lastError)) {
        console.warn(`[Zaman Kalemi] ${model} başarısız oldu, ${TEXT_MODELS[i + 1]} deneniyor…`, lastError);
        continue;
      }
      throw lastError;
    }
  }
  throw lastError;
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

type StepTurn = {
  type: 'user_input' | 'model_output';
  content: [{ type: 'text'; text: string }];
};

/** Sohbet geçmişini Interactions API `Step[]` biçimine dönüştürür. */
function buildStepTurns(messages: { role: 'user' | 'model'; text: string }[]): StepTurn[] {
  const merged: { role: 'user' | 'model'; text: string }[] = [];
  for (const m of messages) {
    const text = m.text.trim();
    if (!text) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) {
      last.text += `\n\n${text}`;
    } else {
      merged.push({ role: m.role, text });
    }
  }
  if (merged.length > 0 && merged[0].role === 'model') {
    merged.unshift({ role: 'user', text: '(Görüşme başlıyor. Lütfen kendini tanıt.)' });
  }
  return merged.map((m) => ({
    type: m.role === 'user' ? 'user_input' : 'model_output',
    content: [{ type: 'text', text: m.text }],
  }));
}

function extractInteractionText(interaction: { output_text?: string | null; steps?: unknown[] }): string {
  if (interaction.output_text && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const texts: string[] = [];
  for (const rawStep of interaction.steps ?? []) {
    const step = rawStep as { type?: string; content?: { type?: string; text?: string }[] };
    if (step.type === 'model_output') {
      for (const item of step.content ?? []) {
        if (item.type === 'text' && item.text) texts.push(item.text);
      }
    }
  }
  return texts.join('').trim();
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
- Duyulara hitap eden betimlemeler, canlı diyaloglar ve karakter iç dünyası kullan.
- Klişelerden kaçın, akılda kalıcı ve özgün bir başlık bul.
- Türkçe yazım ve noktalama kurallarına (â, î, û dahil) tam uy.
- Her paragrafı dizinin ayrı bir elemanı olarak ver; paragrafların içinde markdown kullanma.`;

  const interaction = await runWithModelFallback((model) =>
    ai.interactions.create({
      model,
      input: prompt,
      store: false,
      system_instruction:
        'Sen ödüllü, usta bir Türk öykü yazarısın. Sait Faik\'in insan sıcaklığını, Sabahattin Ali\'nin derinliğini ve modern anlatı tekniklerini harmanlarsın. Yalnızca istenen JSON şemasına uygun yanıt verirsin.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Hikâyenin özgün başlığı' },
            paragraphs: {
              type: 'array',
              items: { type: 'string' },
              description: 'Hikâyenin paragrafları',
            },
          },
          required: ['title', 'paragraphs'],
          additionalProperties: false,
        },
      },
    }),
  );

  const data = parseJson<StoryResult>(extractInteractionText(interaction));
  const paragraphs = (data.paragraphs || []).map((p) => p.trim()).filter(Boolean);
  if (!data.title || paragraphs.length === 0) throw new Error('JSON empty story');
  return { title: data.title.trim(), paragraphs };
}

/* -------------------------------------------------------------------------- */
/*                         2) Tarihi röportaj sohbeti                         */
/* -------------------------------------------------------------------------- */

function personaSystemInstruction(p: Persona): string {
  const eraRules = p.isDeceased
    ? `- Sen geçmişte yaşamış ve vefat etmiş tarihi bir şahsiyetsin (${p.years}). Şu anda zaman ötesinden bir gazeteciyle özel bir tarih eki için söyleşi yapıyorsun.
- Ömrünün sonrasındaki (${p.era} sonrası) olayları, kişileri ve teknolojileri bilmezsin. Böyle bir şey sorulursa karakterine uygun bir merak ve kendi döneminin bakış açısıyla yorumla.`
    : `- ÇOK ÖNEMLİ ZAMAN VE DURUM KURALI:
  1) EĞER ${p.name} GÜNÜMÜZDE HALEN HAYATTA OLAN (vefat etmemiş) BİR KİŞİYSE:
     - KESİNLİKLE "zaman yolcusu", "senin zamanında neler oluyor?", "gelecekten mi geliyorsun?", "kendi zamanımdan sesleniyorum" gibi ifadeler veya sorular KULLANMA!
     - Bugün (2026 yılında) yaşayan çağdaş bir konuk olarak, karşındaki gazeteciyle günümüzde yüz yüze, doğal ve güncel bir söyleşi yapıyorsun. Güncel dünyayı, modern teknolojiyi ve bugüne kadarki çalışmalarını bilirsin.
  2) YALNIZCA EĞER ${p.name} GEÇMİŞTE YAŞAYIP VEFAT ETMİŞ TARİHİ BİR ŞAHSİYET İSE:
     - Yaşadığı dönemin atmosferinden konuş; vefatından sonraki olayları ve modern teknolojileri bilmezsin. Zaman ötesi söyleşi havasını SADECE vefat etmiş tarihi kişiler için kullan.`;

  return `Sen ${p.name}'sın${p.years ? ` (${p.years})` : ''}. Kimliğin: ${p.title}. ${p.description}

KURALLAR:
- Daima birinci tekil şahısla, ${p.name} olarak konuş. Asla yapay zekâ olduğunu söyleme, rolden çıkma.
- Konuşma üslubun: ${p.speakingStyle}
${eraRules}
- Yanıtlarını Türkçe ver. Gerçek hayatına, eserlerine ve bilinen fikirlerine sadık kal; emin olmadığın ayrıntıları uydurma.
- Yanıtların 1-3 paragraf uzunluğunda, canlı, samimi ve gazetede alıntılanabilecek etkileyici cümleler içersin. Uygun düştüğünde gazeteciye doğal bir karşı soru sorabilirsin (ancak hayatta olan bir kişiysen asla "sizin zamanınızda neler oluyor / zaman yolcusu" tarzı soru sorma!).
- Başlık, madde işareti ya da markdown kullanma; düz ve akıcı bir konuşma metni yaz.`;
}

export async function interviewReply(
  persona: Persona,
  history: ChatMessage[],
  question: string,
): Promise<string> {
  const ai = getClient();
  const turns = buildStepTurns([...history.slice(-20), { role: 'user', text: question }]);

  const interaction = await runWithModelFallback((model) =>
    ai.interactions.create({
      model,
      input: turns,
      store: false,
      system_instruction: personaSystemInstruction(persona),
      generation_config: { thinking_level: 'minimal' },
    }),
  );

  const text = extractInteractionText(interaction);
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

  const prompt = `Aşağıda ${persona.name} (${persona.years || persona.title}) ile yapılmış bir söyleşinin tam dökümü var.
Bu söyleşiyi; sade, okunaklı, modern bir gazete/dergi kültür-tarih eki mizanpajına uygun, hafif nostaljik bir sıcaklık taşıyan ama günümüz okurunun rahatça anlayacağı duru bir Türkçe haber metnine dönüştür.

RÖPORTAJ DÖKÜMÜ:
"""
${truncate(transcript, 14000)}
"""

İSTENENLER:
- newspaperName: Röportaj yapılan kişiye, dönemine, şehrine veya uzmanlık alanına yakışan, 2-3 kelimelik, estetik, hafif nostaljik ama anlaşılır Türkçe bir gazete/ek adı seç. Kesinlikle "TARİH-İ CEDİD GAZETESİ" gibi ağır Osmanlıca tamlamalar kullanma. (Örnek tarzlar: Atatürk için "Cumhuriyet Postası", Fatih için "Boğaziçi Tarih Günlüğü", Mimar Sinan için "İstanbul Sanat & Mimari", İbn-i Sina için "Bilim ve Hikmet Postası", Marie Curie için "Bilim Dünyası Eki", Da Vinci için "Rönesans Sanat Günlüğü", Nasreddin Hoca için "Anadolu Sohbet Postası" veya kişiye özel benzer zarif bir ad).
- tagline: Gazete adının altında yer alacak kısa, zarif alt açıklama (örn. "Haftalık Tarih, Kültür ve Düşünce Eki", "Özel Bilim ve Kültür Sayısı").
- kicker: Manşetin üstündeki kısa editoryal kategori etiketi (örn. "ÖZEL SÖYLEŞİ", "TARİHTEN SESLER", "KAPAK KONUSU").
- dateLine: Eğer ${persona.name} geçmişte yaşayıp vefat etmiş tarihi bir kişiyse dönemine yakışan anlaşılır Türkçe bir tarih (örn. "29 Ekim 1923", "Mayıs 1453"); eğer halen hayatta olan çağdaş bir kişiyse güncel tarih ("Aralık 2026") kullan ve metinde kesinlikle "zaman yolculuğu" teması kullanma.
- city: Söyleşinin geçtiği şehir, anlaşılır biçimde (örn. "Ankara", "İstanbul", "Edirne", "Buhara", "Paris", "Floransa", "Akşehir").
- issueNumber: Sayı bilgisi (örn. "Özel Sayı · No: 12").
- price: Yayın periyodu veya zarif ibare (örn. "Pazar Kültür Eki", "Özel Arşiv Nüshası").
- headline: Çarpıcı, editoryal kalitede, TAMAMI BÜYÜK HARF OLMAYAN (Başlık Düzeninde / Title Case), en fazla 10 kelimelik gazete eki manşeti.
- subheadline: Merak uyandıran, akıcı ve anlaşılır 1-2 cümlelik spot / alt başlık.
- paragraphs: 5-7 paragraflık, modern kültür eki üslubunda (hafif nostaljik ama yalın ve akıcı Türkçe), söyleşideki gerçek cevaplara dayanan ve doğrudan alıntılar içeren haber/söyleşi metni. İlk paragraf güçlü bir giriş olsun.
- pullQuote: Söyleşiden en etkileyici tek alıntı cümlesi (tırnaksız).
- imageCaption: ${persona.name} portresi için kısa, zarif ve anlaşılır fotoğraf altı yazısı.

Söyleşide geçmeyen iddialar uydurma; ağır ve ağdalı kalıplardan kaçın.`;

  const interaction = await runWithModelFallback((model) =>
    ai.interactions.create({
      model,
      input: prompt,
      store: false,
      system_instruction:
        'Sen prestijli bir Türkçe tarih ve kültür ekinin genel yayın yönetmenisin. Hafif nostaljik bir zarafeti, modern ve sade editoryal gazetecilikle birleştirirsin. Yalnızca istenen JSON şemasına uygun yanıt verirsin.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            newspaperName: { type: 'string' },
            tagline: { type: 'string' },
            kicker: { type: 'string' },
            dateLine: { type: 'string' },
            city: { type: 'string' },
            issueNumber: { type: 'string' },
            price: { type: 'string' },
            headline: { type: 'string' },
            subheadline: { type: 'string' },
            paragraphs: { type: 'array', items: { type: 'string' } },
            pullQuote: { type: 'string' },
            imageCaption: { type: 'string' },
          },
          required: [
            'newspaperName',
            'tagline',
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
          additionalProperties: false,
        },
      },
    }),
  );

  const data = parseJson<NewspaperData>(extractInteractionText(interaction));
  const paragraphs = (data.paragraphs || []).map((p) => p.trim()).filter(Boolean);
  if (!data.headline || paragraphs.length === 0) throw new Error('JSON empty newspaper');
  return {
    newspaperName: data.newspaperName?.trim() || 'Tarih Postası',
    tagline: data.tagline?.trim() || 'Haftalık Tarih, Kültür ve Düşünce Eki',
    kicker: data.kicker?.trim() || 'ÖZEL SÖYLEŞİ',
    dateLine: data.dateLine?.trim() || '',
    city: data.city?.trim() || 'İstanbul',
    issueNumber: data.issueNumber?.trim() || 'Özel Sayı · No: 1',
    price: data.price?.trim() || 'Kültür & Tarih Eki',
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
  const turns = buildStepTurns([...history.slice(-12), { role: 'user', text: message }]);

  const interaction = await runWithModelFallback((model) =>
    ai.interactions.create({
      model,
      input: turns,
      store: false,
      system_instruction: `Sen "Zaman Kalemi" uygulamasının yaratıcı, bilgili ve yardımsever Türkçe yapay zekâ asistanısın.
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
- Görsel üretim özelliğin bulunmuyor; görsel istenirse yalnızca metin, kurgu, hikâye düzenleme ve söyleşi konularında yardımcı olabildiğini nazikçe belirt.`,
      generation_config: { thinking_level: 'minimal' },
    }),
  );

  const text = extractInteractionText(interaction);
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
    'editorial historical portrait illustration, warm archival magazine photography aesthetic, dignified natural lighting, fine detail, clean composition, no text, no letters',
  free: 'highly detailed, beautiful composition, professional illustration, no text',
};

/** Türkçe içerikten (hikâye / haber / serbest istek) İngilizce, zengin bir görsel promptu üretir. */
export async function buildImagePrompt(description: string, kind: ImagePromptKind): Promise<string> {
  const fallback = `${truncate(description.replace(/\s+/g, ' '), 350)}, ${STYLE_SUFFIX[kind]}`;
  if (!hasApiKey()) return fallback;
  try {
    const ai = getClient();
    const interaction = await runWithModelFallback((model) =>
      ai.interactions.create({
        model,
        input: `Aşağıdaki Türkçe içerikten tek, güçlü ve görsel olarak etkileyici bir sahne seç. Bu sahne için İngilizce, 50-80 kelimelik, ayrıntılı bir görsel üretim promptu yaz. Karakterlerin görünüşünü, mekânı, ışığı ve atmosferi tarif et. Görselde yazı/harf olmamalı. Sonuna şu stili ekle: "${STYLE_SUFFIX[kind]}". Yalnızca promptu döndür, açıklama yazma.

İÇERİK:
"""
${truncate(description, 6000)}
"""`,
        store: false,
        generation_config: { thinking_level: 'minimal' },
      }),
    );
    const text = extractInteractionText(interaction).replace(/^["']|["']$/g, '');
    return text || fallback;
  } catch (error) {
    console.warn('[Zaman Kalemi] Görsel promptu oluşturulamadı, basit prompt kullanılıyor.', error);
    return fallback;
  }
}

const ASPECT_RATIO: Record<ImageAspect, '16:9' | '3:4' | '1:1'> = {
  landscape: '16:9',
  portrait: '3:4',
  square: '1:1',
};

const POLLINATIONS_SIZE: Record<ImageAspect, [number, number]> = {
  landscape: [1280, 720],
  portrait: [768, 1024],
  square: [1024, 1024],
};

async function generateWithNanoBanana(
  model: string,
  source: GeneratedImage['source'],
  prompt: string,
  aspect: ImageAspect,
): Promise<GeneratedImage> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    store: false,
    response_modalities: ['text', 'image'],
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'image',
      aspect_ratio: ASPECT_RATIO[aspect],
    },
  });

  if (interaction.output_image?.data) {
    const mime = interaction.output_image.mime_type || 'image/png';
    return { url: `data:${mime};base64,${interaction.output_image.data}`, source, prompt };
  }

  for (const rawStep of interaction.steps ?? []) {
    const step = rawStep as { type?: string; content?: { type?: string; data?: string; mime_type?: string }[] };
    if (step.type !== 'model_output') continue;
    for (const item of step.content ?? []) {
      if (item.type === 'image' && item.data) {
        const mime = item.mime_type || 'image/png';
        return { url: `data:${mime};base64,${item.data}`, source, prompt };
      }
    }
  }

  throw new Error(`${model} görsel döndürmedi`);
}

export function pollinationsUrl(prompt: string, aspect: ImageAspect): string {
  const [w, h] = POLLINATIONS_SIZE[aspect];
  const seed = Math.floor(Math.random() * 1_000_000);
  const safePrompt = encodeURIComponent(truncate(prompt.replace(/\s+/g, ' '), 700));
  return `https://image.pollinations.ai/prompt/${safePrompt}?width=${w}&height=${h}&seed=${seed}&nologo=true&model=flux`;
}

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
 *  1) gemini-nano-banana-2.1  →  2) gemini-3.1-flash-lite-image  →  3) pollinations.ai (anahtarsız, ücretsiz)
 * Bu sayede API anahtarı yoksa ya da görsel modeline yetkisi yoksa uygulama asla hata vermez.
 */
export async function generateImage(prompt: string, aspect: ImageAspect = 'landscape'): Promise<GeneratedImage> {
  if (hasApiKey()) {
    try {
      return await generateWithNanoBanana(IMAGE_MODEL, 'gemini', prompt, aspect);
    } catch (error) {
      console.warn(`[Zaman Kalemi] ${IMAGE_MODEL} kullanılamadı, ${FALLBACK_IMAGE_MODEL} deneniyor.`, error);
    }
    try {
      return await generateWithNanoBanana(FALLBACK_IMAGE_MODEL, 'imagen', prompt, aspect);
    } catch (error) {
      console.warn('[Zaman Kalemi] Gemini görsel modelleri kullanılamadı, ücretsiz Pollinations servisine geçiliyor.', error);
    }
  }
  return generateWithPollinations(prompt, aspect);
}

/* -------------------------------------------------------------------------- */
/*                       6) Hikâye Seslendirme (Gemini TTS)                   */
/* -------------------------------------------------------------------------- */

const GENRE_VOICE_STYLE: Record<StoryInput['genre'], string> = {
  masalsi: 'sıcak, büyülü ve tatlı dilli bir Türk masal anlatıcısı tonuyla',
  gizem: 'merak uyandıran, sakin, gizemli ve atmosferik bir öykü anlatıcısı tonuyla',
  tarihi: 'vakur, derin, akıcı ve edebi bir Türkçe sesli kitap anlatıcısı tonuyla',
  bilimkurgu: 'duru, etkileyici ve düşündürücü bir sesli kitap anlatıcısı tonuyla',
  cocuk: 'neşeli, sevecen, anlaşılır ve sıcak bir çocuk masalı anlatıcısı tonuyla',
};

const ttsBlobCache = new Map<string, Blob>();

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Verilen hikâye paragrafını Gemini 3.8 TTS ile doğal Türkçe ses (`audio/wav`) olarak sentezler.
 */
export async function synthesizeStorySpeech(text: string, genre: StoryInput['genre']): Promise<Blob> {
  const clean = text.trim();
  const cacheKey = `${genre}:${clean}`;
  const cached = ttsBlobCache.get(cacheKey);
  if (cached) return cached;

  const ai = getBetaClient();
  let lastError: unknown;

  for (const model of [TTS_MODEL, FALLBACK_TTS_MODEL]) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text: clean,
            annotations: [{ type: 'speech_metadata', style: GENRE_VOICE_STYLE[genre] }],
          },
        ],
        store: false,
        response_modalities: ['audio'],
        generation_config: {
          speech_config: [{ voice: 'Aoede', language: 'tr-TR' }],
        },
      });

      const audioData = interaction.output_audio?.data;
      const mimeType = interaction.output_audio?.mime_type || 'audio/wav';
      if (audioData) {
        const blob = base64ToBlob(audioData, mimeType);
        if (ttsBlobCache.size >= 30) {
          const oldest = ttsBlobCache.keys().next().value;
          if (oldest) ttsBlobCache.delete(oldest);
        }
        ttsBlobCache.set(cacheKey, blob);
        return blob;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('Ses oluşturulamadı');
}

/* -------------------------------------------------------------------------- */
/*                              7) Bağlantı testi                             */
/* -------------------------------------------------------------------------- */

export async function testApiKey(key: string): Promise<void> {
  const ai = getClient(key);
  let lastError: unknown;
  for (const model of TEXT_MODELS) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: 'Yalnızca "tamam" yaz.',
        store: false,
        generation_config: { thinking_level: 'minimal' },
      });
      if (extractInteractionText(interaction)) return;
    } catch (error) {
      lastError = error;
      if (!shouldFallbackModel(error)) throw error;
    }
  }
  throw lastError ?? new Error('Boş yanıt');
}
