import { StyleSheet, View } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { LightField } from './LightField';
import { useFlow } from './useFlow';
import { OWN_LIGHTS, QUIET_PLACES, verseLightsEffect } from './verse-lights-shader';

const NONE = {
  u_view: [0, 0, 0, 0],
  u_dawn: [0, 0],
  u_own: new Array<number>(OWN_LIGHTS * 4).fill(0),
  u_quiet: new Array<number>(QUIET_PLACES * 4).fill(0),
  u_still: new Array<number>(QUIET_PLACES).fill(0),
  u_touch0: [0, 0, 1],
  u_touch1: [0, 0, 1],
  u_touch2: [0, 0, 1],
  u_touch3: [0, 0, 1],
};

/** The one light of the first run, before it opens into every verse: here someone holds it. */
export function HeldLight({ width, height, x = width / 2, y, strength, still }: {
  width: number;
  height: number;
  /** Where it is, across the page: the middle, unless part of the page is taken. */
  x?: number;
  /** Where it is, down the page. */
  y: SharedValue<number>;
  /** 0 is dark, 1 is all of it. */
  strength: SharedValue<number>;
  still: boolean;
}) {
  const seconds = useFlow(still);
  const uniforms = useDerivedValue(() => ({
    ...NONE,
    u_middle: [x, y.value, 0, 0],
    u_mood: [strength.value, 0, 0, 0],
    u_hush: still ? 1 : 0,
  }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="held-light">
      <LightField effect={verseLightsEffect()} width={width} height={height} seconds={seconds} uniforms={uniforms} />
    </View>
  );
}
