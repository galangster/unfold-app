import { memo, useEffect, useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Fill, Group, LinearGradient, Path, Rect, Shader, Skia, vec } from '@shopify/react-native-skia';
import { cancelAnimation, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { Daybreak, Flow, Ripple } from '@/constants/light';
import { alpha } from '@/components/ui/utils/alpha';
import { skyGeometry } from '@/lib/sky-figures';
import type { LandName } from '@/lib/day-lands';
import { drawStone, isStone, type Block, type Face } from '@/lib/land-stone';
import { useTheme } from '@/lib/theme';
import { landEffect } from './land-shaders';
import { between, calmly, goneOver, lightHeight, risen, share, sunRest } from './sunrise';
import { useLight } from './useLight';
import { inSteps, useFlow } from './useFlow';
import type { Rippling } from './useRipples';

/** What the land and the lines of the sky keep once the sun is a star. */
const AFTERGLOW = { land: 0.6, sky: 0.3 };
/** On Today the land is only remembered. */
const REMEMBERED = 0.5;
/** Before the reading the sun is still under the horizon, and the land has only what comes over it. */
const WAITING = 0.75;
/** The light goes from the first part of the land to the last (ms). */
const TOLD = [500, 5000] as const;
/** Once the sun is a star the lines are faint and slow, and half as often looks the same (seconds). */
const AFTER = Flow.pace / 30;
/** How long the light takes to come into one piece of stone (ms). */
const LIGHTS = 2400;
const LINE = 0.9;
/** How far a touch goes out in one frame. */
const WAY = Flow.frame / Ripple.lasts;

/** The scene's clock in whole frames, so nothing is worked out twice for one. */
const step = (at: number) => {
  'worklet';
  return at >= Daybreak.over ? Daybreak.over : inSteps(at, Flow.frame);
};

/** How much light there is in the land and in the lines of the sky, that far into the scene. */
const lightAt = (at: number) => {
  'worklet';
  const up = calmly(share(at, Daybreak.rises, Daybreak.climbs));
  const gone = goneOver(at);
  return { land: up * (1 - gone * (1 - AFTERGLOW.land)), sky: up * (1 - gone * (1 - AFTERGLOW.sky)) };
};

interface Lit { now: SharedValue<number>; skip: SharedValue<number>; land: SharedValue<number>; /** The light left in it once the scene is over. */ end: number; light: string; line: string; page: string }

const Wall = memo(function Wall({ face, lit, glow }: { face: Face; lit: Lit; glow: SharedValue<number> }) {
  const colors = useMemo(
    () => (face.rising ? [0.5, 1] : [1, 0.55, 0]).map((k) => alpha(lit.light, k * face.tone)),
    [face, lit.light],
  );
  return (
    <Group clip={face.within}>
      <Path path={face.d} color={lit.page} />
      {face.to > face.from ? (
        <Path path={face.d} opacity={glow}>
          <LinearGradient start={vec(0, face.from)} end={vec(0, face.to)} colors={colors} positions={face.rising ? undefined : FALLS} />
        </Path>
      ) : <Path path={face.d} color={alpha(lit.light, face.tone)} opacity={glow} />}
    </Group>
  );
});

/** A piece of stone stands in its place from the first, dark. Then the light comes into it. */
const Stone = memo(function Stone({ block, lit }: { block: Block; lit: Lit }) {
  const { now, skip, land, end } = lit;
  const glow = useDerivedValue(() => between(calmly(share(now.value, block.at, block.at + LIGHTS)) * land.value, end, skip.value));
  return (
    <Group>
      {block.parts.map((part, i) => ('face' in part
        ? <Wall key={i} face={part.face} lit={lit} glow={glow} />
        : (
          <Group key={i} opacity={glow}>
            <Path path={part.edge.d} color={alpha(lit.line, part.edge.glow)} style="stroke" strokeWidth={LINE} strokeCap="round" strokeJoin="round" />
          </Group>
        )))}
    </Group>
  );
});

/**
 * What a finished day's sun comes up over: lines that never stop flowing. The
 * sun lights them as it rises, and once it is a star they go on quietly in what
 * is left of its light. `over` starts there, `still` holds the lines where they
 * are, and `quiet` is how Today remembers a day: the land alone, faint. `waiting`
 * is the land of a day still to be read: its light is there, and the sun isn't up.
 */
export const DayLand = memo(function DayLand({ name, width, column = width, height, above = 0, over = false, still = false, hurried = false, quiet = false, waiting = false, touches }: {
  name: LandName;
  /** The sky it stands in, as `DaySky` has it. */
  width: number;
  column?: number;
  height: number;
  above?: number;
  /** The sun has long been a star: no scene is played, and only the lines go on. */
  over?: boolean;
  still?: boolean;
  /** The reader has seen enough: go to the end. */
  hurried?: boolean;
  quiet?: boolean;
  waiting?: boolean;
  /** A finger on it, from `useRipples`. */
  touches?: readonly Rippling[];
}) {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  const { horizon, clear } = skyGeometry(width, height, above, column);
  const tall = above + height;
  const deep = tall - horizon;
  const effect = landEffect(name);
  const stone = useMemo(() => (isStone(name) ? drawStone(name, { width, horizon, deep, clear }) : null), [name, width, horizon, deep, clear]);
  const door = stone?.door ?? NO_DOOR;
  const time = useSharedValue(still || over ? Daybreak.over : 0);
  const now = useDerivedValue(() => step(time.value));
  /** From where the scene stood at the tap, straight to its end. */
  const skip = useSharedValue(0);
  const flow = useFlow(still);

  useEffect(() => {
    if (still || over) {
      time.value = Daybreak.over;
      return;
    }
    // The scene stops where it is and its end comes up in place: it is never played faster.
    if (hurried) {
      skip.value = withTiming(1, { duration: Narrative.linger, easing: Ease.loop });
      return () => cancelAnimation(skip);
    }
    time.value = withTiming(Daybreak.over, { duration: Daybreak.over, easing: Ease.steady });
    return () => cancelAnimation(time);
  }, [hurried, over, skip, still, time]);

  const rest = sunRest(horizon, above);
  const kept = quiet ? REMEMBERED : waiting ? WAITING : 1;
  const lands = useDerivedValue(() => lightAt(now.value).land * kept);
  // On paper the sun is as gold as the lines, so there they are drawn deeper.
  const lightColor = useMemo(() => {
    const [from, deeper] = [light, colors.accent].map((color) => Array.from(Skia.Color(color)));
    return isDark ? from : from.map((part, i) => (part + deeper[i]) / 2);
  }, [light, colors.accent, isDark]);
  const pageColor = useMemo(() => Array.from(Skia.Color(colors.background)), [colors.background]);
  const seconds = useDerivedValue(() => (still || (now.value < Daybreak.over && skip.value < 1) ? flow.value : inSteps(flow.value, AFTER)));
  const fixed = useMemo(() => ({
    u_size: [width, tall],
    u_horizon: horizon,
    u_deep: deep,
    u_px: 1 / PixelRatio.get(),
    u_tall: Math.min(1, clear / 90),
    u_door: door,
    u_light: lightColor,
    u_page: pageColor,
    u_hush: still ? 1 : 0,
  }), [width, tall, horizon, deep, clear, door, lightColor, pageColor, still]);
  const hand = useDerivedValue(() => {
    const at = touches?.map(({ x, y, gone }) => [x.value, y.value, gone.value >= 1 ? 1 : inSteps(gone.value, WAY)]) ?? UNTOUCHED;
    return { u_touch0: at[0], u_touch1: at[1], u_touch2: at[2], u_touch3: at[3] };
  });
  /** The picture as it is now. A tap to the end stops it here. */
  const uniforms = useDerivedValue(() => {
    const told = share(now.value, TOLD[0], TOLD[1]);
    const from = lightAt(now.value);
    return {
      ...fixed,
      ...hand.value,
      // The light stays where the sun came to rest.
      u_sun: [width / 2, lightHeight(waiting ? 0 : risen(now.value), horizon, rest)],
      u_t: seconds.value,
      u_lit: from.land * kept,
      u_sky: quiet || waiting ? 0 : from.sky,
      u_told: told * told * (3 - 2 * told),
    };
  });
  /** And as it ends: after a tap one fades into the other, so nothing in between is played. */
  const ended = useDerivedValue(() => ({ ...fixed, ...hand.value, u_sun: [width / 2, lightHeight(1, horizon, rest)], u_t: seconds.value, u_lit: AFTERGLOW.land * kept, u_sky: quiet ? 0 : AFTERGLOW.sky, u_told: 1 }));
  const leaving = useDerivedValue(() => 1 - skip.value);
  const lit = useMemo<Lit>(() => ({ now, skip, land: lands, end: AFTERGLOW.land * kept, light, line: isDark ? light : colors.accent, page: colors.background }), [now, skip, lands, kept, light, isDark, colors.accent, colors.background]);

  if (!effect) return null;
  // A little longer than the sky, or the light behind it shows through the last row of pixels.
  const page = { width, height: Math.ceil(tall) + 1 };

  return (
    <View testID="day-land" pointerEvents="none" style={[styles.land, page]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill opacity={leaving}><Shader source={effect} uniforms={uniforms} /></Fill>
        {hurried ? <Fill opacity={skip} blendMode="plus"><Shader source={effect} uniforms={ended} /></Fill> : null}
      </Canvas>
      {stone ? (
        <Canvas style={StyleSheet.absoluteFill}>
          {stone.blocks.map((block, i) => <Stone key={i} block={block} lit={lit} />)}
          <Rect x={0} y={horizon} width={width} height={page.height - horizon}>
            <LinearGradient start={vec(0, horizon)} end={vec(0, tall)} colors={[0, 0.62, 1].map((a) => alpha(colors.background, a))} positions={MIST} />
          </Rect>
        </Canvas>
      ) : null}
    </View>
  );
});

const NO_DOOR = [0, 0, 1] as const;
const UNTOUCHED = [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]];
const FALLS = [0, 0.45, 1];
const MIST = [0, 0.65, 1];

const styles = StyleSheet.create({
  land: { position: 'absolute', left: 0, top: 0 },
});
