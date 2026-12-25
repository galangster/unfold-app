import { chapterNumber } from '@/lib/bible-chapter-order';
import { endUnlessAt, followPassage, goBack, lastLeft, NO_TRAIL, turnPage } from '@/lib/bible-trail';

const john = { bookId: 43, chapter: 3, verse: 16 };
const romans = { bookId: 45, chapter: 5, verse: 8 };
const isaiah = { bookId: 23, chapter: 53, verse: 5 };

describe('the way back', () => {
  it('leads through every passage that was followed, the last one first', () => {
    const there = followPassage(followPassage(NO_TRAIL, john, romans), romans, isaiah);
    expect(lastLeft(there, chapterNumber(isaiah))).toEqual(romans);
    const once = goBack(there);
    expect(lastLeft(once, chapterNumber(romans))).toEqual(john);
    expect(lastLeft(goBack(once), chapterNumber(john))).toBeNull();
  });

  it('stays while pages are turned', () => {
    const at = chapterNumber(romans);
    const turned = turnPage(followPassage(NO_TRAIL, john, romans), at, at + 1);
    expect(lastLeft(turned, at + 1)).toEqual(john);
    expect(turnPage(turned, at, at + 1)).toBe(turned);
  });

  it('ends when the reader opens another chapter some other way', () => {
    const trail = followPassage(NO_TRAIL, john, romans);
    expect(lastLeft(trail, 1)).toBeNull();
    // Nor does coming to the same chapter again later.
    expect(lastLeft(endUnlessAt(trail, 1), chapterNumber(romans))).toBeNull();
    expect(endUnlessAt(trail, chapterNumber(romans))).toBe(trail);
    // Turning a page there doesn't bring it back, and a new passage starts over.
    expect(turnPage(trail, 1, 2)).toEqual(NO_TRAIL);
    expect(followPassage(trail, { bookId: 1, chapter: 1, verse: 1 }, isaiah).left).toHaveLength(1);
  });

  it('works within one chapter', () => {
    const trail = followPassage(NO_TRAIL, john, { ...john, verse: 36 });
    expect(lastLeft(trail, chapterNumber(john))).toEqual(john);
  });
});
