import { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';

/**
 * How something at the foot of the page goes dark once goodnight was said. It
 * keeps its place, so the page under it doesn't move as it goes.
 */
export function useAsleepLook() {
  const asleep = useAmbientSoundChrome((chrome) => chrome.asleep);
  const { reducedMotion } = useAccessibleAnimation();
  const style = useAnimatedStyle(() => ({
    opacity: withTiming(asleep ? 0 : 1, { duration: reducedMotion ? 0 : Narrative.sweep, easing: Ease.loop }),
  }), [asleep, reducedMotion]);
  return {
    style,
    pointerEvents: asleep ? 'none' : 'box-none',
    accessibilityElementsHidden: asleep,
    importantForAccessibility: asleep ? 'no-hide-descendants' : 'auto',
  } as const;
}
