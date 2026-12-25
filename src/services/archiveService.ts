import type { SavedNewspaperItem, Story } from '../types';
import { loadImage } from '../utils/image';

const STORY_PREFIX = 'zaman-kalemi:stories:';
const NEWS_PREFIX = 'zaman-kalemi:newspapers:';
const MAX_ITEMS = 25;

/** Büyük base64 görselleri localStorage kotasını aşmaması için sıkıştırır. */
async function compactImageForStorage(url?: string | null): Promise<string | undefined> {
  if (!url) return undefined;
  if (!url.startsWith('data:') || url.length < 180_000) return url;
  try {
    const img = await loadImage(url, false);
    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return url;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return undefined;
  }
}

export function getUserStories(uid: string): Story[] {
  try {
    const raw = localStorage.getItem(`${STORY_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as Story[]) : [];
  } catch {
    return [];
  }
}

export async function saveUserStory(uid: string, story: Story): Promise<Story[]> {
  const coverImage = await compactImageForStorage(story.coverImage);
  const cleanStory: Story = { ...story, coverImage };
  const current = getUserStories(uid).filter((s) => s.id !== story.id);
  const updated = [cleanStory, ...current].slice(0, MAX_ITEMS);
  localStorage.setItem(`${STORY_PREFIX}${uid}`, JSON.stringify(updated));
  return updated;
}

export function deleteUserStory(uid: string, storyId: string): Story[] {
  const updated = getUserStories(uid).filter((s) => s.id !== storyId);
  localStorage.setItem(`${STORY_PREFIX}${uid}`, JSON.stringify(updated));
  return updated;
}

export function getUserNewspapers(uid: string): SavedNewspaperItem[] {
  try {
    const raw = localStorage.getItem(`${NEWS_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as SavedNewspaperItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveUserNewspaper(uid: string, item: SavedNewspaperItem): Promise<SavedNewspaperItem[]> {
  const compacted = await compactImageForStorage(item.newspaperImage);
  const cleanItem: SavedNewspaperItem = { ...item, newspaperImage: compacted ?? null };
  const current = getUserNewspapers(uid).filter((n) => n.id !== item.id);
  const updated = [cleanItem, ...current].slice(0, MAX_ITEMS);
  localStorage.setItem(`${NEWS_PREFIX}${uid}`, JSON.stringify(updated));
  return updated;
}

export function deleteUserNewspaper(uid: string, id: string): SavedNewspaperItem[] {
  const updated = getUserNewspapers(uid).filter((n) => n.id !== id);
  localStorage.setItem(`${NEWS_PREFIX}${uid}`, JSON.stringify(updated));
  return updated;
}
