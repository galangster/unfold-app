import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

const COMES = { duration: Narrative.reveal, easing: Ease.loop };

/**
 * Keeps the place of something that waits for the words before it, and brings
 * it in calmly when they are done. `after` puts one of two behind the other
 * (ms). With Reduce Motion it is there at once.
 */
export function AppearsWhen({ ready, after = 0, style, children }: { ready: boolean; after?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { reducedMotion } = useAccessibleAnimation();
  const shown = useSharedValue(ready ? 1 : 0);
  useEffect(() => {
    shown.value = ready && !reducedMotion ? withDelay(after, withTiming(1, COMES)) : ready ? 1 : 0;
  }, [after, ready, reducedMotion, shown]);
  const appearing = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View style={[style, appearing]}>{children}</Animated.View>;
}
