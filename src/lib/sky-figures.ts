/**
 * The picture a series draws. Every finished day is one star, and the stars of
 * a series, joined up, are something from scripture. The reader is not told
 * what until the last day.
 */

import { Spacing } from '@/constants/spacing';
import { DRAWINGS, type Drawing } from './sky-drawings';

type Point = readonly [number, number];

export interface SkyFigure {
  key: string;
  /** Said once the picture is whole: "a lamp". */
  name: string;
  reference: string;
  /** In a box 100 wide and 70 high, each point joined to one before it. */
  points: readonly Point[];
  lines: readonly (readonly [number, number])[];
}

const along = (count: number): [number, number][] => Array.from({ length: count - 1 }, (_, i) => [i, i + 1]);
const around = (count: number): [number, number][] => [...along(count), [count - 1, 0]];

/** The ones there were at first. Every series begun before `GREW` draws one of these. */
const FIRST: readonly SkyFigure[] = [
  { key: 'lamp', name: 'a lamp', reference: 'Psalm 119:105', points: [[6, 12], [10, 28], [24, 44], [40, 56], [62, 56], [80, 46], [94, 30], [82, 20], [58, 26], [36, 28]], lines: [...along(10), [9, 1]] },
  { key: 'anchor', name: 'an anchor', reference: 'Hebrews 6:19', points: [[50, 4], [50, 20], [34, 20], [66, 20], [50, 44], [50, 66], [28, 58], [14, 40], [72, 58], [86, 40]], lines: [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5], [5, 6], [6, 7], [5, 8], [8, 9]] },
  { key: 'fish', name: 'a fish', reference: 'Matthew 4:19', points: [[4, 12], [16, 24], [30, 40], [48, 52], [70, 52], [88, 42], [97, 32], [86, 20], [68, 12], [48, 14], [30, 28], [16, 44], [4, 56]], lines: along(13) },
  { key: 'crown', name: 'a crown', reference: 'James 1:12', points: [[10, 60], [5, 18], [28, 38], [50, 6], [72, 38], [95, 18], [90, 60], [50, 65]], lines: around(8) },
  { key: 'olive-branch', name: 'an olive branch', reference: 'Genesis 8:11', points: [[6, 64], [28, 52], [20, 32], [48, 40], [66, 56], [42, 16], [70, 26], [92, 40], [62, 4], [94, 8]], lines: [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5], [3, 6], [6, 7], [6, 8], [6, 9]] },
  { key: 'dove', name: 'a dove', reference: 'Matthew 3:16', points: [[3, 30], [16, 21], [30, 27], [42, 10], [66, 2], [62, 28], [78, 37], [98, 30], [80, 51], [52, 58], [28, 48], [16, 35]], lines: around(12) },
  { key: 'ship', name: 'a ship', reference: 'Mark 4:39', points: [[5, 44], [22, 64], [76, 64], [95, 44], [50, 44], [50, 4], [84, 34]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 5], [5, 6], [6, 4]] },
  { key: 'key', name: 'a key', reference: 'Matthew 16:19', points: [[20, 12], [7, 23], [7, 41], [20, 52], [34, 42], [37, 32], [34, 22], [58, 32], [76, 32], [76, 48], [95, 32], [95, 48]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [5, 7], [7, 8], [8, 9], [8, 10], [10, 11]] },
  { key: 'staff', name: 'a shepherd’s staff', reference: 'Psalm 23:4', points: [[34, 68], [36, 52], [38, 36], [40, 20], [47, 8], [59, 2], [70, 8], [73, 19], [66, 28]], lines: along(9) },
  { key: 'jar', name: 'a jar of clay', reference: '2 Corinthians 4:7', points: [[36, 5], [64, 5], [59, 17], [77, 33], [73, 54], [58, 66], [42, 66], [27, 54], [23, 33], [41, 17]], lines: around(10) },
  { key: 'tent', name: 'a tent', reference: 'Exodus 33:7', points: [[50, 5], [30, 34], [10, 62], [40, 62], [50, 36], [60, 62], [90, 62], [70, 34]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]] },
  { key: 'mountain', name: 'a mountain', reference: 'Psalm 121:1', points: [[3, 62], [24, 32], [35, 43], [57, 6], [73, 34], [81, 25], [97, 62]], lines: along(7) },
  { key: 'morning-star', name: 'the morning star', reference: 'Revelation 22:16', points: [[50, 1], [58, 26], [93, 35], [58, 44], [50, 69], [42, 44], [7, 35], [42, 26]], lines: around(8) },
  { key: 'cup', name: 'a cup', reference: 'Psalm 23:5', points: [[18, 5], [50, 9], [82, 5], [74, 29], [54, 42], [54, 58], [70, 66], [30, 66], [46, 58], [46, 42], [26, 29]], lines: around(11) },
  { key: 'door', name: 'an open door', reference: 'Revelation 3:8', points: [[28, 67], [28, 44], [28, 22], [38, 7], [50, 2], [62, 7], [72, 22], [72, 44], [72, 67]], lines: along(9) },
];

