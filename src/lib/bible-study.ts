import { BOOK_BY_ID, formatScriptureReference } from '@/lib/bible-constants';

/** One number for a verse, the same in every table of the study data: 43003016 is John 3:16. */
export type VerseId = number;

export interface VersePlace {
  bookId: number;
  chapter: number;
  verse: number;
}

/** A passage from its first verse to its last. */
export interface PassageSpan {
  start: VerseId;
  end: VerseId;
}

/** One or more words of a verse that stand for one Hebrew or Greek word. */
export interface WordSpan {
  /** The places of these words in the verse, counted from 0. */
  from: number;
  to: number;
  /** The Hebrew or Greek word, by its Strong's number: "H430", "G25". */
  strong: string;
}

export interface OriginalWord {
  strong: string;
  /** As it is written in the dictionary: "ἀγαπάω". */
  word: string;
  sound: string;
  meaning: string;
  /** How often the Bible has it. */
  count: number;
  /** The words the Berean Standard Bible most often puts for it, with how often. */
  renderings: { said: string; times: number }[];
  /** Every verse that has it, in Bible order. */
  verses: VerseId[];
}

const FIRST_NEW_TESTAMENT_BOOK = 40;

export const verseId = ({ bookId, chapter, verse }: VersePlace): VerseId => bookId * 1_000_000 + chapter * 1000 + verse;

export const versePlace = (id: VerseId): VersePlace => ({
  bookId: Math.floor(id / 1_000_000),
  chapter: Math.floor(id / 1000) % 1000,
  verse: id % 1000,
});

/** The words of a verse, as the study data counts them. */
export const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** "45005008 62004009-62004010" */
export function readPassages(stored: string): PassageSpan[] {
  return stored.split(' ').filter(Boolean).map((passage) => {
    const [start, end = start] = passage.split('-').map(Number);
    return { start, end };
  });
}

/** "0:1063 7-1:1325": the first word is 1063, and the eighth and ninth are 1325. The words count in base 36. */
export function readWordSpans(stored: string, bookId: number): WordSpan[] {
  const letter = bookId < FIRST_NEW_TESTAMENT_BOOK ? 'H' : 'G';
  return stored.split(' ').filter(Boolean).map((span) => {
    const [place, number] = span.split(':');
    const [from, more = 0] = place.split('-').map((part) => parseInt(part, 36));
    return { from, to: from + more, strong: `${letter}${number}` };
  });
}

/** Each number is how far a verse is from the one before it, in base 36. */
export function readVerseSteps(stored: string): VerseId[] {
  let id = 0;
  return stored.split(' ').filter(Boolean).map((step) => { id += parseInt(step, 36); return id; });
}

/** "Romans 5:8", "1 John 4:9-10", "Genesis 1:31–2:3" */
export function passageReference({ start, end }: PassageSpan): string {
  const from = versePlace(start);
  const to = versePlace(end);
  const book = BOOK_BY_ID[from.bookId]?.name ?? '';
  if (from.chapter === to.chapter) return formatScriptureReference(book, from.chapter, from.verse, to.verse);
  return `${formatScriptureReference(book, from.chapter, from.verse)}–${to.chapter}:${to.verse}`;
}

/** The words of a verse without the marks around them: "Son," is "Son". */
export const bareWords = (words: readonly string[]): string => words.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

export interface VersePiece {
  text: string;
  /** What this piece stands for, if anything. */
  span: WordSpan | null;
}

/** A verse cut where its Hebrew or Greek words begin and end. The pieces together are the verse. */
export function versePieces(text: string, spans: readonly WordSpan[]): VersePiece[] {
  const words = wordsOf(text);
  const pieces: VersePiece[] = [];
  let next = 0;
  const add = (from: number, to: number, span: WordSpan | null) => {
    if (to > from) pieces.push({ text: words.slice(from, to).join(' '), span });
  };
  for (const span of [...spans].sort((a, b) => a.from - b.from)) {
    // Two numbers can share a word. The first one has it.
    if (span.from < next) continue;
    add(next, span.from, null);
    add(span.from, span.to + 1, span);
    next = span.to + 1;
  }
  add(next, words.length, null);
  return pieces;
}
