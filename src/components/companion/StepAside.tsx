/**
 * StepAside — fades its content out of the way and back, keeping its place.
 * The starters use it: once the reader has begun to write, a tap on one would
 * send something else.
 */
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';

export function StepAside({ away, children }: { away: boolean; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(away ? 0 : 1);

  useEffect(() => {
    const target = away ? 0 : 1;
    opacity.value = reducedMotion ? target : withTiming(target, { duration: Duration.normal, easing: Ease.out });
  }, [away, opacity, reducedMotion]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[styles.fill, style]}
      pointerEvents={away ? 'none' : 'auto'}
      accessibilityElementsHidden={away}
      importantForAccessibility={away ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
