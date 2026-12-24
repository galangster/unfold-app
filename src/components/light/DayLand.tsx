import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Group, Path, RadialGradient, type Matrix4 } from '@shopify/react-native-skia';
import { cancelAnimation, interpolate, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { Daybreak } from '@/constants/light';
import { LAND_RESTS, drawLand, type LandLayer, type LandMover, type LandName } from '@/lib/day-lands';
import { horizonDrop, skyGeometry } from '@/lib/sky-figures';
import { withAlpha } from '@/lib/rive-theme';
import { useTheme } from '@/lib/theme';
import { useLight } from './useLight';

/** What is left of the light on the land once the sun is a star. */
const AFTERGLOW = 0.42;
/** Lines keep this width however small the thing they draw. */
const LINE = 1.1;
/** The ground covers everything from here down. */
const BELOW = 4;
/** The wind drops before everything is still. */
const WIND_DROPS = 2400;
const RADIANS = Math.PI / 180;

const share = (at: number, from: number, to: number) => {
  'worklet';
  return interpolate(at, [from, to], [0, 1], 'clamp');
};
/** Quick to leave, long to settle: the same rise as the sun's. */
const reachOut = (at: number) => {
  'worklet';
  return 1 - (1 - at) ** 4;
};

interface Lit {
  /** Milliseconds into the scene. */
  time: SharedValue<number>;
  /** The wind's own time and how hard it blows: a tap to the end stills it instead of hurrying it. */
  breeze: SharedValue<number>;
  wind: SharedValue<number>;
  /** Where the light comes from, how far it reaches and how strong it is. */
  from: SharedValue<{ x: number; y: number }>;
  reach: SharedValue<number>;
  strength: SharedValue<number>;
  light: string;
  page: string;
}

const Layer = memo(function Layer({ layer, lit }: { layer: LandLayer; lit: Lit }) {
  const { time, breeze, wind, strength } = lit;
  const { drawn, comes, fades, sway } = layer;
  const colors = useMemo(() => [layer.glow, layer.glow * 0.8, 0].map((alpha) => withAlpha(lit.light, alpha)), [layer.glow, lit.light]);
  const end = useDerivedValue(() => (drawn ? share(time.value, drawn[0], drawn[1]) : 1));
  const opacity = useDerivedValue(() => strength.value
    * (comes ? share(time.value, comes[0], comes[1]) : 1)
    * (fades ? 1 - share(time.value, fades[0], fades[1]) : 1));
  // Written out, since the library's own skewX and skewY are the wrong way round.
  const transform = useDerivedValue(() => {
    const blows = sway ? wind.value * (1 - share(breeze.value, LAND_RESTS - WIND_DROPS, LAND_RESTS)) : 0;
    const bend = sway ? Math.sin((breeze.value / sway.ms) * Math.PI + sway.phase) * sway.by * blows : 0;
    const matrix: Matrix4 = [1, bend, 0, sway ? -bend * sway.y : 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    return [{ matrix }];
  });
  return (
    <Group transform={transform}>
      {layer.body ? <Path path={layer.body} color={lit.page} /> : null}
      <Path path={layer.line} style="stroke" strokeWidth={layer.pen} strokeCap="round" strokeJoin="round" end={end} opacity={opacity}>
        <RadialGradient c={lit.from} r={lit.reach} colors={colors} positions={REACH} />
      </Path>
    </Group>
  );
});

const Mover = memo(function Mover({ mover, lit, hurried }: { mover: LandMover; lit: Lit; hurried: boolean }) {
  const { time, strength } = lit;
  const { from, to, turn, opens, beat, drift, at, ms, stays, solid, glow } = mover;
  const gone = hurried && !stays;
  const transform = useDerivedValue(() => {
    const way = share(time.value, at, at + ms);
    const along = stays ? reachOut(way) : way;
    const scale = from.scale + (to.scale - from.scale) * along;
    const wing = beat ? beat.least + (1 - beat.least) * (0.5 + 0.5 * Math.cos((time.value / beat.ms) * Math.PI)) : 1;
    const wide = opens ? opens[0] + (opens[1] - opens[0]) * along : 1;
    return [
      { translateX: from.x + (to.x - from.x) * along + (drift ? Math.sin((time.value / drift.ms) * Math.PI) * drift.by * Math.min(1, way * 3) : 0) },
      { translateY: from.y + (to.y - from.y) * along },
      { rotate: turn ? (turn[0] + (turn[1] - turn[0]) * along) * RADIANS : 0 },
      { scaleX: scale * wide * (beat?.axis === 'x' ? wing : 1) },
      { scaleY: scale * (beat?.axis === 'y' ? wing : 1) },
    ];
  });
  const opacity = useDerivedValue(() => {
    if (gone) return 0;
    const way = share(time.value, at, at + ms);
    const come = solid ? strength.value : Math.min(1, way * 5) * (stays ? strength.value : 1);
    return glow * come * (stays ? 1 : Math.min(1, (1 - way) * 4));
  });
  const strokeWidth = useDerivedValue(() => {
    const along = share(time.value, at, at + ms);
    return LINE / Math.max(0.3, from.scale + (to.scale - from.scale) * along);
  });
  const within = useDerivedValue(() => opacity.value * (mover.within ?? 0));
  return (
    <Group transform={transform}>
      {solid ? <Path path={mover.shape} color={lit.page} /> : null}
      {mover.within ? <Path path={mover.shape} color={lit.light} opacity={within} /> : null}
      {mover.full
        ? <Path path={mover.shape} color={lit.light} opacity={opacity} />
        : <Path path={mover.shape} color={lit.light} opacity={opacity} style="stroke" strokeWidth={strokeWidth} strokeCap="round" strokeJoin="round" />}
    </Group>
  );
});

/**
 * The land under a finished day's sun. It was there in the dark all along: the
 * sun lights it as it comes up, and it keeps a little of that light once the
 * sun has gone to its place among the stars. `still` draws only that end, the
 * way Today keeps it, and nothing in it moves.
 */
export const DayLand = memo(function DayLand({ name, width, height, above = 0, still = false, hurried = false }: {
  name: LandName;
  /** The sky it stands in, as `DaySky` has it. */
  width: number;
  height: number;
  above?: number;
  still?: boolean;
  /** The reader has seen enough: go to the end. */
  hurried?: boolean;
}) {
  const { colors } = useTheme();
  const { light } = useLight();
  const { horizon, clear } = skyGeometry(width, height, above);
  const land = useMemo(
    () => drawLand(name, { width, horizon, drop: horizonDrop(width), room: horizon - above, clear }),
    [name, width, horizon, above, clear],
  );
  // What only passes through is long gone.
  const movers = still ? land.movers.filter(({ stays }) => stays) : land.movers;
  const time = useSharedValue(still ? LAND_RESTS : 0);
  const breeze = useSharedValue(still ? LAND_RESTS : 0);
  const wind = useSharedValue(1);

  useEffect(() => {
    if (still) {
      time.value = LAND_RESTS;
      breeze.value = LAND_RESTS;
      return;
    }
    if (hurried) {
      time.value = withTiming(LAND_RESTS, { duration: Narrative.settle, easing: Ease.out });
      wind.value = withTiming(0, { duration: Narrative.settle, easing: Ease.out });
    } else {
      time.value = withTiming(LAND_RESTS, { duration: LAND_RESTS, easing: Ease.steady });
      breeze.value = withTiming(LAND_RESTS, { duration: LAND_RESTS, easing: Ease.steady });
    }
    return () => [time, breeze, wind].forEach(cancelAnimation);
  }, [hurried, still, time, breeze, wind]);

  const rest = above + (horizon - above) * 0.5;
  const from = useDerivedValue(() => {
    const up = reachOut(share(time.value, Daybreak.rises, Daybreak.climbs - 300));
    const over = share(time.value, Daybreak.climbs, Daybreak.lands);
    const sun = Math.min(horizon + 20, horizon + 90 + (rest - horizon - 90) * up);
    return { x: width / 2, y: sun + (horizon - sun) * over };
  });
  const reach = useDerivedValue(() => width * (0.25 + reachOut(share(time.value, Daybreak.rises, Daybreak.climbs - 300)) * 1.15));
  const strength = useDerivedValue(() => {
    const up = Math.min(1, reachOut(share(time.value, Daybreak.rises, Daybreak.climbs - 300)) * 1.6);
    return up * (1 - share(time.value, Daybreak.climbs, Daybreak.lands) * (1 - AFTERGLOW));
  });
  const lit = useMemo<Lit>(
    () => ({ time, breeze, wind, from, reach, strength, light, page: colors.background }),
    [time, breeze, wind, from, reach, strength, light, colors.background],
  );

  return (
    <View testID="day-land" pointerEvents="none" style={[styles.land, { width, height: Math.ceil(horizon + horizonDrop(width) + BELOW) }]}>
      <Canvas style={styles.canvas}>
        {land.layers.map((layer, i) => <Layer key={i} layer={layer} lit={lit} />)}
        {movers.map((mover, i) => <Mover key={i} mover={mover} lit={lit} hurried={hurried} />)}
      </Canvas>
    </View>
  );
});

const REACH = [0, 0.45, 1];

const styles = StyleSheet.create({
  land: { position: 'absolute', left: 0, top: 0 },
  canvas: { flex: 1 },
});
