import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

const COMES = { duration: Narrative.reveal, easing: Ease.loop };

/**
 * Keeps the place of something that waits for the words before it, and brings
 * it in calmly when they are done. `after` puts one of two behind the other
 * (ms). Until then it can't be pressed. With Reduce Motion it is there at once.
 */
export function AppearsWhen({ ready, after = 0, style, children }: { ready: boolean; after?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { reducedMotion } = useAccessibleAnimation();
  const shown = useSharedValue(ready ? 1 : 0);
  const [hasWaited, setWaited] = useState(false);
  const waits = after > 0 && !reducedMotion;
  useEffect(() => {
    if (!ready || !waits) return;
    const comes = setTimeout(() => setWaited(true), after);
    return () => {
      clearTimeout(comes);
      setWaited(false);
    };
  }, [after, ready, waits]);
  useEffect(() => {
    shown.value = ready && !reducedMotion ? withDelay(after, withTiming(1, COMES)) : ready ? 1 : 0;
  }, [after, ready, reducedMotion, shown]);
  const appearing = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View pointerEvents={ready && (hasWaited || !waits) ? 'box-none' : 'none'} style={[style, appearing]}>{children}</Animated.View>;
}
