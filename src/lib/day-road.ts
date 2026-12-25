import { Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';

/**
 * The road through a series: day 1 at the foot, the sun over the last day.
 * The shader and the words beside it both read their places from here, so a
 * title always stands next to its own light. Lengths are in points.
 */

/** How the road winds: two waves, and how far it runs from the left edge. */
export const ROAD_WAY = {
  from: 66,
  wide: { by: 26, turns: 0.0125, start: 0.7 },
  fine: { by: 7, turns: 0.027, start: 2 },
} as const;

/** The light around the day being read has faded out this far from the road. */
const GLOW = 110;
/** From the left edge to the end of that light, where the road comes furthest right. */
export const ROAD_BREADTH = ROAD_WAY.from + ROAD_WAY.wide.by + ROAD_WAY.fine.by + GLOW;
/** From the middle of the road to the words beside it. */
const WORDS = 38;

/** How tall the sheet with the road stands, as a share of the screen. There is one height, so a finger scrolls the road and not the sheet. */
export const ROAD_SHEET = 0.92;

/** Lights of one piece: more than ever fit, so its shader can count to a fixed number. */
export const PIECE_DAYS = 8;
/** One drawn piece of the road. The road is cut up so each piece scrolls with the page itself, and only the ones near the screen are drawn. */
export const PIECE = 480;

/** Two lines of the largest title, the line under it, and air. */
const ROW = 2 * Type.block.title['2xl'].lineHeight + Type.block.text.footnote.lineHeight + Spacing['2.5'];
/** Past this text size a line under a title can take three. */
const LARGE = 1.3;
const ROW_LARGE = Type.block.title.xl.lineHeight + 4 * Type.block.text.footnote.lineHeight + Spacing['2.5'];
/** Over the sun. */
const SKY = 88;
/** From the sun to the last day. */
const CLIMB = 136;
/** Under day 1, where the lines of the road spread and end. */
const FOOT = 112;
/** The sun lights the page this far down, so pieces above that line are as wide as the page. */
const SUNLIT = 420;
/** The lights of unwritten days stand this far apart, and closer when there are many, down to the least. */
const SEED_GAP = { usual: 9, least: 7 };

/** Where the middle of the road is, this far above day 1. */
export function roadX(up: number): number {
  const { from, wide, fine } = ROAD_WAY;
  return from + wide.by * Math.sin(up * wide.turns + wide.start) + fine.by * Math.sin(up * fine.turns + fine.start);
}

export interface DayRoadPlan {
  /** All of it, from the sky over the sun to under day 1. */
  height: number;
  sun: number;
  /** Where the days end and the road goes on into the sun. */
  end: number;
  /** The stretch for days that are not written yet, and how many lights it shows. */
  rest: number;
  seeds: number;
  row: number;
  days: number;
  first: number;
}

/**
 * Lays out `days` rows and one stretch for the `unwritten` ones after them.
 * A short series is held to the foot of the `room` it has. `scale` is the
 * reader's text size.
 */
export function planDayRoad({ days, unwritten, room, scale }: { days: number; unwritten: number; room: number; scale: number }): DayRoadPlan {
  const row = Math.round(Math.max(1, scale) * (scale > LARGE ? ROW_LARGE : ROW));
  const rest = unwritten > 0 ? Math.min(Math.max(unwritten * SEED_GAP.usual, row), row * 2) : 0;
  const least = SKY + CLIMB + rest + days * row + FOOT;
  const height = Math.max(least, Math.floor(room));
  const sun = SKY + height - least;
  const end = sun + CLIMB;
  return {
    height,
    sun,
    end,
    rest,
    seeds: Math.min(unwritten, Math.floor(rest / SEED_GAP.least)),
    row,
    days,
    first: end + rest + (days - 0.5) * row,
  };
}

/** The middle of a day's light, from the top of the road. */
export function dayY(plan: DayRoadPlan, day: number): number {
  'worklet';
  return plan.first - (day - 1) * plan.row;
}

/** Where words start at this height, so they follow the road. */
export const wordsX = (plan: DayRoadPlan, y: number) => roadX(plan.first - y) + WORDS;

/** How far to scroll so a day stands a little under the middle of the page. */
export function scrollToDay(plan: DayRoadPlan, day: number, room: number): number {
  return Math.max(0, Math.min(plan.height - room, dayY(plan, day) - room * 0.56));
}

export interface RoadPiece {
  top: number;
  height: number;
  /** As wide as the page, where the sun reaches. */
  whole: boolean;
  /** The lowest day whose light can touch this piece. */
  from: number;
}

export function roadPieces(plan: DayRoadPlan): RoadPiece[] {
  return Array.from({ length: Math.ceil(plan.height / PIECE) }, (_, index) => {
    const top = index * PIECE;
    const height = Math.min(PIECE, plan.height - top);
    return {
      top,
      height,
      whole: top < plan.sun + SUNLIT,
      from: Math.max(1, Math.floor((plan.first - top - height) / plan.row) + 1),
    };
  });
}

/** The pieces on the page and up to half a piece past it each way, as `[first, last]`. */
export function piecesNear(scroll: number, room: number, count: number): [number, number] {
  const last = count - 1;
  const at = (y: number) => Math.max(0, Math.min(last, Math.floor(y / PIECE)));
  return [at(scroll - PIECE / 2), at(scroll + room + PIECE / 2)];
}
