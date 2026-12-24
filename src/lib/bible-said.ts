/**
 * Which words of a red-letter verse are spoken. The verse list names whole verses, so
 * "Jesus answered," and the question before it would be red too. The quotation marks say
 * where speech starts and ends, however many verses it runs over. An edition without them
 * keeps the whole verse.
 */
import type { BibleBlock, BiblePiece, SaidSpan } from '@/lib/bible-layout';
import type { VerseSpeakers } from '@/lib/red-letter-verses';

const NONE: readonly number[] = [];

/** A single mark counts as closing only after the end of a phrase, since it is also the apostrophe. */
const MARKS = /[“”‘]|(?<=[.,!?”])’/g;

export function markWordsSaid(blocks: readonly BibleBlock[], { isRed, speakers }: {
  isRed: (verse: number) => boolean;
  speakers: (verse: number) => VerseSpeakers;
}): BibleBlock[] {
  const said = new Map<BiblePiece, SaidSpan[]>();
  const pieces = blocks.flatMap((block) => block.pieces);
  const firstMark = pieces.map((piece) => piece.text.match(/[“”]/)?.[0]).find(Boolean);
  if (!firstMark) {
    const whole = (piece: BiblePiece) => (isRed(piece.verse) && piece.text ? { ...piece, said: [[0, piece.text.length] as const] } : piece);
    return mapPieces(blocks, whole);
  }
  // A chapter can open in the middle of a speech. Then its first mark ends one.
  let speaking = firstMark === '”';
  // Someone quoted in the speech, and someone quoted by them in turn: “ ‘ “ ” ’ ”
  let quoting = false;
  let quotingDeeper = false;
  let verseNow = 0;
  let quote = 0;
  for (const piece of pieces) {
    if (piece.verse !== verseNow) quote = 0;
    verseNow = piece.verse;
    const { others = NONE, retold } = speakers(piece.verse);
    const spans: SaidSpan[] = [];
    let from = speaking ? 0 : null;
    for (const { 0: mark, index } of piece.text.matchAll(MARKS)) {
      if (mark === '‘') quoting = true;
      else if (mark === '’') quoting = false;
      else if (mark === '“') {
        if (speaking) quotingDeeper = quoting;
        else {
          speaking = true;
          quoting = false;
          from = index;
        }
      } else if (quotingDeeper) quotingDeeper = false;
      else if (speaking) {
        speaking = false;
        if (!others.includes(quote)) spans.push([from ?? 0, index + 1]);
        quote += 1;
        from = null;
      }
    }
    if (speaking && from !== null && !others.includes(quote)) spans.push([from, piece.text.length]);
    if (!isRed(piece.verse)) continue;
    const his = retold
      ? retold.flatMap((words): SaidSpan[] => {
        const at = piece.text.indexOf(words);
        return at === -1 ? [] : [[at, at + words.length]];
      })
      : spans;
    if (his.length > 0) said.set(piece, his);
  }
  return mapPieces(blocks, (piece) => (said.has(piece) ? { ...piece, said: said.get(piece) } : piece));
}

/** A block in which nothing changes stays the same object, so it is not drawn again. */
function mapPieces(blocks: readonly BibleBlock[], change: (piece: BiblePiece) => BiblePiece): BibleBlock[] {
  return blocks.map((block) => {
    const pieces = block.pieces.map(change);
    return pieces.some((piece, index) => piece !== block.pieces[index]) ? { ...block, pieces } : block;
  });
}
