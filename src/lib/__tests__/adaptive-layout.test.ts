import {
  ADAPTIVE_CLUSTER_MEASURE,
  ADAPTIVE_READABLE_MEASURE,
  ADAPTIVE_SHEET_MEASURE,
  ADAPTIVE_SPLIT_MAX,
  ADAPTIVE_SPLIT_MEASURE,
  ADAPTIVE_FOLD_GUTTER,
  ADAPTIVE_PANE_MIN,
  ADAPTIVE_STACKED_MIN_HEIGHT,
  adaptiveFloatLane,
  adaptivePaneLane,
  foldFirstPane,
  keyboardCrowdsSecondPane,
  resolveAdaptivePanes,
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
  adaptiveSheetPlacement,
  adaptiveViewportMaxHeight,
  keyboardAdjustedSheetBodyMaxHeight,
  keyboardAdjustedSheetMaxHeight,
  keyboardAdjustedSheetPaddingBottom,
  chapterSwipeMetrics,
  companionDrawerReach,
  resolveAdaptiveLayout,
  swipeDismissTranslate,
} from '../adaptive-layout';
import type { AdaptivePanes } from '../adaptive-layout';
import { Platform } from 'react-native';

describe('resolveAdaptiveLayout', () => {
  it('keeps a 390pt window as a full-width single column', () => {
    const layout = resolveAdaptiveLayout({ width: 390, height: 844, fontScale: 1 });
    expect(layout.isCompact).toBe(true);
    expect(layout.usesSplit).toBe(false);
    expect(layout.columnCount).toBe(1);
    expect(layout.gutter).toBe(24);
    expect(layout.readableMaxWidth).toBe(390);
    expect(layout.clusterMaxWidth).toBe(390);
    expect(layout.sheetMaxWidth).toBe(390);
  });

  it('caps large windows to readable and cluster measures', () => {
    const layout = resolveAdaptiveLayout({ width: 1024, height: 768, fontScale: 1 });
    expect(layout.isCompact).toBe(false);
    expect(layout.usesSplit).toBe(true);
    expect(layout.columnCount).toBe(2);
    expect(layout.gutter).toBe(32);
    expect(layout.readableMaxWidth).toBe(ADAPTIVE_READABLE_MEASURE);
    expect(layout.clusterMaxWidth).toBe(ADAPTIVE_CLUSTER_MEASURE);
    expect(layout.splitMaxWidth).toBe(ADAPTIVE_SPLIT_MEASURE);
    expect(layout.sheetMaxWidth).toBe(ADAPTIVE_SHEET_MEASURE);
  });

  it('returns to one column on a 768pt window and on large type', () => {
    const regularPortrait = resolveAdaptiveLayout({ width: 768, height: 1024, fontScale: 1 });
    expect(regularPortrait.isCompact).toBe(false);
    expect(regularPortrait.usesSplit).toBe(false);
    expect(regularPortrait.columnCount).toBe(1);
    expect(regularPortrait.clusterMaxWidth).toBe(ADAPTIVE_CLUSTER_MEASURE);

    const largeType = resolveAdaptiveLayout({ width: 1024, height: 768, fontScale: 1.6 });
    expect(largeType.isCompact).toBe(true);
    expect(largeType.usesSplit).toBe(false);
    expect(largeType.columnCount).toBe(1);
  });

  it('follows live width after a resize and subtracts safe-area insets', () => {
    const narrow = resolveAdaptiveLayout({ width: 320, height: 568, fontScale: 1 });
    const wide = resolveAdaptiveLayout({ width: 1024, height: 768, fontScale: 1 });
    const inset = resolveAdaptiveLayout({
      width: 1024,
      height: 768,
      fontScale: 1,
      insetLeft: 200,
      insetRight: 200,
    });

    expect(narrow.columnCount).toBe(1);
    expect(narrow.clusterMaxWidth).toBe(320);
    expect(wide.columnCount).toBe(2);
    expect(inset.availableWidth).toBe(624);
    expect(inset.usesSplit).toBe(false);
    expect(inset.clusterMaxWidth).toBe(624);
  });

  it('treats invalid dimensions as empty compact layout', () => {
    const layout = resolveAdaptiveLayout({ width: Number.NaN, height: -10, fontScale: 0 });
    expect(layout.availableWidth).toBe(0);
    expect(layout.columnCount).toBe(1);
    expect(layout.readableMaxWidth).toBe(0);
  });
});

