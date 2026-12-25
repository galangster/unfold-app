import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { DarkColors } from '@/constants/colors';
import { Flow, Glowing, LightMove, Night } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { frac } from '@/lib/frac';
import { useTheme } from '@/lib/theme';
import { LightField, channels } from './LightField';
import { LightPool } from './LightPool';
import { nightEffect } from './night-lines';
import { between, calmly, share } from './sunrise';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';
import { inSteps, useOpening } from './useFlow';

/** A sky this full still reads as single stars. */
const MOST_KEPT = 30;
const KEPT_SIZE = 5;
const KEPT_POOL = 34;
/** Where the words are, as shares of the page's height. */
const WORDS = { from: 0.3, to: 0.74 };
/** What the stars turn around, as a share of the page's height. */
const POLE = 0.93;
/** How much of a kept star is left behind words. */
const BEHIND = 0.2;

/** One change of the scene: what it goes from and to, and when it began. */
interface Turn { from: number[]; to: number[]; at: number | null }
/** How long that takes, and when the stars come to rest, on their own clock (seconds). */
const TURNS = (LightMove.set.duration / 1000) * Flow.pace;
const RESTS = ((Night.lasts + Flow.lasts - LightMove.set.duration) / 1000) * Flow.pace;

interface KeptStar { x: number; y: number }

/** Gold stars spread evenly, without clumps: each one takes the next free place above the words. */
const scatter = (count: number, seed: number, foot: number): KeptStar[] => Array.from({ length: count }, (_, index) => ({
  x: 0.05 + 0.9 * frac(seed + index * 0.7548776662),
  y: 0.04 + (foot - 0.08) * frac(seed * 1.7 + index * 0.5698402909),
}));

/** A day kept. It stands while the others turn, and does not flicker. */
function Kept({ star, size, light, strength, now, behind, still }: {
  star: KeptStar;
  size: { width: number; height: number };
  light: string;
  strength: number;
  now: SharedValue<number>;
  /** Words have come to stand over it. */
  behind: boolean;
  still: boolean;
}) {
  const clear = useSharedValue(behind ? BEHIND : 1);
  useEffect(() => {
    const to = behind ? BEHIND : 1;
    clear.value = still ? to : withTiming(to, LightMove.set);
    return () => cancelAnimation(clear);
  }, [behind, clear, still]);
  const coming = useAnimatedStyle(() => {
    // From the top down, with the stars around it.
    const from = Night.comes[0] + star.y * 5000;
    return { opacity: calmly(share(now.value, from, from + 1600)) * clear.value };
  });
  return (
    <Animated.View testID="kept-star" style={[styles.star, { left: star.x * size.width - KEPT_POOL / 2, top: star.y * size.height - KEPT_POOL / 2 }, coming]}>
      <View style={StyleSheet.absoluteFill}><LightPool width={KEPT_POOL} color={light} strength={strength} /></View>
      <View style={[styles.dot, { backgroundColor: light }]} />
    </Animated.View>
  );
}

/**
 * The sky at the end of a day. The day's light goes down behind the page, the
 * stars come out from the top and begin to turn over the place where it went,
 * each drawing the thread of its way. Each day the reader has kept in a row is
 * one star in gold, and those stand. It draws its own ground.
 */
