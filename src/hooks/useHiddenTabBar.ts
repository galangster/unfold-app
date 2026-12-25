import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSideRail } from '@/hooks/useSideRail';
import { useUIState } from '@/lib/ui-state';

/** A page with nothing under it: the lamp is gone while this screen is in front. The side rail covers nothing, so it stays. */
export function useHiddenTabBar() {
  const hasSideRail = Boolean(useSideRail());
  useFocusEffect(useCallback(() => {
    if (hasSideRail) return;
    const { setTabBarHidden } = useUIState.getState();
    setTabBarHidden(true, 'instant');
    return () => setTabBarHidden(false, 'instant');
  }, [hasSideRail]));
}
