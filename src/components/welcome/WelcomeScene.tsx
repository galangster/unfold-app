import { useEffect, useMemo, useState } from 'react';
import { ImageShader, type SkImage } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { channels, LightField } from '@/components/light/LightField';
import { useLight } from '@/components/light/useLight';
import { Sunlit } from '@/constants/light';
import { useTheme } from '@/lib/theme';
import type { Welcome } from '@/lib/welcome-back';
import { makeGrass } from './grass';
import { GRASS, welcomeEffect } from './scenes';
import { homeOf, lightsNow, metOf, poleOf, sizeOf, starNow, STARS, toldOf, turnedNow, type WelcomePlace, type WelcomeState } from './welcome-touch';

const PLACES = Array.from({ length: STARS }, (_, index) => index);

/** The grass is made once, when the field is first asked for, and let go with it. */
function useGrass(wanted: boolean): SkImage | null {
  const [grass] = useState(() => (wanted ? makeGrass() : null));
  // The canvas may still be drawing its last frame.
  useEffect(() => () => { if (grass) setTimeout(() => grass.dispose(), DISPOSE_AFTER_MS); }, [grass]);
  return grass;
}
const DISPOSE_AFTER_MS = 40;

/** Draws one welcome from the state `useWelcomeScene` keeps. */
export function WelcomeScene({ welcome, width, height, state, flow, place, words }: {
  welcome: Welcome;
  width: number;
  height: number;
  state: SharedValue<WelcomeState>;
  flow: SharedValue<number>;
  place: SharedValue<WelcomePlace>;
  /** Where the greeting ends, from the top. */
  words: number;
}) {
  const { light } = useLight();
  const { isDark } = useTheme();
  const grass = useGrass(welcome === 'field');
  const fixed = useMemo(() => ({ u_words: words, u_hot: channels(isDark || welcome === 'wick' || welcome === 'road' ? Sunlit.warm : light) }), [isDark, light, welcome, words]);
  const uniforms = useDerivedValue(() => {
    const s = state.value;
    const at = place.value;
    const pole = poleOf(at);
    const all: Record<string, number | number[]> = {
      ...fixed,
      u_told: toldOf(s),
      u_k: s.shown,
      u_met: metOf(s),
      u_home: s.skipped || s.still ? 0 : homeOf(s),
      u_gone: s.gone,
      u_cx: at.middle,
      u_fall: [at.half, at.drop],
      u_hz: at.horizon,
      u_pole: [pole.x, pole.y],
      u_turn: s.turn,
      u_trail: s.trail,
      u_unit: sizeOf(at),
      u_stars: PLACES.flatMap((index) => starNow(s, at, index)),
    };
    if (s.welcome === 'sky') {
      all.u_turned = PLACES.flatMap((index) => turnedNow(s, at, index));
    } else if (s.welcome === 'road') {
      const { near, me, light: runner, mine } = lightsNow(s, at);
      all.u_way = [near, me];
      all.u_runner = runner;
      all.u_me = mine;
    } else if (s.welcome === 'wick') {
      all.u_breath = s.gait * (0.75 + 0.25 * Math.sin(s.t * 2.4));
    } else if (s.welcome === 'field') {
      all.u_grown = [...s.risen];
      all.u_push = s.push;
      all.u_hand = [s.at, 0];
    }
    return all;
  });
  if (welcome === 'field' && !grass) return null;
  return (
    <LightField effect={welcomeEffect(welcome)} width={width} height={height} seconds={flow} uniforms={uniforms}>
      {grass ? <ImageShader image={grass} fit="fill" tx="repeat" rect={{ x: 0, y: 0, width: GRASS.width, height: GRASS.height }} /> : null}
    </LightField>
  );
}
