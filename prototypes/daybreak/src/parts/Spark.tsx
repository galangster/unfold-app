import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { IN_OUT, KEEP } from '../motion';
import { RADIUS } from '../space';
import type { SkyHandle } from '../sky/Sky';
import { GLOW, SPARK } from '../theme';

export type SparkHandle = { fly: (from: { x: number; y: number }) => void };

/** A light that leaves a kept verse and goes into the sun, which keeps it until Amen. */
export const Spark = forwardRef<SparkHandle, { sky: SkyHandle }>(function Spark({ sky }, ref) {
  const from = useSharedValue({ x: 0, y: 0 });
  const p = useSharedValue(1);
  const { drawn } = sky;
  useImperativeHandle(ref, () => ({ fly: (at) => { from.value = at; p.value = 0; p.value = withTiming(1, { duration: KEEP.fly, easing: IN_OUT }); } }), [from, p]);
  const s = useAnimatedStyle(() => {
    if (p.value >= 1) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const a = from.value;
    const dx = drawn.value.x - a.x;
    const dy = drawn.value.y - a.y;
    const bow = Math.sin(p.value * Math.PI) * KEEP.bow;
    return { opacity: Math.min(1, p.value * 6), transform: [{ translateX: a.x + dx * p.value - dy * bow - SIZE / 2 }, { translateY: a.y + dy * p.value - SIZE / 2 }, { scale: 1 - 0.4 * p.value }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.spark, s]} />;
});

const SIZE = 9;
const styles = StyleSheet.create({ spark: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE, borderRadius: RADIUS.full, backgroundColor: SPARK.point, boxShadow: GLOW.point } });
