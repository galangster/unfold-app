import { BIBLE_BOOKS, getNextChapter } from '@/lib/bible-constants';
import { chapterAt, chapterNumber, FIRST_CHAPTER, LAST_CHAPTER } from '@/lib/bible-chapter-order';

describe('the order of the chapters', () => {
  it('runs from Genesis 1 to Revelation 22', () => {
    expect(chapterAt(FIRST_CHAPTER)).toEqual({ bookId: 1, chapter: 1 });
    expect(chapterAt(LAST_CHAPTER)).toEqual({ bookId: 66, chapter: 22 });
  });

  it('gives every chapter one number, in the order the reader turns them', () => {
    let expected = 1;
    for (const book of BIBLE_BOOKS) {
      for (let chapter = 1; chapter <= book.chapterCount; chapter += 1) {
        const place = { bookId: book.id, chapter };
        expect(chapterNumber(place)).toBe(expected);
        expect(chapterAt(expected)).toEqual(place);
        const next = getNextChapter(book.id, chapter);
        if (next) expect(chapterAt(expected + 1)).toEqual(next);
        expected += 1;
      }
    }
    expect(expected - 1).toBe(LAST_CHAPTER);
  });
});