describe('adaptive helpers', () => {
  it('centers a live max-width frame', () => {
    expect(adaptiveFrameStyle(672)).toEqual({
      width: '100%',
      maxWidth: 672,
      alignSelf: 'center',
    });
  });

  it('brings the chats in over most of the current width, never past 320', () => {
    expect(companionDrawerReach(390)).toBe(312);
    expect(companionDrawerReach(1024)).toBe(320);
    expect(companionDrawerReach(320)).toBe(256);
  });

  it('turns a Bible page after a fifth of its width', () => {
    expect(chapterSwipeMetrics(390).distanceThreshold).toBeCloseTo(78);
    expect(chapterSwipeMetrics(1024).distanceThreshold).toBeCloseTo(204.8);
    expect(chapterSwipeMetrics(Number.NaN).distanceThreshold).toBeCloseTo(78);
  });

  it('centers a sheet inside asymmetric safe areas', () => {
    const layout = resolveAdaptiveLayout({
      width: 1024,
      height: 768,
      fontScale: 1,
      insetLeft: 80,
      insetRight: 20,
    });
    const placement = adaptiveSheetPlacement(layout);
    expect(adaptiveSafeGutterStyle(80, 20)).toEqual({ paddingLeft: 80, paddingRight: 20 });
    expect(placement.width).toBe(ADAPTIVE_SHEET_MEASURE);
    expect(placement.left).toBe(80 + (layout.availableWidth - ADAPTIVE_SHEET_MEASURE) / 2);
    expect(placement.left).toBeGreaterThan(80);
  });

  it('dismisses a sheet off the live window and caps height to the viewport', () => {
    expect(swipeDismissTranslate(390, 1)).toBe(390);
    expect(swipeDismissTranslate(390, -40)).toBe(-390);
    expect(swipeDismissTranslate(1024, 12)).toBe(1024);
    expect(adaptiveViewportMaxHeight(768, 0.85)).toBeCloseTo(652.8);
    expect(adaptiveViewportMaxHeight(1024, 0.7)).toBeCloseTo(716.8);
    expect(adaptiveViewportMaxHeight(Number.NaN, 0.7)).toBe(0);
  });

  it('bounds a keyboard-avoiding sheet to the measured parent, not a 200pt spacer', () => {
    expect(keyboardAdjustedSheetMaxHeight(400, 768)).toBe(400);
    expect(keyboardAdjustedSheetMaxHeight(0, 768)).toBe(768);
    expect(keyboardAdjustedSheetMaxHeight(Number.NaN, 768)).toBe(768);
    expect(keyboardAdjustedSheetPaddingBottom(34)).toBe(34);
    expect(keyboardAdjustedSheetPaddingBottom(-8)).toBe(0);
    expect(
      keyboardAdjustedSheetBodyMaxHeight({
        containerHeight: 360,
        chromeHeight: 72,
        paddingBottom: 34,
        fallbackHeight: 768,
      }),
    ).toBe(254);
    expect(
      keyboardAdjustedSheetBodyMaxHeight({
        containerHeight: 0,
        chromeHeight: 48,
        paddingBottom: 0,
        fallbackHeight: 768,
      }),
    ).toBe(720);
  });
});

