import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const POOL = Spacing['8'];
const EMBER = Spacing['1'];

/**
 * A thread of light in the margin beside words the reader has a story with. The
 * reading of today is a thread as tall as its verses; an older one is a single
 * ember where they begin. It opens out from its middle once, then holds still.
 */
export function MarginThread({ top, bottom, left, now, delay = 0 }: {
  top: number; bottom: number;
  /** Where its middle stands. */
  left: number;
  now: boolean;
  delay?: number;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const lit = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => { lit.value = reducedMotion ? 1 : withDelay(delay, withTiming(1, LightMove.gather)); }, [delay, lit, reducedMotion]);
  const opens = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scaleY: now ? 0.2 + lit.value * 0.8 : 1 }] }));
  if (now) {
    return (
      <Animated.View pointerEvents="none" style={[styles.thread, { top, height: bottom - top, left: left - Stroke.strong / 2 }, opens]}>
        <LinearGradient colors={[alpha(colors.accent, 0), colors.accent, colors.accent, alpha(colors.accent, 0)]} locations={[0, 0.25, 0.75, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    );
  }
  return (
    <Animated.View pointerEvents="none" style={[styles.ember, { top: top - POOL / 2, left: left - POOL / 2 }, opens]}>
      <View style={StyleSheet.absoluteFill}><LightPool width={POOL} color={light} strength={Glowing.mark[mode]} /></View>
      <View style={[styles.dot, { backgroundColor: colors.accent }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  thread: { position: 'absolute', width: Stroke.strong },
  ember: { position: 'absolute', width: POOL, height: POOL, alignItems: 'center', justifyContent: 'center' },
  dot: { width: EMBER, height: EMBER, borderRadius: Radius.full },
});
