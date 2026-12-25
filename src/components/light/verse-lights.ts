/** The verses of the Berean Standard Bible, which is the text the app shows. */
export const VERSE_COUNT = 31_086;
/** The golden angle, as a part of a full turn. */
const GOLDEN_TURN = (Math.sqrt(5) - 1) / 2;
/** How far away the eye is, in points, as in the shader. */
const DEEP = 620;

/** How the field is being looked at. The same numbers go to the shader. */
export interface VerseView {
  /** Points between lights. */
  spacing: number;
  tilt: number;
  turn: number;
  /** Where its middle stands on the page. */
  x: number;
  y: number;
  /** The place of the field that stands there. */
  overX: number;
  overY: number;
  /** How far the lights have come out, 0 to 1. The field is wound up until then. */
  out?: number;
}

/** Where verse `n` stands in the field, before anyone looks at it. */
export function verseSeat(n: number): { x: number; y: number } {
  'worklet';
  const angle = ((n * GOLDEN_TURN) % 1) * Math.PI * 2;
  const out = Math.sqrt(n);
  return { x: out * Math.cos(angle), y: out * Math.sin(angle) };
}

/** How far the field is still wound up at this distance from its heart, as in the shader. */
function wound(r: number, out: number): number {
  'worklet';
  return (1 - out) ** 2 * 1.9 * Math.log(1 + r * 0.09);
}

/** Where verse `n` is on the page. */
export function versePlace(n: number, view: VerseView): { x: number; y: number } {
  'worklet';
  const seat = verseSeat(n);
  const turn = view.turn + wound(Math.sqrt(n), view.out ?? 1);
  const ca = Math.cos(turn);
  const sa = Math.sin(turn);
  const x = (seat.x * ca - seat.y * sa - view.overX) * view.spacing;
  const y = (seat.x * sa + seat.y * ca - view.overY) * view.spacing;
  const near = DEEP / (DEEP - y * Math.sin(view.tilt));
  return { x: view.x + x * near, y: view.y + y * Math.cos(view.tilt) * near };
}

/** The verse of `among` closest to a finger, or null when none is within `reach` points. */
export function verseUnder(x: number, y: number, view: VerseView, among: readonly number[], reach: number): number | null {
  let found: number | null = null;
  let least = reach * reach;
  for (const n of among) {
    if (n < 0 || n >= VERSE_COUNT) continue;
    const at = versePlace(n, view);
    const away = (at.x - x) ** 2 + (at.y - y) ** 2;
    if (away < least) { least = away; found = n; }
  }
  return found;
}

/** The turn nearest to `turn` that puts these verses around the middle of the page, with none of them far out at its side. */
export function turnAround(verses: readonly number[], turn: number): number {
  const seats = verses.map(verseSeat);
  let best = turn;
  let least = Infinity;
  for (let step = -12; step <= 12; step += 1) {
    const at = turn + step * 0.1;
    const across = seats.map(({ x, y }) => x * Math.cos(at) - y * Math.sin(at));
    const cost = Math.max(...across) - Math.min(...across) + 2 * Math.abs(Math.max(...across) + Math.min(...across)) + Math.abs(step) * 0.5;
    if (cost < least) { least = cost; best = at; }
  }
  return best;
}
