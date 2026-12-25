import CHAPTERS from '@/constants/chapter-verses.json';
import { referenceToRoute } from '@/lib/bible-constants';

/** Places in the count that the Berean Standard Bible leaves empty, as most translations of today do. */
const LEFT_OUT = [15693, 20333, 23721, 23738, 23932, 24479, 24582, 24584, 24666, 24854, 25687, 25952, 26214, 27213, 27476, 27776, 27928, 28360];

/** Which verse of the whole Bible a reference begins with, counted from 0, as the lights are. */
export function verseNumber(reference: string | null | undefined): number | null {
  const place = reference ? referenceToRoute(reference) : null;
  const book = place ? CHAPTERS[place.bookId - 1] : undefined;
  if (!place || !book || place.chapter > book.length) return null;
  const verse = place.verse ?? 1;
  if (verse > book[place.chapter - 1]) return null;
  const sum = (counts: readonly number[]) => counts.reduce((all, count) => all + count, 0);
  const all = CHAPTERS.slice(0, place.bookId - 1).reduce((so, chapters) => so + sum(chapters), 0) + sum(book.slice(0, place.chapter - 1)) + verse - 1;
  return LEFT_OUT.includes(all) ? null : all - LEFT_OUT.filter((gap) => gap < all).length;
}
