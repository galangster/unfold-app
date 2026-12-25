import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, Group, Oval, Path, RadialGradient, Shader, Skia, vec, type SkPath, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { FALLOFF, Plate } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { leafAt, plateGlow, STAR_GLOW, seriesPlate, type PlateBox, type SeriesPlate as Drawing } from '@/lib/series-plate';
import type { SkyFigure } from '@/lib/sky-figures';
import { alpha } from '@/components/ui/utils/alpha';
import { useTheme } from '@/lib/theme';
import { channels } from './LightField';
import { daysEffect, pagesEffect } from './plate-shaders';
import { useFlow } from './useFlow';
import { useLight } from './useLight';

/** The days set out in this many groups, the first days first, however long the series is. */
const GROUPS = 9;
/** Rows of the leaf that is turned, from its foot to its head, and the steps each is drawn in. */
const ROWS = [0, 0.2, 0.4, 0.6, 0.8, 1];
const STEPS = 16;
/** The glow around a light that climbs, one stroke on another so that it has no edge. */
const HALO = [9, 5.5, 2.8];
const DUST = [0.2, 0.34, 0.5];

/** How far something is that happens between two shares of the whole, setting out and arriving gently. */
const during = (told: number, from: number, to: number) => {
  'worklet';
  const at = Math.min(1, Math.max(0, (told - from) / (to - from)));
  return at * at * at * (at * (at * 6 - 15) + 10);
};

const falloff = (color: string, much: number) => ({
  colors: FALLOFF.map(([, share]) => alpha(color, share * much)),
  positions: FALLOFF.map(([at]) => at),
});

interface Clock { told: SharedValue<number>; seconds: SharedValue<number>; still: boolean }

/** The quiet stars, some of them, each coming and going a little. */
function Dust({ path, much, color, turn, told, seconds, still }: Clock & { path: SkPath; much: number; color: string; turn: number }) {
  const opacity = useDerivedValue(() => much * during(told.value, turn * 0.08, 0.3 + turn * 0.08) * (still ? 1 : 0.82 + 0.18 * Math.sin(seconds.value * 0.9 + turn * 2.1)));
  return <Path path={path} color={color} opacity={opacity} />;
}

/** One leaf that is turned while the book opens. */
function Leaf({ box, thick, color, told }: { box: PlateBox; thick: number; color: string; told: SharedValue<number> }) {
  const { book } = box;
  const path = useDerivedValue(() => {
    const leaf = Skia.PathBuilder.Make();
    const turn = during(told.value, Plate.turns[0], Plate.turns[1]);
    if (turn <= 0 || turn >= 1) return leaf.build();
    for (let row = 0; row < ROWS.length; row += 1) {
      for (let step = 0; step <= STEPS; step += 1) {
        const { x, y } = leafAt(book, step / STEPS, ROWS[row], turn);
        if (step === 0) leaf.moveTo(x, y); else leaf.lineTo(x, y);
      }
    }
    for (let step = 0; step <= 4; step += 1) {
      const { x, y } = leafAt(book, 1, step / 4, turn);
      if (step === 0) leaf.moveTo(x, y); else leaf.lineTo(x, y);
    }
    return leaf.build();
  });
  const opacity = useDerivedValue(() => 0.8 * Math.sin(Math.PI * during(told.value, Plate.turns[0], Plate.turns[1])));
  return <Path path={path} style="stroke" strokeWidth={thick} strokeJoin="round" color={color} opacity={opacity} />;
}

/** Some of the days: their lines go up together, and their stars come out as they arrive. */
function Days({ plate, days, turn, effect, light, glow, told, seconds, still }: Clock & {
  plate: Drawing;
  days: readonly { day: number; path: string }[];
  /** Which of the groups this is, from 0 for the first to 1 for the last. */
  turn: number;
  effect: SkRuntimeEffect | null;
  light: string;
  glow: number;
}) {
  const path = useMemo(() => days.map((day) => day.path).join(''), [days]);
  const fixed = useMemo(() => ({ u_climb: [plate.climb.from, plate.climb.to], u_ink: channels(light), u_moves: still ? 0 : 1 }), [light, plate, still]);
  const sets = Plate.leaves[0] + turn * Plate.leaves[1];
  const up = useDerivedValue(() => during(told.value, sets, sets + Plate.climbs));
  const line = useDerivedValue(() => ({ ...fixed, u_up: up.value, u_t: seconds.value / Plate.carries + turn * 5.562, u_halo: 0 }));
  const halo = useDerivedValue(() => ({ ...line.value, u_halo: 1 }));
  const out = useDerivedValue(() => during(told.value, sets + Plate.climbs * 0.62, sets + Plate.climbs * 1.1));
  const stars = useDerivedValue(() => out.value * (still ? 1 : 0.88 + 0.12 * Math.sin(seconds.value * 1.1 + turn * 17)));
  // Each is brightest as it comes out.
  const flare = useDerivedValue(() => Math.sin(Math.PI * out.value) * 0.8);
  const lit = useMemo(() => days.map(({ day }) => plate.stars[day]), [days, plate]);
  const reach = plate.dot * STAR_GLOW.reach;
  const shine = falloff(light, STAR_GLOW.much * glow);
  return (
    <Group>
      {effect ? (
        <>
          {still ? null : HALO.map((wide) => <Path key={wide} path={path} style="stroke" strokeWidth={plate.dayThick * wide}><Shader source={effect} uniforms={halo} /></Path>)}
          <Path path={path} style="stroke" strokeWidth={plate.dayThick}><Shader source={effect} uniforms={line} /></Path>
        </>
      ) : <Path path={path} style="stroke" strokeWidth={plate.dayThick} color={light} opacity={0.3} />}
      <Group opacity={stars}>
        {lit.map(({ x, y }) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={reach} dither>
            <RadialGradient c={vec(x, y)} r={reach} {...shine} />
          </Circle>
        ))}
        {lit.map(({ x, y }) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={plate.dot} color={light} />)}
      </Group>
      {still || lit.length > 6 ? null : (
        <Group opacity={flare}>
          {lit.map(({ x, y }) => (
            <Circle key={`${x}-${y}`} cx={x} cy={y} r={reach * 1.9} dither>
              <RadialGradient c={vec(x, y)} r={reach * 1.9} {...shine} />
            </Circle>
          ))}
        </Group>
      )}
    </Group>
  );
}

