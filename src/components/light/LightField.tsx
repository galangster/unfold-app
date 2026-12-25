import { memo, useMemo, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Fill, Shader, Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { useLight } from './useLight';

/** A color the way a shader takes it, for the ones a scene adds itself. */
export const channels = (color: string) => Array.from(Skia.Color(color)).slice(0, 3);

type Uniforms = Record<string, number | number[]>;

/**
 * Moving lines over a whole area, drawn by the graphics chip in one pass. The
 * shader is written on `FIELD_KIT`. `seconds` comes from `useFlow`, and
 * `uniforms` is what the scene itself changes, such as where a finger is. The
 * area's size, inks and clock are added here. `ground` is the color it lies on,
 * the page's unless it is on something else, such as a sheet. `children` are the
 * pictures the shader asks for, one `ImageShader` for each, in its order.
 */
export const LightField = memo(function LightField({ effect, width, height, seconds, uniforms, ground, children }: {
  effect: SkRuntimeEffect | null;
  width: number;
  height: number;
  seconds: SharedValue<number>;
  uniforms?: Readonly<{ value: Uniforms }>;
  ground?: string;
  children?: ReactNode;
}) {
  const { colors, isDark } = useTheme();
  const { light } = useLight();
  const page = ground ?? colors.background;
  const fixed = useMemo(() => ({
    u_size: [width, height],
    u_px: 1 / PixelRatio.get(),
    u_line: channels(colors.accent),
    u_light: channels(light),
    u_page: channels(page),
    u_paper: isDark ? 0 : 1,
  }), [colors.accent, height, isDark, light, page, width]);
  const all = useDerivedValue(() => ({ ...fixed, ...uniforms?.value, u_t: seconds.value }));
  if (!effect) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.field, { width, height }]} testID="light-field">
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill><Shader source={effect} uniforms={all}>{children}</Shader></Fill>
      </Canvas>
    </View>
  );
});

const styles = StyleSheet.create({
  field: { position: 'absolute', left: 0, top: 0 },
});
