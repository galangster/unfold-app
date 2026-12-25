/** What the three free days say about themselves, in setup and on Today. */
import { isFirstDaysSeries } from './auto-trial-series';
import type { Devotional } from './store';

export const FIRST_DAYS_LENGTH = 3;

const DAY_WORDS = ['one', 'two', 'three'];

/** What the evening of a finished day says about the next one. */
export interface NextMorning {
  line: string;
  /** The day by its name, once the series is planned. */
  title: string | null;
}

export function nextMorning(day: number, title?: string | null): NextMorning {
  return { line: `Day ${DAY_WORDS[day - 1] ?? day} opens in the morning.`, title: title?.trim() || null };
}

/** The day after `finishedDay` of the three free days. Null for any other series, and after the last day. */
export function firstDaysNextMorning(devotional: Devotional, finishedDay: number): NextMorning | null {
  if (!isFirstDaysSeries(devotional) || finishedDay >= FIRST_DAYS_LENGTH) return null;
  const day = finishedDay + 1;
  return nextMorning(day, devotional.days.find((row) => row.dayNumber === day)?.title
    ?? devotional.seriesArc?.dayHints?.find((hint) => hint.dayNumber === day)?.dayTitle);
}
