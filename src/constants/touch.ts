/**
 * What the hand feels, written down. `lib/haptics` plays it and gives each one
 * its name; a screen never uses these numbers. Strength is how much is felt and
 * edge how crisp it is, both 0 to 1: a low edge is round and warm, a high one
 * is a click. Times are milliseconds.
 *
 * The rules: nothing is felt that the reader didn't cause or can't see, a small
 * thing feels small, and most of the app is quiet so that a few moments are not.
 *
 * Every shared control loads this file, so it imports nothing. Where a time
 * belongs to a drawing, `touch.test.ts` holds the two together.
 */
export type Beat = readonly [at: number, strength: number, edge: number];
export interface Score {
  taps?: readonly Beat[];
  /** One line that rises and falls under the taps. The phone takes sixteen points at most. */
  swell?: readonly (readonly [at: number, strength: number])[];
  /** How crisp the swell is. */
  edge?: number;
}

/** How strong each of the phone's own touches is in Unfold. The phone's own strength is 1. */
export const Bump = {
  tap: { kind: 'light', strength: 0.7 },
  press: { kind: 'medium', strength: 0.75 },
  soft: { kind: 'soft', strength: 0.75 },
  heavy: { kind: 'heavy', strength: 0.85 },
} as const;

/** `Daybreak`: the sun leaves, is whole, becomes a star, the sky has answered, the picture is lit. */
const Sun = { rises: 300, crowns: 2400, lands: 7400, over: 9000, pictured: 10800 } as const;
/** `LightMove.kindle`. */
const KINDLES = 640;
/** `BREATH_HALF_MS`. */
const BREATH = 4000;

const Warm = 0.15;
const Clear = 0.5;
const Bright = 0.7;

export const Scores = {
  /** Set down and settled: a soft landing and its echo. */
  kept: { taps: [[0, 0.55, 0.3], [95, 0.28, Warm]] },
  /** Lifted away: one touch that thins out to nothing. */
  gone: { taps: [[0, 0.45, 0.35]], swell: [[20, 0.28], [90, 0.14], [220, 0]], edge: 0.1 },
  /** A light comes on: it gathers as the mark fills, and is there. */
  lit: {
    swell: [[0, 0], [KINDLES * 0.2, 0.22], [KINDLES * 0.35, 0.3], [KINDLES, 0]],
    taps: [[KINDLES * 0.35, 0.42, 0.25]],
    edge: Warm,
  },
  /** Something opens out from under the finger. */
  opens: { taps: [[0, 0.4, 0.2]], swell: [[15, 0], [90, 0.24], [260, 0]], edge: Warm },
  /** The place that was chosen is there: a clear touch, and light going out from it. */
  arrives: { taps: [[0, 0.6, 0.4]], swell: [[20, 0.3], [140, 0.16], [420, 0]], edge: 0.1 },
  /** A day opens wide: the same, with more light in it. */
  blooms: { taps: [[0, 0.5, 0.2]], swell: [[0, 0.1], [180, 0.36], [480, 0.18], [900, 0]], edge: Warm },
  /** It is listening: two steps up. */
  listens: { taps: [[0, 0.4, 0.3], [110, 0.6, Clear]] },
  /** It has stopped: two steps down. */
  heard: { taps: [[0, 0.6, Clear], [110, 0.4, 0.3]] },
  /** The largest thing the app says: three rising, and a glow after them. */
  amen: {
    taps: [[0, 0.4, 0.2], [150, 0.55, 0.35], [330, 0.8, Clear]],
    swell: [[330, 0.4], [520, 0.26], [1100, 0]],
    edge: Warm,
  },
  /** Under `DayFinish`: the sun comes up and is whole, and much later the star is in its place. */
  sunrise: {
    taps: [[Sun.crowns, 0.5, Warm], [Sun.lands, 0.5, Clear], [Sun.lands + 130, 0.3, Bright]],
    swell: [
      [Sun.rises, 0], [Sun.rises + 900, 0.1], [Sun.crowns - 500, 0.24], [Sun.crowns, 0.4],
      [Sun.crowns + 500, 0.2], [Sun.crowns + 1300, 0],
    ],
    edge: 0.1,
  },
  /** The same on the last day of a series, where the whole picture then lights up. */
  lastSunrise: {
    taps: [
      [Sun.crowns, 0.5, Warm], [Sun.lands, 0.5, Clear], [Sun.lands + 130, 0.3, Bright],
      [Sun.pictured - 1600, 0.3, 0.3], [Sun.pictured - 900, 0.4, 0.4], [Sun.pictured, 0.75, Clear],
    ],
    swell: [
      [Sun.rises, 0], [Sun.rises + 900, 0.1], [Sun.crowns - 500, 0.24], [Sun.crowns, 0.4],
      [Sun.crowns + 500, 0.2], [Sun.crowns + 1300, 0],
      [Sun.over, 0], [Sun.pictured, 0.42], [Sun.pictured + 500, 0.2], [Sun.pictured + 1400, 0],
    ],
    edge: 0.1,
  },
  /** The chest filling. It is faint, for eyes that are shut and a phone held against the body. */
  breathIn: {
    taps: [[0, 0.35, Warm]],
    swell: [[0, 0.04], [BREATH * 0.5, 0.14], [BREATH * 0.85, 0.26], [BREATH, 0.1]],
    edge: 0.05,
  },
  /** And letting go. It is gone before the breath is. */
  breathOut: {
    taps: [[0, 0.25, 0.05]],
    swell: [[0, 0.22], [BREATH * 0.35, 0.12], [BREATH * 0.75, 0]],
    edge: 0,
  },
} as const satisfies Record<string, Score>;
export type ScoreName = keyof typeof Scores;

/** One notch on the way, crisper and a little stronger the further along it is. */
export const Notch = { from: { strength: 0.3, edge: 0.3 }, more: { strength: 0.2, edge: 0.4 } } as const;

/** The hum under a finger that holds something back. At nothing it is not there. */
export const Hum = { most: 0.34, edge: { from: 0.05, more: 0.2 } } as const;
