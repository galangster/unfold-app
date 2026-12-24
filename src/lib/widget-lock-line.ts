/**
 * The one-line verse excerpt that the UnfoldVerse Lock Screen widget shows,
 * and that the reading reminder carries after a missed day
 * (daily-reminder-content.ts). A change of length changes both.
 *
 * Pure and side-effect free: widget-timeline.ts calls it for the "now" and
 * the "midnight" entries, so both entries share one helper. Widget bodies
 * cannot import module code (see the runtime contract in UnfoldStreak.tsx),
 * which is why the line is derived here and shipped as a timeline prop.
 */

const OPEN_QUOTE = '“';
const CLOSE_QUOTE = '”';
const OPEN_SINGLE = '‘';
/** Also the apostrophe, so a lone ’ is never dropped. */
const CLOSE_SINGLE = '’';
/** Letters either side of a ’ make it an apostrophe (Don’t). The BSB text is English. */
const LETTER = /[A-Za-z]/;
const ELLIPSIS = '…';

/** Inclusive length band of a sentence that fits the Lock Screen whole. */
const MIN_LINE = 28;
const MAX_LINE = 84;
/** A cut keeps at most this many characters, ellipsis included. */
const CUT_LIMIT = 80;

/**
 * One sentence: everything up to a run of . ! or ? (plus closing quotes or
 * brackets) that a space or the end of the text follows. A trailing
 * fragment without a mark is the last sentence. No lookbehind (Hermes).
 */
const SENTENCE = /\S.*?(?:[.!?]+[”’"')\]]*(?=\s|$)|$)/g;

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function isApostrophe(text: string, i: number): boolean {
  return LETTER.test(text[i - 1] ?? '') && LETTER.test(text[i + 1] ?? '');
}

/**
 * Removes every curly double quote that has no partner in `text`, and every
 * opening single quote that never closes. A ’ between two letters (Don’t) is
 * an apostrophe and closes nothing; a lone ’ stays.
 */
function dropUnpairedQuotes(text: string): string {
  const unpaired = new Set<number>();
  const open: number[] = [];
  const openSingle: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === OPEN_QUOTE) {
      open.push(i);
    } else if (text[i] === CLOSE_QUOTE && open.pop() === undefined) {
      unpaired.add(i);
    } else if (text[i] === OPEN_SINGLE) {
      openSingle.push(i);
    } else if (text[i] === CLOSE_SINGLE && !isApostrophe(text, i)) {
      openSingle.pop();
    }
  }
  [...open, ...openSingle].forEach((i) => unpaired.add(i));
  if (unpaired.size === 0) return text;
  // split('') keeps UTF-16 indexes aligned with text[i] above.
  return text
    .split('')
    .filter((_, i) => !unpaired.has(i))
    .join('');
}

/** Shortens an over-long sentence to at most CUT_LIMIT characters with "…". */
function cutSentence(sentence: string): string {
  // Marks and spaces at index <= 79 leave at most 79 characters before the "…".
  const head = sentence.slice(0, CUT_LIMIT);
  const clause = Math.max(head.lastIndexOf(';'), head.lastIndexOf(','), head.lastIndexOf('—'));
  const space = head.lastIndexOf(' ');
  // A clause cut that leaves a fragment shorter than a fitting line loses to the word cut.
  const end = clause >= MIN_LINE ? clause : space > 0 ? space : CUT_LIMIT - 1;
  return `${sentence.slice(0, end).replace(/[\s,;:–—-]+$/, '')}${ELLIPSIS}`;
}

/**
 * The first sentence of `text` that is 28 to 84 characters long. Otherwise
 * the first sentence, cut at its last clause mark (; , —) or word break
 * within 80 characters. A short first sentence stays whole. Curly quotes
 * without a partner are removed, in the text and in the line.
 */
export function deriveLockLine(text: string): string {
  const clean = collapseWhitespace(text);
  if (clean === '') return '';

  // Measure each sentence as it would ship: a quote that pairs across
  // sentences is unpaired inside one and goes.
  const sentences = (clean.match(SENTENCE) ?? [clean]).map((s) =>
    collapseWhitespace(dropUnpairedQuotes(s))
  );
  const first = sentences[0];
  return (
    sentences.find((s) => s.length >= MIN_LINE && s.length <= MAX_LINE) ??
    (first.length <= MAX_LINE ? first : collapseWhitespace(dropUnpairedQuotes(cutSentence(first))))
  );
}
