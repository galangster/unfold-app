import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { ALL_METHOD_IDS } from '@/constants/bible-study-methods';
import { Delay, Duration, Ease, Loop, Narrative } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';

const SIZE = 200;
/** How far a figure reaches from its middle. */
const REACH = 82;
const LIGHTS = 48;
const DOT = 5;
/** The last light sets off this far into the move. */
const LAG = 0.35;
/** The share of the lights that a passing glow covers. */
const GLOW = 0.16;
/** How much of it every light has while none passes. */
const AT_REST = 0.5;

interface Spot {
  x: number;
  y: number;
  /** How large the light is here, where it isn't a plain one. */
  size?: number;
}

/** `count` spots at even distances along a line through `corners`. */
function along(corners: Spot[], count: number, closed = false): Spot[] {
  const line = closed ? [...corners, corners[0]] : corners;
  const lengths = line.slice(1).map((spot, index) => Math.hypot(spot.x - line[index].x, spot.y - line[index].y));
  const step = lengths.reduce((sum, length) => sum + length, 0) / (closed ? count : count - 1);
  return Array.from({ length: count }, (_, index) => {
    let left = index * step;
    let part = 0;
    while (part < lengths.length - 1 && left > lengths[part]) left -= lengths[part++];
    const share = Math.min(1, left / lengths[part]);
    return {
      x: line[part].x + (line[part + 1].x - line[part].x) * share,
      y: line[part].y + (line[part + 1].y - line[part].y) * share,
    };
  });
}

function spots(count: number, at: (index: number) => Spot): Spot[] {
  return Array.from({ length: count }, (_, index) => at(index));
}

