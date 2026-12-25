import { createContext, useContext, useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Measure, Page } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFloatLane } from '@/lib/adaptive-layout';
import { pathPage } from '@/lib/path-land';

/** How far up from the safe area the days stand clear of what is at the foot of every page. */
const PATH_CLEAR = 184;

/** The page as the land sees it: the same on every screen it goes on through. */
export function usePathPage() {
  const { width, height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  return useMemo(() => pathPage(width, height, bottom + PATH_CLEAR), [bottom, height, width]);
}

/** Where the buttons stand over the land: in the middle, and never on the fold of an open folding phone. */
export function usePathFootLane(): { marginLeft: number; width: number } {
  const layout = useAdaptiveLayout();
  return useMemo(() => {
    const { left, width } = adaptiveFloatLane(layout, { margin: Page.gutter, maxWidth: Measure.card - 2 * Page.gutter });
    return { marginLeft: left, width };
  }, [layout]);
}

export const CrowdsLand = createContext<(crowds: boolean) => void>(() => {});

/** For what stands over the land: with `true` the land steps back, because words come down out of the sky over it. */
export function useCrowdsLand(crowds: boolean) {
  const tell = useContext(CrowdsLand);
  useEffect(() => {
    tell(crowds);
    return () => tell(false);
  }, [crowds, tell]);
}
