import { Platform } from 'react-native';
import { Spacing, Page, Size } from '@/constants/spacing';

/**
 * Window-driven layout measures. Thresholds are available-width and
 * font-scale gates, not device names. Callers must pass live
 * useWindowDimensions values so resize and orientation stay current.
 */

export const ADAPTIVE_REGULAR_MIN_WIDTH = 600;
export const ADAPTIVE_WIDE_MIN_WIDTH = 840;
export const ADAPTIVE_SINGLE_COLUMN_FONT_SCALE = 1.6;
/** Internal reading-column cap. Not an Apple-prescribed width. */
export const ADAPTIVE_READABLE_MEASURE = 672;
/** Horizontal padding of a reader page: the reading column and the pages that face it. */
export const READER_PAGE_PADDING = Page.gutter;
export const PRIMARY_SAFE_AREA_EDGES = ['top', 'left', 'right'] as const;
export const ADAPTIVE_CLUSTER_MEASURE = 720;
export const ADAPTIVE_SPLIT_MEASURE = 980;
/** Two pages grow with a large iPad up to here, so they never look lost in the window. */
export const ADAPTIVE_SPLIT_MAX = 1200;
const ADAPTIVE_SPLIT_SHARE = 0.86;
/** An open folding phone is narrower than this. In a wider window nothing bends, so a control may stand on the midline. */
const FOLD_MAX_WIDTH = 1000;
export const ADAPTIVE_SHEET_MEASURE = 520;
export const COMPANION_REACH_MAX = 320;
export const ADAPTIVE_COLUMN_GAP = Spacing['4'];
/**
 * A window wider than it is tall pairs its content from this available
 * width, so an open folding display or a landscape iPad reads as two pages.
 */
export const ADAPTIVE_PAIRED_MIN_WIDTH = 760;
/** Smallest pane, measured along the pairing axis. */
export const ADAPTIVE_PANE_MIN = 320;
/**
 * Space between paired panes, centered on the window midline. A folding
 * display bends along that line, so nothing sits in it. Provisional until a
 * native reserved-region inset reaches JavaScript.
 */
export const ADAPTIVE_FOLD_GUTTER = Spacing['10'];
/**
 * A taller-than-wide regular window can stack two panes from this height: two
 * minimum panes and the fold gutter. The pane-size guard in
 * resolveAdaptivePanes decides once safe-area insets are subtracted. An open
 * Duo held upright reports a content area of about 669 x 703pt.
 */
export const ADAPTIVE_STACKED_MIN_HEIGHT = ADAPTIVE_PANE_MIN * 2 + ADAPTIVE_FOLD_GUTTER;

/** An iPad at any window size. Only for what the device decides, such as whether it folds or how it opens a sheet. The window decides how a page is laid out. */
export function onIPad(): boolean {
  return Platform.OS === 'ios' && Platform.isPad;
}

/** How wide two facing pages are together. */
function splitMeasure(windowWidth: number): number {
  return Math.round(Math.min(ADAPTIVE_SPLIT_MAX, Math.max(ADAPTIVE_SPLIT_MEASURE, windowWidth * ADAPTIVE_SPLIT_SHARE)));
}

export type AdaptiveColumnCount = 1 | 2;

export type AdaptiveLayout = {
  width: number;
  height: number;
  fontScale: number;
  insetLeft: number;
  insetRight: number;
  insetTop: number;
  insetBottom: number;
  availableWidth: number;
  availableHeight: number;
  gutter: number;
  readableMaxWidth: number;
  clusterMaxWidth: number;
  splitMaxWidth: number;
  sheetMaxWidth: number;
  columnCount: AdaptiveColumnCount;
  columnGap: number;
  usesSplit: boolean;
  isCompact: boolean;
};

export type AdaptiveFrameStyle = {
  width: '100%';
  maxWidth: number;
  alignSelf: 'center';
};

