import { useMemo } from 'react';
import { ImageShader, Skia, type SkImage } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { channels, LightField } from '@/components/light/LightField';
import { lineEffect } from '@/components/light/light-lines';
import type { Reveal } from '@/lib/reveal-variant';
import { useTheme } from '@/lib/theme';
import { faded, risen, type RevealPlace, type RevealState } from './reveal-touch';
import { SCENE_SOURCES, sceneSource } from './scenes';
import type { WordsPlace } from './WaitingWords';

/** The drawing of one way of opening the day. Null on a phone that can't make it. */
export const revealEffect = (name: Reveal) => lineEffect(`reveal-${name}`, sceneSource(SCENE_SOURCES[name]));

/** What stands in for a picture until it is taken. The scene knows not to read it. */
let blank: SkImage | null = null;
const noPicture = () => {
  if (!blank) {
    const surface = Skia.Surface.Make(1, 1);
    blank = surface?.makeImageSnapshot() ?? null;
  }
  return blank;
};

const NOWHERE = [0, 0, 0, 0];
const FOUR = [0, 1, 2, 3];
/** Three of the rings in the water, from this one on; one that is gone has no light left. */
const rings = (s: RevealState, from: number) => {
  'worklet';
  return [0, 1, 2].flatMap((index) => s.drops[from + index] ?? [0, 0, 1]);
};
/** The scenes were drawn with their lines this far along. */
const FLOW_FROM = 20;

/** Where the folded sheet stands: its top and its foot, in shares of the page. */
const SHEET = [0.42, 0.86];

/** Where things stand on the page, for a scene to draw. */
export interface RevealSetting {
  words: WordsPlace | null;
  /** From where the title waits to where it is read. */
  rise: readonly [number, number];
}

/**
 * Draws one way of opening the day from the state `useReveal` keeps: the lines,
 * the light, and the words out of the two pictures.
 */
export function RevealScene({ name, width, height, state, frame, flow, place, setting, wordsPicture, pagePicture }: {
  name: Reveal;
  width: number;
  height: number;
  state: SharedValue<RevealState>;
  frame: SharedValue<number>;
  flow: SharedValue<number>;
  place: SharedValue<RevealPlace>;
  setting: RevealSetting;
  wordsPicture: SkImage | null;
  pagePicture: SkImage | null;
}) {
  const { colors } = useTheme();
  const { words, rise } = setting;
  const fixed = useMemo(() => {
    const [left, top, right, foot] = words?.all ?? NOWHERE;
    return {
      u_ink: channels(colors.text),
      u_has: [wordsPicture && words ? 1 : 0, pagePicture ? 1 : 0],
      u_title: [(left + right) / 2, (top + foot) / 2, Math.max(0, (right - left) / 2 - 10), Math.max(0, (foot - top) / 2 - 8)],
      u_name: [...(words?.title ?? NOWHERE)],
      ...(name === 'unfold' ? { u_sheet: SHEET.map((share) => share * height) } : null),
    };
  }, [colors.text, height, name, pagePicture, words, wordsPicture]);
  const seconds = useDerivedValue(() => FLOW_FROM + flow.value);
  const uniforms = useDerivedValue(() => {
    // The state is changed in place; `frame` says when.
    void frame.value;
    const s = state.value;
    const { middle, pieces } = place.value;
    const up = risen(s);
    return {
      ...fixed,
      u_cx: middle,
      u_told: s.told,
      u_g: s.g,
      u_fade: faded(s),
      u_open: s.phase === 'wait' ? 0 : s.open,
      u_from: s.from,
      u_finger: s.finger,
      u_held: s.held,
      u_rise: [rise[0] * up, rise[1] * up],
      u_pair: s.pair,
      u_lean: s.lean,
      u_beat: s.beat,
      ...(name === 'still' ? { u_drops: rings(s, 0), u_moreDrops: rings(s, 3) } : null),
      ...(name === 'lamp' ? {
        u_chunks: FOUR.flatMap((index) => [...(pieces[index]?.box ?? NOWHERE)]),
        u_places: FOUR.flatMap((index) => (pieces[index] ? [...pieces[index].off, s.found[index], 0] : NOWHERE)),
      } : null),
    };
  });
  const waiting = noPicture();
  const effect = revealEffect(name);
  if (!waiting) return null;
  const rect = { x: 0, y: 0, width, height };
  return (
    <LightField effect={effect} width={width} height={height} seconds={seconds} uniforms={uniforms}>
      <ImageShader image={wordsPicture ?? waiting} fit="fill" rect={rect} />
      <ImageShader image={pagePicture ?? waiting} fit="fill" rect={rect} />
    </LightField>
  );
}
