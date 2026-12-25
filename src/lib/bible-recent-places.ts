import type { BibleReadingPosition } from '@/lib/store';

const MOST = 8;

/**
 * Where the other books were left, the latest first. Each book is there once:
 * whoever turned the pages from John 1 to John 5 is at John 5.
 */
export function placesInOtherBooks(history: readonly BibleReadingPosition[], openBookId: number): BibleReadingPosition[] {
  const seen = new Set([openBookId]);
  return history.filter(({ bookId }) => {
    if (seen.has(bookId)) return false;
    seen.add(bookId);
    return true;
  }).slice(0, MOST);
}