function finitePositive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function resolveAdaptiveLayout(input: {
  width: number;
  height: number;
  fontScale?: number;
  insetLeft?: number;
  insetRight?: number;
  insetTop?: number;
  insetBottom?: number;
}): AdaptiveLayout {
  const width = finiteNonNegative(input.width);
  const height = finiteNonNegative(input.height);
  const fontScale = finitePositive(input.fontScale ?? 1, 1);
  const insetLeft = finiteNonNegative(input.insetLeft ?? 0);
  const insetRight = finiteNonNegative(input.insetRight ?? 0);
  const insetTop = finiteNonNegative(input.insetTop ?? 0);
  const insetBottom = finiteNonNegative(input.insetBottom ?? 0);
  const availableWidth = Math.max(0, width - insetLeft - insetRight);
  const availableHeight = Math.max(0, height - insetTop - insetBottom);
  const isCompact =
    availableWidth < ADAPTIVE_REGULAR_MIN_WIDTH ||
    fontScale >= ADAPTIVE_SINGLE_COLUMN_FONT_SCALE;
  // Window shape, not device orientation: an open iPhone Duo is wider than
  // tall at about 800-870pt, below the 840pt split used for tall windows.
  const usesSplit =
    !isCompact &&
    fontScale < ADAPTIVE_SINGLE_COLUMN_FONT_SCALE &&
    (availableWidth >= ADAPTIVE_WIDE_MIN_WIDTH ||
      (width > height && availableWidth >= ADAPTIVE_PAIRED_MIN_WIDTH));
  const gutter = availableWidth >= ADAPTIVE_WIDE_MIN_WIDTH ? Spacing['8'] : Page.gutter;

  return {
    width,
    height,
    fontScale,
    insetLeft,
    insetRight,
    insetTop,
    insetBottom,
    availableWidth,
    availableHeight,
    gutter,
    readableMaxWidth: Math.min(availableWidth, ADAPTIVE_READABLE_MEASURE),
    clusterMaxWidth: Math.min(availableWidth, ADAPTIVE_CLUSTER_MEASURE),
    splitMaxWidth: Math.min(availableWidth, splitMeasure(width)),
    sheetMaxWidth: Math.min(availableWidth, ADAPTIVE_SHEET_MEASURE),
    columnCount: usesSplit ? 2 : 1,
    columnGap: ADAPTIVE_COLUMN_GAP,
    usesSplit,
    isCompact,
  };
}

export type AdaptivePaneAxis = 'row' | 'column';

/**
 * Two panes that meet on the window midline. Sizes run along the axis:
 * widths for a row, heights for a column. `lead` is the space before the
 * nearest pane, measured from the safe-area edge.
 */
export type AdaptivePanes = {
  axis: AdaptivePaneAxis;
  lead: number;
  first: number;
  second: number;
  gutter: number;
  /** The first pane stands on the far side: right in a row, below in a column. Its size goes with it. */
  swapped?: boolean;
};

type PaneInput = Pick<
  AdaptiveLayout,
  'width' | 'height' | 'insetLeft' | 'insetRight' | 'insetTop' | 'insetBottom' | 'availableHeight' | 'usesSplit' | 'isCompact'
>;

/**
 * Split a regular window into two panes around its midline. Rows follow
 * `usesSplit`. Columns are opt-in for tall regular windows, such as an open
 * iPhone Duo turned upright or propped like a laptop. Each pane keeps its own
 * outer safe-area inset, so an asymmetric side rail never moves the gutter.
 */
export function resolveAdaptivePanes(
  layout: PaneInput,
  options: { stacked?: boolean } = {},
): AdaptivePanes | null {
  const gutter = ADAPTIVE_FOLD_GUTTER;
  // A caller that can stack follows Apple's split arrangement: a window taller
  // than wide divides top and bottom, even when it is wide enough for a row.
  if (
    options.stacked &&
    !layout.isCompact &&
    layout.height > layout.width &&
    layout.availableHeight >= ADAPTIVE_STACKED_MIN_HEIGHT
  ) {
    const midline = layout.height / 2;
    const first = midline - layout.insetTop - gutter / 2;
    const second = midline - layout.insetBottom - gutter / 2;
    if (first >= ADAPTIVE_PANE_MIN && second >= ADAPTIVE_PANE_MIN) {
      return { axis: 'column', lead: 0, first, second, gutter };
    }
  }
  if (layout.usesSplit) {
    const midline = layout.width / 2;
    const half = splitMeasure(layout.width) / 2;
    const leadingRoom = Math.min(midline - layout.insetLeft, half);
    const trailingRoom = Math.min(midline - layout.insetRight, half);
    const first = leadingRoom - gutter / 2;
    const second = trailingRoom - gutter / 2;
    if (first < ADAPTIVE_PANE_MIN || second < ADAPTIVE_PANE_MIN) return null;
    return { axis: 'row', lead: midline - layout.insetLeft - leadingRoom, first, second, gutter };
  }
  return null;
}

