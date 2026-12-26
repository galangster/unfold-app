import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** Goes out where it stands, while what comes after it is already there. Then it is taken away for good. */
export function GoesOut({ gone, lasts = Narrative.settle, style, children }: {
  gone: boolean;
  lasts?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const [isAway, setAway] = useState(false);
  const shown = useSharedValue(1);
  useEffect(() => {
    if (!gone) return;
    const duration = reducedMotion ? 0 : lasts;
    shown.value = withTiming(0, { duration, easing: Ease.loop });
    const away = setTimeout(() => setAway(true), duration);
    return () => clearTimeout(away);
  }, [gone, lasts, reducedMotion, shown]);
  const going = useAnimatedStyle(() => ({ opacity: shown.value }));
  if (isAway) return null;
  return (
    <Animated.View
      pointerEvents={gone ? 'none' : 'box-none'}
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      style={[style, going]}
    >
      {children}
    </Animated.View>
  );
}
