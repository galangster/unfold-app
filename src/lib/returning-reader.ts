import { isFirstReadingRow, ONBOARDING_FIRST_READING_SERIES_NAME } from './auto-trial-series';
import { countReadDays, isSeriesComplete } from './book-of-seasons';
import { isStrictActiveSeriesWinner } from './devotional-active-selection';
import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';
import { mmkvStorage } from './mmkv-storage';
import type { Devotional } from './store';

export type ReturningSeries = {
  id: string;
  title: string;
  readDays: number;
  totalDays: number;
  /** What the book cover prints as its start. */
  createdAt: string;
  seriesStartDate?: string;
  /** The first written day they haven't read, when it has a title. */
  next?: { dayNumber: number; title: string };
};

/**
 * The series to offer a reader whose phone lost everything else, such as
 * after a reinstall: the profile is gone, but the first sync brought the
 * library back. Only the series the server is writing counts, so carrying on
 * needs no resume and starts nothing new.
 *
 * A reader who is new here can hold the sample reading, which is no return.
 */
export function findReturningSeries(devotionals: readonly Devotional[]): ReturningSeries | null {
  const series = devotionals.find((item) => isStrictActiveSeriesWinner(item.id, devotionals));
  if (!series || series.days.length === 0 || isSeriesComplete(series)) return null;
  if (isFirstReadingRow(series) || series.title === ONBOARDING_FIRST_READING_SERIES_NAME) return null;
  const totalDays = getServerOwnedSeriesTotalDays(series);
  const next = [...series.days].sort((a, b) => a.dayNumber - b.dayNumber).find((day) => !day.isRead);
  return {
    id: series.id,
    title: series.title,
    readDays: countReadDays(series.days, 1, totalDays),
    totalDays,
    createdAt: series.createdAt,
    seriesStartDate: series.seriesStartDate,
    next: next?.title ? { dayNumber: next.dayNumber, title: next.title } : undefined,
  };
}

/** "4 of 14 days read", or the length alone before the first reading. */
export function returningProgressLabel({ readDays, totalDays }: Pick<ReturningSeries, 'readDays' | 'totalDays'>): string {
  const days = `${totalDays} ${totalDays === 1 ? 'day' : 'days'}`;
  return readDays > 0 ? `${readDays} of ${days} read` : days;
}

export const FRESH_START_KEY = 'returning-reader-fresh-start-v1';

/** The reader chose a new start over this series, so the questions don't ask again. */
export function rememberFreshStart(seriesId: string): void {
  try {
    mmkvStorage.setItem(FRESH_START_KEY, seriesId);
  } catch {
    // At worst they are asked once more.
  }
}

export function choseFreshStart(seriesId: string): boolean {
  try {
    return mmkvStorage.getItem(FRESH_START_KEY) === seriesId;
  } catch {
    return false;
  }
}
