import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Ease, Loop, Delay } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLightSeen } from './useLightSeen';

const DOTS = [0, 1, 2];
const REST = 0.35;

function Dot({ index, size, color, still }: { index: number; size: number; color: string; still: boolean }) {
  const lit = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      lit.value = 1;
      return;
    }
    const half = { duration: Loop.pulse, easing: Ease.loop };
    lit.value = withDelay(index * Delay.md, withRepeat(withSequence(withTiming(1, half), withTiming(0, half)), -1));
    return () => cancelAnimation(lit);
  }, [index, lit, still]);
  const style = useAnimatedStyle(() => ({
    opacity: REST + (1 - REST) * lit.value,
    transform: [{ scale: 0.8 + 0.2 * lit.value }],
  }));
  return <Animated.View style={[styles.dot, { width: size, height: size, backgroundColor: color }, style]} />;
}

/** Three embers passing a light along: something is on its way. */
export function EmberDots({ color, size = 6 }: { color: string; size?: number }) {
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  return (
    <View style={[styles.row, { gap: size * 0.8 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {DOTS.map((index) => <Dot key={index} index={index} size={size} color={color} still={reducedMotion || !seen} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { borderRadius: Radius.full },
});
