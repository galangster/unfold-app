import { getDayMenuPresentation, getSelectableDayLimit } from './devotional-day-access';
import { titleWithPeriod } from './display-title';
import {
  weekCompleteAnnouncement,
  weekCompleteMoment,
  weekFinishedBy,
  type SeriesWeeks,
  type WeekCompleteMoment,
} from './series-weeks';
import type { Devotional } from './store';

/**
 * When the next day opens, by the pacing rule. 'now' when it is
 * ready to read, 'tomorrow' when the pace holds it one day, else null. A
 * paused series (not the current one, or premium inactive) gets no new days,
 * so it promises nothing (R4).
 */
function nextDayOpens(
  devotional: Devotional,
  nextDay: number,
  now: Date,
  seriesPaused: boolean,
): 'now' | 'tomorrow' | null {
  if (seriesPaused) return null;
  const next = getDayMenuPresentation(devotional, nextDay, now);
  if (next.kind === 'ready') return 'now';
  if (next.kind !== 'locked-titled' && next.kind !== 'coming-soon') return null;
  if (!devotional.seriesStartDate || Number.isNaN(Date.parse(devotional.seriesStartDate))) return null;
  return nextDay - getSelectableDayLimit(devotional, now) === 1 ? 'tomorrow' : null;
}

/**
 * The week-complete moment after day 7, 14 or 21 of a chaptered series.
 * Null on any other day, on the last day, and for a legacy series (weeks null).
 */
export function resolveWeekCompletion(
  devotional: Devotional | null | undefined,
  weeks: SeriesWeeks | null,
  completedDay: number,
  now: Date,
  { seriesPaused }: { seriesPaused: boolean },
): WeekCompleteMoment | null {
  if (!devotional || !weekFinishedBy(weeks, completedDay)) return null;
  return weekCompleteMoment(weeks, completedDay, nextDayOpens(devotional, completedDay + 1, now, seriesPaused));
}

/** What the finish says is coming: the next day by its name, when the phone has it. */
export function whatIsAhead(
  devotional: Devotional | null | undefined,
  completedDay: number,
  now: Date,
  { seriesPaused }: { seriesPaused: boolean },
): { label: string; title: string } | null {
  if (!devotional || completedDay >= devotional.totalDays) return null;
  const nextDay = completedDay + 1;
  const opens = nextDayOpens(devotional, nextDay, now, seriesPaused);
  const next = devotional.days.find((day) => day.dayNumber === nextDay);
  if (!opens || next?.isRead) return null;
  const title = next?.title?.trim();
  if (opens === 'now') return title ? { label: `Day ${nextDay}`, title: titleWithPeriod(title) } : null;
  return { label: 'Tomorrow', title: title ? titleWithPeriod(title) : `Day ${nextDay}.` };
}

/** The screen-reader announcement after a completion (row 20). */
export function completionAnnouncement(
  weeks: SeriesWeeks | null,
  completedDay: number,
  completingLastDay: boolean,
): string {
  if (completingLastDay) return 'Congratulations! You’ve completed this devotional series.';
  return weekCompleteAnnouncement(weeks, completedDay) ?? `Day ${completedDay} completed. Great job!`;
}
