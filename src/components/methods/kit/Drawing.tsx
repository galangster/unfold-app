import { memo, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, Group, Path, RadialGradient, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import { useDerivedValue, type DerivedValue, type SharedValue } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils';
import { FALLOFF } from '@/constants/light';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useLight } from '@/components/light/useLight';
import { useTheme } from '@/lib/theme';
import type { View2D } from './useRoom';

type Moving<T> = T | SharedValue<T> | DerivedValue<T>;

/** The page a drawing lies on. It takes no touches and says nothing. */
export const Drawing = memo(function Drawing({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.at, { width, height }]} testID="drawing">
      <Canvas style={StyleSheet.absoluteFill}>{children}</Canvas>
    </View>
  );
});

/** What every line of a drawing is drawn with. A canvas can't read the theme, so the screen reads it once and hands it down. */
export function usePen(seconds: SharedValue<number>) {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  return useMemo(() => ({ seconds, line: colors.accent, light, page: colors.background, text: colors.text, isDark }), [colors, isDark, light, seconds]);
}
export type Pen = ReturnType<typeof usePen>;

/** A drawing's own coordinates turned into the page's, so that a hairline stays one at any size. */
export const inPlace = (d: string, view: View2D): SkPath => {
  const path = Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
  return path.transform([view.scale, 0, view.x, 0, view.scale, view.y, 0, 0, 1]);
};

/** The bright stretch, longest and faintest first: they lie over one another, so its tail thins out. */
const TAIL = [[0.26, 0.22], [0.15, 0.3], [0.07, 0.42], [0.025, 0.6]] as const;

/**
 * One line of light. A thin quiet stroke with a brighter stretch running along
 * it, as every moving line in the app has. `drawn` is how much of it is there.
 */
export const Strand = memo(function Strand({ path, pen, quiet = 0.5, weight = Stroke.line, drawn = 1, pace = 0.055, shift = 0, runs = true, color, opacity = 1 }: {
  path: Moving<SkPath>;
  pen: Pen;
  /** How strong it is where the light isn't. */
  quiet?: number;
  weight?: number;
  drawn?: Moving<number>;
  /** How much of it the light goes in a second. */
  pace?: number;
  shift?: number;
  runs?: boolean;
  color?: string;
  opacity?: Moving<number>;
}) {
  const ink = color ?? pen.line;
  return (
    <Group opacity={opacity}>
      <Path path={path} style="stroke" strokeWidth={weight} strokeCap="round" strokeJoin="round" color={ink} opacity={quiet} end={drawn} />
      {runs ? TAIL.map(([long, strong]) => <Run key={long} path={path} pen={pen} long={long} strong={strong} weight={weight} drawn={drawn} pace={pace} shift={shift} color={ink} />) : null}
    </Group>
  );
});

function Run({ path, pen, long, strong, weight, drawn, pace, shift, color }: { path: Moving<SkPath>; pen: Pen; long: number; strong: number; weight: number; drawn: Moving<number>; pace: number; shift: number; color: string }) {
  const { seconds } = pen;
  const head = useDerivedValue(() => {
    const p = seconds.value * pace + shift;
    return (p - Math.floor(p)) * (1 + TAIL[0][0]);
  }, [pace, seconds, shift]);
  const end = useDerivedValue(() => Math.min(typeof drawn === 'number' ? drawn : drawn.value, head.value), [drawn, head]);
  const start = useDerivedValue(() => Math.min(end.value, Math.max(0, head.value - long)), [end, head, long]);
  return <Path path={path} style="stroke" strokeWidth={weight} strokeCap="round" strokeJoin="round" color={color} opacity={strong} start={start} end={end} />;
}

/** A shape of the page's own color behind its lines, so what is in front hides what is behind. */
export const Cut = memo(function Cut({ path, pen, tint = 0 }: { path: Moving<SkPath>; pen: Pen; /** How much light lies on it. */ tint?: number }) {
  return (
    <>
      <Path path={path} color={pen.page} />
      {tint > 0 ? <Path path={path} color={alpha(pen.light, tint)} /> : null}
    </>
  );
});

/** A pool of light with no rim. */
export const Glow = memo(function Glow({ x, y, r, pen, strength = 0.4, opacity = 1 }: { x: Moving<number>; y: Moving<number>; r: Moving<number>; pen: Pen; strength?: number; opacity?: Moving<number> }) {
  const read = (value: Moving<number>) => { 'worklet'; return typeof value === 'number' ? value : value.value; };
  const c = useDerivedValue(() => vec(read(x), read(y)));
  return (
    <Circle c={c} r={r} opacity={opacity}>
      <RadialGradient c={c} r={r} colors={FALLOFF.map(([, share]) => alpha(pen.light, share * strength))} positions={FALLOFF.map(([offset]) => offset)} />
    </Circle>
  );
});

/** A small light: a dot with a soft pool around it. */
export const Spark = memo(function Spark({ x, y, pen, r = 4, on = 1, reach = 6 }: { x: Moving<number>; y: Moving<number>; pen: Pen; r?: number; /** 0 is a ring that is not lit yet. */ on?: Moving<number>; reach?: number }) {
  const read = (value: Moving<number>) => { 'worklet'; return typeof value === 'number' ? value : value.value; };
  const c = useDerivedValue(() => vec(read(x), read(y)));
  return (
    <>
      <Glow x={x} y={y} r={r * reach} pen={pen} strength={pen.isDark ? 0.5 : 0.85} opacity={on} />
      <Circle c={c} r={r} color={pen.page} />
      <Circle c={c} r={r} color={pen.line} style="stroke" strokeWidth={Stroke.strong} opacity={0.4 + Tint.heavy} />
      <Circle c={c} r={r} color={pen.line} opacity={on} />
    </>
  );
});

const styles = StyleSheet.create({ at: { position: 'absolute', left: 0, top: 0 } });
