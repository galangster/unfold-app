import { mmkvStorage } from '@/lib/mmkv-storage';

export const RECENT_SEARCHES_KEY = '@unfold_bible_recent_searches';
const MOST = 6;

/** What was looked for lately, newest first. */
export function recentSearches(): string[] {
  try {
    const kept: unknown = JSON.parse(mmkvStorage.getItem(RECENT_SEARCHES_KEY) as string | null ?? '[]');
    return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

/** Keeps a search that led somewhere. The same words again only move up. */
export function keepSearch(typed: string): void {
  const words = typed.trim();
  if (!words) return;
  const others = recentSearches().filter((one) => one.toLowerCase() !== words.toLowerCase());
  mmkvStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([words, ...others].slice(0, MOST)));
}

export function forgetSearches(): void {
  mmkvStorage.removeItem(RECENT_SEARCHES_KEY);
}
