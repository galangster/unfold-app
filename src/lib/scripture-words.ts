import { fetchVerse, fetchVerseLocal } from '@/lib/bible-api';
import type { BibleTranslation } from '@/lib/bible-db';
import type { ShownTranslation } from '@/lib/bible-translations';
import { unwrapQuotes } from '@/lib/selection-share';

/** A related passage longer than this keeps the reading's own excerpt. */
export const MAX_RELATED_VERSES = 8;

const VERSE_NUMBERS = /[⁰¹²³⁴⁵⁶⁷⁸⁹]+\s*/g;
/** "John 3:35-4:2": the end is in the next chapter. */
const TWO_CHAPTERS = /^(.*?)\s*(\d+)\s*:\s*(\d+)\s*[-–—]\s*(\d+)\s*:\s*(\d+)$/;
/** "Psalm 23:1-3, 6": more verses of the same chapter. */
const VERSE_LIST = /^(.*?\d+\s*:)\s*([\d\s,–—-]+)$/;

type Passage = { text: string; verseCount: number };

/** Bible words and the translation they come from. */
export type ScriptureWords = { text: string; translation: ShownTranslation };

async function localPart(reference: string, translation: BibleTranslation, fromVerse = 1): Promise<string[] | null> {
  const verses = (await fetchVerseLocal(reference, translation))?.passage?.verses;
  const words = verses?.filter((item) => item.verse >= fromVerse).map((item) => item.text);
  return words?.length ? words : null;
}

/** The local Bible reads one range of one chapter, so other references are read in parts. */
async function localPassage(reference: string, translation: BibleTranslation): Promise<Passage | null> {
  const across = reference.trim().match(TWO_CHAPTERS);
  const list = reference.trim().match(VERSE_LIST);
  let parts: (string[] | null)[];
  if (across) {
    const [, book, chapter, verse, endChapter, endVerse] = across;
    if (endChapter === chapter) return localPassage(`${book} ${chapter}:${verse}-${endVerse}`, translation);
    if (Number(endChapter) !== Number(chapter) + 1) return null;
    parts = await Promise.all([
      localPart(`${book} ${chapter}`, translation, Number(verse)),
      localPart(`${book} ${endChapter}:1-${endVerse}`, translation),
    ]);
  } else {
    const ranges = list ? list[2].split(',').map((range) => `${list[1]}${range.trim()}`) : [reference];
    parts = await Promise.all(ranges.map((range) => localPart(range, translation)));
  }
  // Part of a passage is not the passage.
  if (parts.includes(null)) return null;
  const words = parts.flatMap((part) => part ?? []);
  return { text: words.join(' '), verseCount: words.length };
}

async function remotePassage(reference: string): Promise<Passage | null> {
  const text = (await fetchVerse(reference, 'web'))?.text;
  return text ? { text, verseCount: text.match(VERSE_NUMBERS)?.length ?? 1 } : null;
}

/**
 * The Bible's own words for a reference, with no verse numbers and no quote
 * marks around them: the local Bible in the reader's translation, then the
 * remote WEB text unless `localOnly`. Null when neither has the passage or it
 * is over `maxVerses`. Generated readings carry their own copy of each
 * passage, which can misquote it, so show these words whenever they are
 * available. Never throws.
 */
export async function scriptureWords(
  reference: string,
  translation: BibleTranslation,
  { localOnly = false, maxVerses = MAX_RELATED_VERSES }: { localOnly?: boolean; maxVerses?: number } = {},
): Promise<ScriptureWords | null> {
  const local = await localPassage(reference, translation).catch(() => null);
  const found = local ?? (localOnly ? null : await remotePassage(reference).catch(() => null));
  if (!found || found.verseCount > maxVerses) return null;
  const text = unwrapQuotes(found.text.replace(VERSE_NUMBERS, '').replace(/\s+/g, ' '));
  return text ? { text, translation: local ? translation : 'WEB' } : null;
}
