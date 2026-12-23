export type FontSize = 'small' | 'medium' | 'large' | 'xlarge' | 'xxlarge';

/** The devotional reader's text sizes in points, smallest first. */
export const FONT_SIZE_VALUES: Record<FontSize, { body: number; scripture: number; title: number }> = {
  small: { body: 15, scripture: 19, title: 28 },
  medium: { body: 17, scripture: 21, title: 32 },
  large: { body: 20, scripture: 24, title: 36 },
  xlarge: { body: 23, scripture: 27, title: 38 },
  xxlarge: { body: 27, scripture: 31, title: 40 },
};

/** Body sizes for the text size control. */
export const READING_BODY_SIZES: readonly number[] = Object.values(FONT_SIZE_VALUES).map((size) => size.body);

export function fontSizeForBody(body: number): FontSize {
  const match = (Object.keys(FONT_SIZE_VALUES) as FontSize[]).find((size) => FONT_SIZE_VALUES[size].body === body);
  return match ?? 'medium';
}
