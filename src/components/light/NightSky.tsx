import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { Ease } from '@/constants/animations';
import { Stroke } from '@/constants/spacing';
import { Glowing, LightMove, Night } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import {
  SKY_INTRO_MS, SKY_PHASE_PERIOD_MS, STAR_APPEAR_DELAY_MAX_MS, STAR_APPEAR_DELAY_MIN_MS, frac, snapTwinklePeriod, starFrame,
} from '@/lib/evening-twinkle';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';

/** A sky this full still reads as single stars. */
const MOST_KEPT = 30;
const KEPT_SIZE = 5;
const KEPT_POOL = 34;
const TRAIL = 120;
/** Where the words are, as shares of the page's height. */
const WORDS = { from: 0.3, to: 0.74 };

interface SkyStar {
  x: number;
  y: number;
  size: number;
  brightness: number;
  delay: number;
  period: number;
  kept: boolean;
}

/** Stars spread evenly, without clumps: each one takes the next free place. */
function scatter(count: number, kept: number, seed: number): SkyStar[] {
  const spread = STAR_APPEAR_DELAY_MAX_MS - STAR_APPEAR_DELAY_MIN_MS;
  const goldEvery = kept > 0 ? count / kept : Infinity;
  return Array.from({ length: count }, (_, index) => {
    const x = frac(seed + index * 0.7548776662);
    const isKept = Math.floor(index / goldEvery) !== Math.floor((index - 1) / goldEvery);
    const place = frac(seed * 1.7 + index * 0.5698402909);
    // The kept days stand above the words: gold behind small type would dull it.
    const y = isKept ? place * WORDS.from : place;
    const chance = frac(seed * 3.1 + index * 0.6180339887);
    return {
      x,
      y,
      size: 1.2 + chance * 2.2,
      brightness: (0.4 + chance * 0.6) * (y > WORDS.from && y < WORDS.to ? Night.behindWords : 1),
      // Night comes from the top of the page down.
      delay: STAR_APPEAR_DELAY_MIN_MS + spread * (y * 0.7 + chance * 0.3),
      period: snapTwinklePeriod(2000 + chance * 3000),
      kept: isKept,
    };
  });
}

function Star({ star, color, light, strength, intro, phase }: {
  star: SkyStar;
  color: string;
  light: string;
  strength: number;
  intro: SharedValue<number>;
  phase: SharedValue<number>;
}) {
  const { width, height } = useWindowDimensions();
  const style = useAnimatedStyle(() => {
    const frame = starFrame(intro.value * SKY_INTRO_MS, phase.value * SKY_PHASE_PERIOD_MS, star.delay, star.period, star.brightness);
    // A kept day never goes dim: only its size follows the twinkle.
    const opacity = star.kept ? interpolate(intro.value * SKY_INTRO_MS, [star.delay, star.delay + 600], [0, 1], 'clamp') : frame.opacity;
    return { opacity, transform: [{ scale: frame.scale }] };
  });
  const box = star.kept ? KEPT_POOL : star.size;
  return (
    <Animated.View style={[styles.star, { left: star.x * width - box / 2, top: star.y * height - box / 2, width: box, height: box }, style]}>
      {star.kept ? <View style={StyleSheet.absoluteFill}><LightPool width={KEPT_POOL} color={light} strength={strength} /></View> : null}
      <View style={[styles.dot, { width: star.kept ? KEPT_SIZE : star.size, height: star.kept ? KEPT_SIZE : star.size, backgroundColor: star.kept ? light : color }]} />
    </Animated.View>
  );
}

