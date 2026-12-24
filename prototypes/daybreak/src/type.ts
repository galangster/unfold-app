import type { TextStyle } from 'react-native';

/**
 * Every typeface in one place. To try another, change its file, its name and the three numbers here; no screen names a font.
 * `scale` evens out faces that look larger or smaller at the same size. `tracking` is a share of the size.
 */
export const FACE = {
  title: { family: 'PPEditorialNew-Light', file: require('../assets/fonts/PPEditorialNew-Light.otf'), scale: 1, tracking: -0.012, leading: 1.08 },
  read: { family: 'SourceSerifPro_400Regular', file: require('../assets/fonts/SourceSerifPro_400Regular.ttf'), scale: 1, tracking: 0, leading: 1.5 },
  ui: { family: 'Inter_400Regular', file: require('../assets/fonts/Inter_400Regular.ttf'), scale: 1, tracking: 0, leading: 1.3 },
  uiMedium: { family: 'Inter_500Medium', file: require('../assets/fonts/Inter_500Medium.ttf'), scale: 1, tracking: 0, leading: 1.3 },
  uiBold: { family: 'Inter_600SemiBold', file: require('../assets/fonts/Inter_600SemiBold.ttf'), scale: 1, tracking: 0, leading: 1.3 },
} as const;
export type Role = keyof typeof FACE;

export const FILES = Object.fromEntries(Object.values(FACE).map((f) => [f.family, f.file]));

/** The style for a role at a size. `leading` is a multiple of the size. */
export function face(role: Role, size: number, leading: number = FACE[role].leading): TextStyle {
  const f = FACE[role];
  const s = size * f.scale;
  return { fontFamily: f.family, fontSize: s, lineHeight: Math.round(size * leading * 2) / 2, letterSpacing: f.tracking * s };
}
