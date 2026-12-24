import { chapterNumber } from '@/lib/bible-chapter-order';
import { bookShare, bookShareInWords, chaptersReadByBook } from '@/lib/bible-progress';

describe('what has been read', () => {
  const read = chaptersReadByBook([
    chapterNumber({ bookId: 8, chapter: 1 }), chapterNumber({ bookId: 8, chapter: 3 }), chapterNumber({ bookId: 31, chapter: 1 }),
  ]);

  it('sorts finished chapters into their books', () => {
    expect([...read[8]]).toEqual([1, 3]);
    expect(read[1]).toBeUndefined();
  });

  it('measures a book by its own length', () => {
    expect(bookShare(8, read)).toBe(0.5);
    expect(bookShare(31, read)).toBe(1);
    expect(bookShare(1, read)).toBe(0);
  });

  it('says it for VoiceOver, and says nothing of an unread book', () => {
    expect(bookShareInWords(8, read)).toBe('2 of 4 chapters read');
    expect(bookShareInWords(31, read)).toBe('read');
    expect(bookShareInWords(1, read)).toBeNull();
  });
});
