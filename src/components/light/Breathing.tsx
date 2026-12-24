import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLightSeen } from './useLightSeen';

/**
 * Light that slowly swells and settles. It rests at full strength while its
 * screen is not in front and under Reduce Motion, so nothing depends on it.
 */
export function Breathing({ from = 0.62, grow = 0.05, still = false, children, style }: {
  /** Opacity at the bottom of the breath. */
  from?: number;
  /** How much larger it is at the top. */
  grow?: number;
  /** Come to rest, and stay there. */
  still?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const breath = useSharedValue(1);
  const moves = useLightSeen() && !reducedMotion && !still;

  useEffect(() => {
    if (!moves) {
      breath.value = withTiming(1, LightMove.release);
      return;
    }
    breath.value = withRepeat(withSequence(withTiming(0, LightMove.breath), withTiming(1, LightMove.breath)), -1);
    return () => cancelAnimation(breath);
  }, [breath, moves]);

  const swell = useAnimatedStyle(() => ({
    opacity: from + (1 - from) * breath.value,
    transform: [{ scale: 1 + grow * breath.value }],
  }));

  return <Animated.View pointerEvents="none" style={[style, swell]}>{children}</Animated.View>;
}