/**
 * Whether a software keyboard this tall leaves the second of two stacked panes
 * too short to write in. The bottom safe-area inset sits under the keyboard.
 */
export function keyboardCrowdsSecondPane(panes: AdaptivePanes, keyboardHeight: number, insetBottom: number): boolean {
  return panes.second - Math.max(0, keyboardHeight - insetBottom) < ADAPTIVE_PANE_MIN;
}

/**
 * Stacked panes with the first folded to `keep` points and the gutter closed,
 * so the second pane takes the rest of the window. The folded pane stays
 * mounted; a fold to zero hides it.
 */
export function foldFirstPane(panes: AdaptivePanes, keep = 0): AdaptivePanes {
  return { ...panes, first: keep, gutter: 0, second: panes.first + panes.gutter + panes.second - keep };
}

/** A frame that spans both row panes, for chrome that sits above or below them. */
export function adaptivePanesFrameStyle(panes: AdaptivePanes): { marginLeft: number; width: number } {
  return { marginLeft: panes.lead, width: panes.first + panes.gutter + panes.second };
}

/**
 * The horizontal lane for a floating control: the safe area, or one pane of a
 * paired row (the second by default), so nothing floats across the midline.
 * The control is centered in the lane, `margin` from each side and at most
 * `maxWidth` wide.
 */
export function adaptivePaneLane(
  layout: Pick<AdaptiveLayout, 'insetLeft' | 'availableWidth'>,
  panes: AdaptivePanes | null,
  {
    margin = 0,
    maxWidth = Number.POSITIVE_INFINITY,
    pane = 'second',
  }: { margin?: number; maxWidth?: number; pane?: 'first' | 'second' } = {},
): { left: number; width: number } {
  const row = panes?.axis === 'row' ? panes : null;
  let laneLeft = layout.insetLeft;
  let laneWidth = layout.availableWidth;
  if (row) {
    const near = row.swapped ? 'second' : 'first';
    laneLeft += pane === near ? row.lead : row.lead + row[near] + row.gutter;
    laneWidth = row[pane];
  }
  const width = Math.max(0, Math.min(laneWidth - margin * 2, maxWidth));
  return { left: laneLeft + (laneWidth - width) / 2, width };
}

/**
 * The two pages of a window that may have a fold between them, or null. An iPad
 * never folds, at any window size. Elsewhere a paired window under
 * FOLD_MAX_WIDTH may be an open folding phone.
 */
export function adaptiveFoldPanes(layout: AdaptiveLayout): AdaptivePanes | null {
  const panes = !onIPad() && layout.width < FOLD_MAX_WIDTH ? resolveAdaptivePanes(layout) : null;
  return panes?.axis === 'row' ? panes : null;
}

/**
 * The lane for a control that floats over any page, such as the lamp: the
 * middle of the window, and never the fold. On an open folding phone it stands
 * in the second page.
 */
export function adaptiveFloatLane(
  layout: AdaptiveLayout,
  options: { margin?: number; maxWidth?: number } = {},
): { left: number; width: number } {
  return adaptivePaneLane(layout, adaptiveFoldPanes(layout), options);
}

export function adaptiveFrameStyle(maxWidth: number): AdaptiveFrameStyle {
  return {
    width: '100%',
    maxWidth: finiteNonNegative(maxWidth),
    alignSelf: 'center',
  };
}

