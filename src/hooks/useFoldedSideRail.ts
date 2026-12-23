import { useEffect } from 'react';
import { useIsFocused } from 'expo-router';
import { useUIState } from '@/lib/ui-state';

/** Folds the rail's tabs into one Menu button while this reading screen is in front. */
export function useFoldedSideRail(): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    useUIState.getState().setSideRailFolded(true);
    return () => useUIState.getState().setSideRailFolded(false);
  }, [focused]);
}
