import { splitSentences } from '@/lib/bridge-text';
import type { DevotionalDay } from '@/lib/store';
import type { SpokenKind } from './model';

/** A part of a day as a voice is given it. */
export interface ToSay { kind: SpokenKind; sentences: string[] }

/** The words as they stand on the page, without the marks that only set them. */
const bare = (text: string): string =>
  text.replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1').replace(/[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+|\[\d+\]/g, '').replace(/\s+/g, ' ').trim();

const part = (kind: SpokenKind, sentences: string[]): ToSay[] => {
  const said = sentences.map(bare).filter((sentence) => /[\p{L}\p{N}]/u.test(sentence));
  return said.length ? [{ kind, sentences: said }] : [];
};

/** After these a sentence goes on: somebody's initials or title, and a short name with its number behind it. */
const INITIALS = /(?:^|[\s(“"])(?:[A-HJ-Z]\.)+$/;
const TITLE = /(?:^|[\s(“"])(?:Rev|Fr|Prof|Capt|Sgt)\.$/;
const SHORT = /(?:^|[\s(“"])(?:v|vv|ch|p|pp|no|[1-3]?\s?[A-Z][a-z]{1,6})\.$/;

/** Sentences as somebody reads them. A voice rests after each, so C.S. Lewis has to stay in one. */
export function toSay(text: string): string[] {
  const said: string[] = [];
  for (const piece of splitSentences(text)) {
    const before = said.at(-1);
    const goesOn = before !== undefined && (INITIALS.test(before) || TITLE.test(before) || /^[\p{Ll}]/u.test(piece) || (SHORT.test(before) && /^\d/.test(piece)));
    if (goesOn) said[said.length - 1] = `${before} ${piece}`;
    else said.push(piece);
  }
  return said;
}
const paragraphs = (text: string | undefined): ToSay[] =>
  (text ?? '').split(/\n\s*\n/).flatMap((paragraph) => part('paragraph', toSay(bare(paragraph))));

/** A day in the order it is read: its name, the passage, the teaching and the prayer. `passage` is what the page shows. */
export function dayToSay(day: Pick<DevotionalDay, 'title' | 'scriptureReference' | 'bodyText' | 'closingPrayer'>, passage: string): ToSay[] {
  return [
    ...part('title', [day.title]),
    ...(passage.trim() ? part('reference', [day.scriptureReference]) : []),
    ...part('verse', toSay(bare(passage))),
    ...paragraphs(day.bodyText),
    ...paragraphs(day.closingPrayer),
  ];
}

/** How many letters a voice says in a second, measured over a long reading. */
const LETTERS_A_SECOND = 13.4;

/** About how long a day takes to hear (minutes), before there is a recording of it. */
export function minutesToHear(day: Parameters<typeof dayToSay>[0] & Pick<DevotionalDay, 'scriptureText'>, pace: number): number {
  const letters = [day.title, day.scriptureReference, day.scriptureText, day.bodyText, day.closingPrayer].reduce((sum, text) => sum + (text?.length ?? 0), 0);
  return Math.max(1, Math.round(letters / LETTERS_A_SECOND / pace / 60));
}
