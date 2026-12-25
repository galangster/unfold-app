import {
  BIBLE_TEXT_OVERLAY_METRICS,
  getBibleHighlightStrokeStyle,
  getBibleTextOverlayStyle,
  nextBibleTabBarStateAfterActions,
} from '@/lib/bible-reader-visuals';

describe('Bible reader visual polish helpers', () => {
  it('keeps selection rectangles thick enough to read without filling the full line box', () => {
    expect(BIBLE_TEXT_OVERLAY_METRICS).toMatchObject({
      horizontalInset: 4,
      minHeight: 20,
      radius: 6,
      topInset: 2,
      bottomExtension: 1,
    });
  });

  it('stacks wrapped-line overlays with a tiny gap and no overlap', () => {
    const first = getBibleTextOverlayStyle({ x: 0, y: 20, width: 100, height: 28 }, 'selectedLight');
    const second = getBibleTextOverlayStyle({ x: 0, y: 48, width: 100, height: 28 }, 'selectedLight');

    expect(Number(first.top) + Number(first.height)).toBe(49);
    expect(second.top).toBe(50);
  });

  it('uses taller centered selected-verse overlays in dark and light mode', () => {
    expect(getBibleTextOverlayStyle({ x: 0, y: 0, width: 100, height: 24 }, 'selectedDark')).toMatchObject({
      backgroundColor: 'rgba(255, 246, 224, 0.72)',
      left: -4,
      top: 2,
      width: 108,
      height: 23,
    });
    expect(getBibleTextOverlayStyle({ x: 0, y: 0, width: 100, height: 24 }, 'selectedLight')).toMatchObject({
      backgroundColor: 'rgba(78, 68, 54, 0.30)',
      left: -4,
      top: 2,
      width: 108,
      height: 23,
    });
  });

  it('raises the lamp after context actions when it was up before selection', () => {
    expect(nextBibleTabBarStateAfterActions({
      showActions: false,
      wasScrollHiddenBeforeActions: false,
    })).toEqual({ hidden: false, mode: 'instant' });
  });

  it('leaves a lamp that had sunk where it was, and does not take it away', () => {
    expect(nextBibleTabBarStateAfterActions({
      showActions: false,
      wasScrollHiddenBeforeActions: true,
    })).toEqual({ hidden: true, mode: 'slide' });
  });
});

describe('getBibleHighlightStrokeStyle', () => {
  const line = { x: 12, y: 40, width: 180, height: 30 };

  it('sets the stroke on the letters, from the middle of a tall line', () => {
    // Lora at 18 on a line of 30: the middle is at 55, and the tallest letter 7.9 above it.
    expect(getBibleHighlightStrokeStyle(line, 18, { rise: 0.44, height: 1.06 }))
      .toEqual({ left: 7, top: 47, width: 191, height: 19 });
  });

  it('starts closer to the words when a verse number stands before them', () => {
    expect(getBibleHighlightStrokeStyle(line, 18, { rise: 0.44, height: 1.06 }, true)).toMatchObject({ left: 10, width: 188 });
  });
});
