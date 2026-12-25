/**
 * How things arrive and leave, by job. Every ordinary entrance and exit is
 * built here, so a new way of arriving reaches the whole app from one file.
 * Pass a delay to place an entrance in a cascade: `Arrive.soft(Delay.sm)`.
 *
 * Callers still leave these out under reduced motion.
 */

import { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { Duration, Ease, Narrative } from '@/constants/animations';

export const Arrive = {
  /** A small answer to a touch: a note under a field, an icon. */
  quick: (delay?: number) => paced(FadeIn.duration(Duration.fast).easing(Ease.out), delay),
  /** The usual way a card, line or result appears. */
  soft: (delay?: number) => paced(FadeIn.duration(Duration.normal).easing(Ease.out), delay),
  /** A whole page or its main part. */
  page: (delay?: number) => paced(FadeIn.duration(Duration.slow).easing(Ease.out), delay),
  /** Something new in a list or below what the reader touched. */
  rise: (delay?: number) => paced(FadeInDown.duration(Duration.normal).easing(Ease.out), delay),
  /** Words that are the moment: first run, a series being written, a reveal. */
  tell: (delay?: number) => paced(FadeIn.duration(Narrative.reveal).easing(Ease.out), delay),
  /** The slowest: the last line of a story. */
  linger: (delay?: number) => paced(FadeIn.duration(Narrative.linger).easing(Ease.out), delay),
} as const;

export const Leave = {
  /** The usual exit. Leaving is quicker than arriving. */
  quick: () => FadeOut.duration(Duration.fast).easing(Ease.out),
  /** Words of a story that give way to the next, without hurry. */
  hush: () => FadeOut.duration(Narrative.sweep).easing(Ease.loop),
  /** Back down to where it came from. */
  drop: () => FadeOutDown.duration(Duration.fast).easing(Ease.out),
  /** Stays under what comes in its place (`Arrive.page`) until that is all there, so what they share never dims. */
  covered: () => FadeOut.duration(Duration.fast).easing(Ease.out).delay(Duration.slow),
} as const;

function paced<T extends { delay: (ms: number) => T }>(entrance: T, delay?: number) {
  return delay === undefined ? entrance : entrance.delay(delay);
}