describe('facing panes', () => {
  // iPhone Duo sizes are reported from the Xcode 27.1 beta simulator, not published by Apple.
  it('keeps the closed outer display as one compact column beside its side rail', () => {
    const outer = resolveAdaptiveLayout({ width: 466, height: 678, fontScale: 1, insetRight: 80 });
    expect(outer.isCompact).toBe(true);
    expect(outer.usesSplit).toBe(false);
    expect(resolveAdaptivePanes(outer, { stacked: true })).toBeNull();
  });

  it('pairs an open, wider-than-tall display below the 840pt split and centers the gutter on the fold', () => {
    const inner = resolveAdaptiveLayout({ width: 951, height: 669, fontScale: 1, insetLeft: 68, insetRight: 80 });
    expect(inner.availableWidth).toBe(803);
    expect(inner.usesSplit).toBe(true);

    const panes = resolveAdaptivePanes(inner);
    expect(panes).toEqual({ axis: 'row', lead: 0, first: 387.5, second: 375.5, gutter: ADAPTIVE_FOLD_GUTTER });
    const gutterCenter = inner.insetLeft + panes!.lead + panes!.first + panes!.gutter / 2;
    expect(gutterCenter).toBe(inner.width / 2);
  });

  it('stacks an open display turned upright only when the caller opts in', () => {
    const upright = resolveAdaptiveLayout({ width: 669, height: 951, fontScale: 1, insetTop: 50, insetBottom: 20 });
    expect(upright.isCompact).toBe(false);
    expect(upright.usesSplit).toBe(false);
    expect(resolveAdaptivePanes(upright)).toBeNull();
    expect(resolveAdaptivePanes(upright, { stacked: true })).toEqual({
      axis: 'column',
      lead: 0,
      first: 405.5,
      second: 435.5,
      gutter: ADAPTIVE_FOLD_GUTTER,
    });
  });

  it('stacks a tall window that is wide enough for a row when the caller can stack', () => {
    const tallWide = resolveAdaptiveLayout({ width: 1032, height: 1376, fontScale: 1, insetTop: 24, insetBottom: 20 });
    expect(tallWide.usesSplit).toBe(true);
    expect(resolveAdaptivePanes(tallWide, { stacked: true })?.axis).toBe('column');
    expect(resolveAdaptivePanes(tallWide)?.axis).toBe('row');
  });

  it('lets two pages grow with a large window, up to a limit, around the midline', () => {
    const wide = resolveAdaptiveLayout({ width: 1366, height: 1024, fontScale: 1 });
    expect(resolveAdaptivePanes(wide)).toEqual({ axis: 'row', lead: 95.5, first: 567.5, second: 567.5, gutter: ADAPTIVE_FOLD_GUTTER });
    expect(wide.splitMaxWidth).toBe(1175);

    const small = resolveAdaptiveLayout({ width: 1133, height: 744, fontScale: 1 });
    expect(small.splitMaxWidth).toBe(ADAPTIVE_SPLIT_MEASURE);
    const huge = resolveAdaptiveLayout({ width: 1920, height: 1080, fontScale: 1 });
    expect(huge.splitMaxWidth).toBe(ADAPTIVE_SPLIT_MAX);
  });

  it('never pairs at large text sizes or in short windows', () => {
    const largeType = resolveAdaptiveLayout({ width: 951, height: 669, fontScale: 1.6 });
    expect(resolveAdaptivePanes(largeType, { stacked: true })).toBeNull();

    const shortUpright = resolveAdaptiveLayout({ width: 620, height: 670, fontScale: 1 });
    expect(resolveAdaptivePanes(shortUpright, { stacked: true })).toBeNull();
  });

  it('stacks the upright Duo content area and lets the pane-size guard decide', () => {
    expect(ADAPTIVE_STACKED_MIN_HEIGHT).toBe(ADAPTIVE_PANE_MIN * 2 + ADAPTIVE_FOLD_GUTTER);
    expect(ADAPTIVE_STACKED_MIN_HEIGHT).toBe(680);

    const content = resolveAdaptiveLayout({ width: 669, height: 703, fontScale: 1 });
    expect(resolveAdaptivePanes(content, { stacked: true })).toEqual({
      axis: 'column',
      lead: 0,
      first: 331.5,
      second: 331.5,
      gutter: ADAPTIVE_FOLD_GUTTER,
    });

    // Tall enough overall, but the top inset leaves the upper pane under 320pt.
    const inset = resolveAdaptiveLayout({ width: 669, height: 740, fontScale: 1, insetTop: 50 });
    expect(inset.availableHeight).toBeGreaterThanOrEqual(ADAPTIVE_STACKED_MIN_HEIGHT);
    expect(resolveAdaptivePanes(inset, { stacked: true })).toBeNull();
  });
});

