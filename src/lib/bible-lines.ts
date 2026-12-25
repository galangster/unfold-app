/**
 * Where the words of a block fell once the phone had set them. A paragraph is
 * one run of text holding several verses, so a tap, a highlight and a jump to a
 * verse all have to find the verse inside its lines.
 */
import type { BibleBlock } from '@/lib/bible-layout';
import type { BibleTextLine } from '@/lib/bible-reader-visuals';

export type BibleSetLine = BibleTextLine & { text: string };

export type BibleRun = {
  verse: number;
  kind: 'number' | 'note' | 'words';
  text: string;
  /** The words of Jesus. */
  said?: boolean;
};

const FIXED_SPACE = '\u00A0';
const NOTE_MARK = `\u25CF${FIXED_SPACE}`;

/**
 * The block as it is written to the page, one run after another. The number
 * and the note mark hold on to the word after them.
 */
export function blockRuns(block: BibleBlock, { noted, numberInMargin, showNumbers = true }: {
  noted: ReadonlySet<number>;
  /** The first verse's number stands in the margin, not in the line. */
  numberInMargin: boolean;
  showNumbers?: boolean;
}): BibleRun[] {
  return block.pieces.flatMap((piece, index) => {
    const runs: BibleRun[] = [];
    if (showNumbers && piece.opens && !(index === 0 && numberInMargin)) {
      runs.push({ verse: piece.verse, kind: 'number', text: `${piece.verse}${FIXED_SPACE}` });
    }
    if (piece.opens && noted.has(piece.verse)) runs.push({ verse: piece.verse, kind: 'note', text: NOTE_MARK });
    const words = index < block.pieces.length - 1 ? `${piece.text} ` : piece.text;
    let at = 0;
    for (const [from, to] of piece.said ?? []) {
      if (from > at) runs.push({ verse: piece.verse, kind: 'words', text: words.slice(at, from) });
      runs.push({ verse: piece.verse, kind: 'words', text: words.slice(from, to), said: true });
      at = to;
    }
    if (at < words.length) runs.push({ verse: piece.verse, kind: 'words', text: words.slice(at) });
    return runs;
  });
}

type Span = { verse: number; from: number; to: number };

/** Each verse's place in the block's text, by character. */
function verseSpans(runs: readonly BibleRun[]): Span[] {
  const spans: Span[] = [];
  let at = 0;
  for (const run of runs) {
    const last = spans[spans.length - 1];
    if (last?.verse === run.verse) last.to = at + run.text.length;
    else spans.push({ verse: run.verse, from: at, to: at + run.text.length });
    at += run.text.length;
  }
  return spans;
}

/** Each line's place in the block's text. A phone may leave the space at a line's end out of the line. */
function linePlaces(runs: readonly BibleRun[], lines: readonly BibleSetLine[]) {
  const whole = runs.map((run) => run.text).join('');
  let at = 0;
  return lines.map((line, index) => {
    while (at < whole.length && whole[at] === ' ' && line.text[0] !== ' ') at += 1;
    const from = at;
    at = index === lines.length - 1 ? whole.length : Math.min(whole.length, from + line.text.length);
    return { from, to: at };
  });
}

/** Where a verse begins in the block, in points from its top. */
export function verseTop(runs: readonly BibleRun[], lines: readonly BibleSetLine[], verse: number): number | null {
  const span = verseSpans(runs).find((item) => item.verse === verse);
  if (!span || lines.length === 0) return null;
  const places = linePlaces(runs, lines);
  const index = places.findIndex((place) => span.from < place.to);
  return lines[index === -1 ? lines.length - 1 : index].y;
}

/** The verse under a finger. */
export function verseAt(runs: readonly BibleRun[], lines: readonly BibleSetLine[], x: number, y: number): number | null {
  const spans = verseSpans(runs);
  if (spans.length <= 1 || lines.length === 0) return spans[0]?.verse ?? null;
  const below = lines.findIndex((line) => y < line.y + line.height);
  const index = below === -1 ? lines.length - 1 : below;
  const line = lines[index];
  const place = linePlaces(runs, lines)[index];
  const share = line.width > 0 ? Math.min(1, Math.max(0, (x - line.x) / line.width)) : 0;
  const character = place.from + share * Math.max(0, place.to - place.from - 1);
  return (spans.find((span) => character < span.to) ?? spans[spans.length - 1]).verse;
}

/** One line of a mark. Text says where it starts and ends, since only the phone knows how wide words are. */
export type BibleMark = {
  line: number;
  /** The runs that stand before the mark on this line, or null where it starts the line. */
  before: BibleRun[] | null;
  /** The runs from the line's start to the mark's end, or null where it runs to the line's end. */
  through: BibleRun[] | null;
};

function cut(runs: readonly BibleRun[], from: number, to: number): BibleRun[] {
  const out: BibleRun[] = [];
  let at = 0;
  for (const run of runs) {
    const text = run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text) out.push({ ...run, text });
    at += run.text.length;
  }
  return out;
}

/** The lines that a run of verses covers. A mark begins at the words, not at the number before them. */
export function markLines(
  runs: readonly BibleRun[],
  lines: readonly BibleSetLine[],
  firstVerse: number,
  lastVerse: number,
): BibleMark[] {
  const covered = verseSpans(runs).filter((span) => span.verse >= firstVerse && span.verse <= lastVerse);
  if (covered.length === 0) return [];
  let from = covered[0].from;
  for (const run of runs) if (run.verse === covered[0].verse && run.kind !== 'words') from += run.text.length;
  // The space after the last word is not part of the mark.
  const whole = runs.map((run) => run.text).join('');
  let to = covered[covered.length - 1].to;
  while (to > from && whole[to - 1] === ' ') to -= 1;
  return linePlaces(runs, lines).flatMap((place, line) => {
    if (place.to <= from || place.from >= to) return [];
    const ends = whole.slice(to, place.to).trim() !== '';
    return [{
      line,
      before: from > place.from ? cut(runs, place.from, from) : null,
      through: ends ? cut(runs, place.from, to) : null,
    }];
  });
}
