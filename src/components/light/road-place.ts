import { Spacing } from '@/constants/spacing';

/** Where a road stands on the page, in points. */
export type RoadPlace = {
  /** The middle of day one, from the top of the page. The later days lie above it. */
  zero: number;
  /** From one day up to the next. */
  row: number;
  /** From the last day up to the sun. */
  rise: number;
  /** What the road winds around, from the left edge, and how far it swings. */
  mid: number;
  bend: number;
};

/** From the last day up to the sun, and how far the road swings, where there is room. */
export const ROAD_RISE = Spacing['24'] + Spacing['4'];
export const ROAD_BEND = 26;
/** Its marks are 40 points across at most. */
const ROAD_ROW_MIN = Spacing['10'];

/** The road over words in the middle of a page: day one just above them, the sun near the top. */
export function overWords(wordsTop: number | null, safeTop: number, width: number): RoadPlace | null {
  if (wordsTop === null) return null;
  const zero = wordsTop - Spacing['16'];
  const room = Math.max(0, zero - safeTop - Spacing['16']);
  const row = Math.min(92, room / 3.2);
  // Too little room for the days to stand apart: the words go without a road.
  if (row < ROAD_ROW_MIN) return null;
  return { zero, row, rise: Math.min(ROAD_RISE, room - row * 2), mid: width / 2, bend: ROAD_BEND };
}
