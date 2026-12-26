/**
 * Every feeling the companion can show. It has no mouth, so each one is said
 * with all of it: its eyes, its halo, how it holds itself and the color of its
 * light.
 */
import type { CompanionTone } from './companion-look';

/** How far open (1 is its own), how a closed eye bends, the upper lid, how the lid tilts. */
type Eye = readonly [open: number, bend: number, lid: number, tilt: number];

/** What stands in an eye for a moment. */
export const SIGN = { none: 0, heart: 1, squeezed: 2, dizzy: 3, flat: 4 } as const;
/** A movement of its own that some feelings have. */
export const MOVES = { none: 0, bounce: 1, laugh: 2, tremble: 3, float: 4, doze: 5, fidget: 6, sob: 7, wobble: 8 } as const;
/** What its two small hands do. */
export const HANDS = { none: 0, pray: 1, chin: 2, peek: 3 } as const;

export type Feeling = {
  readonly left: Eye;
  readonly right: Eye;
  readonly eyeWidth: number;
  /** A lower lid that lifts, as in a real smile. */
  readonly lowerLid: number;
  readonly sign: number;
  readonly tears: number;
  /** How much light is in the eyes. */
  readonly glint: number;
  readonly blush: number;
  /** Where it looks by itself, or null to look about. */
  readonly look: readonly [x: number, y: number] | null;
  readonly pitch: number;
  readonly turn: number;
  readonly stretch: readonly [x: number, y: number];
  readonly lift: readonly [x: number, y: number];
  /** How high the halo floats, how it tips, how wide it is and how bright. */
  readonly halo: readonly [lift: number, tip: number, width: number, light: number];
  /** The hour its light turns toward, and how far. */
  readonly tint: CompanionTone | null;
  readonly tintBy: number;
  readonly flare: number;
  readonly move: number;
  readonly hands: number;
};

const REST: Eye = [1, 0, 0, 0];
const feeling = (left: Eye, more: Partial<Feeling> = {}): Feeling => ({
  left, right: more.right ?? left, eyeWidth: 1, lowerLid: 0, sign: SIGN.none, tears: 0, glint: 1, blush: 0.16, look: null, pitch: 0, turn: 0,
  stretch: [0, 0], lift: [0, 0], halo: [0, 0, 1, 1], tint: null, tintBy: 0, flare: 0, move: MOVES.none, hands: HANDS.none, ...more,
});

