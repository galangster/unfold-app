/** Keeps the verses the reader chose in sight, above the tray that opens for them. */

export interface VerseSpan {
  verse: number;
  top: number;
  bottom: number;
}

export interface PageView {
  /** How far the page has gone up. */
  y: number;
  height: number;
  /** The room that the header takes above the words. */
  header: number;
}

/** A page sent to the top of a verse comes to rest on a whole pixel, so a little past it is still at it. */
const AT_REST = 1;

/** The chosen verses, in order, that begin on the screen. */
function inView(chosen: readonly VerseSpan[], { y, height, header }: PageView) {
  return chosen.filter(({ top }) => top > y - AT_REST && top + header < y + height);
}

/** The first chosen verse on the screen, and how far down it stands. */
export function firstInView(chosen: readonly VerseSpan[], page: PageView): { verse: number; stands: number } | null {
  const first = inView(chosen, page)[0];
  return first ? { verse: first.verse, stands: first.top - page.y } : null;
}

/** How far the page has to go up for the last chosen verse on the screen to be clear of what covers the foot. The first one stays on it. */
export function clearOfFoot(chosen: readonly VerseSpan[], page: PageView, covered: number): number {
  const shown = inView(chosen, page);
  if (shown.length === 0) return page.y;
  const hidden = shown[shown.length - 1].bottom + page.header - (page.y + page.height - covered);
  return Math.max(page.y, Math.min(page.y + hidden, shown[0].top));
}

/** The verse a hold reaches from: the far end of what was chosen already, or the verse itself. */
export function holdsFrom(chosen: ReadonlySet<number>, verse: number): number {
  if (chosen.size === 0) return verse;
  const first = Math.min(...chosen);
  return verse < first ? Math.max(...chosen) : first;
}

/** Every verse from one to the other, whichever comes first. */
export function versesBetween(from: number, to: number): ReadonlySet<number> {
  const first = Math.min(from, to);
  return new Set(Array.from({ length: Math.abs(to - from) + 1 }, (_, index) => first + index));
}

/** This close to the head or the foot of the screen, the page goes along with a held finger. */
const EDGE = 64;
/** The most it goes, in points a second. */
const EDGE_SPEED = 720;

/** How fast the page goes along with a finger at `y`, faster the nearer it is to the edge. */
export function edgeSpeed(y: number, top: number, bottom: number): number {
  'worklet';
  const under = (y - (bottom - EDGE)) / EDGE;
  if (under > 0) return EDGE_SPEED * Math.min(1, under) ** 1.5;
  const over = (top + EDGE - y) / EDGE;
  return over > 0 ? -EDGE_SPEED * Math.min(1, over) ** 1.5 : 0;
}
