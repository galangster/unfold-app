/**
 * The outline of one pull of a highlighter pen: it lands, runs a little uneven,
 * and lifts. The same seed always gives the same stroke, so a highlight looks
 * the same each time its page opens.
 */

/** The tip is cut at a slant, so both ends of a stroke lean. Sideways lean for each point of height. */
export const MARKER_LEAN = 0.165;
/** Room around the band for its uneven edge, in points. */
export const MARKER_ROOM = 4;
/** A new wave in the edge about this often, in points. */
const WAVE = 90;

export type MarkerStroke = {
  /** The stroke itself. */
  outline: string;
  /** Where the ink gathered along the foot of the stroke, and a thinner streak above. */
  streaks: { path: string; width: number; strength: number }[];
};

type Point = [x: number, y: number];

function chance(seed: number): () => number {
  let state = Math.imul(seed + 1, 0x9e3779b1) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A smooth line through the points after the first. */
function through(points: Point[]): string {
  let path = '';
  for (let index = 1; index < points.length; index += 1) {
    const last = points[index - 1];
    const next = points[index];
    const middle = (last[0] + next[0]) / 2;
    path += `C${at([middle, last[1]])} ${at([middle, next[1]])} ${at(next)}`;
  }
  return path;
}

/** One stroke in a box of `width` by `height`, with `MARKER_ROOM` left free on every side. */
export function markerStroke({ width, height, seed }: { width: number; height: number; seed: number }): MarkerStroke {
  const next = chance(seed);
  const left = MARKER_ROOM;
  const right = Math.max(left + 1, width - MARKER_ROOM);
  const top = MARKER_ROOM;
  const foot = Math.max(top + 1, height - MARKER_ROOM);
  const long = right - left;
  const tall = foot - top;
  const lean = Math.min(tall * MARKER_LEAN, long / 3);
  const round = Math.min(2.4, tall / 6, long / 6);
  const waves = Math.max(2, Math.round(long / WAVE));
  const uneven = () => (next() - 0.5) * tall * 0.07;
  // The hand climbs or drops a little on its way.
  const climb = (next() - 0.5) * Math.min(3, long * 0.012);
  const edge = (y: number, from: number, to: number): Point[] => Array.from({ length: waves + 1 }, (_, index) => {
    const share = index / waves;
    return [from + (to - from) * share, y + climb * (share - 0.5) + uneven()];
  });

  const upper = edge(top, left + lean, right);
  const lower = edge(foot, left, right - lean).reverse();
  const [topLeft, topRight] = [upper[0], upper[waves]];
  const [footRight, footLeft] = [lower[0], lower[waves]];
  const start: Point = [topLeft[0] + round, topLeft[1]];
  const turn: Point = [footRight[0] - round, footRight[1]];
  const outline = [
    `M${at(start)}`,
    through([start, ...upper.slice(1, -1), [topRight[0] - round, topRight[1]]]),
    `Q${at(topRight)} ${at([topRight[0] - round * MARKER_LEAN, topRight[1] + round])}`,
    `L${at([footRight[0] + round * MARKER_LEAN, footRight[1] - round])}`,
    `Q${at(footRight)} ${at(turn)}`,
    through([turn, ...lower.slice(1, -1), [footLeft[0] + round, footLeft[1]]]),
    `Q${at(footLeft)} ${at([footLeft[0] + round * MARKER_LEAN, footLeft[1] - round])}`,
    `L${at([topLeft[0] - round * MARKER_LEAN, topLeft[1] + round])}`,
    `Q${at(topLeft)} ${at(start)}Z`,
  ].join('');

  // The streaks stop short of the slanted ends, so they never leave the outline.
  const streak = (share: number, thick: number, strength: number) => {
    const y = top + tall * share;
    const from = left + lean + 1;
    const to = Math.max(from, right - lean - 1);
    return { path: `M${at([from, y - climb * 0.4])}L${at([to, y + climb * 0.4])}`, width: tall * thick, strength };
  };
  return { outline, streaks: [streak(0.84, 0.17, 0.24), streak(0.25, 0.06, 0.18)] };
}
