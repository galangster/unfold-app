import type { BibleBookInfo } from '@/lib/bible-constants';

/** Where to look: the whole Bible, one testament, or one book by its number. */
export type SearchPlace = 'all' | 'old' | 'new' | number;
/** The closest matches first, or as they come in the Bible. */
export type SearchOrder = 'best' | 'bible';

export interface BookCount {
  bookId: BibleBookInfo['id'];
  count: number;
}

/** A stretch of a verse. The words that were looked for are lit. */
export interface TextRun {
  text: string;
  isLit: boolean;
}

/** Stand around a found word in what the database returns. No verse has them. */
export const LIT_FROM = '\u0002';
export const LIT_TO = '\u0003';

const LAST_OLD_BOOK = 39;
const LAST_BOOK = 66;

/** The first and last book of a place. */
export function booksOf(place: SearchPlace): [first: number, last: number] {
  if (typeof place === 'number') return [place, place];
  return [place === 'new' ? LAST_OLD_BOOK + 1 : 1, place === 'old' ? LAST_OLD_BOOK : LAST_BOOK];
}

/** How many of the matches are in a place. */
export function countIn(counts: readonly BookCount[], place: SearchPlace): number {
  const [first, last] = booksOf(place);
  return counts.reduce((sum, { bookId, count }) => (bookId >= first && bookId <= last ? sum + count : sum), 0);
}

/**
 * What someone typed, as a full-text query: every word has to be in the verse,
 * and words in quotation marks have to stand together. Each part is quoted, so
 * an apostrophe or a word like "not" is only ever a word.
 */
export function fullTextQuery(typed: string): string {
  const parts = typed.replace(/[“”„]/g, '"').replace(/[-–—]/g, ' ').matchAll(/"([^"]*)"|([^\s"]+)/g);
  return [...parts]
    .map(([, phrase, word]) => phrase ?? word)
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .map((part) => `"${part.trim()}"`)
    .join(' ');
}

/** Cuts a verse from the database at the words that were found. */
export function litRuns(marked: string): TextRun[] {
  return marked.split(LIT_FROM).flatMap((part, index) => {
    if (index === 0) return [{ text: part, isLit: false }];
    const [lit, rest = ''] = part.split(LIT_TO);
    return [{ text: lit, isLit: true }, { text: rest, isLit: false }];
  }).filter((run) => run.text.length > 0);
}
