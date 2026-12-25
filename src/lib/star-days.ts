import { selectRenderableDevotionalDay } from './devotional-canonical-days';
import { canOpenDevotionalDay, getDayMenuPresentation, getTodayReaderDayNumber } from './devotional-day-access';
import type { Devotional } from './store';

/** What a star says of its day. */
export interface StarDay {
  /** From 1. */
  day: number;
  title?: string;
  reference?: string;
  /** What can be done with it, or when. */
  line: string;
  canOpen: boolean;
}

/** What the star of this day says when it is touched. */
export function starDay(devotional: Devotional, day: number, now: Date): StarDay {
  const found = selectRenderableDevotionalDay(devotional, day);
  const canOpen = canOpenDevotionalDay(devotional, day, now) || day === getTodayReaderDayNumber(devotional, now);
  const says = getDayMenuPresentation(devotional, day, now);
  if (found.status !== 'ready') return { day, line: canOpen && says.kind === 'coming-soon' ? 'Not written yet' : says.title, canOpen };
  return {
    day,
    title: found.day.title || undefined,
    reference: found.day.scriptureReference || undefined,
    line: found.day.isRead ? 'Read again' : canOpen ? 'Read' : says.unlockLabel ?? 'Not open yet',
    canOpen,
  };
}