/** Reads the strokes of a picture. The same point twice is one star. */
export function readStrokes(strokes: string, both = false): Pick<SkyFigure, 'points' | 'lines'> {
  const half = strokes.split('/').map((stroke) => stroke.trim().split(' ').map((point) => point.split(',').map(Number) as [number, number]));
  const all = both ? [...half, ...half.map((stroke) => stroke.map(([x, y]): [number, number] => [100 - x, y]))] : half;
  const points: Point[] = [];
  const lines: [number, number][] = [];
  const star = ([x, y]: Point) => {
    const known = points.findIndex((point) => point[0] === x && point[1] === y);
    return known >= 0 ? known : points.push([x, y]) - 1;
  };
  for (const stroke of all) {
    const stars = stroke.map(star);
    for (let i = 1; i < stars.length; i += 1) {
      const [a, b] = [stars[i - 1], stars[i]];
      if (!lines.some(([c, d]) => (c === a && d === b) || (c === b && d === a))) lines.push([a, b]);
    }
  }
  return { points, lines };
}

/** Hundreds of pictures cost nothing at launch: each is read the first time it is asked for. */
function drawn([key, name, reference, strokes, both]: Drawing): SkyFigure {
  let read: ReturnType<typeof readStrokes> | undefined;
  const figure = () => (read ??= readStrokes(strokes, both === 'both'));
  return { key, name, reference, get points() { return figure().points; }, get lines() { return figure().lines; } };
}

export const SKY_FIGURES: readonly SkyFigure[] = [...FIRST, ...DRAWINGS.map(drawn)];

/** For the first run, which says that the days draw a picture. No series draws this one, so it gives nothing away. */
export const TOUR_FIGURE: SkyFigure = {
  key: 'harp', name: 'a harp', reference: 'Psalm 33:2',
  points: [[28, 66], [24, 36], [28, 6], [44, 14], [60, 8], [76, 16], [62, 34], [44, 53]],
  lines: [...around(8), [3, 7], [4, 6]],
};

/** Every line of a figure as one path, in the figure's own box. */
export function figureOutline({ points, lines }: SkyFigure): string {
  return lines.map(([a, b]) => `M${points[a].join(' ')} L${points[b].join(' ')}`).join(' ');
}

/** When there came to be more pictures than the first ones. A series begun before this keeps the picture it is drawing. */
export const GREW = Date.parse('2026-12-26T00:00:00Z');

/** The same series always draws the same picture. `begun` is when it was made. */
export function skyFigureFor(seriesId: string, begun?: string): SkyFigure {
  let hash = 7;
  for (let i = 0; i < seriesId.length; i += 1) hash = (hash * 31 + seriesId.charCodeAt(i)) >>> 0;
  const figures = begun && Date.parse(begun) < GREW ? FIRST : SKY_FIGURES;
  return figures[hash % figures.length];
}

/** A finished series draws its picture only when every one of its days was read. */
export function isPictureWhole(totalDays: number, readDays: readonly number[] = []): boolean {
  return totalDays > 0 && Array.from({ length: totalDays }, (_, i) => i + 1).every((day) => readDays.includes(day));
}

export interface SkyPlan {
  /** One star a day, in the same box as the figure. */
  stars: { x: number; y: number }[];
  /** Each line joins two days, the earlier one first. */
  lines: { from: number; to: number }[];
}

const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Finds a place in the figure for every day of the series, however many there are. */
export function planSky(figure: SkyFigure, days: number): SkyPlan {
  if (days <= 0) return { stars: [], lines: [] };
  const points: Point[] = [...figure.points];
  let lines = figure.lines.map(([a, b]) => [a, b] as [number, number]);

  // More days than corners: the longest line gets a star in its middle.
  while (points.length < days) {
    let longest = 0;
    lines.forEach((line, i) => {
      if (length(points[line[0]], points[line[1]]) > length(points[lines[longest][0]], points[lines[longest][1]])) longest = i;
    });
    const [a, b] = lines[longest];
    const middle = points.push([(points[a][0] + points[b][0]) / 2, (points[a][1] + points[b][1]) / 2]) - 1;
    lines.splice(longest, 1, [a, middle], [middle, b]);
  }

  // Fewer: the corner that says least goes, and its neighbors are joined.
  const gone = new Set<number>();
  while (points.length - gone.size > days) {
    let least = -1;
    let cost = Infinity;
    points.forEach((point, i) => {
      if (gone.has(i)) return;
      const near = lines.filter(([a, b]) => a === i || b === i).map(([a, b]) => (a === i ? b : a));
      if (near.length > 2) return;
      const bend = near.length < 2 ? length(point, points[near[0] ?? i])
        : length(point, points[near[0]]) + length(point, points[near[1]]) - length(points[near[0]], points[near[1]]);
      if (bend < cost) { cost = bend; least = i; }
    });
    if (least < 0) break;
    const near = lines.filter(([a, b]) => a === least || b === least).map(([a, b]) => (a === least ? b : a));
    lines = lines.filter(([a, b]) => a !== least && b !== least);
    const [a, b] = near;
    if (near.length === 2 && a !== b && !lines.some(([c, d]) => (c === a && d === b) || (c === b && d === a))) lines.push([a, b]);
    gone.add(least);
  }

  // Each new star joins one that is already lit.
  const order: number[] = [];
  const visit = (at: number) => {
    order.push(at);
    lines.forEach(([a, b]) => {
      const next = a === at ? b : b === at ? a : -1;
      if (next >= 0 && !order.includes(next)) visit(next);
    });
  };
  points.forEach((_, i) => { if (!gone.has(i) && !order.includes(i)) visit(i); });
  const place = new Map(order.map((point, i) => [point, i]));
  return {
    stars: order.slice(0, days).map((i) => ({ x: points[i][0], y: points[i][1] })),
    lines: lines
      .map(([a, b]) => [place.get(a)!, place.get(b)!])
      .filter(([a, b]) => a < days && b < days)
      .map(([a, b]) => ({ from: Math.min(a, b), to: Math.max(a, b) })),
  };
}

