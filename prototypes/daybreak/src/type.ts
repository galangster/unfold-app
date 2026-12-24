import type { TextStyle } from 'react-native';

/**
 * Every typeface in one place. To try another, change its file, its name and the three numbers here; no screen names a font.
 * `over` is room above lines set this close, as a share of the size: an iPhone cuts off what stands out of its line.
 * `scale` evens out faces that look larger or smaller at the same size. `tracking` is a share of the size.
 */
export const FACE = {
  title: { family: 'PPEditorialNew-Light', file: require('../assets/fonts/PPEditorialNew-Light.otf'), scale: 1, tracking: -0.012, leading: 1.08, over: 0.2 },
  read: { family: 'SourceSerifPro_400Regular', file: require('../assets/fonts/SourceSerifPro_400Regular.ttf'), scale: 1, tracking: 0, leading: 1.5 },
  ui: { family: 'Inter_400Regular', file: require('../assets/fonts/Inter_400Regular.ttf'), scale: 1, tracking: 0, leading: 1.3 },
  uiMedium: { family: 'Inter_500Medium', file: require('../assets/fonts/Inter_500Medium.ttf'), scale: 1, tracking: 0, leading: 1.3 },
  uiBold: { family: 'Inter_600SemiBold', file: require('../assets/fonts/Inter_600SemiBold.ttf'), scale: 1, tracking: 0, leading: 1.3 },
} as const;
export type Role = keyof typeof FACE;

export const FILES = Object.fromEntries(Object.values(FACE).map((f) => [f.family, f.file]));

/** Every size of text, by what it is for. The reader's own text size runs from `least` to `most`, and the pages follow it. */
export const SIZE = {
  title: { small: 26, heading: 34, verseLong: 34, verseMid: 38, verse: 44, /** On the open Duo's page of sky, and larger for a short kept verse, which has room under the week. */ beside: { short: 54, line: 40 }, line: { phone: 50, duo: 44 }, ask: { phone: 44, duo: 38 }, first: { phone: 46, duo: 42 }, hero: { phone: 70, duo: 62, open: 76 }, /** Today's title once it is finished, when tomorrow's stands under it. */ finished: { phone: 50, duo: 46, open: 56 } },
  read: { /** Where a verse is from. */ from: 17, passage: 20, answer: 22, tool: 24 },
  ui: { small: 14, label: 15, button: 17 },
  reader: { least: 18, start: 22, most: 30 },
} as const;
/** The divine name's small capitals, as a share of the words around them. */
export const SMALL_CAPS = 0.78;
/** Lines closer together as the words get larger. `read` is for paragraphs. */
export const LEADING = { tight: 1.12, verse: 1.17, passage: 1.42, read: 1.62 } as const;

/** The style for a role at a size. `leading` is a multiple of the size. */
export function face(role: Role, size: number, leading: number = FACE[role].leading): TextStyle {
  const f = FACE[role];
  const s = size * f.scale;
  const over = 'over' in f ? Math.ceil(s * f.over) : 0;
  return { fontFamily: f.family, fontSize: s, lineHeight: Math.round(size * leading * 2) / 2, letterSpacing: f.tracking * s, ...(over ? { paddingTop: over, marginTop: -over } : null) };
}
