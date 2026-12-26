import {
  bibleHubBookPillColumnCount,
  bibleHubBookPillWidthStyle,
} from '../bible-hub-book-pill-layout';

describe('bible hub book pill columns', () => {
  it('keeps the normal 3-column hub at 402pt and 375pt default text', () => {
    expect(bibleHubBookPillColumnCount(402, 1)).toBe(3);
    expect(bibleHubBookPillColumnCount(375, 1)).toBe(3);
    expect(bibleHubBookPillWidthStyle(3)).toEqual({
      minWidth: '30%',
      flexGrow: 1,
      flexBasis: '30%',
      maxWidth: '50%',
    });
  });

  it('uses 2 columns on 320pt default text and on moderately enlarged text', () => {
    expect(bibleHubBookPillColumnCount(320, 1)).toBe(2);
    expect(bibleHubBookPillColumnCount(402, 1.18)).toBe(2);
    expect(bibleHubBookPillColumnCount(375, 1.64)).toBe(2);
    expect(bibleHubBookPillWidthStyle(2)).toEqual({
      minWidth: '46%',
      flexGrow: 1,
      flexBasis: '46%',
      maxWidth: '100%',
    });
  });

  it('uses 1 column at 320pt enlarged text and at fontScale 2.5 through 3.0', () => {
    expect(bibleHubBookPillColumnCount(320, 1.18)).toBe(1);
    expect(bibleHubBookPillColumnCount(320, 3)).toBe(1);
    expect(bibleHubBookPillColumnCount(402, 2.5)).toBe(1);
    expect(bibleHubBookPillColumnCount(375, 3)).toBe(1);
    expect(bibleHubBookPillWidthStyle(1)).toEqual({
      minWidth: '100%',
      flexGrow: 1,
      flexBasis: '100%',
      maxWidth: '100%',
    });
  });

  it('uses 4 columns on a 700pt window at default text', () => {
    expect(bibleHubBookPillColumnCount(700, 1)).toBe(4);
    expect(bibleHubBookPillColumnCount(700, 1.18)).toBe(2);
    expect(bibleHubBookPillWidthStyle(4)).toEqual({
      minWidth: '22%',
      flexGrow: 1,
      flexBasis: '22%',
      maxWidth: '24.5%',
    });
  });
});
