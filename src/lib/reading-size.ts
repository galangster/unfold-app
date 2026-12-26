import { Platform } from 'react-native';
import { ADAPTIVE_REGULAR_MIN_WIDTH, onIPad } from './adaptive-layout';

export type FontSize = 'small' | 'medium' | 'large' | 'xlarge' | 'xxlarge';

/**
 * The devotional reader's text sizes in points, smallest first. `heading` names
 * a section (Reflection, Today) and stays larger than the text under it.
 */
export const FONT_SIZE_VALUES: Record<FontSize, { body: number; scripture: number; title: number; heading: number }> = {
  small: { body: 15, scripture: 19, title: 28, heading: 24 },
  medium: { body: 17, scripture: 21, title: 32, heading: 24 },
  large: { body: 20, scripture: 24, title: 36, heading: 24 },
  xlarge: { body: 23, scripture: 27, title: 38, heading: 28 },
  xxlarge: { body: 27, scripture: 31, title: 40, heading: 32 },
};

/** Body sizes for the text size control. */
export const READING_BODY_SIZES: readonly number[] = Object.values(FONT_SIZE_VALUES).map((size) => size.body);

export function fontSizeForBody(body: number): FontSize {
  const match = (Object.keys(FONT_SIZE_VALUES) as FontSize[]).find((size) => FONT_SIZE_VALUES[size].body === body);
  return match ?? 'medium';
}

/**
 * How much larger a teaching stands on a page as wide as an open iPhone Duo,
 * in points. The phone's web view used to enlarge it there by about this much
 * without being asked, and it is the size people have read it at. An iPad and
 * Android never did.
 */
const WIDE_PAGE_EXTRA = 4;

export function widePageExtra(pageWidth: number): number {
  return Platform.OS === 'ios' && !onIPad() && pageWidth >= ADAPTIVE_REGULAR_MIN_WIDTH ? WIDE_PAGE_EXTRA : 0;
}
