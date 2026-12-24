import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Ease, Loop, Delay } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLightSeen } from './useLightSeen';

const DOTS = [0, 1, 2];
const REST = 0.35;

function Dot({ index, size, color, still, fades }: { index: number; size: number; color: string; still: boolean; fades: boolean }) {
  const lit = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      lit.value = 1;
      return;
    }
    const half = { duration: Loop.pulse, easing: Ease.loop };
    // `still` already answers Reduce Motion. Left alone, Reanimated would end the loop at its dimmest.
    lit.value = withDelay(index * Delay.md, withRepeat(withSequence(withTiming(1, half), withTiming(0, half)), -1), ReduceMotion.Never);
    return () => cancelAnimation(lit);
  }, [index, lit, still]);
  const style = useAnimatedStyle(() => ({
    opacity: REST + (1 - REST) * lit.value,
    transform: [{ scale: fades ? 1 : 0.8 + 0.2 * lit.value }],
  }));
  return <Animated.View style={[styles.dot, { width: size, height: size, backgroundColor: color }, style]} />;
}

/** Three embers passing a light along: something is on its way. */
export function EmberDots({ color, size = 6, waiting = false }: {
  color: string;
  size?: number;
  /** It is the only sign of a wait, so it never stands still. Under Reduce Motion it fades and keeps its size. */
  waiting?: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  return (
    <View style={[styles.row, { gap: size * 0.8 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {DOTS.map((index) => <Dot key={index} index={index} size={size} color={color} still={!waiting && (reducedMotion || !seen)} fades={reducedMotion} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { borderRadius: Radius.full },
});
