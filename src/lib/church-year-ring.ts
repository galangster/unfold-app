import { DAYS_IN_RING, slotOf, type YearRing } from './church-year';

/** The most days in one ring that carry a light. */
export const RING_LAMPS = 12;
/** How far to each side light gathers from, in days. */
const GATHERS = 7;

/** The great days as one list of a fixed length: a day and its height for each, and a height below 0 for none. */
export function ringLamps({ feasts }: YearRing): number[] {
  return Array.from({ length: RING_LAMPS }, (_, k) => (feasts[k] ? [feasts[k].at, feasts[k].height] : [0, -1])).flat();
}

/**
 * Two ways of keeping the year as one picture, a column for each day: the
 * heights of the first and the second, then the same with each day's light
 * shared among its neighbors. In grays, which every screen's colors leave alone.
 */
export function ringPixels(first: YearRing, second: YearRing): Uint8Array {
  const gathered = ({ heights }: YearRing) => heights.map((_, slot) => {
    let sum = 0;
    let weight = 0;
    for (let by = -GATHERS; by <= GATHERS; by += 1) {
      const share = GATHERS + 1 - Math.abs(by);
      sum += heights[slotOf(slot + by)] * share;
      weight += share;
    }
    return sum / weight;
  });
  const pixels = new Uint8Array(DAYS_IN_RING * 4 * 4);
  [first.heights, second.heights, gathered(first), gathered(second)].forEach((row, y) => {
    row.forEach((height, x) => {
      const at = (y * DAYS_IN_RING + x) * 4;
      pixels.fill(Math.round(height * 255), at, at + 3);
      pixels[at + 3] = 255;
    });
  });
  return pixels;
}

/** Where the ring stands: how far its line is from its middle, where its top is, and how tall a line of 1 is. */
export interface RingPlace { radius: number; top: number; length: number }
export interface YearLayout {
  whole: RingPlace;
  day: RingPlace;
  ask: RingPlace;
  /** Where the choices begin. */
  choices: number;
  /** How wide the page is against a phone, for what is seen from near. */
  wide: number;
  /** How far out the names stand from the ring. */
  names: number;
  /** How far the ring's middle is from the left, and from the sides of its page. */
  middle: number;
  half: number;
}

/**
 * What is over and under the ring (points), and the page it stands on: `left`
 * and `width`. On an open folding phone that is the first page, and the words
 * stand `beside` it on the second.
 */
export interface YearRoom { left: number; width: number; height: number; head: number; foot: number; verse: number; words: number; choices: number; beside: boolean }

const LONGEST = 42;
const SMALLEST = 58;
const LARGEST = 168;
const NAMES = 23;
const share = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** The ring takes what the words leave, on any window. */
export function yearLayout({ left, width, height, head, foot, verse, words, choices, beside }: YearRoom): YearLayout {
  const lineOf = (radius: number) => (radius / 112) * LONGEST;
  const ring = (room: number): RingPlace => {
    // The lines, the names past them and half a name's height, above and below.
    const radius = share(Math.min(width * 0.28, (room / 2 - NAMES - 12) / (1 + LONGEST / 112)), SMALLEST, LARGEST);
    return { radius, top: head + room / 2 - radius, length: lineOf(radius) };
  };
  const wide = share(width / 402, 0.8, 1.7);
  const fixed = { wide, names: NAMES, half: width / 2, middle: left + width / 2 };
  if (beside) {
    const whole = ring(height - head);
    const top = height * 0.66;
    return { ...fixed, whole, ask: whole, choices: head, day: { radius: 560 * wide, top, length: Math.min(232, top - head - 8) } };
  }
  const top = Math.max(head + 96, Math.min(height * 0.485, height - foot - words));
  // Where the choices need the whole page, on a small phone or with large text, the ring rises out of it.
  const room = height - head - choices;
  const least = 2 * (SMALLEST + lineOf(SMALLEST) + 6);
  const aside = room < least ? { radius: SMALLEST, top: -2 * (SMALLEST + lineOf(SMALLEST)), length: lineOf(SMALLEST) } : ring(room);
  return {
    ...fixed,
    whole: ring(height - head - foot - verse),
    ask: aside,
    choices: aside.top < 0 ? head : head + room,
    day: { radius: 560 * wide, top, length: Math.min(232, top - head - 8) },
  };
}
