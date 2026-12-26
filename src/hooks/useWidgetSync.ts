import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useJournalLock } from '@/lib/journal-lock';
import { useHasHydrated } from '@/lib/store';
import { syncPrayerLights, syncWidgets } from '@/lib/widget-bridge';

/**
 * Sends the widgets what they show when the reader leaves the app. Today and
 * the end of a reading send it too, but the place in the Bible changes on every
 * page, and is only seen from outside.
 *
 * "Prayer lights" also brings something back: the lamps that were touched on it
 * are taken over each time the app is opened. A lock on the journal takes the
 * words of the prayers off it at once.
 */
export function useWidgetSync(): void {
  const hasHydrated = useHasHydrated();
  const hasJournalLock = useJournalLock((lock) => lock.enabled);
  useEffect(() => {
    // Before that, the store is empty and would clear the widgets.
    if (hasHydrated) void syncPrayerLights();
  }, [hasHydrated, hasJournalLock]);
  useEffect(() => {
    if (!hasHydrated) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') syncWidgets();
      if (state === 'active') void syncPrayerLights();
    });
    return () => subscription.remove();
  }, [hasHydrated]);
}