export function NightSky({ kept = 0, deep = true, always = false, words = WORDS, stand }: {
  /** Days read in a row. */
  kept?: number;
  /** The light is all the way down. Otherwise the last of it still stands on the horizon. */
  deep?: boolean;
  /** Night on a light theme too. */
  always?: boolean;
  /** Where words are expected (shares of the height). The gold stars come out above them. */
  words?: { from: number; to: number };
  /** Where they turned out to stand (points from the top). No thread runs there. */
  stand?: { top: number; bottom: number } | null;
}) {
  const { colors, isDark } = useTheme();
  const themed = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const { now, seconds } = useOpening(reducedMotion, Night.lasts, { ready: size !== null });
  const night = always || isDark;
  const light = always ? DarkColors.accent : themed.light;
  const mode = always ? 'dark' : themed.mode;
  // One night has one sky: its stars stay where they came out, also when the count moves on at midnight.
  const [{ days, seed }] = useState(() => ({ days: Math.min(kept, MOST_KEPT), seed: Math.random() }));
  const stars = useMemo(() => scatter(days, seed, words.from), [days, seed, words.from]);
  const height = size?.height ?? 0;
  const top = stand?.top ?? words.from * height;
  const bottom = stand?.bottom ?? words.to * height;
  const down = deep ? 1 : 0;

  // How deep it is and where the words are change together, slowly. That runs on
  // the clock of the stars (`at`, its seconds) so the sky is still drawn once a
  // frame, or on its own where that clock rests.
  const seen = useLightSeen();
  const own = useSharedValue(1);
  const alone = useDerivedValue(() => inSteps(own.value, Flow.frame / LightMove.set.duration));
  const turn = useSharedValue<Turn>({ from: [down, top, bottom], to: [down, top, bottom], at: 0 });
  const scene = useDerivedValue(() => {
    const { from, to, at } = turn.value;
    const gone = calmly(share(at === null ? alone.value : seconds.value, at ?? 0, at === null ? 1 : at + TURNS));
    return from.map((was, index) => between(was, to[index], gone));
  });

  const aim = useRef('');
  useEffect(() => {
    const to = [down, top, bottom];
    const same = aim.current === to.join();
    aim.current = to.join();
    // Before the first thread there is nothing to move.
    if (reducedMotion || now.value < Night.draws[0]) {
      turn.value = { from: to, to, at: 0 };
      return;
    }
    // Nothing new, only the clock: it matters where the stars stop in the middle of a change.
    const { at } = turn.value;
    if (same && (seen || at === null || seconds.value >= at + TURNS)) return;
    const from = scene.value;
    if (seen && seconds.value < RESTS) {
      turn.value = { from, to, at: seconds.value };
      cancelAnimation(own);
      return;
    }
    own.value = 0;
    turn.value = { from, to, at: null };
    own.value = withTiming(1, { duration: LightMove.set.duration, easing: Ease.steady });
  }, [bottom, down, now, own, reducedMotion, scene, seconds, seen, top, turn]);
  useEffect(() => () => cancelAnimation(own), [own]);

  const fixed = useMemo(() => {
    const { width, height } = size ?? { width: 0, height: 0 };
    return {
      u_pole: [width / 2, height * POLE],
      // On paper a white speck is nothing; one in ink is still a star.
      u_star: channels(night ? DarkColors.text : colors.accent),
      ...(always ? {
        u_line: channels(DarkColors.accent), u_light: channels(DarkColors.accent), u_page: channels(DarkColors.background), u_paper: 0,
      } : null),
    };
  }, [always, colors.accent, night, size]);
  const uniforms = useDerivedValue(() => {
    const [low, from, to] = scene.value;
    return {
      ...fixed,
      u_words: [from, to],
      u_sun: calmly(share(now.value, Night.sets[0], Night.sets[1])) * (0.8 + 0.2 * low),
      u_last: 0.32 - 0.14 * low,
      u_out: share(now.value, Night.comes[0], Night.comes[1]),
      u_way: calmly(share(now.value, Night.draws[0], Night.draws[1])),
    };
  });

  const onLayout = ({ nativeEvent: { layout: { width, height } } }: LayoutChangeEvent) => {
    setSize((was) => (was?.width === width && was.height === height ? was : { width, height }));
  };

  return (
    <View
      testID="night-sky"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, styles.clip]}
    >
      {size ? <LightField effect={nightEffect()} width={size.width} height={size.height} seconds={seconds} uniforms={uniforms} /> : null}
      {size ? stars.map((star, index) => <Kept key={index} star={star} size={size} light={light} strength={Glowing.mark[mode]} now={now} still={reducedMotion}
        behind={stand != null && star.y * size.height > top - KEPT_POOL / 2 && star.y * size.height < bottom + KEPT_POOL / 2} />) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  star: { position: 'absolute', width: KEPT_POOL, height: KEPT_POOL, alignItems: 'center', justifyContent: 'center' },
  dot: { width: KEPT_SIZE, height: KEPT_SIZE, borderRadius: Radius.full },
});
