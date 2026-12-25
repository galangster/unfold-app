import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUIState } from '@/lib/ui-state';

/** A page with nothing under it: the lamp is gone while this screen is in front. */
export function useHiddenTabBar() {
  useFocusEffect(useCallback(() => {
    const { setTabBarHidden } = useUIState.getState();
    setTabBarHidden(true, 'instant');
    return () => setTabBarHidden(false, 'instant');
  }, []));
}