function FallingStar({ color }: { color: string }) {
  const { width, height } = useWindowDimensions();
  const fall = useSharedValue(0);
  useEffect(() => {
    fall.value = withDelay(Night.falls.delay, withTiming(1, { duration: Night.falls.duration, easing: Ease.drift }));
    return () => cancelAnimation(fall);
  }, [fall]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(fall.value, [0, 0.2, 0.7, 1], [0, 0.9, 0.5, 0]),
    transform: [
      { translateX: width * (0.86 - fall.value * 0.5) },
      { translateY: height * (0.07 + fall.value * 0.11) },
      { rotate: '-24deg' },
      { scaleX: interpolate(fall.value, [0, 0.4, 1], [0.2, 1, 0.5]) },
    ],
  }));
  return (
    <Animated.View style={[styles.trail, style]}>
      <LinearGradient colors={[color, alpha(color, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/**
 * The sky at the end of a day. The day's light goes down behind the page and
 * the stars come out, from the top. Each day the reader has kept in a row is
 * one star in gold, and those do not flicker. Later one star falls, once.
 */
export function NightSky({ kept = 0, deep = true, color, light: tint, count = 48 }: {
  /** Days read in a row. */
  kept?: number;
  /** The light is all the way down. Otherwise the last of it still stands on the horizon. */
  deep?: boolean;
  /** Take the page's ink and light unless the sky has its own ground. */
  color?: string;
  light?: string;
  count?: number;
}) {
  const { colors, isDark } = useTheme();
  const themed = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  const { width, height } = useWindowDimensions();
  // On paper a dark speck is dust; a gold one is still a star.
  const ink = color ?? (isDark ? colors.text : colors.accent);
  const light = tint ?? themed.light;
  const mode = tint ? 'dark' : themed.mode;
  // One night has one sky: its stars stay where they came out, also when the count moves on at midnight.
  const [{ days, seed }] = useState(() => ({ days: Math.min(kept, MOST_KEPT), seed: Math.random() }));
  const stars = useMemo(() => scatter(count, days, seed), [count, days, seed]);
  const intro = useSharedValue(reducedMotion ? 1 : 0);
  const phase = useSharedValue(0);
  const down = useSharedValue(reducedMotion ? 1 : 0);
  const horizon = deep ? 1.16 : 0.98;
  const sunY = useSharedValue(horizon);

  useEffect(() => {
    if (reducedMotion) {
      intro.value = 1;
      down.value = 1;
      return;
    }
    intro.value = withTiming(1, { duration: SKY_INTRO_MS, easing: Ease.steady });
    down.value = withTiming(1, LightMove.set);
    return () => {
      cancelAnimation(intro);
      cancelAnimation(down);
    };
  }, [down, intro, reducedMotion]);

  // The twinkle never ends, so it rests while nobody can see it.
  useEffect(() => {
    if (reducedMotion || !seen) return;
    const round = { duration: SKY_PHASE_PERIOD_MS, easing: Ease.steady };
    // Goes on from where it rested, so no star jumps when the reader comes back.
    phase.value = withSequence(
      withTiming(1, { ...round, duration: SKY_PHASE_PERIOD_MS * (1 - phase.value) }),
      withTiming(0, { ...round, duration: 0 }),
      withRepeat(withTiming(1, round), -1),
    );
    return () => cancelAnimation(phase);
  }, [phase, reducedMotion, seen]);

  useEffect(() => {
    sunY.value = reducedMotion ? horizon : withTiming(horizon, LightMove.set);
  }, [horizon, reducedMotion, sunY]);

  const sun = width * 2.2;
  const setting = useAnimatedStyle(() => ({
    opacity: interpolate(down.value, [0, 0.15, 1], [0, 1, 0.8]),
    transform: [{ translateY: height * (0.7 + (sunY.value - 0.7) * down.value) - sun / 2 }],
  }));

  return (
    <View
      testID="night-sky"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.clip]}
    >
      <Animated.View style={[styles.sun, { left: (width - sun) / 2 }, setting]}>
        <LightPool width={sun} color={light} strength={Glowing.passage[mode]} />
      </Animated.View>
      {stars.map((star, index) => (
        <Star key={index} star={star} color={ink} light={light} strength={Glowing.mark[mode]} intro={intro} phase={phase} />
      ))}
      {reducedMotion ? null : <FallingStar color={ink} />}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  star: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  dot: { borderRadius: Radius.full },
  sun: { position: 'absolute', top: 0 },
  trail: { position: 'absolute', left: 0, top: 0, width: TRAIL, height: Stroke.strong, borderRadius: Radius.full, overflow: 'hidden' },
});
