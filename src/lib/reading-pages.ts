import { resolveAdaptivePanes, type AdaptiveLayout, type AdaptivePanes } from './adaptive-layout';

/**
 * How a reading stands in a window with room for more than one page: alone, or
 * facing the reflection from the first side (left, or on top) or the second.
 */
export type ReadingPages = 'one' | 'reading-first' | 'reading-second';

/** How the window is held. A tablet or an open folding phone keeps a choice for each. */
export type WindowHold = 'upright' | 'sideways';

export type ReadingPagesChoice = Record<WindowHold, ReadingPages>;

/** Upright is one calm page. Sideways is an open book. */
export const DEFAULT_READING_PAGES: ReadingPagesChoice = { upright: 'one', sideways: 'reading-first' };

type PaneLayout = Parameters<typeof resolveAdaptivePanes>[0];

export function windowHold({ width, height }: Pick<AdaptiveLayout, 'width' | 'height'>): WindowHold {
  return height > width ? 'upright' : 'sideways';
}

/** The two pages this window has room for: one above the other upright, side by side sideways. */
function roomForTwo(layout: PaneLayout): AdaptivePanes | null {
  const panes = resolveAdaptivePanes(layout, { stacked: true });
  return panes?.axis === (windowHold(layout) === 'upright' ? 'column' : 'row') ? panes : null;
}

/** Whether there is anything to choose. A phone always shows one page. */
export function hasReadingPagesChoice(layout: PaneLayout): boolean {
  return roomForTwo(layout) !== null;
}

/**
 * The panes of a reading and what faces it, as the reader chose, or null for one page.
 * `first` is always the reading's, on whichever side it stands.
 */
export function resolveReadingPanes(
  layout: PaneLayout,
  choice: ReadingPagesChoice,
  { stacked = true }: { /** False when nothing is worth standing above or below the reading. */ stacked?: boolean } = {},
): AdaptivePanes | null {
  const hold = windowHold(layout);
  if (choice[hold] === 'one' || (hold === 'upright' && !stacked)) return null;
  const panes = roomForTwo(layout);
  if (!panes || choice[hold] === 'reading-first') return panes;
  return { ...panes, first: panes.second, second: panes.first, swapped: true };
}
