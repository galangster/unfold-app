import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { feel } from '../feel';
import { spot, type Frame } from '../layout';
import { AMEN, OUT, REDUCED } from '../motion';
import { LAMP_GLOW, type Theme } from '../theme';

export type WeekHandle = { /** Today's lamp is lit where the sun stands. */ kindle: () => void; finish: () => void; clear: () => void };
type Props = {
  f: Frame; theme: Theme; still: boolean; count: number; today: number;
  /** Whether today is behind us already. */
  finished: boolean;
  /** 0 on Today, 1 on the finish, where the path is higher. */
  high: SharedValue<number>;
  /** How far the finish has moved its sun to keep clear of a long verse. */
  shift: number;
  shown: SharedValue<number>;
};

const LAMP = 13;
const STEP = 4;

/** The week as the sun's own way over the sky. The sun stands at today, a lamp is left at each day behind it, and the days to come wait ahead. */
export const Week = forwardRef<WeekHandle, Props>(function Week({ f, theme, still, count, today, finished, high, shift, shown }, ref) {
  const lit = useSharedValue(finished ? 1 : 0);
  const flash = useSharedValue(0);
  useImperativeHandle(ref, () => ({
    kindle: () => {
      feel.kindle();
      lit.value = withTiming(1, { duration: still ? REDUCED : 260 });
      if (!still) flash.value = withSequence(withTiming(1, { duration: AMEN.kindle * 0.3, easing: OUT }), withTiming(0, { duration: AMEN.kindle, easing: OUT }));
    },
    finish: () => { lit.value = 1; flash.value = 0; },
    clear: () => { lit.value = 0; flash.value = 0; },
  }), [flash, lit, still]);
  const rise = spot(f, today, 'fin').y - spot(f, today, 'day').y + shift;
  const all = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: high.value * rise }] }), [rise]);
  const now = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 1 + 0.5 * flash.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: flash.value }));
  const done = finished ? today : today - 1;
  return (
    <Animated.View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={`Day ${today} of ${count}. ${done} finished.`} style={[StyleSheet.absoluteFill, all]}>
      {Array.from({ length: (count - 1) * STEP + 1 }, (_, i) => {
        const day = 1 + i / STEP;
        const at = spot(f, day, 'day');
        if (i % STEP) return <View key={i} style={[styles.step, { left: at.x - 1, top: at.y - 1, backgroundColor: theme.path, opacity: day < today ? 0.9 : 0.5 }]} />;
        const place = { left: at.x - LAMP / 2, top: at.y - LAMP / 2 };
        if (day < today) return <View key={i} style={[styles.lamp, place, { boxShadow: LAMP_GLOW }]}><LinearGradient colors={theme.lamp} style={styles.face} /></View>;
        if (day > today) return <View key={i} style={[styles.lamp, place, styles.ahead, { backgroundColor: theme.path }]} />;
        return (
          <Animated.View key={i} style={[styles.lamp, place, { boxShadow: LAMP_GLOW }, now]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.lamp, { boxShadow: '0 0 40px 16px rgba(255,205,100,.85)' }, halo]} />
            <LinearGradient colors={theme.lamp} style={styles.face} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  step: { position: 'absolute', width: 2, height: 2, borderRadius: 1 },
  lamp: { position: 'absolute', width: LAMP, height: LAMP, borderRadius: LAMP / 2 },
  face: { flex: 1, borderRadius: LAMP / 2 },
  ahead: { transform: [{ scale: 0.5 }] },
});
