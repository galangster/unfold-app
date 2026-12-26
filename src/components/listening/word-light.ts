import { interpolateColor } from 'react-native-reanimated';
import { calmly, share } from '@/components/light/sunrise';
import type { SpokenWord } from '@/lib/listening/model';

/** How gold a word is while it is said. On paper the gold is in the light behind it, so the word itself stays dark. */
export const GOLD = { dark: 0.85, light: 0.3 } as const;

export interface Inks { quiet: string; ink: string; gold: string; golden: number }
/** How a word is lit, from its first sound and after its last (seconds). */
export interface WordTakes { early: number; comes: number; cools: number }

/** The color of a word then: quiet, gold while it is said, and ink from there on. `near` is how close to ink it stands before. */
export const wordLight = (shown: number, word: Pick<SpokenWord, 'from' | 'to'>, takes: WordTakes, near: number, inks: Inks): string => {
  'worklet';
  const said = calmly(share(shown, word.from - takes.early, word.from - takes.early + takes.comes));
  const own = interpolateColor(Math.max(said, near), [0, 1], [inks.quiet, inks.ink]);
  const lit = said * (1 - calmly(share(shown, word.to, word.to + takes.cools))) * inks.golden;
  return lit > 0 ? interpolateColor(lit, [0, 1], [own, inks.gold]) : own;
};