export const COMPANION_FEELINGS = {
  gentle: feeling(REST),
  thoughtful: feeling([0.98, 0, 0.1, 0.12], { blush: 0.2, turn: 0.06, halo: [0, 0.06, 1, 1] }),
  encouraging: feeling([1.03, 0, 0, 0], { eyeWidth: 1.03, lowerLid: 0.08, blush: 0.5, glint: 1.15, pitch: 0.03, halo: [0.05, 0, 1.02, 1.2] }),
  welcome: feeling([1.08, 0, 0, 0], { eyeWidth: 1.06, lowerLid: 0.05, blush: 0.6, glint: 1.2, pitch: 0.03, stretch: [0, 0.02], halo: [0.1, 0, 1.04, 1.25], tint: 'honey', tintBy: 0.25 }),
  joyful: feeling([0.1, 0.115, 0, 0], { blush: 0.75, lift: [0, 0.02], halo: [0.05, 0, 1, 1.15], tint: 'honey', tintBy: 0.35 }),
  tender: feeling([0.96, 0, 0.07, 0.2], { eyeWidth: 1.02, blush: 0.6, glint: 1.15, lowerLid: 0.05, pitch: -0.03, turn: 0.05, halo: [0.02, -0.04, 1, 1.1], tint: 'rose', tintBy: 0.35 }),
  wonder: feeling([1.16, 0, 0, 0], { eyeWidth: 1.15, blush: 0.35, glint: 1.3, pitch: 0.12, look: [0, 0.35], stretch: [-0.02, 0.03], halo: [0.2, 0, 1.14, 1.5], tint: 'honey', tintBy: 0.3 }),
  sleepy: feeling([0.97, 0, 0.62, 0.03], { blush: 0.25, glint: 0.7, pitch: -0.07, stretch: [0.03, -0.04], halo: [-0.14, 0.12, 1, 0.6], tint: 'dusk', tintBy: 0.4, move: MOVES.doze }),
  praying: feeling([0.1, -0.085, 0, 0], { eyeWidth: 0.97, blush: 0.3, pitch: -0.1, halo: [0.03, 0, 1, 1.35], hands: HANDS.pray }),
  playful: feeling(REST, { right: [0.1, 0.11, 0, 0], blush: 0.6, glint: 1.1, lowerLid: 0.05, turn: -0.12, lift: [0, 0.02], halo: [0.05, 0.18, 1, 1.15] }),
  listening: feeling([1.05, 0, 0, 0], { eyeWidth: 1.04, blush: 0.3, glint: 1.15, lowerLid: 0.06, pitch: 0.02, turn: -0.11, halo: [0.02, -0.1, 1, 1.1] }),
  delighted: feeling([1.12, 0, 0, 0], { eyeWidth: 1.1, blush: 0.8, glint: 1.3, lowerLid: 0.05, pitch: 0.05, stretch: [-0.02, 0.03], halo: [0.16, 0, 1.05, 1.4], tint: 'honey', tintBy: 0.5, flare: 0.35, move: MOVES.bounce }),
  laughing: feeling(REST, { sign: SIGN.squeezed, blush: 0.95, halo: [0.1, 0.1, 1, 1.2], tint: 'honey', tintBy: 0.4, move: MOVES.laugh }),
  loved: feeling(REST, { sign: SIGN.heart, blush: 0.9, halo: [0.08, 0, 1.05, 1.3], tint: 'rose', tintBy: 0.7, flare: 0.3 }),
  moved: feeling([1.03, 0, 0.03, 0.26], { eyeWidth: 1.05, blush: 0.7, glint: 1.3, lowerLid: 0.06, tears: 0.29, pitch: 0.03, halo: [0.04, 0, 1, 1.1], tint: 'rose', tintBy: 0.5, move: MOVES.tremble }),
  surprised: feeling([1.2, 0, 0, 0], { eyeWidth: 0.94, blush: 0.2, glint: 0.9, pitch: 0.05, stretch: [-0.05, 0.06], lift: [0, 0.05], halo: [0.34, 0.06, 0.9, 1.2] }),
  startled: feeling([0.7, 0, 0, 0], { eyeWidth: 0.7, blush: 0, glint: 0.8, stretch: [-0.08, 0.09], halo: [0.42, -0.16, 0.85, 1], move: MOVES.tremble }),
  curious: feeling([1.12, 0, 0, 0], { right: [0.86, 0, 0.1, 0], eyeWidth: 1.03, blush: 0.25, glint: 1.1, turn: 0.17, look: [0.3, 0.18], lift: [0.05, 0], halo: [0.05, 0.16, 1, 1.1] }),
  pondering: feeling([0.95, 0, 0.16, -0.03], { blush: 0.12, look: [0.42, 0.46], halo: [0, 0.08, 1, 0.9], hands: HANDS.chin }),
  doubtful: feeling([0.98, 0, 0.03, 0], { right: [0.95, 0, 0.36, 0.1], blush: 0.1, turn: -0.08, look: [-0.12, 0], halo: [-0.02, 0.18, 1, 0.9] }),
  sideways: feeling([0.85, 0, 0.4, 0], { eyeWidth: 1.05, blush: 0.1, look: [0.95, 0.02], turn: 0.02, halo: [-0.05, 0, 1, 0.85] }),
  unimpressed: feeling(REST, { sign: SIGN.flat, blush: 0.05, stretch: [0.02, -0.03], halo: [-0.12, 0, 1, 0.7] }),
  cheeky: feeling([0.95, 0, 0.27, -0.16], { lowerLid: 0.22, blush: 0.55, glint: 1.2, look: [0.4, 0.05], turn: -0.06, halo: [0.02, 0.22, 1, 1.1] }),
  brave: feeling([0.92, 0, 0.2, -0.24], { blush: 0.3, glint: 1.25, pitch: 0.04, stretch: [0.04, 0.02], halo: [0.06, 0, 1.05, 1.4], flare: 0.25 }),
  proud: feeling([0.1, 0.085, 0, 0], { blush: 0.5, pitch: 0.17, stretch: [0.05, 0.04], lift: [0, 0.04], halo: [0.1, 0, 1.08, 1.4], tint: 'honey', tintBy: 0.4, flare: 0.2 }),
  peaceful: feeling([0.1, -0.045, 0, 0], { eyeWidth: 1.05, blush: 0.3, pitch: 0.02, halo: [0, 0, 1.04, 1.1], tint: 'honey', tintBy: 0.35, move: MOVES.float }),
  shy: feeling([0.9, 0, 0.24, 0.1], { eyeWidth: 0.95, blush: 1, look: [-0.55, -0.62], turn: 0.08, stretch: [-0.03, -0.05], lift: [0, -0.03], halo: [-0.05, -0.1, 0.94, 1], tint: 'rose', tintBy: 0.5, hands: HANDS.peek }),
  worried: feeling([0.98, 0, 0.09, 0.3], { blush: 0.1, glint: 1.1, look: [0.15, 0.1], stretch: [-0.04, -0.02], halo: [-0.02, 0, 0.9, 0.8], tint: 'sky', tintBy: 0.45, move: MOVES.fidget }),
  sad: feeling([0.88, 0, 0.2, 0.36], { eyeWidth: 0.96, blush: 0.1, glint: 1.2, pitch: -0.13, look: [0, -0.25], stretch: [0.04, -0.06], lift: [0, -0.04], halo: [-0.16, 0.1, 0.95, 0.55], tint: 'sky', tintBy: 0.75 }),
  crying: feeling([0.95, 0, 0.14, 0.38], { blush: 0.45, glint: 1.3, tears: 1, pitch: -0.06, stretch: [0.03, -0.05], halo: [-0.18, -0.12, 0.95, 0.55], tint: 'sky', tintBy: 0.85, move: MOVES.sob }),
  dizzy: feeling(REST, { sign: SIGN.dizzy, blush: 0.2, halo: [0.02, 0, 1, 1], move: MOVES.wobble }),
} satisfies Record<string, Feeling>;

export type CompanionMood = keyof typeof COMPANION_FEELINGS;
export const COMPANION_MOODS = Object.keys(COMPANION_FEELINGS) as CompanionMood[];
