import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSideRail } from '@/hooks/useSideRail';
import { useIsCovered } from '@/lib/covered';
import { useUIState } from '@/lib/ui-state';

/**
 * A page with nothing under it: the lamp is gone while this screen is in front. The side rail covers nothing, so it stays.
 * `rail` puts it away too, for a page that is all night. Under the journal's lock the lamp comes back, since it may be the only way on.
 */
export function useHiddenTabBar({ rail = false }: { rail?: boolean } = {}) {
  const hasSideRail = Boolean(useSideRail());
  const covered = useIsCovered();
  useFocusEffect(useCallback(() => {
    if ((hasSideRail && !rail) || covered) return;
    const { setTabBarHidden } = useUIState.getState();
    setTabBarHidden(true, 'instant');
    return () => setTabBarHidden(false, 'instant');
  }, [hasSideRail, rail, covered]));
}
