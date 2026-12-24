import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Beats, Glowing, LightMove, LightStep } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const SIZE = Spacing['4'];
const POOL = SIZE * 3.4;

function DaySun({ done, latest, delay }: { done: boolean; latest: boolean; delay: number }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const lit = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (!done) return;
    lit.value = reducedMotion ? 1 : withDelay(delay, withTiming(1, LightMove.kindle));
    return () => cancelAnimation(lit);
  }, [delay, done, lit, reducedMotion]);

  const disc = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.3 + lit.value * 0.7 }] }));
  // The day just finished keeps its light. The others only catch it as it passes.
  const glow = useAnimatedStyle(() => ({ opacity: interpolate(lit.value, [0, 0.5, 1], [0, 1, latest ? 1 : 0]) }));
  return (
    <View style={[styles.ring, { borderColor: colors.accent }]}>
      {done ? (
        <>
          <Animated.View style={[styles.glow, glow]}><LightPool width={POOL} color={light} strength={Glowing.mark[mode]} /></Animated.View>
          <Animated.View style={[styles.disc, { backgroundColor: colors.accent }, disc]} />
        </>
      ) : null}
    </View>
  );
}

/** One sun for each day around the one just finished. They light in order, and the newest answers with a tap. */
export function DaySuns({ done }: { done: readonly boolean[] }) {
  const { reducedMotion } = useAccessibleAnimation();
  const latest = done.lastIndexOf(true);
  const tapped = useRef(false);

  useEffect(() => {
    if (latest < 0 || tapped.current) return;
    const timer = setTimeout(() => {
      tapped.current = true;
      void Touch.soft();
    }, reducedMotion ? 0 : Beats.days + latest * LightStep.day);
    return () => clearTimeout(timer);
  }, [latest, reducedMotion]);

  return done.map((isDone, index) => (
    <DaySun key={index} done={isDone} latest={index === latest} delay={Beats.days + index * LightStep.day} />
  ));
}

const INNER = SIZE - Stroke.strong * 2;

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, borderRadius: Radius.full, borderWidth: Stroke.strong, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', left: (INNER - POOL) / 2, top: (INNER - POOL) / 2 },
  disc: { ...StyleSheet.absoluteFill, borderRadius: Radius.full },
});
