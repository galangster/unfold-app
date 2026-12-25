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
