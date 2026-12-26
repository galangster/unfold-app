import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import type { Devotional } from '@/lib/store';

/** The page a journal entry written now belongs to: today's, in the series being read. */
export function todayInJournal(devotionals: readonly Devotional[], currentDevotionalId: string | null | undefined, now: Date): { devotionalId: string; dayNumber: number } | null {
  const series = devotionals.find(({ id }) => id === currentDevotionalId);
  return series ? { devotionalId: series.id, dayNumber: getTodayReaderDayNumber(series, now) } : null;
}
