import { useSyncExternalStore } from 'react';
import { onPrayed, prayedOn, prayerDay } from '@/lib/prayed-today';

/** Ids of the prayers prayed on this day, kept up with as more are. */
export function usePrayedOn(now: Date): readonly string[] {
  const day = prayerDay(now);
  const read = () => prayedOn(day);
  return useSyncExternalStore(onPrayed, read, read);
}
