/** What the reader has read of the Bible, from the chapters they finished. */
import { chapterAt } from '@/lib/bible-chapter-order';
import { BOOK_BY_ID } from '@/lib/bible-constants';

export type ChaptersRead = Readonly<Record<number, ReadonlySet<number>>>;

/** The chapters read in each book, by the book's number. */
export function chaptersReadByBook(read: readonly number[]): ChaptersRead {
  const books: Record<number, Set<number>> = {};
  for (const number of read) {
    const { bookId, chapter } = chapterAt(number);
    (books[bookId] ??= new Set()).add(chapter);
  }
  return books;
}

/** How much of a book is read, from 0 to 1. */
export function bookShare(bookId: number, read: ChaptersRead): number {
  const count = BOOK_BY_ID[bookId]?.chapterCount ?? 0;
  return count === 0 ? 0 : Math.min(1, (read[bookId]?.size ?? 0) / count);
}

/** The same, for VoiceOver. Nothing where nothing is read. */
export function bookShareInWords(bookId: number, read: ChaptersRead): string | null {
  const done = read[bookId]?.size ?? 0;
  const count = BOOK_BY_ID[bookId]?.chapterCount ?? 0;
  if (done === 0) return null;
  return done >= count ? 'read' : `${done} of ${count} chapters read`;
}
