import { Page, Spacing } from '@/constants/spacing';
import { ADAPTIVE_READABLE_MEASURE, type AdaptiveLayout, type AdaptivePanes } from './adaptive-layout';

export type ReadingMargin = 'narrow' | 'medium' | 'wide';

type MarginWidth = {
  /** Space on each side of the words. */
  side: number;
  /** The widest the page gets, sides included, so the choice also shows on an iPad. */
  measure: number;
};

/** The space beside the words of the Bible. Medium is the page as it was before readers could choose. */
export const READING_MARGINS: Record<ReadingMargin, MarginWidth> = {
  narrow: { side: Spacing['5'], measure: 760 },
  medium: { side: Spacing['8'], measure: ADAPTIVE_READABLE_MEASURE },
  wide: { side: Spacing['12'], measure: 560 },
};

/** The same for a devotional, whose page has always stood closer to the edge. */
export const DEVOTIONAL_MARGINS: Record<ReadingMargin, MarginWidth> = {
  narrow: { side: Spacing['3'], measure: 760 },
  medium: { side: Page.gutter, measure: ADAPTIVE_READABLE_MEASURE + Page.gutter * 2 },
  wide: { side: Spacing['12'], measure: 560 },
};

export const DEFAULT_READING_MARGIN: ReadingMargin = 'medium';

/** The width a devotional has: the window, or its own of two pages side by side. */
export function readingPaneWidth(layout: Pick<AdaptiveLayout, 'availableWidth'>, panes: AdaptivePanes | null): number {
  return panes?.axis === 'row' ? panes.first : layout.availableWidth;
}

/** The widest a line of a devotional gets, without the space beside it. */
export function readingMeasure(layout: Pick<AdaptiveLayout, 'availableWidth'>, panes: AdaptivePanes | null, margin: ReadingMargin): number {
  const { side, measure } = DEVOTIONAL_MARGINS[margin];
  return Math.max(0, Math.min(readingPaneWidth(layout, panes), measure) - side * 2);
}