describe('pane lane', () => {
  it('floats a control in the safe area, or in the second page of an open display', () => {
    const phone = resolveAdaptiveLayout({ width: 390, height: 844, fontScale: 1 });
    expect(adaptivePaneLane(phone, resolveAdaptivePanes(phone), { margin: 16 })).toEqual({ left: 16, width: 358 });

    const inner = resolveAdaptiveLayout({ width: 951, height: 669, fontScale: 1, insetLeft: 68, insetRight: 80 });
    const lane = adaptivePaneLane(inner, resolveAdaptivePanes(inner));
    expect(lane.left).toBeGreaterThan(inner.width / 2);
    expect(lane).toEqual({ left: 495.5, width: 375.5 });

    const docked = adaptivePaneLane(inner, resolveAdaptivePanes(inner), { margin: 16, maxWidth: 300 });
    expect(docked.width).toBe(300);
    expect(docked.left + docked.width / 2).toBe(lane.left + lane.width / 2);
  });

  it('floats a control in the first page of an open display on request', () => {
    const inner = resolveAdaptiveLayout({ width: 951, height: 669, fontScale: 1, insetLeft: 68, insetRight: 80 });
    const lane = adaptivePaneLane(inner, resolveAdaptivePanes(inner), { pane: 'first' });
    expect(lane).toEqual({ left: 68, width: 387.5 });
    expect(lane.left + lane.width).toBeLessThan(inner.width / 2);

    const wide = resolveAdaptiveLayout({ width: 1366, height: 1024, fontScale: 1 });
    expect(adaptivePaneLane(wide, resolveAdaptivePanes(wide), { pane: 'first', margin: 16 })).toEqual({ left: 111.5, width: 535.5 });

    const phone = resolveAdaptiveLayout({ width: 390, height: 844, fontScale: 1 });
    expect(adaptivePaneLane(phone, resolveAdaptivePanes(phone), { pane: 'first' })).toEqual({ left: 0, width: 390 });
  });

  it('stands the lamp in the middle of an iPad, and in the second page of an open folding phone', () => {
    for (const [width, height] of [[1210, 834], [1376, 1032], [1032, 1376], [834, 1210], [390, 844]]) {
      const lane = adaptiveFloatLane(resolveAdaptiveLayout({ width, height, fontScale: 1 }));
      expect(lane.left + lane.width / 2).toBe(width / 2);
    }

    const inner = resolveAdaptiveLayout({ width: 951, height: 669, fontScale: 1, insetLeft: 68, insetRight: 80 });
    expect(adaptiveFloatLane(inner)).toEqual({ left: 495.5, width: 375.5 });
    const dock = adaptiveFloatLane(resolveAdaptiveLayout({ width: 1210, height: 834, fontScale: 1 }), { margin: 16, maxWidth: 528 });
    expect(dock).toEqual({ left: 341, width: 528 });
  });

  it('keeps the lamp in the middle of an iPad window made as narrow as an open folding phone', () => {
    const isPad = jest.spyOn(Platform as unknown as { isPad: boolean }, 'isPad', 'get').mockReturnValue(true);
    const lane = adaptiveFloatLane(resolveAdaptiveLayout({ width: 981, height: 1024, fontScale: 1 }));
    isPad.mockRestore();
    expect(lane.left + lane.width / 2).toBe(490.5);
  });

  it('ignores stacked panes, which leave the full width to floating controls', () => {
    const upright = resolveAdaptiveLayout({ width: 669, height: 951, fontScale: 1, insetTop: 50, insetBottom: 20 });
    expect(adaptivePaneLane(upright, resolveAdaptivePanes(upright, { stacked: true }))).toEqual({ left: 0, width: 669 });
  });
});

describe('keyboard fold', () => {
  const stacked: AdaptivePanes = { axis: 'column', lead: 0, first: 435, gutter: 40, second: 440 };

  it('folds only when the keyboard leaves the second pane shorter than a page', () => {
    expect(keyboardCrowdsSecondPane(stacked, 0, 20)).toBe(false);
    // 440 - (140 - 20) leaves exactly one page.
    expect(keyboardCrowdsSecondPane(stacked, 140, 20)).toBe(false);
    expect(keyboardCrowdsSecondPane(stacked, 336, 20)).toBe(true);
  });

  it('gives the folded first pane and the gutter to the second pane', () => {
    expect(foldFirstPane(stacked)).toEqual({ axis: 'column', lead: 0, first: 0, gutter: 0, second: 915 });
    expect(foldFirstPane(stacked, 96)).toEqual({ axis: 'column', lead: 0, first: 96, gutter: 0, second: 819 });
  });
});