/** The widest a line of a reading gets, on one page or on its own of two that face each other. */
export function readingMeasure(layout: Pick<AdaptiveLayout, 'readableMaxWidth'>, panes: AdaptivePanes | null): number {
  return panes?.axis === 'row'
    ? Math.min(panes.first - READER_PAGE_PADDING * 2, ADAPTIVE_READABLE_MEASURE)
    : layout.readableMaxWidth;
}

/** The reader's header is one row of buttons, or two where the day and the buttons don't fit beside each other. */
export function stacksReaderHeader(layout: Pick<AdaptiveLayout, 'fontScale' | 'width'>, panes: AdaptivePanes | null): boolean {
  return layout.fontScale > 1.2 || (panes?.axis === 'row' ? panes.first : layout.width) < 375;
}

/** The line under the reader's header that fills as the page is read. */
export const READING_PROGRESS_BAR_HEIGHT = 2;

/** What stands over the scrolling page in the reader. Beside the side rail there is no header. */
export function readerHeaderHeight(stacks: boolean, sideRail: boolean): number {
  return READING_PROGRESS_BAR_HEIGHT + (sideRail ? 0 : Spacing['2.5'] * 2 + Size.touch * (stacks ? 2 : 1));
}

/** The space over the title in the reader. Beside the side rail the day label takes the header's place there. */
export const readerPageTop = (sideRail: boolean): number => (sideRail ? Spacing['16'] : Spacing['10']);

/** A page that only needs its width capped: it fills a phone and centers on an open iPhone Duo or iPad. */
export const PAGE_FRAME = adaptiveFrameStyle(ADAPTIVE_CLUSTER_MEASURE);

export function adaptiveSafeGutterStyle(insetLeft: number, insetRight: number): {
  paddingLeft: number;
  paddingRight: number;
} {
  return {
    paddingLeft: finiteNonNegative(insetLeft),
    paddingRight: finiteNonNegative(insetRight),
  };
}

export function adaptiveSheetPlacement(layout: Pick<AdaptiveLayout, 'availableWidth' | 'insetLeft' | 'sheetMaxWidth'>): {
  width: number;
  left: number;
} {
  const width = Math.min(layout.availableWidth, layout.sheetMaxWidth);
  const leftover = Math.max(0, layout.availableWidth - width);
  return {
    width,
    left: layout.insetLeft + leftover / 2,
  };
}

/** How far a finger moves to bring the chats all the way in. */
export function companionDrawerReach(windowWidth: number): number {
  return Math.min(finitePositive(windowWidth, 390) * 0.8, COMPANION_REACH_MAX);
}

/** How far a Bible page has to be dragged before letting go turns it. */
export function chapterSwipeMetrics(pageWidth: number): { distanceThreshold: number } {
  return { distanceThreshold: finitePositive(pageWidth, 390) * 0.2 };
}

export function swipeDismissTranslate(windowWidth: number, direction: number): number {
  const width = finitePositive(windowWidth, 390);
  return direction > 0 ? width : -width;
}

export function adaptiveViewportMaxHeight(viewportHeight: number, fraction: number): number {
  return finiteNonNegative(viewportHeight) * finiteNonNegative(fraction);
}

/**
 * Bound a keyboard-avoiding sheet to the measured parent height.
 * When KeyboardAvoidingView has not laid out yet, use fallbackHeight.
 * Do not add a fixed 200pt spacer on top of native keyboard avoidance.
 */
export function keyboardAdjustedSheetMaxHeight(
  containerHeight: number,
  fallbackHeight = 0,
): number {
  const measured = finiteNonNegative(containerHeight);
  return measured > 0 ? measured : finiteNonNegative(fallbackHeight);
}

export function keyboardAdjustedSheetPaddingBottom(insetBottom: number): number {
  return finiteNonNegative(insetBottom);
}

export function keyboardAdjustedSheetBodyMaxHeight(params: {
  containerHeight: number;
  chromeHeight: number;
  paddingBottom: number;
  fallbackHeight?: number;
}): number {
  const sheetMax = keyboardAdjustedSheetMaxHeight(
    params.containerHeight,
    params.fallbackHeight ?? 0,
  );
  return Math.max(
    0,
    sheetMax - finiteNonNegative(params.chromeHeight) - finiteNonNegative(params.paddingBottom),
  );
}