function round(angle: number, radius: number): Spot {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

const TURN = Math.PI * 2;
const UP = -Math.PI / 2;

/** What the lights can stand as. Each has `LIGHTS` spots, from -1 to 1 around the middle; where it needs fewer, some share a spot. */
const FIGURES = {
  /** The reader: a head, shoulders, and one light within. */
  you: [
    ...spots(18, (index) => {
      const spot = round((index / 18) * TURN, 0.36);
      return { x: spot.x, y: spot.y - 0.54 };
    }),
    ...spots(24, (index) => {
      const spot = round(Math.PI + (index / 23) * Math.PI, 0.88);
      return { x: spot.x, y: spot.y * 0.9 + 0.84 };
    }),
    ...spots(6, () => ({ x: 0, y: 0.5, size: 2.4 })),
  ],
  heart: along(spots(120, (index) => {
    const turn = (index / 120) * TURN;
    return {
      x: Math.sin(turn) ** 3 * 0.92,
      y: -(13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 17.4,
    };
  }), LIGHTS, true),
  /** Seven days around a small sun. */
  week: [
    ...spots(28, (index) => ({ ...round(UP + ((index % 7) / 7) * TURN, 0.9), size: 2 })),
    ...spots(12, (index) => round((index / 12) * TURN, 0.2)),
    ...spots(8, (index) => round((index / 8) * TURN, 0.38)),
  ],
  /** One light for each way of reading, set like the seeds of a sunflower. */
  ways: spots(LIGHTS, (index) => {
    const seed = index % ALL_METHOD_IDS.length;
    return round(seed * Math.PI * (3 - Math.sqrt(5)), Math.sqrt((seed + 0.5) / Math.min(LIGHTS, ALL_METHOD_IDS.length)) * 0.92);
  }),
  /** An open book: two pages and the fold between them. */
  book: [-1, 1].flatMap((side) => along([
    { x: side * 0.08, y: -0.44 },
    { x: side * 0.34, y: -0.6 },
    { x: side * 0.66, y: -0.62 },
    { x: side, y: -0.5 },
    { x: side, y: 0.5 },
    { x: side * 0.66, y: 0.4 },
    { x: side * 0.34, y: 0.42 },
    { x: side * 0.08, y: 0.58 },
  ], 20)).concat(spots(8, (index) => ({ x: 0, y: -0.36 + index * 0.13 }))),
  /** Three lines in someone's own hand. */
  writing: [[20, -0.5], [16, 0], [12, 0.5]].flatMap(([count, y]) =>
    spots(count, (index) => ({ x: -0.95 + index * 0.1, y: y + Math.sin(index * 0.95) * 0.09 }))),
  /** The app's sun. */
  sun: [
    ...spots(16, (index) => round((index / 16) * TURN, 0.36)),
    ...spots(32, (index) => round(Math.floor(index / 4) * (TURN / 8), 0.6 + (index % 4) * 0.12)),
  ],
} satisfies Record<string, Spot[]>;

export type LightFigureName = keyof typeof FIGURES;

/** The lights by their turn around the middle, so each has a short way to its next spot and a glow goes round them. */
function placed(name: LightFigureName): Spot[] {
  const turn = (spot: Spot) => (Math.atan2(spot.y, spot.x) - UP + TURN) % TURN;
  return [...FIGURES[name]]
    .sort((a, b) => turn(a) - turn(b))
    .map((spot) => ({ ...spot, x: spot.x * REACH, y: spot.y * REACH }));
}

const PLACED = Object.fromEntries(
  Object.keys(FIGURES).map((name) => [name, placed(name as LightFigureName)]),
) as Record<LightFigureName, Spot[]>;

/** What was shown before this one, for the lights to come from. */
export function useCameFrom<T>(shown: T): T | undefined {
  const [pair, setPair] = useState<{ now: T; before?: T }>({ now: shown });
  if (pair.now === shown) return pair.before;
  setPair({ now: shown, before: pair.now });
  return pair.now;
}

function Light({ index, from, to, move, pass, accent }: {
  index: number;
  from: Spot;
  to: Spot;
  move: SharedValue<number>;
  pass: SharedValue<number>;
  accent: string;
}) {
  const starts = (index / LIGHTS) * LAG;
  const place = index / LIGHTS;
  const fromSize = from.size ?? 1;
  const toSize = to.size ?? 1;
  const style = useAnimatedStyle(() => {
    const at = interpolate(move.value, [starts, starts + 1 - LAG], [0, 1], 'clamp');
    const apart = Math.abs(place - pass.value);
    const glow = pass.value < 0 ? AT_REST : interpolate(Math.min(apart, 1 - apart), [0, GLOW], [1, 0], 'clamp');
    return {
      opacity: 0.62 + glow * 0.38,
      transform: [
        { translateX: from.x + (to.x - from.x) * at },
        { translateY: from.y + (to.y - from.y) * at },
        { scale: (fromSize + (toSize - fromSize) * at) * (1 + glow * 0.4) },
      ],
    };
  });
  return <Animated.View style={[styles.light, { backgroundColor: accent }, style]} />;
}

const MIDDLE: Spot = { x: 0, y: 0 };

/** One picture. Another one is a new `Lights`, so its lights are never seen in the wrong place. */
function Lights({ name, from, accent, still, moves, pass }: {
  name: LightFigureName;
  from?: LightFigureName;
  accent: string;
  /** Reduce Motion, as the figure around it already knows it. */
  still: boolean;
  moves: boolean;
  pass: SharedValue<number>;
}) {
  const move = useSharedValue(still ? 1 : 0);
  const beat = useSharedValue(1);

  useEffect(() => {
    move.value = still ? 1 : withDelay(Delay.md, withTiming(1, LightMove.rise));
    return () => cancelAnimation(move);
  }, [move, still]);

  // Only the heart beats: twice, then a rest.
  useEffect(() => {
    if (!moves || name !== 'heart') return;
    beat.value = withDelay(LightMove.rise.duration, withRepeat(withSequence(
      withTiming(1.07, { duration: Duration.fast, easing: Ease.out }),
      withTiming(1.01, { duration: Duration.fast, easing: Ease.loop }),
      withTiming(1.05, { duration: Duration.fast, easing: Ease.out }),
      withTiming(1, { duration: Narrative.settle, easing: Ease.loop }),
      withTiming(1, { duration: Narrative.reveal, easing: Ease.steady }),
    ), -1));
    return () => {
      cancelAnimation(beat);
      beat.value = 1;
    };
  }, [beat, moves, name]);

  const beating = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  return (
    <Animated.View style={[styles.figure, beating]}>
      {PLACED[name].map((to, index) => (
        <Light key={index} index={index} from={from ? PLACED[from][index] : MIDDLE} to={to} move={move} pass={pass} accent={accent} />
      ))}
    </Animated.View>
  );
}

/**
 * One handful of lights that stands as a picture. On the next page, or when
 * `name` changes, the same lights leave their places (`from`) and stand as the
 * next one; with nothing to come from, they open out from the middle. Under
 * Reduce Motion the picture is simply there.
 */
export function LightFigure({ name, from, accent }: { name: LightFigureName; from?: LightFigureName; accent: string }) {
  const { reducedMotion } = useAccessibleAnimation();
  const { light, mode } = useLight();
  const moves = useLightSeen() && !reducedMotion;
  const pass = useSharedValue(-1);
  const stood = useCameFrom(name);

  useEffect(() => {
    if (!moves) return;
    pass.value = 0;
    pass.value = withRepeat(withTiming(1, { duration: Loop.tide, easing: Ease.steady }), -1);
    return () => {
      cancelAnimation(pass);
      pass.value = -1;
    };
  }, [moves, pass]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.figure}>
      <Breathing style={styles.pool}>
        <LightPool width={SIZE * 1.4} color={mode === 'dark' ? accent : light} strength={Glowing.behindWords[mode]} />
      </Breathing>
      <Lights key={name} name={name} from={stood ?? from} accent={accent} still={reducedMotion} moves={moves} pass={pass} />
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { width: SIZE, height: SIZE },
  pool: { position: 'absolute', left: -SIZE * 0.2, top: -SIZE * 0.2 },
  light: { position: 'absolute', left: (SIZE - DOT) / 2, top: (SIZE - DOT) / 2, width: DOT, height: DOT, borderRadius: Radius.full },
});
