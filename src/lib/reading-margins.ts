import { Spacing } from '@/constants/spacing';
import { ADAPTIVE_READABLE_MEASURE } from './adaptive-layout';

export type ReadingMargin = 'narrow' | 'medium' | 'wide';

type MarginWidth = {
  /** Space on each side of the words. */
  side: number;
  /** The widest the page gets, sides included, so the choice also shows on an iPad. */
  measure: number;
};

/** The space beside the words of a reading. Medium is the page as it was before readers could choose. */
export const READING_MARGINS: Record<ReadingMargin, MarginWidth> = {
  narrow: { side: Spacing['5'], measure: 760 },
  medium: { side: Spacing['8'], measure: ADAPTIVE_READABLE_MEASURE },
  wide: { side: Spacing['12'], measure: 560 },
};

export const DEFAULT_READING_MARGIN: ReadingMargin = 'medium';
