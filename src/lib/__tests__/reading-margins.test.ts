import { Platform } from 'react-native';
import { resolveAdaptiveLayout, resolveAdaptivePanes } from '../adaptive-layout';
import { DEFAULT_READING_MARGIN, DEVOTIONAL_MARGINS, readingMeasure, readingPaneWidth, type ReadingMargin } from '../reading-margins';
import { widePageExtra } from '../reading-size';

const WINDOWS = {
  'a small iPhone': { width: 320, height: 568 },
  'an iPhone': { width: 393, height: 852 },
  'a closed Duo': { width: 382, height: 560 },
  'an open Duo, upright': { width: 669, height: 951 },
  'an open Duo, sideways': { width: 951, height: 669 },
  'an iPad, upright': { width: 834, height: 1210 },
  'an iPad, sideways': { width: 1210, height: 834 },
};
const margins = Object.keys(DEVOTIONAL_MARGINS) as ReadingMargin[];

describe('the margins of a devotional', () => {
  it.each(Object.entries(WINDOWS))('show a difference at every step on %s, on one page and on two', (_name, window) => {
    const layout = resolveAdaptiveLayout(window);
    for (const panes of [null, resolveAdaptivePanes(layout)]) {
      const [narrow, medium, wide] = margins.map((margin) => readingMeasure(layout, panes, margin));
      expect(narrow).toBeGreaterThanOrEqual(medium + 24);
      expect(medium).toBeGreaterThanOrEqual(wide + 48);
      expect(wide).toBeGreaterThan(200);
      expect(narrow).toBeLessThanOrEqual(readingPaneWidth(layout, panes) - 24);
    }
  });

  it('are the page as it was until someone chooses', () => {
    expect(DEFAULT_READING_MARGIN).toBe('medium');
    const widths = Object.values(WINDOWS).map((window) => readingMeasure(resolveAdaptiveLayout(window), null, 'medium'));
    expect(widths).toEqual([272, 345, 334, 621, 672, 672, 672]);
  });
});

describe('the text on a wide page', () => {
  const on = (os: typeof Platform.OS, isPad: boolean) => {
    jest.replaceProperty(Platform, 'OS', os);
    jest.spyOn(Platform as { isPad: boolean }, 'isPad', 'get').mockReturnValue(isPad);
  };
  afterEach(() => jest.restoreAllMocks());

  it('stands larger on an open Duo only', () => {
    on('ios', false);
    expect(widePageExtra(669)).toBe(4);
    expect(widePageExtra(393)).toBe(0);
    // One of two pages side by side.
    expect(widePageExtra(463)).toBe(0);
    on('ios', true);
    expect(widePageExtra(834)).toBe(0);
    on('android', false);
    expect(widePageExtra(834)).toBe(0);
  });
});
