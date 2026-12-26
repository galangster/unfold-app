import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useHasHydrated } from '@/lib/store';
import { syncWidgets } from '@/lib/widget-bridge';

/**
 * Sends the widgets what they show when the reader leaves the app. Today and
 * the end of a reading send it too, but the place in the Bible changes on every
 * page, and is only seen from outside.
 */
export function useWidgetSync(): void {
  const hasHydrated = useHasHydrated();
  useEffect(() => {
    // Before that, the store is empty and would clear the widgets.
    if (!hasHydrated) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') syncWidgets();
    });
    return () => subscription.remove();
  }, [hasHydrated]);
}