/** How far the ends of the horizon fall below its middle, as a share of the width. */
const CURVE = 0.13;
/** Ground kept under the horizon, before the words. */
const GROUND = Spacing['5'];
/** The figure's box is 100 by 70. */
export const FIGURE = { width: 100, height: 70 };
const FIGURE_WIDTH = 0.6;
const WIDEST_FIGURE = 320;
/** How far the horizon falls from its middle to the edge of the page. */
export const horizonDrop = (width: number) => (width * CURVE) / 2;

export interface SkyPlace { x: number; y: number }

/** Room around the figure for the light of its outer stars, in its own units. */
const EDGE = 12;
const ACROSS = FIGURE.width + EDGE * 2;
const DOWN = FIGURE.height + EDGE * 2;

/** A finished picture as `SkyPicture` draws it. */
export const PICTURE_BOX = `${-EDGE} ${-EDGE} ${ACROSS} ${DOWN}`;

/** How tall a picture this wide is, and where a place in the figure's box falls on it. */
export function pictureGeometry(width: number) {
  const scale = width / ACROSS;
  return { height: DOWN * scale, place: ({ x, y }: SkyPlace): SkyPlace => ({ x: (x + EDGE) * scale, y: (y + EDGE) * scale }) };
}

/** The stars of a sky as a finger finds them. */
export interface TouchSky {
  /** Where each day's star is, the first day first. */
  stars: SkyPlace[];
  /** The stars that are out. One that is not would give the picture away. */
  shown: boolean[];
  /** For each star, where the lines that hold it end. */
  threads: SkyPlace[][];
}

/** Until the picture is whole its lines run from star to star; then they are the figure's own. */
export function touchSky(figure: SkyFigure, shown: boolean[], whole: boolean, place: (at: SkyPlace) => SkyPlace): TouchSky {
  const { stars, lines } = planSky(figure, shown.length);
  const threads = stars.map((star, day) => {
    if (!whole) return lines.flatMap(({ from, to }) => (from === day && shown[to] ? [stars[to]] : to === day && shown[from] ? [stars[from]] : []));
    return figure.lines.flatMap(([a, b]) => {
      const ends = [figure.points[a], figure.points[b]];
      const [one, other] = ends.map((end) => Math.hypot(end[0] - star.x, end[1] - star.y));
      if (one + other > length(ends[0], ends[1]) + 0.01) return [];
      return ends.filter((_, i) => (i ? other : one) > 0.01).map(([x, y]) => ({ x, y }));
    });
  });
  return { stars: stars.map(place), shown, threads: threads.map((ends) => ends.map(place)) };
}

/** The sky of a phone's page, and the tallest one on a page with more room. */
export const SKY_HEIGHT = 280;
const SKY_TALLEST = 440;
/** The width where a sky of `SKY_HEIGHT` still shows its figure at full size. */
const SKY_LEVEL_WIDTH = 600;

/** How tall a sky wider than a phone's is: two fifths of the window, and always tall enough that its longer horizon never shrinks the figure. */
export function wideSkyHeight(width: number, windowHeight: number): number {
  const least = SKY_HEIGHT + horizonDrop(width) - horizonDrop(SKY_LEVEL_WIDTH);
  return Math.round(Math.max(least, Math.min(SKY_TALLEST, windowHeight * 0.4)));
}

/** Where everything stands in a sky of this size. Today and the finish share it, so the sun lands where Today keeps its star. */
export function skyGeometry(width: number, height: number, above = 0) {
  const horizon = above + height - GROUND - horizonDrop(width);
  const room = horizon - above;
  const figureWidth = Math.min(width * FIGURE_WIDTH, WIDEST_FIGURE, (room * 0.62 * FIGURE.width) / FIGURE.height);
  const scale = figureWidth / FIGURE.width;
  const left = (width - figureWidth) / 2;
  const top = above + (room - FIGURE.height * scale) * 0.4;
  /** How far above the horizon the lowest star can stand. */
  const clear = horizon - top - FIGURE.height * scale;
  return { horizon, scale, clear, place: ({ x, y }: SkyPlace): SkyPlace => ({ x: left + x * scale, y: top + y * scale }) };
}
