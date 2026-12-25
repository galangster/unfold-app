import { pickFromBag } from '@/lib/variation-bag';

/**
 * The ways a new day opens. Each is one verse, one thing to do with a thumb,
 * and its own way of bringing in the reading; `components/reveal/scenes` draws
 * them and `reveal-touch` says what a touch does.
 */
export const REVEALS = {
  /** "His compassions never fail. They are new every morning." Lamentations 3:22-23 */
  first: { ask: 'Lift the sun' },
  /** "He leads me beside still waters." Psalm 23:2 */
  still: { ask: 'Rest your thumb on the water' },
  /** "Behold, I stand at the door and knock." Revelation 3:20 */
  door: { ask: 'Open the door' },
  /** "Your word is a lamp to my feet, and a light to my path." Psalm 119:105 */
  lamp: { ask: 'Carry the light up the path' },
  /** "The unfolding of your words gives light." Psalm 119:130 */
  unfold: { ask: 'Pull the page open' },
  /** "God said, 'Let there be light,' and there was light." Genesis 1:3 */
  word: { ask: 'Touch the dark' },
} as const;
export type Reveal = keyof typeof REVEALS;

const ALL = Object.keys(REVEALS) as Reveal[];

/** How one day of a series opens: every way before any comes back, and the same one each time the day is opened. */
export const revealFor = (seriesId: string, day: number): Reveal =>
  pickFromBag(ALL, `${seriesId}|reveal`, Math.max(0, day - 1)) ?? ALL[0];
