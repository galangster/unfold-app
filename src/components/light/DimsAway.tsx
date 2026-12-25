import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';

/**
 * Lets a page's light go down instead of out. When the next page has none
 * (`children` is null), the last one stays under it until it is dark. It is
 * kept here and not left to `exiting`, since a drawing may go blank as soon as
 * React lets go of it.
 */
export function DimsAway({ children }: { children: ReactNode }) {
  const isLit = children !== null;
  const kept = useRef<ReactNode>(null);
  if (isLit) kept.current = children;
  const [isDark, setIsDark] = useState(!isLit);
  if (isLit && isDark) setIsDark(false);
  const shown = useSharedValue(1);

  useEffect(() => {
    // Only a fade, so Reduce Motion keeps it.
    shown.value = withTiming(isLit ? 1 : 0, { duration: Narrative.linger, easing: Ease.loop, reduceMotion: ReduceMotion.Never });
    if (isLit) return;
    const timer = setTimeout(() => {
      kept.current = null;
      setIsDark(true);
    }, Narrative.linger);
    return () => clearTimeout(timer);
  }, [isLit, shown]);

  const dimming = useAnimatedStyle(() => ({ opacity: shown.value }));
  if (!isLit && isDark) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, dimming]}
      pointerEvents={isLit ? 'box-none' : 'none'}
      accessibilityElementsHidden={!isLit}
      importantForAccessibility={isLit ? 'auto' : 'no-hide-descendants'}
    >
      {kept.current}
    </Animated.View>
  );
}
