/** What a part of a reading is, in the order they are said. */
export type SpokenKind = 'title' | 'reference' | 'verse' | 'paragraph';

/** One word with the seconds it is said between. */
export interface SpokenWord { text: string; from: number; to: number }
export interface SpokenSentence { from: number; to: number; words: readonly SpokenWord[] }
export interface SpokenPart { kind: SpokenKind; sentences: readonly SpokenSentence[] }

/** A reading as a voice says it. Whichever voice reads, this is what comes with the sound. */
export interface Narration {
  seconds: number;
  parts: readonly SpokenPart[];
  /** How loud the voice is, `LOUD.each` times a second: one character each, from `0` (nothing) to `l` (its loudest). */
  loudness: string;
}

/** A sentence with its place in the whole reading. */
export interface PlacedSentence extends SpokenSentence {
  kind: SpokenKind;
  part: number;
  /** Its first word, counted through the whole reading. */
  first: number;
}

const LOUD = { each: 50, none: 48, steps: 60 } as const;

export function sentencesOf({ parts }: Narration): PlacedSentence[] {
  let first = 0;
  return parts.flatMap(({ kind, sentences }, part) => sentences.map((sentence) => {
    const placed = { ...sentence, kind, part, first };
    first += sentence.words.length;
    return placed;
  }));
}

export const wordsOf = ({ parts }: Narration): SpokenWord[] => parts.flatMap(({ sentences }) => sentences.flatMap(({ words }) => words));
export const textOf = ({ words }: Pick<SpokenSentence, 'words'>): string => words.map(({ text }) => text).join(' ');

/** Which of these, in order, has begun last. -1 before the first. */
export const lastBegun = (begins: readonly number[], now: number): number => {
  'worklet';
  let low = 0;
  let high = begins.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (begins[middle]! <= now) low = middle + 1;
    else high = middle;
  }
  return low - 1;
};

/** How loud the voice is then, 0 to 1. */
export const loudAt = (loudness: string, now: number): number => {
  'worklet';
  const at = now * LOUD.each;
  const from = Math.floor(at);
  const one = from < 0 || from >= loudness.length ? 0 : (loudness.charCodeAt(from) - LOUD.none) / LOUD.steps;
  const next = from + 1 < 0 || from + 1 >= loudness.length ? 0 : (loudness.charCodeAt(from + 1) - LOUD.none) / LOUD.steps;
  return one + (next - one) * (at - from);
};

/** The sentence is said to have begun this long before its first sound, so that its words are there when the voice is. */
export const AHEAD = 0.3;
/** Back goes to the start of the same sentence, unless it has only just begun (seconds). */
const JUST_BEGUN = 1.6;

export const sentenceAt = (sentences: readonly PlacedSentence[], now: number): number =>
  Math.max(0, lastBegun(sentences.map(({ from }) => from - AHEAD), now));

/** Where one sentence on or back begins. */
export function hopFrom(sentences: readonly PlacedSentence[], now: number, by: 1 | -1): number {
  const at = sentenceAt(sentences, now);
  const again = by < 0 && now - (sentences[at]?.from ?? 0) > JUST_BEGUN;
  const to = Math.min(sentences.length - 1, Math.max(0, again ? at : at + by));
  return sentences[to]?.from ?? 0;
}

/** Words that stand on the page together, away from the reading itself. */
export interface Phrase { from: number; words: readonly SpokenWord[]; kind: SpokenKind }

/** A phrase may end after a word like this. */
const PAUSES = /[,;:.!?—–]["”’)]*$/;

/**
 * The reading a phrase at a time. A sentence of more letters than `most` is cut
 * where it breathes nearest its middle, and again if a half is still too long.
 */
export function phrasesOf(sentences: readonly PlacedSentence[], most: number): Phrase[] {
  const cut = (words: readonly SpokenWord[]): (readonly SpokenWord[])[] => {
    const length = textOf({ words }).length;
    if (length <= most || words.length < 4) return [words];
    let best = 0;
    let nearest = Infinity;
    let letters = 0;
    words.forEach(({ text }, i) => {
      letters += text.length + 1;
      if (i < 1 || i > words.length - 3) return;
      // Anywhere will do if it never breathes, but a pause is worth going far for.
      const away = Math.abs(letters - length / 2) + (PAUSES.test(text) ? 0 : length);
      if (away < nearest) { nearest = away; best = i + 1; }
    });
    return best ? [...cut(words.slice(0, best)), ...cut(words.slice(best))] : [words];
  };
  return sentences.flatMap(({ words, kind, from }) => cut(words).map((some, i) => ({ words: some, kind, from: i ? some[0]!.from : from })));
}
