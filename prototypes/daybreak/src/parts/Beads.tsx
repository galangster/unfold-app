import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, interpolate, measure, useAnimatedRef, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { feel } from '../feel';
import { AMEN, OUT } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import type { Theme } from '../theme';

/** The light around a finished day, wherever the week is drawn. */
export const LAMP_GLOW = '0 0 6px rgba(255,190,80,.9), 0 0 22px 3px rgba(240,150,40,.45)';

export type BeadsHandle = { arrive: () => void; finish: () => void; hide: () => void };
type Props = { count: number; today: number; theme: Theme; sky: SkyHandle; still: boolean };

/** A bead is a day. When the day is done one spark leaves the sun and becomes today. */
export const Beads = forwardRef<BeadsHandle, Props>(function Beads({ count, today, theme, sky, still }, ref) {
  const box = useAnimatedRef<Animated.View>();
  const clock = useSharedValue(-1);
  const lit = useSharedValue(0);
  const flash = useSharedValue(0);
  const fly = useSharedValue(0);
  const path = useSharedValue({ sx: 0, sy: 0, ex: 0, ey: 0 });

  useImperativeHandle(ref, () => {
    const start = () => {
      'worklet';
      lit.value = 0; flash.value = 0; fly.value = 0;
      clock.value = 0;
      const total = AMEN.beadEach * count + 420;
      clock.value = withDelay(still ? 0 : AMEN.beadsAt, withTiming(total, { duration: still ? 120 : total, easing: Easing.linear }));
      if (still) { lit.value = withTiming(1, { duration: 120 }); return; }
      fly.value = withDelay(AMEN.sparkAt - 1, withTiming(0.0001, { duration: 1 }, (ok) => {
        'worklet';
        const at = ok ? measure(box) : null;
        if (!at) { if (ok) lit.value = 1; return; }
        const s = sky.store.value.s;
        path.value = { sx: s.x - at.pageX, sy: s.y + 20 - at.pageY, ex: (today - 1) * 25 + 7.5, ey: 7.5 };
        fly.value = withTiming(1, { duration: AMEN.spark, easing: Easing.bezier(0.45, 0, 0.4, 1) }, (there) => {
          'worklet';
          if (!there) return;
          fly.value = 0;
          lit.value = 1;
          flash.value = withSequence(withTiming(1, { duration: AMEN.kindle * 0.3, easing: OUT }), withTiming(0, { duration: AMEN.kindle * 0.7, easing: OUT }));
          scheduleOnRN(feel.kindle);
        });
      }));
    };
    const end = () => { 'worklet'; fly.value = 0; flash.value = 0; clock.value = 1e5; lit.value = 1; };
    const off = () => { 'worklet'; fly.value = 0; flash.value = 0; clock.value = -1; lit.value = 0; };
    return { arrive: () => scheduleOnUI(start), finish: () => scheduleOnUI(end), hide: () => scheduleOnUI(off) };
  }, [box, clock, count, fly, flash, lit, path, sky.store, still, today]);

  const spark = useAnimatedStyle(() => {
    const p = fly.value;
    const q = 1 - p;
    const { sx, sy, ex, ey } = path.value;
    const cx = ex - 70;
    const cy = (sy + ey) / 2;
    return {
      opacity: p > 0.001 && p < 1 ? Math.min(1, p * 10) : 0,
      transform: [{ translateX: q * q * sx + 2 * q * p * cx + p * p * ex - 8 }, { translateY: q * q * sy + 2 * q * p * cy + p * p * ey - 8 }, { scale: 0.6 + 0.5 * Math.sin(p * Math.PI) }],
    };
  });
  return (
    <Animated.View ref={box} accessible accessibilityRole="image" accessibilityLabel={`${today} of ${count} days finished`} style={styles.row}>
      {Array.from({ length: count }, (_, i) => <Bead key={i} i={i} state={i + 1 < today ? 'done' : i + 1 === today ? 'today' : 'ahead'} theme={theme} clock={clock} lit={lit} flash={flash} />)}
      <Animated.View pointerEvents="none" style={[styles.spark, spark]} />
    </Animated.View>
  );
});

function Bead({ i, state, theme, clock, lit, flash }: { i: number; state: 'done' | 'today' | 'ahead'; theme: Theme; clock: SharedValue<number>; lit: SharedValue<number>; flash: SharedValue<number> }) {
  const place = useAnimatedStyle(() => ({ opacity: clock.value < 0 ? 0 : interpolate(clock.value, [i * AMEN.beadEach, i * AMEN.beadEach + 420], [0, 1], 'clamp') }));
  const light = useAnimatedStyle(() => ({ opacity: state === 'done' ? 1 : state === 'today' ? lit.value : 0, transform: [{ scale: state === 'today' ? 1 + 0.22 * flash.value : 1 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: state === 'today' ? flash.value : 0 }));
  return (
    <Animated.View style={[styles.bead, place]}>
      <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: theme.mote, transform: [{ scale: 7 / 15 }] }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: theme.lamp[1], boxShadow: LAMP_GLOW }, light]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.round, { boxShadow: '0 0 40px 16px rgba(255,205,100,.85)' }, halo]} />
        <LinearGradient colors={theme.lamp} start={{ x: 0.4, y: 0 }} end={{ x: 0.6, y: 1 }} style={[StyleSheet.absoluteFill, styles.round]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Under the words, so the light passes behind them and never covers one.
  row: { flexDirection: 'row', gap: 10, zIndex: -1 },
  bead: { width: 15, height: 15 },
  round: { borderRadius: 7.5 },
  spark: { position: 'absolute', left: 0, top: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFF7DC', boxShadow: '0 0 10px #ffd978, 0 0 22px #ffcf6a' },
});
