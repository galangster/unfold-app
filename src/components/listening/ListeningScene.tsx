import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AlphaType, Canvas, ColorType, FilterMode, ImageShader, MipmapMode, Path, Skia, type SkImage } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { calmly, share } from '@/components/light/sunrise';
import { alpha } from '@/components/ui/utils/alpha';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { AHEAD, loudAt, type Narration, type PlacedSentence } from '@/lib/listening/model';
import type { Moment } from '@/lib/listening/moment';
import type { Star } from '@/lib/listening/places';
import { useTheme } from '@/lib/theme';
import { HILL, sceneEffect } from './listening-shaders';

/** What every scene is told: where it stands on the page, and where the voice is. */
interface SceneProps {
  width: number;
  height: number;
  /** The middle of it, which is the first page's where the words stand on the second. */
  middle: number;
  narration: Narration;
  moment: SharedValue<Moment>;
  moves: boolean;
}

/** The widest picture a phone's graphics chip is sure to take, and the most points of the voice a hill can show. */
const LOUDNESS = { widest: 4096, each: 16, rows: 1 } as const;
/** How long a star takes to be lit, and the line to it to be drawn (seconds). */
const LIT = 0.9;

function useSpoken({ middle, moment, moves, narration }: Pick<SceneProps, 'middle' | 'moment' | 'moves' | 'narration'>) {
  const seconds = useDerivedValue(() => moment.value.flows);
  const { seconds: all } = narration;
  const spoken = useDerivedValue(() => {
    const { come, loud, slow, play, shown, end } = moment.value;
    return { u_mid: middle, u_in: calmly(come), u_voice: loud, u_slow: slow, u_play: play, u_told: Math.min(1, shown / all), u_end: end, u_hush: moves ? 0 : 1 };
  });
  return { seconds, spoken };
}

/** The light that rests on the word being said. `spot` is where that word stands on the page. */
export function WordsScene({ spot, ...scene }: SceneProps & { spot: SharedValue<number[]> }) {
  const { seconds, spoken } = useSpoken(scene);
  const uniforms = useDerivedValue(() => ({ ...spoken.value, u_word: spot.value }));
  return <LightField effect={sceneEffect('words')} width={scene.width} height={scene.height} seconds={seconds} uniforms={uniforms} />;
}

/** The whole reading as one row of light and dark, for the hills to be drawn from. */
function loudnessImage({ loudness, seconds }: Narration): { image: SkImage | null; each: number } {
  const each = Math.min(LOUDNESS.each, LOUDNESS.widest / seconds);
  const width = Math.max(1, Math.ceil(seconds * each));
  const bytes = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    // Five looks around each point, so a hill has no teeth.
    const level = [-2, -1, 0, 1, 2].reduce((sum, off) => sum + loudAt(loudness, (i + off / 2) / each) * (3 - Math.abs(off)), 0) / 9;
    bytes.fill(Math.round(Math.min(1, level) * 255), i * 4, i * 4 + 3);
    bytes[i * 4 + 3] = 255;
  }
  const image = Skia.Image.MakeImage({ width, height: LOUDNESS.rows, alphaType: AlphaType.Opaque, colorType: ColorType.RGBA_8888 }, Skia.Data.fromBytes(bytes), width * 4);
  return { image, each };
}

export function LandScene(scene: SceneProps) {
  const { narration, moment, moves } = scene;
  const { seconds, spoken } = useSpoken(scene);
  const { image, each } = useMemo(() => loudnessImage(narration), [narration]);
  const { seconds: all } = narration;
  const uniforms = useDerivedValue(() => {
    // Where nothing may move, the land is the whole reading's.
    const now = moves ? moment.value.shown : all;
    const row = Math.floor(now / HILL.every);
    return { ...spoken.value, u_each: each, u_now: now, u_row: row, u_far: now / HILL.every - row };
  });
  if (!image) return null;
  return (
    <LightField effect={sceneEffect('land')} width={scene.width} height={scene.height} seconds={seconds} uniforms={uniforms}>
      <ImageShader image={image} tx="clamp" ty="clamp" sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }} />
    </LightField>
  );
}

const dots = (stars: readonly Star[], size: number) => {
  const path = Skia.PathBuilder.Make();
  stars.forEach(({ x, y }) => path.addCircle(x, y, size));
  return path.build();
};
const joined = (stars: readonly Star[]) => {
  const path = Skia.PathBuilder.Make();
  stars.forEach(({ x, y }, i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  return path.build();
};

/** `at` is the sentence being said. Its star is lit in the field; the others lie over it. */
export function SkyScene({ stars, at, pole, sentences, ...scene }: SceneProps & { stars: readonly Star[]; at: number; pole: number; sentences: readonly PlacedSentence[] }) {
  const { colors } = useTheme();
  const { moment } = scene;
  const { seconds, spoken } = useSpoken(scene);
  const star = stars[at]!;
  const last = stars[at - 1] ?? star;
  const begins = (sentences[at]?.from ?? 0) - AHEAD;
  const lit = useDerivedValue(() => calmly(share(moment.value.shown, begins, begins + LIT)));
  const uniforms = useDerivedValue(() => ({
    ...spoken.value,
    u_pole: pole,
    u_star: [star.x, star.y, lit.value * (1 - moment.value.end * 0.5)],
    u_last: [last.x, last.y, at ? 1 - lit.value : 0],
  }));
  const drawn = useMemo(() => ({
    told: dots(stars.slice(0, at + 1), 2.1),
    coming: dots(stars.slice(at + 1), 1.6),
    line: joined(stars.slice(0, Math.max(1, at))),
    now: joined(at ? stars.slice(at - 1, at + 1) : []),
  }), [at, stars]);
  const come = useDerivedValue(() => calmly(moment.value.come));
  return (
    <>
      <LightField effect={sceneEffect('sky')} width={scene.width} height={scene.height} seconds={seconds} uniforms={uniforms} />
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Path path={drawn.line} style="stroke" strokeWidth={Stroke.line} color={alpha(colors.accent, Tint.edge)} opacity={come} />
          <Path path={drawn.now} style="stroke" strokeWidth={Stroke.line} color={alpha(colors.accent, Tint.edge)} end={lit} opacity={come} />
          <Path path={drawn.coming} color={colors.textMuted} opacity={come} />
          <Path path={drawn.told} color={colors.accent} opacity={come} />
        </Canvas>
      </View>
    </>
  );
}

/** `low` is where the flame stands, from the top. */
export function FlameScene({ low, ...scene }: SceneProps & { low: number }) {
  const { seconds, spoken } = useSpoken(scene);
  const uniforms = useDerivedValue(() => ({ ...spoken.value, u_low: low }));
  return <LightField effect={sceneEffect('flame')} width={scene.width} height={scene.height} seconds={seconds} uniforms={uniforms} />;
}
