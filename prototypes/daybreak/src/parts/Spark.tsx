import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { KEEP, ramp } from '../motion';
import { RADIUS } from '../space';
import type { SkyHandle } from '../sky/Sky';
import { GLOW, SPARK } from '../theme';

export type SparkHandle = { fly: (from: { x: number; y: number }) => void };

/** A light that leaves a kept verse and goes into the sun, which keeps it until Amen. */
export const Spark = forwardRef<SparkHandle, { sky: SkyHandle }>(function Spark({ sky }, ref) {
  const from = useSharedValue({ x: 0, y: 0 });
  const p = useSharedValue(1);
  // Its motes are there only while it flies. At rest they would still wake with every frame of the sky.
  const [flying, setFlying] = useState(false);
  const landed = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(landed.current), []);
  useImperativeHandle(ref, () => ({ fly: (at) => {
    clearTimeout(landed.current);
    from.value = at;
    p.value = 0;
    setFlying(true);
    p.value = withTiming(1, { duration: KEEP.fly, easing: Easing.linear });
    landed.current = setTimeout(() => setFlying(false), KEEP.fly + KEEP.sunFor);
  } }), [from, p]);
  if (!flying) return null;
  return <>{TRAIL.map((_, i) => <Mote key={i} i={i} p={p} from={from} sky={sky} />)}</>;
});

const SIZE = 10;
/** The spark, and the light it leaves behind it, each a little later and smaller than the last. */
const TRAIL = Array.from({ length: 16 }, (_, i) => (i ? 0.7 * (1 - i / 16) ** 1.4 : 1));

function Mote({ i, p, from, sky: { drawn } }: { i: number; p: SharedValue<number>; from: SharedValue<{ x: number; y: number }>; sky: SkyHandle }) {
  const s = useAnimatedStyle(() => {
    const t = ramp(0, 1 - TRAIL.length * KEEP.trail, p.value - i * KEEP.trail);
    if (p.value >= 1 || t <= 0 || t >= 1) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const a = from.value;
    const up = t * t * (3 - 2 * t);
    const x = a.x + (drawn.value.x - a.x) * Math.pow(up, KEEP.curve);
    const y = a.y + (drawn.value.y - a.y) * up;
    return { opacity: TRAIL[i]! * Math.min(1, t * 6) * (1 - ramp(0.84, 0.96, t)), transform: [{ translateX: x - SIZE / 2 }, { translateY: y - SIZE / 2 }, { scale: i ? 0.3 + 0.8 * TRAIL[i]! : 1 }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.spark, i ? null : { boxShadow: GLOW.flight }, s]} />;
}

const styles = StyleSheet.create({ spark: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE, borderRadius: RADIUS.full, backgroundColor: SPARK.flight } });
