import { isSeriesComplete } from './book-of-seasons';
import { areFirstDaysPending, readFirstDays } from './first-days-record';
import type { Devotional } from './store';

/**
 * Every day of it was read, so there is nothing left to pause when another
 * begins. The reading from setup isn't over while the days that go on from it
 * are still being written.
 */
export function isSeriesOver(devotional: Devotional | null | undefined): boolean {
  if (!devotional || !isSeriesComplete(devotional)) return false;
  const firstDays = readFirstDays();
  return !(areFirstDaysPending(firstDays) && firstDays?.readingId === devotional.id);
}
