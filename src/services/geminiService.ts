import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  NewspaperData,
  Persona,
  StoryInput,
  StoryResult,
} from '../types';

/* -------------------------------------------------------------------------- */
/*                  EVREN LLM API (/api/llm) + TTS Ayarları                   */
/* -------------------------------------------------------------------------- */

export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const FALLBACK_TTS_MODEL = 'gemini-3.8-flash-tts';

const STORAGE_KEY = 'zaman-kalemi:gemini-api-key';

/* -------------------------------------------------------------------------- */
/*                           API anahtarı yardımcıları                        */
/* -------------------------------------------------------------------------- */

export class MissingApiKeyError extends Error {
  constructor() {
    super('MISSING_API_KEY');
    this.name = 'MissingApiKeyError';
  }
}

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
    /* yok say */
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

export function getApiKey(): string {
  return getStoredApiKey() || getEnvApiKey();
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

let betaClientCache: { key: string; client: GoogleGenAI } | null = null;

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
/*                     Sunucu (/api/llm -> EVREN LLM API)                     */
/* -------------------------------------------------------------------------- */

interface EvrenMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callEvrenLlm(options: {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const payloadMessages: EvrenMessage[] = [
    { role: 'system', content: options.system },
    ...options.messages,
  ];

  const response = await fetch('/api/llm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: payloadMessages,
      jsonMode: options.jsonMode ?? false,
      temperature: options.temperature ?? 0.8,
      maxTokens: options.maxTokens ?? 3200,
    }),
  });

  const data = (await response.json().catch(() => null)) as {
    text?: string;
    error?: string;
    code?: string;
  } | null;

  if (!response.ok) {
    const errMsg = data?.error || `HTTP ${response.status}`;
    const err = new Error(errMsg) as Error & { status?: number; code?: string };
    err.status = response.status;
    err.code = data?.code;
    throw err;
  }

  const text = (data?.text || '').trim();
  if (!text) throw new Error('Boş yanıt');
  return text;
}

async function callEvrenLlmStream(
  options: {
    system: string;
    messages: { role: 'user' | 'assistant'; content: string }[];
    temperature?: number;
    maxTokens?: number;
  },
  onChunk?: (fullTextSoFar: string) => void,
): Promise<string> {
  const payloadMessages: EvrenMessage[] = [
    { role: 'system', content: options.system },
    ...options.messages,
  ];

  const response = await fetch('/api/llm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: payloadMessages,
      stream: true,
      temperature: options.temperature ?? 0.8,
      maxTokens: options.maxTokens ?? 1000,
    }),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
    const errMsg = data?.error || `HTTP ${response.status}`;
    const err = new Error(errMsg) as Error & { status?: number; code?: string };
    err.status = response.status;
    err.code = data?.code;
    throw err;
  }

  if (!response.body) {
    const text = (await response.text()).trim();
    if (!text) throw new Error('Boş yanıt');
    onChunk?.(text);
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let full = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk) {
      full += chunk;
      onChunk?.(full);
    }
  }
  full += decoder.decode();

  const cleaned = full.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!cleaned) throw new Error('Boş yanıt');
  return cleaned;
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
  console.error('[Zaman Kalemi AI Hatası]', error);

  const raw = extractErrorText(error);
  const msg = raw.toLowerCase();

  if (msg.includes('terms_not_accepted') || msg.includes('kullanım şartlarının')) {
    return 'EVREN API kullanım şartlarının onaylanması gerekiyor.';
  }
  if (msg.includes('402') || msg.includes('insufficient') || msg.includes('kredi')) {
    return 'EVREN API hesap kredisi yetersiz görünüyor. Lütfen EVREN panelinden kredi durumunuzu kontrol edin.';
  }
  if (msg.includes('401') || msg.includes('unauthenticated') || msg.includes('invalid api key')) {
    return 'Yapay zekâ servisi kimlik doğrulaması başarısız oldu. Lütfen API anahtarını kontrol edin.';
  }
  if (msg.includes('429') || msg.includes('rate limit') || msg.includes('quota')) {
    return 'Kullanım yoğunluğu nedeniyle istek bekletildi. Birkaç saniye bekleyip tekrar deneyin.';
  }
  if (msg.includes('504') || msg.includes('timeout') || msg.includes('süresi aşıldı') || msg.includes('abort')) {
    return 'Yapay zekâ yanıt süresi aşıldı. Lütfen tekrar deneyin.';
  }
  if (msg.includes('503') || msg.includes('overloaded') || msg.includes('unavailable')) {
    return 'Yapay zekâ sunucuları şu an yoğun. Lütfen birkaç saniye sonra tekrar deneyin.';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed')) {
    return 'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edin.';
  }
  if (msg.includes('json')) {
    return 'Yapay zekâ yanıtı beklenen biçimde gelmedi. Lütfen tekrar deneyin.';
  }

  return 'İstek tamamlanamadı. Lütfen birkaç saniye sonra tekrar deneyin.';
}

function parseJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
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

function buildEvrenTurns(messages: { role: 'user' | 'model'; text: string }[]): { role: 'user' | 'assistant'; content: string }[] {
  const merged: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    const text = m.text.trim();
    if (!text) continue;
    const role: 'user' | 'assistant' = m.role === 'user' ? 'user' : 'assistant';
    const last = merged[merged.length - 1];
    if (last && last.role === role) {
      last.content += `\n\n${text}`;
    } else {
      merged.push({ role, content: text });
    }
  }
  if (merged.length > 0 && merged[0].role === 'assistant') {
    merged.unshift({ role: 'user', content: '(Görüşme başlıyor. Lütfen kendini tanıt.)' });
  }
  return merged;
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
- Her paragrafı dizinin ayrı bir elemanı olarak ver; paragrafların içinde markdown kullanma.

YALNIZCA şu JSON biçiminde yanıt ver (başka hiçbir açıklama ekleme):
{"title": "Hikâye Başlığı", "paragraphs": ["1. paragraf...", "2. paragraf..."]}`;

  const raw = await callEvrenLlm({
    system:
      'Sen ödüllü, usta bir Türk öykü yazarısın. Sait Faik\'in insan sıcaklığını, Sabahattin Ali\'nin derinliğini ve modern anlatı tekniklerini harmanlarsın. Yalnızca geçerli JSON döndürürsün.',
    messages: [{ role: 'user', content: prompt }],
    jsonMode: true,
    temperature: 0.85,
    maxTokens: input.length === 'uzun' ? 4200 : 2800,
  });

  const data = parseJson<StoryResult>(raw);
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
  onChunk?: (textSoFar: string) => void,
): Promise<string> {
  const turns = buildEvrenTurns([...history.slice(-16), { role: 'user', text: question }]);
  const opts = {
    system: personaSystemInstruction(persona),
    messages: turns,
    temperature: 0.85,
    maxTokens: 600,
  };
  return onChunk ? callEvrenLlmStream(opts, onChunk) : callEvrenLlm(opts);
}

/* -------------------------------------------------------------------------- */
/*                      3) Gazete eki editörlüğü                              */
/* -------------------------------------------------------------------------- */

export async function generateNewspaper(persona: Persona, messages: ChatMessage[]): Promise<NewspaperData> {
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
- newspaperName: Röportaj yapılan kişiye, dönemine, şehrine veya uzmanlık alanına yakışan, 2-3 kelimelik, estetik, hafif nostaljik ama anlaşılır Türkçe bir gazete/ek adı seç. Kesinlikle "TARİH-İ CEDİD GAZETESİ" gibi ağır Osmanlıca tamlamalar kullanma.
- tagline: Gazete adının altında yer alacak kısa, zarif alt açıklama (örn. "Haftalık Tarih, Kültür ve Düşünce Eki").
- kicker: Manşetin üstündeki kısa editoryal kategori etiketi (örn. "ÖZEL SÖYLEŞİ", "TARİHTEN SESLER").
- dateLine: Eğer ${persona.name} geçmişte yaşayıp vefat etmiş tarihi bir kişiyse dönemine yakışan anlaşılır Türkçe bir tarih (örn. "29 Ekim 1923", "Mayıs 1453"); eğer halen hayatta olan çağdaş bir kişiyse güncel tarih ("Aralık 2026") kullan ve metinde kesinlikle "zaman yolculuğu" teması kullanma.
- city: Söyleşinin geçtiği şehir, anlaşılır biçimde (örn. "Ankara", "İstanbul", "Paris", "Floransa").
- issueNumber: Sayı bilgisi (örn. "Özel Sayı · No: 12").
- price: Yayın periyodu veya zarif ibare (örn. "Pazar Kültür Eki", "Özel Arşiv Nüshası").
- headline: Çarpıcı, editoryal kalitede, TAMAMI BÜYÜK HARF OLMAYAN (Başlık Düzeninde), en fazla 10 kelimelik gazete eki manşeti.
- subheadline: Merak uyandıran, akıcı ve anlaşılır 1-2 cümlelik spot / alt başlık.
- paragraphs: 5-7 paragraflık, söyleşideki gerçek cevaplara dayanan ve doğrudan alıntılar içeren haber/söyleşi metni.
- pullQuote: Söyleşiden en etkileyici tek alıntı cümlesi (tırnaksız).
- imageCaption: ${persona.name} portresi için kısa, zarif ve anlaşılır fotoğraf altı yazısı.

YALNIZCA şu alanları içeren geçerli JSON döndür:
{"newspaperName":"","tagline":"","kicker":"","dateLine":"","city":"","issueNumber":"","price":"","headline":"","subheadline":"","paragraphs":[""],"pullQuote":"","imageCaption":""}`;

  const raw = await callEvrenLlm({
    system:
      'Sen prestijli bir Türkçe tarih ve kültür ekinin genel yayın yönetmenisin. Hafif nostaljik bir zarafeti, modern ve sade editoryal gazetecilikle birleştirirsin. Yalnızca geçerli JSON döndürürsün.',
    messages: [{ role: 'user', content: prompt }],
    jsonMode: true,
    temperature: 0.75,
    maxTokens: 1800,
  });

  const data = parseJson<NewspaperData>(raw);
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
  onChunk?: (textSoFar: string) => void,
): Promise<string> {
  const turns = buildEvrenTurns([...history.slice(-12), { role: 'user', text: message }]);
  const opts = {
    system: `Sen "Zaman Kalemi" uygulamasının yaratıcı, bilgili ve yardımsever Türkçe yapay zekâ asistanısın.
Uygulamada kullanıcılar tarihi veya çağdaş şahsiyetlerle canlı söyleşi yapıp bunu gazete ekine dönüştürüyor.
Kullanıcının ekranda aktif olarak çalıştığı söyleşi veya gazete eki aşağıdadır. "Bu röportaj", "bu konuk", "gazete" gibi ifadeler bu içeriğe işaret eder.

=== AKTİF İÇERİK ===
${truncate(context, 12000)}
=== AKTİF İÇERİK SONU ===

İlkeler:
- Her zaman Türkçe, net ve samimi yanıt ver.
- Söyleşi için soru önerirken konuğun dönemine ve hayatına özgü, ilginç ve özgün sorular öner.
- Gazete eki için manşet, alt başlık veya editoryal fikirler istendiğinde yaratıcı ve akıcı öneriler sun.
- Gerektiğinde **kalın**, madde işaretli listeler ve kısa başlıklar kullanabilirsin.
- Görsel üretim özelliğin bulunmuyor; görsel istenirse yalnızca söyleşi, araştırma ve gazete editörlüğü konularında yardımcı olabildiğini nazikçe belirt.`,
    messages: turns,
    temperature: 0.8,
    maxTokens: 1200,
  };
  return onChunk ? callEvrenLlmStream(opts, onChunk) : callEvrenLlm(opts);
}

/* -------------------------------------------------------------------------- */
/*                       5) Hikâye Seslendirme (TTS)                          */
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
 * Verilen hikâye paragrafını doğal Türkçe ses (`audio/wav`) olarak sentezler.
 * Anahtar yoksa veya hata olursa StoryGenerator otomatik olarak tarayıcı Türkçe sesine geçer.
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

export async function testApiKey(_key: string): Promise<void> {
  await callEvrenLlm({
    system: 'Yalnızca "tamam" yaz.',
    messages: [{ role: 'user', content: 'Test' }],
    maxTokens: 20,
  });
}
