/**
 * How a chapter is set on the page. The database holds one plain string for
 * each verse; the layout data says where the Berean Standard Bible starts a
 * paragraph, breaks a psalm into lines and names a passage.
 */
import { BIBLE_CHAPTER_TITLES, BIBLE_LAYOUT_DATA, BIBLE_PASSAGE_NAMES } from '@/lib/bible-layout-data';

export type BibleVerseWords = { verse: number; text: string };

/** Places in a piece's text, by character. */
export type SaidSpan = readonly [from: number, to: number];

/** Part of a verse, or all of it. */
export type BiblePiece = {
  verse: number;
  text: string;
  /** The verse begins here, so its number stands here. */
  opens: boolean;
  /** Which part of the verse this is, from 0. A verse of poetry has one part for each line. */
  part: number;
  /** The words of Jesus in it. */
  said?: readonly SaidSpan[];
};

/** One paragraph of prose or one line of poetry. */
export type BibleBlock = {
  id: string;
  kind: 'prose' | 'line';
  /** An indented line of poetry. */
  inset: boolean;
  /** Starts a new stanza, so it stands further from what is above it. */
  gap: boolean;
  /** The name of the passage that begins here. */
  name?: string;
  pieces: BiblePiece[];
};

export type BiblePageLayout = 'paragraphs' | 'verses';

type Break = { at: number; kind: 'p' | 'a' | 'b'; gap: boolean };

const splitWords = (text: string) => text.split(/\s+/).filter(Boolean);

const chaptersByBook: string[][] = [];

/** `a8b16` is a line at word 0, an indented line at word 8, in a verse of 16 words. */
export function readVerseCode(code: string): { breaks: Break[]; words: number | null } {
  const breaks: Break[] = [];
  let rest = 0;
  for (const [whole, at, letter] of code.matchAll(/(\d*)([pabPAB])/g)) {
    breaks.push({
      at: Number(at || 0),
      kind: letter.toLowerCase() as Break['kind'],
      gap: letter !== letter.toLowerCase(),
    });
    rest += whole.length;
  }
  return { breaks, words: rest < code.length ? Number(code.slice(rest)) : null };
}

function verseCodes(bookId: number, chapter: number): string[] {
  chaptersByBook[bookId] ??= (BIBLE_LAYOUT_DATA[bookId - 1] ?? '').split(';');
  return chaptersByBook[bookId][chapter - 1]?.split(',') ?? [];
}

type PassageName = { at: number; name: string };
const namesByBook: Map<string, PassageName>[] = [];

function passageNames(bookId: number): Map<string, PassageName> {
  namesByBook[bookId] ??= new Map(
    (BIBLE_PASSAGE_NAMES[bookId - 1] ?? '').split('|').filter(Boolean).map((entry) => {
      const [, verse, word, name] = entry.match(/^(\d+:\d+)(?:\.(\d+))? (.*)$/) ?? [];
      return [verse, { at: Number(word ?? 0), name }];
    }),
  );
  return namesByBook[bookId];
}

/** The words above a psalm, unless this edition already has them in its first verse. */
export function chapterTitle(bookId: number, chapter: number, verses: readonly BibleVerseWords[]): string | null {
  const title = BIBLE_CHAPTER_TITLES[`${bookId}:${chapter}`];
  if (!title) return null;
  const opening = title.split(/[.,:]/)[0];
  return verses[0]?.text.startsWith(opening) ? null : title;
}

export function layoutChapter({ bookId, chapter, verses, translation, layout }: {
  bookId: number;
  chapter: number;
  verses: readonly BibleVerseWords[];
  translation: string;
  layout: BiblePageLayout;
}): BibleBlock[] {
  const codes = verseCodes(bookId, chapter);
  const names = passageNames(bookId);
  const blocks: BibleBlock[] = [];

  for (const { verse, text } of verses) {
    const words = splitWords(text);
    const code = readVerseCode(codes[verse - 1] ?? '');
    const named = names.get(`${chapter}:${verse}`);
    // Another translation starts its paragraphs at the same verses, but its
    // lines would break at other words, so its poetry is set verse by verse.
    const sameWords = translation === 'BSB' && (code.words === null || code.words === words.length);
    const first = code.breaks[0]?.at === 0 ? code.breaks[0] : undefined;
    let breaks: Break[];
    if (layout === 'verses') breaks = [{ at: 0, kind: 'p', gap: false }];
    else if (sameWords) breaks = code.breaks;
    else breaks = first ? [{ ...first, kind: 'p' }] : [];

    const nameAt = named && (named.at === 0 || (sameWords && layout === 'paragraphs')) ? named.at : null;
    // A name always stands above a new block.
    if (nameAt !== null && !breaks.some((item) => item.at === nameAt)) {
      breaks = [...breaks, { at: nameAt, kind: 'p' as const, gap: false }].sort((a, b) => a.at - b.at);
    }

    const openPiece = words.slice(0, breaks[0]?.at ?? words.length).join(' ');
    if (openPiece) {
      const last = blocks[blocks.length - 1];
      const piece = { verse, text: openPiece, opens: true, part: 0 };
      if (last) last.pieces.push(piece);
      else blocks.push({ id: `${verse}`, kind: 'prose', inset: false, gap: false, pieces: [piece] });
    }
    breaks.forEach((item, index) => {
      blocks.push({
        id: item.at === 0 ? `${verse}` : `${verse}.${item.at}`,
        kind: item.kind === 'p' ? 'prose' : 'line',
        inset: item.kind === 'b',
        gap: item.gap,
        ...(nameAt === item.at && named ? { name: named.name } : null),
        pieces: [{ verse, text: words.slice(item.at, breaks[index + 1]?.at).join(' '), opens: item.at === 0, part: index + (openPiece ? 1 : 0) }],
      });
    });
  }
  return blocks;
}

/**
 * How many blocks a page needs to show about this many characters from a verse
 * on, so it can open there before the rest of the chapter is built.
 */
export function blocksWithin(blocks: readonly BibleBlock[], characters: number, verse = 1): number {
  let total = 0;
  const from = blocks.findIndex((block) => block.pieces.some((piece) => piece.verse === verse));
  for (let index = Math.max(0, from); index < blocks.length; index += 1) {
    // A short line still takes a line of its own.
    total += Math.max(34, blocks[index].pieces.reduce((sum, piece) => sum + piece.text.length, 0));
    if (total >= characters) return index + 1;
  }
  return blocks.length;
}
