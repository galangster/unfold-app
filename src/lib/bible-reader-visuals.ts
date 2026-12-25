import type { ViewStyle } from 'react-native';
import type { StrokeFit } from '@/constants/bible-highlight-colors';
import { VERSE_SELECTION } from '@/constants/palettes';

export type BibleTextLine = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type BibleOverlayVariant = 'selectedDark' | 'selectedLight';

export const BIBLE_TEXT_OVERLAY_METRICS = {
  horizontalInset: 4,
  minHeight: 20,
  radius: 6,
  topInset: 2,
  bottomExtension: 1,
} as const;

export const BIBLE_SELECTED_OVERLAY_BG = VERSE_SELECTION;

const OVERLAY_BG_BY_VARIANT: Record<BibleOverlayVariant, string> = {
  selectedDark: BIBLE_SELECTED_OVERLAY_BG.dark,
  selectedLight: BIBLE_SELECTED_OVERLAY_BG.light,
};

/** Selection mark for one measured line of a verse. */
export function getBibleTextOverlayStyle(line: BibleTextLine, variant: BibleOverlayVariant): ViewStyle {
  const metrics = BIBLE_TEXT_OVERLAY_METRICS;
  return {
    position: 'absolute',
    left: line.x - metrics.horizontalInset,
    top: line.y + metrics.topInset,
    width: line.width + metrics.horizontalInset * 2,
    height: Math.max(metrics.minHeight, line.height - metrics.topInset + metrics.bottomExtension),
    borderRadius: metrics.radius,
    backgroundColor: OVERLAY_BG_BY_VARIANT[variant],
  };
}

/** How far the highlighter runs past the words. The slanted end needs more room than the start. */
const HIGHLIGHT_OVERHANG = { start: 5, snug: 2, end: 6 } as const;

/** Frame for one line of a saved highlight: the marker's stroke fitted to the
 *  letters, not to the line box. `fit` is in em of `fontSize`, from the middle
 *  of the measured line. `snug` keeps it off a verse number that stands right
 *  before the words. */
export function getBibleHighlightStrokeStyle(
  line: BibleTextLine,
  fontSize: number,
  fit: StrokeFit,
  snug = false,
): { left: number; top: number; width: number; height: number } {
  const start = snug ? HIGHLIGHT_OVERHANG.snug : HIGHLIGHT_OVERHANG.start;
  return {
    left: line.x - start,
    top: Math.round(line.y + line.height / 2 - fit.rise * fontSize),
    width: line.width + start + HIGHLIGHT_OVERHANG.end,
    height: Math.round(fit.height * fontSize),
  };
}

export type BibleTabBarTransition = {
  hidden: boolean;
  /** 'instant' takes the lamp away, 'slide' only sinks it. */
  mode: 'slide' | 'instant';
};

export function nextBibleTabBarStateAfterActions({
  showActions,
  wasScrollHiddenBeforeActions,
}: {
  showActions: boolean;
  wasScrollHiddenBeforeActions: boolean;
}): BibleTabBarTransition {
  if (showActions) return { hidden: true, mode: 'instant' };
  if (wasScrollHiddenBeforeActions) return { hidden: true, mode: 'slide' };

  return { hidden: false, mode: 'instant' };
}
