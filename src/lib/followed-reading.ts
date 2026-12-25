import { isFirstDaysSeries } from '@/lib/auto-trial-series';
import { readFirstDays } from '@/lib/first-days-record';
import type { Devotional } from '@/lib/store';

/**
 * Where a page opened on the setup reading belongs now. The reading becomes
 * day one of the three free days while such a page can still be open in
 * another tab, and what is written there next has to go to day one. Any other
 * id comes back as it is, and so does this one while the reading is still here.
 * The record is read without subscribing: each step also changes `devotionals`.
 */
export function followSetupReading<T extends string | null | undefined>(
  devotionalId: T,
  devotionals: Pick<Devotional, 'id' | 'seriesArc'>[],
): T | string {
  const record = readFirstDays();
  if (!devotionalId || record?.readingId !== devotionalId) return devotionalId;
  if (devotionals.some((row) => row.id === devotionalId)) return devotionalId;
  // Once landed the page stays with that series, also when it is deleted later.
  const landedIn = record.status === 'landed' ? record.devotionalId : undefined;
  return landedIn ?? devotionals.find(isFirstDaysSeries)?.id ?? devotionalId;
}
