import { Spacing } from '@/constants/spacing';

/**
 * When a settings row's label and its control share a line, and when the
 * control drops under the label. This reserves room instead of measuring text,
 * so a label is never squeezed until it breaks a word.
 *
 * - The longest label is "Text size", 9 characters at 15pt. Average glyph 0.52.
 * - The widest control is three 44pt buttons with 8pt gaps. It doesn't grow
 *   with text size, except for the number between the text size buttons.
 */
const ROW_PADDING = Spacing['4'] * 2;
const ICON_AND_GAP = 36 + Spacing['3.5'];
const LABEL_FONT_SIZE = 15;
const LONGEST_LABEL_CHARS = 9;
const AVG_GLYPH_FACTOR = 0.52;
const ROW_GAP = Spacing['3'];
const CONTROL_WIDTH = 44 * 3 + Spacing['2'] * 2;

/** True when the control goes under the label. `cardWidth` is the measured settings card. */
export function shouldStackSettingsPreferenceRow(cardWidth: number, fontScale: number): boolean {
  if (!Number.isFinite(cardWidth) || cardWidth <= 0 || !Number.isFinite(fontScale) || fontScale <= 0) {
    return true;
  }
  const label = Math.ceil(LABEL_FONT_SIZE * fontScale * AVG_GLYPH_FACTOR * LONGEST_LABEL_CHARS);
  return cardWidth - ROW_PADDING < ICON_AND_GAP + label + ROW_GAP + CONTROL_WIDTH;
}
