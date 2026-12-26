import { FontSize } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';

/** The most of the page's margin that a psalm's verse numbers take. */
const NUMBER_MARGIN = Spacing['7'];
export const numberRoom = (side: number) => Math.min(NUMBER_MARGIN, side);
/** Between a psalm's verse number in the margin and its words. */
export const NUMBER_GAP = Spacing['1.5'];

export const numberSize = (fontSize: number) => Math.max(FontSize.micro, Math.round(fontSize * 0.55));

/** The room a verse number takes. */
export const numberWidth = (verse: number, fontSize: number, fontScale: number) =>
  `${verse}`.length * numberSize(fontSize) * fontScale * 0.64;

/** Larger text sizes leave a number no room in the margin, and it stands in its line instead. */
export const fitsMargin = ({ side, verse, fontSize, fontScale }: { side: number; verse: number; fontSize: number; fontScale: number }) =>
  numberWidth(verse, fontSize, fontScale) < numberRoom(side) - Spacing['1'];

/** Where a thread of light stands in the margin: in the middle, or as far out as the numbers beside it ask for. */
export function threadPlace({ side, verse, fontSize, fontScale }: { side: number; verse: number; fontSize: number; fontScale: number }): number {
  const clear = side - NUMBER_GAP - numberWidth(verse, fontSize, fontScale) - Spacing['1'];
  // In the narrowest margin a number leaves no room outside it, only between it and the words.
  return clear >= Spacing['0.5'] ? Math.min(side / 2, clear) : side - NUMBER_GAP / 2;
}
