/** Every chapter of the Bible in one row, from 1 (Genesis 1) to 1,189 (Revelation 22). */
import { BIBLE_BOOKS, TOTAL_CHAPTERS } from '@/lib/bible-constants';

export type ChapterPlace = { bookId: number; chapter: number };

const chaptersBefore: Record<number, number> = {};
let running = 0;
for (const book of BIBLE_BOOKS) {
  chaptersBefore[book.id] = running;
  running += book.chapterCount;
}

export const FIRST_CHAPTER = 1;
export const LAST_CHAPTER = TOTAL_CHAPTERS;

export function chapterNumber({ bookId, chapter }: ChapterPlace): number {
  return (chaptersBefore[bookId] ?? 0) + chapter;
}

export function chapterAt(number: number): ChapterPlace {
  for (let index = BIBLE_BOOKS.length - 1; index > 0; index -= 1) {
    const book = BIBLE_BOOKS[index];
    if (number > chaptersBefore[book.id]) return { bookId: book.id, chapter: number - chaptersBefore[book.id] };
  }
  return { bookId: BIBLE_BOOKS[0].id, chapter: Math.max(1, number) };
}
