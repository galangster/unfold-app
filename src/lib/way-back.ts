import { getStoredNextPick, seriesDisplayNames } from './auto-trial-series';
import { isSeriesComplete } from './book-of-seasons';
import { getDaysLeftUnread } from './devotional-day-access';
import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';
import { getCurrentDevotional, hasReadAnyDayToday } from './home-devotional-state';
import { policyForSeriesDays, type PremiumAccessPolicy } from './premium-access-policy';
import type { ReadingRoute, RevealNotificationRoute } from './push-notification-helpers';
import type { SavedFrom } from './saved-link';
import type { Devotional } from './store';

/**
 * The way back from the Bible, the Journal or the companion to the day's
 * reading. `ready`: the reading is on the phone and open. `ahead`: the next
 * day is not here yet, and Today brings it. `next-series`: the last series is
 * finished, and Today offers the next one. `left`: the reading the reader was in.
 */
export type WayBack = {
  kind: 'ready' | 'ahead' | 'next-series' | 'left';
  /** The quiet line above the title. */
  note: string;
  /** What waits there: the reading, the series or the next one, by name. */
  title: string;
  /** What a tap does, for a screen reader. */
  action: string;
  href: '/(tabs)/(today)' | RevealNotificationRoute | ReadingRoute | { pathname: '/(tabs)/(study)/reading'; params: ReadingRoute['params'] };
};

/**
 * Null once the reader has read today, so the invitation goes away by being
 * taken up, and null where nothing waits: no series, or a paused one with no
 * reading left. It never counts the days that were missed.
 */
export function resolveWayBack({
  devotionals,
  currentDevotionalId,
  premiumPolicy,
  now,
}: {
  devotionals: readonly Devotional[];
  currentDevotionalId: string | null | undefined;
  premiumPolicy: PremiumAccessPolicy;
  now: Date;
}): WayBack | null {
  const devotional = getCurrentDevotional(devotionals, currentDevotionalId);
  if (!devotional || hasReadAnyDayToday(devotionals, now)) return null;

  if (isSeriesComplete(devotional)) {
    if (premiumPolicy === 'denied') return null;
    const pick = getStoredNextPick(devotional);
    return {
      kind: 'next-series',
      note: pick ? 'Next for you' : 'You finished your series',
      title: pick?.themeName ?? 'Choose what comes next',
      action: 'Opens Today, where your next series can begin',
      href: '/(tabs)/(today)',
    };
  }

  const dayNumber = devotional.currentDay;
  const day = devotional.days.find((candidate) => candidate.dayNumber === dayNumber);
  if (!day) {
    // Past the last day with a read missing on this phone: no day to name.
    const totalDays = getServerOwnedSeriesTotalDays(devotional);
    if (policyForSeriesDays(premiumPolicy, devotional) === 'denied' || (totalDays > 0 && dayNumber > totalDays)) return null;
    return {
      kind: 'ahead',
      note: dayNumber > 1 ? `Day ${dayNumber} is next` : 'Your series starts here',
      title: seriesDisplayNames(devotional).seriesName,
      action: 'Opens Today',
      href: '/(tabs)/(today)',
    };
  }
  if (day.isRead) return null;

  // Today lifts the curtain on a day the reader has not seen yet, but never on
  // the first. Coming from another tab keeps to that.
  const params = { devotionalId: devotional.id, dayNumber: String(dayNumber) };
  return {
    kind: 'ready',
    note: getDaysLeftUnread(devotional, day, now) > 0 ? `Day ${dayNumber} is still here` : 'Today’s reading',
    title: day.title,
    action: `Opens day ${dayNumber}`,
    href: !day.isRevealed && dayNumber > 1
      ? { pathname: '/reveal', params: { ...params, dayTitle: day.title, seriesTitle: devotional.title, totalDays: String(devotional.totalDays) } }
      : { pathname: '/(tabs)/(today)/reading', params },
  };
}

/** The way back to a reading the reader left for Saved, or null if it is not on this phone any more. */
export function wayBackTo(from: SavedFrom, devotionals: readonly Devotional[]): WayBack | null {
  const day = devotionals.find((series) => series.id === from.devotionalId)?.days.find((candidate) => candidate.dayNumber === from.dayNumber);
  if (!day) return null;
  const params = { devotionalId: from.devotionalId, dayNumber: String(from.dayNumber) };
  return {
    kind: 'left',
    note: 'Back to your reading',
    title: day.title,
    action: `Opens day ${from.dayNumber}`,
    href: from.tab === '(study)' ? { pathname: '/(tabs)/(study)/reading', params } : { pathname: '/(tabs)/(today)/reading', params },
  };
}
