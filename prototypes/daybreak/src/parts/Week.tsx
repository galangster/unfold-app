import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { feel } from '../feel';
import { spot, type Frame } from '../layout';
import { AMEN, IN_OUT, ramp, REDUCED } from '../motion';
import { RADIUS } from '../space';
import { GLOW, SPARK, type Theme } from '../theme';

export type WeekHandle = { /** Today's lamp is lit where the sun stands. */ kindle: () => void; finish: () => void };
type Props = {
  f: Frame; theme: Theme; still: boolean; count: number; today: number;
  /** Whether today is behind us already. */
  finished: boolean;
  /** 0 on Today, 1 on the finish. */
  high: SharedValue<number>;
  /** How far the finish has moved its sun to keep clear of a long verse. */
  shift: number;
  shown: SharedValue<number>;
};

const LAMP = 13;
const STEP = 4;
/** How much of the path ahead can be seen. */
const AHEAD = 0.7;
/** Today's lamp stays the largest light in the week, by this much, with some of the sun still about it. */
const TODAY = { size: 0.9, halo: 0.36 };
/** As the sun goes into it, it is this much larger again: as large as the sun. */
const KINDLED = 1.08;
/** The light that goes on to tomorrow. */
const POINT = 7;
const WAY = Array.from({ length: STEP + 1 }, (_, i) => i / STEP);

/** One step on the way to tomorrow. It is lit as the light goes by, and stays lit. */
function Step({ x, y, at, on, gold, theme }: { x: number; y: number; at: number; on: SharedValue<number>; gold: SharedValue<number>; theme: Theme }) {
  const s = useAnimatedStyle(() => ({ opacity: gold.value * ramp(at - 0.1, at, on.value) }), [at]);
  return (
    <View style={[styles.step, { left: x - 1, top: y - 1 }]}>
      <View style={[styles.face, { backgroundColor: theme.path, opacity: AHEAD }]} />
      <Animated.View style={[styles.lit, { backgroundColor: theme.ahead.lit }, s]} />
    </View>
  );
}

/** The week as the sun's own way over the sky. The sun stands at today, a lamp is left at each day behind it, and the days to come wait ahead. */
export const Week = forwardRef<WeekHandle, Props>(function Week({ f, theme, still, count, today, finished, high, shift, shown }, ref) {
  const lit = useSharedValue(finished ? 1 : 0);
  const flash = useSharedValue(0);
  /** How far the light has gone on to tomorrow. */
  const on = useSharedValue(finished ? 1 : 0);
  /** How much of the gold it left on the way is showing. */
  const gold = useSharedValue(1);
  useImperativeHandle(ref, () => ({
    kindle: () => {
      feel.kindle();
      // By now the sun is gold. The lamp comes up inside it, just as large, then the two draw in as one light.
      // Read again, its lamp is there already, and grows to the sun instead.
      const grows = lit.value > 0 ? AMEN.kindle.meet : 0;
      lit.value = still ? withTiming(1, { duration: REDUCED }) : withTiming(1, { duration: AMEN.kindle.meet, easing: IN_OUT });
      if (!still) flash.value = withSequence(withTiming(1, { duration: grows, easing: IN_OUT }), withDelay(AMEN.kindle.meet - grows + AMEN.kindle.held, withTiming(0, { duration: AMEN.kindle.down, easing: IN_OUT })));
      if (today === count) return;
      if (still) { on.value = withTiming(1, { duration: REDUCED }); return; }
      // Read again, yesterday's gold on the path goes out softly before the light sets off once more.
      gold.value = withSequence(withTiming(0, { duration: AMEN.kindle.meet, easing: IN_OUT }), withDelay(AMEN.kindle.goes - AMEN.kindle.meet, withTiming(1, { duration: 0 })));
      on.value = withDelay(AMEN.kindle.goes, withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: AMEN.kindle.going, easing: IN_OUT }, (there) => { if (there) scheduleOnRN(feel.soft); })));
    },
    finish: () => { lit.value = 1; flash.value = 0; on.value = 1; gold.value = 1; },
  }), [count, flash, gold, lit, on, still, today]);
  const all = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: high.value * shift }] }), [shift]);
  const now = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 1 + TODAY.size + KINDLED * flash.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: TODAY.halo + (1 - TODAY.halo) * flash.value }));
  const way = WAY.map((d) => spot(f, Math.min(count, today + d)));
  const xs = way.map((p) => p.x - POINT / 2);
  const ys = way.map((p) => p.y - POINT / 2);
  const goes = useAnimatedStyle(() => ({ opacity: still ? 0 : ramp(0.12, 0.3, on.value) * (1 - ramp(0.88, 1, on.value)), transform: [{ translateX: interpolate(on.value, WAY, xs) }, { translateY: interpolate(on.value, WAY, ys) }] }), [still, xs, ys]);
  const next = useAnimatedStyle(() => ({ opacity: gold.value * ramp(0.86, 1, on.value) }));
  const done = finished ? today : today - 1;
  return (
    <Animated.View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={`Day ${today} of ${count}. ${done} finished.`} style={[StyleSheet.absoluteFill, all]}>
      {Array.from({ length: (count - 1) * STEP + 1 }, (_, i) => {
        const day = 1 + i / STEP;
        const at = spot(f, day);
        if (i % STEP && day > today && day < today + 1) return <Step key={i} x={at.x} y={at.y} at={day - today} on={on} gold={gold} theme={theme} />;
        if (i % STEP) return <View key={i} style={[styles.step, { left: at.x - 1, top: at.y - 1, backgroundColor: theme.path, opacity: day < today ? 0.95 : AHEAD }]} />;
        const place = { left: at.x - LAMP / 2, top: at.y - LAMP / 2 };
        if (day < today) return <View key={i} style={[styles.lamp, place, { boxShadow: GLOW.lamp }]}><LinearGradient colors={theme.lamp} style={styles.face} /></View>;
        if (day > today) return <View key={i} style={[styles.lamp, place, styles.ahead, { backgroundColor: theme.ahead.fill, boxShadow: theme.ahead.rim }]}>{day === today + 1 ? <Animated.View style={[styles.lit, { boxShadow: theme.ahead.next }, next]} /> : null}</View>;
        return (
          <Animated.View key={i} style={[styles.lamp, place, { boxShadow: GLOW.lamp }, now]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.lamp, { boxShadow: GLOW.kindled }, halo]} />
            <LinearGradient colors={theme.lamp} style={styles.face} />
          </Animated.View>
        );
      })}
      {today < count ? <Animated.View style={[styles.point, { backgroundColor: SPARK.point, boxShadow: GLOW.flight }, goes]} /> : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  step: { position: 'absolute', width: 2, height: 2, borderRadius: RADIUS.full },
  lamp: { position: 'absolute', width: LAMP, height: LAMP, borderRadius: RADIUS.full },
  face: { flex: 1, borderRadius: RADIUS.full },
  lit: { ...StyleSheet.absoluteFill, borderRadius: RADIUS.full },
  point: { position: 'absolute', left: 0, top: 0, width: POINT, height: POINT, borderRadius: RADIUS.full },
  ahead: { transform: [{ scale: 0.6 }] },
});