/**
 * A series as an open book with its days going up from it: one line of light for
 * each day read, and the star it became. Light goes out over the pages and a leaf
 * is turned; then the days climb, the first ones first, each star comes out as its
 * line arrives, and last the stars are joined. After that small lights keep climbing.
 */
export const SeriesPlate = memo(function SeriesPlate({ seed, figure, kept, box, height }: {
  seed: string;
  figure: SkyFigure;
  kept: readonly boolean[];
  box: PlateBox;
  height: number;
}) {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  const { reducedMotion: still } = useAccessibleAnimation();
  const told = useSharedValue(still ? 1 : 0);
  const seconds = useFlow(still);
  useEffect(() => {
    told.value = still ? 1 : withTiming(1, Plate.comes);
  }, [still, told]);
  const plate: Drawing = useMemo(() => seriesPlate({ seed, figure, kept, box }), [box, figure, kept, seed]);
  const groups = useMemo(() => {
    const read = [...plate.days].sort((a, b) => a.day - b.day);
    const many = Math.min(GROUPS, read.length);
    return Array.from({ length: many }, (_, group) => read.filter((_day, at) => Math.floor((at * many) / read.length) === group));
  }, [plate]);
  const dust = useMemo(() => {
    const some = DUST.map(() => Skia.PathBuilder.Make());
    plate.dust.forEach(({ x, y, r, much }) => some[much < 0.3 ? 0 : much < 0.45 ? 1 : 2].addCircle(x, y, r));
    return some.map((path) => path.build());
  }, [plate]);
  // Lines of one strength and weight are one stroke.
  const book = useMemo(() => {
    const alike = new Map<string, { path: string; much: number; thick: number }>();
    for (const { path, much, thick } of plate.book) {
      const same = `${much}-${thick}`;
      alike.set(same, { path: (alike.get(same)?.path ?? '') + path, much, thick });
    }
    return [...alike.entries()];
  }, [plate]);
  const glow = plateGlow({ paper: !isDark });

  const pages = useMemo(() => ({ u_across: [plate.across.from, plate.across.to], u_ink: channels(colors.accent), u_moves: still ? 0 : 1 }), [colors.accent, plate, still]);
  const opening = useDerivedValue(() => ({ ...pages, u_open: during(told.value, Plate.opens[0], Plate.opens[1]), u_t: seconds.value }));
  const open = useDerivedValue(() => during(told.value, Plate.opens[0], Plate.opens[1]) * (still ? 1 : 0.93 + 0.07 * Math.sin(seconds.value * 0.8)));
  const joined = useDerivedValue(() => during(told.value, Plate.joins[0], Plate.joins[1]));
  const behind = useDerivedValue(() => during(told.value, Plate.leaves[0] + Plate.climbs * 0.5, 1));
  const [picture, fold] = plate.pools;
  const pageEffect = pagesEffect();
  const dayEffect = daysEffect();

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: box.width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        {dust.map((path, at) => <Dust key={DUST[at]} path={path} much={DUST[at]} color={light} turn={at} told={told} seconds={seconds} still={still} />)}
        {[{ pool: picture, much: behind }, { pool: fold, much: open }].map(({ pool: { x, y, rx, ry, much: strong }, much }) => (
          <Group key={y} opacity={much} transform={[{ translateX: x }, { translateY: y }, { scaleY: ry / rx }]}>
            <Oval dither x={-rx} y={-rx} width={rx * 2} height={rx * 2}>
              <RadialGradient c={vec(0, 0)} r={rx} {...falloff(light, strong * glow)} />
            </Oval>
          </Group>
        ))}
        {book.map(([same, { path, much, thick }]) => (
          <Path key={same} path={path} style="stroke" strokeWidth={thick} strokeCap="round" opacity={much} color={colors.accent}>
            {pageEffect ? <Shader source={pageEffect} uniforms={opening} /> : null}
          </Path>
        ))}
        {still ? null : <Leaf box={box} thick={plate.dayThick} color={colors.accent} told={told} />}
        {groups.map((days, group) => (
          <Days key={days[0].day} plate={plate} days={days} turn={groups.length > 1 ? group / (groups.length - 1) : 0} effect={dayEffect} light={light} glow={glow} told={told} seconds={seconds} still={still} />
        ))}
        {plate.outline ? <Path path={plate.outline} style="stroke" strokeWidth={plate.outlineThick} strokeCap="round" color={light} end={joined} /> : null}
      </Canvas>
    </View>
  );
});
