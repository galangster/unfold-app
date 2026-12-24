import { memo, useEffect, useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Fill, Group, LinearGradient, Path, Rect, Shader, Skia, vec } from '@shopify/react-native-skia';
import { cancelAnimation, interpolate, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { Daybreak } from '@/constants/light';
import { withAlpha } from '@/lib/rive-theme';
import { skyGeometry } from '@/lib/sky-figures';
import type { LandName } from '@/lib/day-lands';
import { drawStone, isStone, type Block, type Face } from '@/lib/land-stone';
import { useTheme } from '@/lib/theme';
import { landEffect } from './land-shaders';
import { useLight } from './useLight';

/** What the land and the lines of the sky keep once the sun is a star. */
const AFTERGLOW = { land: 0.6, sky: 0.3 };
/** On Today the land is only remembered. */
const REMEMBERED = 0.5;
/** The sun is up and the story told by now (ms). */
const TOLD = [500, 3300] as const;
/** Sixty times a second is as smooth as these get, and a screen can ask for twice that. */
const FRAME = 1000 / 60;
/** Once the sun is a star the lines are faint and slow, and half as often looks the same. */
const AFTER = 1000 / 30;
/** Where the lines are when nothing may move (ms). */
const STILL_AT = 7500;
const COMES_UP = 2200;
const LINE = 0.9;
/** A wall in the dark is still a wall. */
const UNLIT = 0.15;

const share = (at: number, from: number, to: number) => {
  'worklet';
  return interpolate(at, [from, to], [0, 1], 'clamp');
};
/** Quick to leave, long to settle: the same rise as the sun's. */
const reachOut = (at: number) => {
  'worklet';
  return 1 - (1 - at) ** 4;
};
/** Leaves and arrives at rest, with the sun. */
const travel = (at: number) => {
  'worklet';
  return at * at * at * (at * (at * 6 - 15) + 10);
};

interface Lit { time: SharedValue<number>; walls: SharedValue<number>; edges: SharedValue<number>; light: string; page: string }

const Wall = memo(function Wall({ face, lit }: { face: Face; lit: Lit }) {
  const colors = useMemo(
    () => (face.rising ? [0.5, 1] : [1, 0.55, 0]).map((k) => withAlpha(lit.light, k * face.tone)),
    [face, lit.light],
  );
  return (
    <Group clip={face.within}>
      <Path path={face.d} color={lit.page} />
      {face.to > face.from ? (
        <Path path={face.d} opacity={lit.walls}>
          <LinearGradient start={vec(0, face.from)} end={vec(0, face.to)} colors={colors} positions={face.rising ? undefined : FALLS} />
        </Path>
      ) : <Path path={face.d} color={withAlpha(lit.light, face.tone)} opacity={lit.walls} />}
    </Group>
  );
});

const Raised = memo(function Raised({ block, lit }: { block: Block; lit: Lit }) {
  const { time } = lit;
  const transform = useDerivedValue(() => [{ translateY: (1 - reachOut(share(time.value, block.at, block.at + COMES_UP))) * block.deep }]);
  return (
    <Group transform={transform}>
      {block.parts.map((part, i) => ('face' in part
        ? <Wall key={i} face={part.face} lit={lit} />
        : (
          <Group key={i} opacity={lit.edges}>
            <Path path={part.edge.d} color={withAlpha(lit.light, part.edge.glow)} style="stroke" strokeWidth={LINE} strokeCap="round" strokeJoin="round" />
          </Group>
        )))}
    </Group>
  );
});

/**
 * What a finished day's sun comes up over: lines that never stop flowing. The
 * sun lights them as it rises, and once it is a star they go on quietly in what
 * is left of its light. `still` holds them where they are, and `quiet` is how
 * Today remembers them: the land alone, faint.
 */
export const DayLand = memo(function DayLand({ name, width, height, above = 0, still = false, hurried = false, quiet = false }: {
  name: LandName;
  /** The sky it stands in, as `DaySky` has it. */
  width: number;
  height: number;
  above?: number;
  still?: boolean;
  /** The reader has seen enough: go to the end. */
  hurried?: boolean;
  quiet?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  const { horizon, clear } = skyGeometry(width, height, above);
  const tall = above + height;
  const deep = tall - horizon;
  const effect = landEffect(name);
  const stone = useMemo(() => (isStone(name) ? drawStone(name, { width, horizon, deep, clear }) : null), [name, width, horizon, deep, clear]);
  const time = useSharedValue(still ? Daybreak.over : 0);
  const flow = useSharedValue(still ? STILL_AT : 0);

  useEffect(() => {
    if (still) {
      time.value = Daybreak.over;
      return;
    }
    time.value = withTiming(Daybreak.over, hurried ? { duration: Narrative.settle, easing: Ease.out } : { duration: Daybreak.over, easing: Ease.steady });
    return () => cancelAnimation(time);
  }, [hurried, still, time]);
  // A tap to the end hurries the sun, never the lines.
  useEffect(() => {
    if (still) return;
    flow.value = withTiming(Daybreak.flows, { duration: Daybreak.flows, easing: Ease.steady });
    return () => cancelAnimation(flow);
  }, [still, flow]);

  const rest = above + (horizon - above) * 0.5;
  const strength = useDerivedValue(() => {
    const up = Math.min(1, reachOut(share(time.value, Daybreak.rises, Daybreak.climbs - 300)) * 1.6);
    const gone = travel(share(time.value, Daybreak.climbs, Daybreak.lands));
    return {
      land: up * (1 - gone * (1 - AFTERGLOW.land)) * (quiet ? REMEMBERED : 1),
      sky: quiet ? 0 : up * (1 - gone * (1 - AFTERGLOW.sky)),
    };
  });
  const walls = useDerivedValue(() => UNLIT + (1 - UNLIT) * strength.value.land);
  const edges = useDerivedValue(() => strength.value.land);
  // On paper the sun is as gold as the lines, so there they are drawn deeper.
  const lightColor = useMemo(() => {
    const [from, deeper] = [light, colors.accent].map((color) => Array.from(Skia.Color(color)));
    return isDark ? from : from.map((part, i) => (part + deeper[i]) / 2);
  }, [light, colors.accent, isDark]);
  const pageColor = useMemo(() => Array.from(Skia.Color(colors.background)), [colors.background]);
  const seconds = useDerivedValue(() => {
    const frame = time.value < Daybreak.over ? FRAME : AFTER;
    return (Math.floor(flow.value / frame) * frame) / 1000;
  });
  const uniforms = useDerivedValue(() => {
    const up = reachOut(share(time.value, Daybreak.rises, Daybreak.climbs - 300));
    const gone = travel(share(time.value, Daybreak.climbs, Daybreak.lands));
    const told = share(time.value, TOLD[0], TOLD[1]);
    const sun = Math.min(horizon + 20, horizon + 90 + (rest - horizon - 90) * up);
    return {
      u_size: [width, tall],
      u_horizon: horizon,
      u_deep: deep,
      u_sun: [width / 2, sun + (horizon - 60 - sun) * gone],
      u_t: seconds.value,
      u_tall: Math.min(1, clear / 90),
      u_told: told * told * (3 - 2 * told),
      u_px: 1 / PixelRatio.get(),
      u_lit: strength.value.land,
      u_sky: strength.value.sky,
      u_door: stone?.door ?? NO_DOOR,
      u_light: lightColor,
      u_page: pageColor,
    };
  });
  const lit = useMemo<Lit>(() => ({ time, walls, edges, light, page: colors.background }), [time, walls, edges, light, colors.background]);

  if (!effect) return null;
  // A little longer than the sky, or the light behind it shows through the last row of pixels.
  const page = { width, height: Math.ceil(tall) + 1 };

  return (
    <View testID="day-land" pointerEvents="none" style={[styles.land, page]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill><Shader source={effect} uniforms={uniforms} /></Fill>
      </Canvas>
      {stone ? (
        <Canvas style={StyleSheet.absoluteFill}>
          {stone.blocks.map((block, i) => <Raised key={i} block={block} lit={lit} />)}
          <Rect x={0} y={horizon} width={width} height={page.height - horizon}>
            <LinearGradient start={vec(0, horizon)} end={vec(0, tall)} colors={[0, 0.62, 1].map((a) => withAlpha(colors.background, a))} positions={MIST} />
          </Rect>
        </Canvas>
      ) : null}
    </View>
  );
});

const NO_DOOR = [0, 0, 1] as const;
const FALLS = [0, 0.45, 1];
const MIST = [0, 0.65, 1];

const styles = StyleSheet.create({
  land: { position: 'absolute', left: 0, top: 0 },
});
