import { memo, useEffect, useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Fill, Group, LinearGradient, Path, Rect, Shader, Skia, vec } from '@shopify/react-native-skia';
import { cancelAnimation, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { Daybreak, Flow } from '@/constants/light';
import { withAlpha } from '@/lib/rive-theme';
import { skyGeometry } from '@/lib/sky-figures';
import type { LandName } from '@/lib/day-lands';
import { drawStone, isStone, type Block, type Face } from '@/lib/land-stone';
import { useTheme } from '@/lib/theme';
import { landEffect } from './land-shaders';
import { calmly, goneOver, risen, share, sunHeight, sunRest } from './sunrise';
import { useLight } from './useLight';
import { useFlow } from './useFlow';

/** What the land and the lines of the sky keep once the sun is a star. */
const AFTERGLOW = { land: 0.6, sky: 0.3 };
/** On Today the land is only remembered. */
const REMEMBERED = 0.5;
/** The light goes from the first part of the land to the last (ms). */
const TOLD = [500, 5000] as const;
/** Once the sun is a star the lines are faint and slow, and half as often looks the same (seconds). */
const AFTER = Flow.pace / 30;
/** How long the light takes to come into one piece of stone (ms). */
const LIGHTS = 2400;
const LINE = 0.9;

/** The scene's clock in whole frames, so nothing is worked out twice for one. */
const step = (at: number) => {
  'worklet';
  return at >= Daybreak.over ? Daybreak.over : Math.floor(at / Flow.frame) * Flow.frame;
};

interface Lit { now: SharedValue<number>; land: SharedValue<number>; light: string; line: string; page: string }

const Wall = memo(function Wall({ face, lit, glow }: { face: Face; lit: Lit; glow: SharedValue<number> }) {
  const colors = useMemo(
    () => (face.rising ? [0.5, 1] : [1, 0.55, 0]).map((k) => withAlpha(lit.light, k * face.tone)),
    [face, lit.light],
  );
  return (
    <Group clip={face.within}>
      <Path path={face.d} color={lit.page} />
      {face.to > face.from ? (
        <Path path={face.d} opacity={glow}>
          <LinearGradient start={vec(0, face.from)} end={vec(0, face.to)} colors={colors} positions={face.rising ? undefined : FALLS} />
        </Path>
      ) : <Path path={face.d} color={withAlpha(lit.light, face.tone)} opacity={glow} />}
    </Group>
  );
});

/** A piece of stone stands in its place from the first, dark. Then the light comes into it. */
const Stone = memo(function Stone({ block, lit }: { block: Block; lit: Lit }) {
  const { now, land } = lit;
  const glow = useDerivedValue(() => calmly(share(now.value, block.at, block.at + LIGHTS)) * land.value);
  return (
    <Group>
      {block.parts.map((part, i) => ('face' in part
        ? <Wall key={i} face={part.face} lit={lit} glow={glow} />
        : (
          <Group key={i} opacity={glow}>
            <Path path={part.edge.d} color={withAlpha(lit.line, part.edge.glow)} style="stroke" strokeWidth={LINE} strokeCap="round" strokeJoin="round" />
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
  const door = stone?.door ?? NO_DOOR;
  const time = useSharedValue(still ? Daybreak.over : 0);
  const now = useDerivedValue(() => step(time.value));
  // A tap to the end hurries the sun, never the lines.
  const flow = useFlow(still);

  useEffect(() => {
    if (still) {
      time.value = Daybreak.over;
      return;
    }
    time.value = withTiming(Daybreak.over, hurried ? { duration: Narrative.linger, easing: Ease.loop } : { duration: Daybreak.over, easing: Ease.steady });
    return () => cancelAnimation(time);
  }, [hurried, still, time]);

  const rest = sunRest(horizon, above);
  const strength = useDerivedValue(() => {
    const up = calmly(share(now.value, Daybreak.rises, Daybreak.climbs));
    const gone = goneOver(now.value);
    return {
      land: up * (1 - gone * (1 - AFTERGLOW.land)) * (quiet ? REMEMBERED : 1),
      sky: quiet ? 0 : up * (1 - gone * (1 - AFTERGLOW.sky)),
    };
  });
  const lands = useDerivedValue(() => strength.value.land);
  // On paper the sun is as gold as the lines, so there they are drawn deeper.
  const lightColor = useMemo(() => {
    const [from, deeper] = [light, colors.accent].map((color) => Array.from(Skia.Color(color)));
    return isDark ? from : from.map((part, i) => (part + deeper[i]) / 2);
  }, [light, colors.accent, isDark]);
  const pageColor = useMemo(() => Array.from(Skia.Color(colors.background)), [colors.background]);
  const seconds = useDerivedValue(() => (now.value < Daybreak.over || still ? flow.value : Math.floor(flow.value / AFTER) * AFTER));
  const uniforms = useDerivedValue(() => {
    const up = risen(now.value);
    const told = share(now.value, TOLD[0], TOLD[1]);
    return {
      u_size: [width, tall],
      u_horizon: horizon,
      u_deep: deep,
      // The light stays where the sun came to rest.
      u_sun: [width / 2, Math.min(horizon + 20, sunHeight(up, horizon, rest))],
      u_t: seconds.value,
      u_tall: Math.min(1, clear / 90),
      u_told: told * told * (3 - 2 * told),
      u_px: 1 / PixelRatio.get(),
      u_lit: strength.value.land,
      u_sky: strength.value.sky,
      u_door: door,
      u_light: lightColor,
      u_page: pageColor,
    };
  });
  const lit = useMemo<Lit>(() => ({ now, land: lands, light, line: isDark ? light : colors.accent, page: colors.background }), [now, lands, light, isDark, colors.accent, colors.background]);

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
          {stone.blocks.map((block, i) => <Stone key={i} block={block} lit={lit} />)}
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
