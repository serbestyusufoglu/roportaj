import type { Persona } from '../types';

export interface WikiImageItem {
  id: string;
  url: string;
  thumbUrl: string;
  title: string;
  sourceLabel: string;
  license: string;
  pageUrl: string;
}

const galleryCache = new Map<string, WikiImageItem[]>();

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXCLUDED_KEYWORDS = ['flag', 'map', 'signature', 'autograph', 'coat_of_arms', 'logo', 'icon', 'stamp_of', 'tughra', 'imza', 'harita'];

function stripHtml(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function isLikelyPortraitFile(title: string): boolean {
  const lower = title.toLowerCase();
  if (/\.(svg|pdf|djvu|ogg|ogv|webm|tif|tiff)$/i.test(lower)) return false;
  return !EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw));
}

/** Wikipedia (TR veya EN) üzerinden başlığa göre ana madde görselini getirir (`900px` CORS uyumlu). */
async function fetchWikiLeadByTitle(lang: 'tr' | 'en', pageTitle: string): Promise<WikiImageItem | null> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      titles: pageTitle,
      redirects: '1',
      prop: 'pageimages|info',
      inprop: 'url',
      piprop: 'thumbnail|name',
      pithumbsize: '900',
    });
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return null;

    for (const page of Object.values(pages) as Array<{
      pageid?: number;
      missing?: string;
      title?: string;
      fullurl?: string;
      thumbnail?: { source?: string; width?: number; height?: number };
    }>) {
      if (page.missing !== undefined || !page.thumbnail?.source) continue;
      return {
        id: `wiki-${lang}-${page.pageid ?? pageTitle}`,
        url: page.thumbnail.source,
        thumbUrl: page.thumbnail.source,
        title: page.title || pageTitle.replace(/_/g, ' '),
        sourceLabel: lang === 'tr' ? 'Vikipedi (TR)' : 'Wikipedia (EN)',
        license: 'Kamu Malı / Özgür Lisans',
        pageUrl: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(pageTitle)}`,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Özel girilen tarihi kişilikler için Vikipedi arama motoruyla en uygun madde görselini bulur. */
async function searchWikiLeadImage(lang: 'tr' | 'en', query: string): Promise<WikiImageItem | null> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '4',
      prop: 'pageimages|info',
      inprop: 'url',
      piprop: 'thumbnail',
      pithumbsize: '900',
    });
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages ?? {}) as Array<{
      pageid?: number;
      index?: number;
      title?: string;
      fullurl?: string;
      thumbnail?: { source?: string };
    }>;
    pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    for (const page of pages) {
      if (!page.thumbnail?.source) continue;
      return {
        id: `wikisearch-${lang}-${page.pageid ?? query}`,
        url: page.thumbnail.source,
        thumbUrl: page.thumbnail.source,
        title: page.title || query,
        sourceLabel: lang === 'tr' ? 'Vikipedi' : 'Wikipedia',
        license: 'Kamu Malı / Özgür Lisans',
        pageUrl: page.fullurl || `https://${lang}.wikipedia.org`,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Wikimedia Commons arşivinden yalnızca özgür lisanslı / kamu malı (Public Domain / CC) orijinal fotoğrafları getirir. */
async function searchWikimediaCommons(query: string, limit = 8): Promise<WikiImageItem[]> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: query,
      gsrlimit: String(limit),
      prop: 'imageinfo',
      iiprop: 'url|mime|extmetadata',
      iiurlwidth: '900',
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages ?? {}) as Array<{
      pageid?: number;
      index?: number;
      title?: string;
      imageinfo?: Array<{
        thumburl?: string;
        url?: string;
        descriptionurl?: string;
        mime?: string;
        extmetadata?: {
          LicenseShortName?: { value?: string };
          ObjectName?: { value?: string };
          ImageDescription?: { value?: string };
        };
      }>;
    }>;

    pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    const results: WikiImageItem[] = [];
    for (const page of pages) {
      const fileTitle = page.title || '';
      if (!isLikelyPortraitFile(fileTitle)) continue;
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (info.mime && !ALLOWED_MIMES.has(info.mime)) continue;

      const imgUrl = info.thumburl || info.url;
      if (!imgUrl) continue;

      const licenseRaw = stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Public Domain / CC';
      const cleanTitle =
        stripHtml(info.extmetadata?.ObjectName?.value) ||
        fileTitle.replace(/^File:/i, '').replace(/\.[a-z]+$/i, '').replace(/_/g, ' ');

      results.push({
        id: `commons-${page.pageid ?? results.length}`,
        url: imgUrl,
        thumbUrl: imgUrl,
        title: cleanTitle.slice(0, 80),
        sourceLabel: 'Wikimedia Commons',
        license: licenseRaw,
        pageUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle)}`,
      });
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Seçilen tarihi şahsiyet için Wikipedia & Wikimedia Commons üzerinden
 * orijinal, telifsiz / özgür lisanslı portre ve arşiv görsellerini getirir.
 */
export async function fetchPersonaWikiImages(persona: Persona): Promise<WikiImageItem[]> {
  const cacheKey = `${persona.id}:${persona.name}`;
  const cached = galleryCache.get(cacheKey);
  if (cached && cached.length > 0) return cached;

  const tasks: Promise<WikiImageItem | null>[] = [];
  if (persona.wikiTitleTr) {
    tasks.push(fetchWikiLeadByTitle('tr', persona.wikiTitleTr));
  } else {
    tasks.push(searchWikiLeadImage('tr', persona.name));
  }

  if (persona.wikiTitleEn) {
    tasks.push(fetchWikiLeadByTitle('en', persona.wikiTitleEn));
  } else {
    tasks.push(searchWikiLeadImage('en', persona.name));
  }

  const commonsQuery = persona.commonsQuery || `${persona.name} portrait`;
  const [leads, commons] = await Promise.all([Promise.all(tasks), searchWikimediaCommons(commonsQuery, 10)]);

  const seenUrls = new Set<string>();
  const combined: WikiImageItem[] = [];

  for (const item of [...leads, ...commons]) {
    if (!item || !item.url) continue;
    // Aynı dosyanın farklı boyut URL'lerini tekilleştir
    const canonicalFile = item.url.split('/').slice(-2)[0] || item.url;
    if (seenUrls.has(canonicalFile)) continue;
    seenUrls.add(canonicalFile);
    combined.push(item);
    if (combined.length >= 6) break;
  }

  if (combined.length > 0) {
    galleryCache.set(cacheKey, combined);
  }
  return combined;
}
