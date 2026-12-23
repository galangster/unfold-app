import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveSideRail, TAB_BAR_CONTENT_HEIGHT, type SideRail } from '@/lib/side-rail';

/** The side rail's place in this window, or null where the tabs stay at the bottom. */
export function useSideRail(): SideRail | null {
  const { width, height } = useWindowDimensions();
  const { left, right, bottom } = useSafeAreaInsets();
  return useMemo(
    () => resolveSideRail({ width, height, insetLeft: left, insetRight: right, insetBottom: bottom }),
    [width, height, left, right, bottom],
  );
}

/** Room the bottom tab row takes above the home indicator: none when the tabs sit in the rail. */
export function useTabBarContentHeight(): number {
  return useSideRail() ? 0 : TAB_BAR_CONTENT_HEIGHT;
}
