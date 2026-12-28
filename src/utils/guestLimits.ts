const GUEST_USAGE_KEY = 'zaman-kalemi:guest-usage-v1';

export const GUEST_MAX_STORIES = 2;
export const GUEST_MAX_INTERVIEWS = 2;
export const GUEST_MAX_QUESTIONS_PER_INTERVIEW = 8;

export interface GuestUsage {
  storiesCount: number;
  interviewedIds: string[];
}

export function getGuestUsage(): GuestUsage {
  try {
    const raw = localStorage.getItem(GUEST_USAGE_KEY);
    if (!raw) return { storiesCount: 0, interviewedIds: [] };
    const parsed = JSON.parse(raw) as Partial<GuestUsage>;
    return {
      storiesCount: typeof parsed.storiesCount === 'number' && parsed.storiesCount >= 0 ? parsed.storiesCount : 0,
      interviewedIds: Array.isArray(parsed.interviewedIds)
        ? parsed.interviewedIds.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { storiesCount: 0, interviewedIds: [] };
  }
}

function saveGuestUsage(usage: GuestUsage): void {
  try {
    localStorage.setItem(GUEST_USAGE_KEY, JSON.stringify(usage));
  } catch {
    /* yok say */
  }
}

export function recordGuestStory(): GuestUsage {
  const usage = getGuestUsage();
  const next: GuestUsage = { ...usage, storiesCount: usage.storiesCount + 1 };
  saveGuestUsage(next);
  return next;
}

export function recordGuestInterview(personaId: string): GuestUsage {
  const usage = getGuestUsage();
  if (usage.interviewedIds.includes(personaId)) return usage;
  const next: GuestUsage = {
    ...usage,
    interviewedIds: [...usage.interviewedIds, personaId],
  };
  saveGuestUsage(next);
  return next;
}
