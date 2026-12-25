import { foldsSideRail, LAMP_ROOM, resolveSideRail } from '@/lib/side-rail';
import { getNoteDraftDockOffset } from '@/lib/note-draft-dock';

const window = (width: number, height: number, insets: Partial<Record<'insetLeft' | 'insetRight' | 'insetBottom', number>> = {}) =>
  resolveSideRail({ width, height, insetLeft: 0, insetRight: 0, insetBottom: 34, ...insets });

describe('resolveSideRail', () => {
  it('uses the strip beside a closed iPhone Duo, below the clock and centered on it', () => {
    const rail = window(466, 678, { insetRight: 84 });
    expect(rail).toEqual({ top: 168, right: 12, bottom: 34, width: 72 });
    expect(rail!.right + rail!.width).toBeLessThanOrEqual(84);
  });

  it.each([
    ['an iPhone upright', 402, 874, {}],
    ['a small iPhone', 375, 667, { insetBottom: 0 }],
    ['an iPhone on its side', 874, 402, { insetLeft: 62, insetRight: 62 }],
    ['an open Duo, wider than tall', 840, 678, { insetRight: 84 }],
    ['an open Duo, upright', 669, 840, {}],
    ['an iPad', 820, 1180, {}],
    ['a window too short for the tabs and tools', 466, 560, { insetRight: 84 }],
  ])('keeps the bottom tabs on %s', (_name, width, height, insets) => {
    expect(window(width, height, insets)).toBeNull();
  });
});

describe('note dock beside the side rail', () => {
  it('drops to the home indicator and does not move when a sheet hides the tabs', () => {
    for (const lampRoom of [LAMP_ROOM.up, LAMP_ROOM.gone]) {
      expect(getNoteDraftDockOffset({ safeAreaBottom: 34, lampRoom, tabBarContentHeight: 0 })).toEqual({ bottom: 46, translateY: 0 });
    }
  });
});

describe('foldsSideRail', () => {
  it.each(['reading', 'reader', 'journal', 'entry', 'note-detail', 'evening-wind-down'])('folds the tabs on %s', (screen) => {
    expect(foldsSideRail(['(tabs)', '(today)', screen])).toBe(true);
  });

  it.each([[['(tabs)', '(journal)']], [['(tabs)', '(today)', 'day-menu']], [[]]])('keeps the tabs open on %j', (segments) => {
    expect(foldsSideRail(segments)).toBe(false);
  });
});
