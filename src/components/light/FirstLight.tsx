import { memo, useMemo, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Fill, Shader } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import { Sunlit } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { firstLightEffect } from './first-light';
import { channels } from './LightField';
import { Sheen } from './Sheen';
import type { TouchLightState } from './TouchLight';
import { useFlow } from './useFlow';
import { useLight } from './useLight';

/** How far its light falls on the page around it (points). */
const REACH = 40;

/**
 * The face of the main button: gold with a sun coming up under it. Put it first
 * inside a control filled with `fill`, and give it that control's touch light:
 * the sun goes to the finger and a ring goes out when it lifts. Under Reduce
 * Motion it stands still, and on a phone that can't draw it the fill is glossy.
 */
export const FirstLight = memo(function FirstLight({ fill, radius, touch, lit = false }: {
  fill: string;
  radius: number;
  touch: TouchLightState;
  /** The one thing to do now: it gives the page more light. */
  lit?: boolean;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const effect = firstLightEffect();
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      {!effect ? <Sheen radius={radius} /> : size.width > 0 ? <Drawn effect={effect} {...size} fill={fill} radius={radius} touch={touch} lit={lit} /> : null}
    </View>
  );
});

function Drawn({ effect, width, height, fill, radius, touch, lit }: {
  effect: NonNullable<ReturnType<typeof firstLightEffect>>;
  width: number;
  height: number;
  fill: string;
  radius: number;
  touch: TouchLightState;
  lit: boolean;
}) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const seconds = useFlow(reducedMotion);
  const { x, y, spread, shown, gone } = touch;
  const fixed = useMemo(() => ({
    u_size: [width + REACH * 2, height + REACH * 2],
    u_half: [width / 2, height / 2],
    u_round: Math.min(radius, width / 2, height / 2),
    u_px: 1 / PixelRatio.get(),
    u_fill: channels(fill),
    u_light: channels(light),
    u_white: channels(mode === 'dark' ? Sunlit.warm : light),
    u_soft: Sunlit.soft[mode],
    u_thin: Sunlit.thin[mode],
    u_halo: lit ? Sunlit.halo.lit : Sunlit.halo.rest,
  }), [fill, height, light, lit, mode, radius, width]);
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    u_t: seconds.value,
    u_touch: [x.value - width / 2, y.value - height / 2],
    u_press: shown.value * spread.value,
    u_gone: gone.value,
  }));
  return (
    <Canvas accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.canvas} testID="first-light">
      <Fill><Shader source={effect} uniforms={uniforms} /></Fill>
    </Canvas>
  );
}

const styles = StyleSheet.create({
  canvas: { position: 'absolute', left: -REACH, top: -REACH, right: -REACH, bottom: -REACH },
});
