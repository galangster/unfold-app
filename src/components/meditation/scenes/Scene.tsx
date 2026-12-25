import { useEffect, useMemo } from 'react';
import { PixelRatio } from 'react-native';
import { Rect, RoundedRect, Shader, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { channels } from '@/components/light/LightField';
import { inSteps } from '@/components/light/useFlow';
import { useLight } from '@/components/light/useLight';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Flow } from '@/constants/light';
import { fullness } from '@/lib/meditation/assemble';
import { useTheme } from '@/lib/theme';

/** The size every sky is drawn for. A tile looks into one this large. */
export const SKY_SIZE = { width: 402, height: 874 } as const;

export type Box = readonly [x: number, y: number, width: number, height: number];

/** What a scene is told while it stands there. All of it has a resting value. */
export interface Told {
  /** How much of it has come, how far the sky has cleared and how far the door stands open: 0 to 1. */
  u_told?: number;
  u_calm?: number;
  /** How full the breath is. Without it, it follows the clock. */
  u_breath?: number;
  u_open?: number;
  /** The corner of the scene its box shows, and the size of one of its points. */
  u_view?: number[];
  /** The middle of a door, in its own points. */
  u_c?: number[];
  /** Where it comes from, how far it has reached and how soft its edge is. */
  u_from?: number[];
  /** Where words lie on it: the middle and half the size, in its own points. */
  u_words?: number[];
}

/** The inks a scene is drawn with, in this theme. */
export function useSceneInks() {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  return useMemo(() => {
    const line = channels(colors.accent);
    const words = channels(colors.text);
    return {
      u_px: 1 / PixelRatio.get(),
      u_line: line,
      u_light: channels(light),
      u_page: channels(colors.background),
      u_paper: isDark ? 0 : 1,
      // Night and rain: the light, halfway to the color of words.
      u_quiet: line.map((part, i) => (part + (words[i] ?? part)) / 2),
    };
  }, [colors.accent, colors.background, colors.text, isDark, light]);
}
export type SceneInks = ReturnType<typeof useSceneInks>;

/**
 * The clock the scenes run on (seconds). Unlike `useFlow` it goes on for as long
 * as a session does. It rests while the screen is not in front and in Low Power
 * Mode, and `still` holds it where every scene looks its best. `easy` draws every
 * other frame, for many scenes at once and for a session, where all is slow.
 * `rests` stops it on a page left open, as `useFlow` does.
 */
export function useSceneClock({ still, easy = false, rests = false }: { still: boolean; easy?: boolean; rests?: boolean }): SharedValue<number> {
  const seen = useLightSeen();
  const passed = useSharedValue<number>(Flow.still);
  const clock = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    passed.value += Math.min(timeSincePreviousFrame ?? 0, 50);
  }, false);
  useEffect(() => {
    clock.setActive(seen && !still);
    const rest = rests ? setTimeout(() => clock.setActive(false), Flow.lasts) : undefined;
    return () => {
      clearTimeout(rest);
      clock.setActive(false);
    };
  }, [clock, rests, seen, still]);
  const frame = easy ? Flow.frame * 2 : Flow.frame;
  return useDerivedValue(() => inSteps(passed.value, frame) / 1000);
}

/** One sky or door inside a `Canvas`. `told` is what changes about it. */
export function Scene({ effect, box, area, inks, seconds, told, corner = 0, edge = 0 }: {
  effect: SkRuntimeEffect | null;
  box: Box;
  /** The size of the whole scene, in its own points. */
  area: readonly [number, number];
  inks: SceneInks;
  seconds: SharedValue<number>;
  told: Readonly<{ value: Told }>;
  corner?: number;
  /** How far in from its sides it fades out, in its own points. */
  edge?: number;
}) {
  const [x, y, width, height] = box;
  const fixed = useMemo(() => ({
    ...inks,
    u_size: [width, height],
    u_box: [x, y, width, height],
    u_area: [area[0], area[1]],
    u_edge: edge,
    u_told: 1,
    u_calm: 0,
    u_open: 0,
    u_view: [0, 0, 1, 0],
    u_c: [0, 0],
    u_from: [0, 0, 0, 0],
    u_words: [0, 0, 0, 0],
  }), [area, edge, height, inks, width, x, y]);
  const uniforms = useDerivedValue(() => {
    const now = seconds.value;
    return { ...fixed, u_t: now, u_breath: fullness(now), ...told.value };
  });
  if (!effect) return null;
  const shader = <Shader source={effect} uniforms={uniforms} />;
  return corner > 0
    ? <RoundedRect x={x} y={y} width={width} height={height} r={corner}>{shader}</RoundedRect>
    : <Rect x={x} y={y} width={width} height={height}>{shader}</Rect>;
}
