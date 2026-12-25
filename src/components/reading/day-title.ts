import type { TextStyle } from 'react-native';
import { FontFamily, Tracking } from '@/constants/fonts';
import { FONT_SIZE_VALUES, type FontSize } from '@/lib/reading-size';

/** How the title of a day is set, in the reader and wherever it waits to become the reader's. */
export const dayTitleStyle = (fontSize: FontSize): TextStyle => ({
  fontFamily: FontFamily.display,
  fontSize: FONT_SIZE_VALUES[fontSize].title,
  lineHeight: FONT_SIZE_VALUES[fontSize].title * 1.2,
  letterSpacing: Tracking.snug,
});
