// Only types: the list itself brings the store and its sync into every screen that links to it.
import type { SavedSourceFilter, SavedTypeFilter } from '@/lib/saved-items';

const SAVED_SOURCE_FILTERS: readonly SavedSourceFilter[] = ['all', 'devotional', 'bible'];
const SAVED_TYPE_FILTERS: readonly SavedTypeFilter[] = ['all', 'highlights', 'notes', 'bookmarks'];

/** The daily reading a reader left for Saved, in the tab it is open in. */
export type SavedFrom = { tab: '(today)' | '(study)'; devotionalId: string; dayNumber: number };
export type SavedLink = { source: SavedSourceFilter; type: SavedTypeFilter; from?: SavedFrom };

export const EVERYTHING_SAVED: SavedLink = { source: 'all', type: 'all' };

/**
 * The way to everything saved, which is the Journal's Saved tab. Make it as it
 * is followed: `at` tells a second link from the first, since the Journal stays
 * open under its own params. Everything is always named, so nothing is left
 * over from an earlier link. `from` lets Saved offer the way back.
 */
export function savedHref({ source, type, from }: Partial<SavedLink> = {}) {
  return {
    pathname: '/(tabs)/(journal)' as const,
    params: {
      segment: 'saved',
      source: source ?? 'all',
      type: type ?? 'all',
      fromTab: from?.tab ?? '',
      fromSeries: from?.devotionalId ?? '',
      fromDay: from ? String(from.dayNumber) : '',
      at: String(Date.now()),
    },
  };
}

/** The filter a link names. Links of older versions say `tab=bookmarks` for the Bookmarks filter. */
export function savedFilterFromLink(params: { tab?: string; source?: string; type?: string }): SavedLink {
  return {
    source: SAVED_SOURCE_FILTERS.find((id) => id === params.source) ?? 'all',
    type: params.tab === 'bookmarks' ? 'bookmarks' : SAVED_TYPE_FILTERS.find((id) => id === params.type) ?? 'all',
  };
}

/** All a link to Saved holds: its filter, and the reading it came from. */
export function savedLinkFrom(params: { source?: string; type?: string; fromTab?: string; fromSeries?: string; fromDay?: string }): SavedLink {
  const filter = savedFilterFromLink({ source: params.source, type: params.type });
  const dayNumber = Number(params.fromDay);
  if ((params.fromTab !== '(today)' && params.fromTab !== '(study)') || !params.fromSeries || !(dayNumber > 0)) return filter;
  return { ...filter, from: { tab: params.fromTab, devotionalId: params.fromSeries, dayNumber } };
}
