import { fetchVerse, fetchVerseLocal, type VerseResult } from '@/lib/bible-api';
import type { BibleTranslation } from '@/lib/bible-db';

/** A related passage longer than this keeps the reading's own excerpt. */
export const MAX_RELATED_VERSES = 8;

const VERSE_NUMBERS = /[⁰¹²³⁴⁵⁶⁷⁸⁹]+\s*/g;

function plainWords(result: VerseResult | null, maxVerses: number): string | null {
  if (!result?.text) return null;
  const verseCount = result.passage?.verses?.length ?? result.text.match(VERSE_NUMBERS)?.length ?? 1;
  if (verseCount > maxVerses) return null;
  return result.text.replace(VERSE_NUMBERS, '').trim() || null;
}

/**
 * The Bible's own words for a reference, without verse numbers: the local
 * Bible in the reader's translation, then the remote WEB text unless
 * `localOnly`. Null when neither has the passage or it is over `maxVerses`. Generated readings carry
 * their own copy of each passage, which can misquote it, so show these words
 * whenever they are available. Never throws.
 */
export async function scriptureWords(
  reference: string,
  translation: BibleTranslation,
  { localOnly = false, maxVerses = MAX_RELATED_VERSES }: { localOnly?: boolean; maxVerses?: number } = {},
): Promise<string | null> {
  const local = await fetchVerseLocal(reference, translation).catch(() => null);
  if (local?.text) return plainWords(local, maxVerses);
  if (localOnly) return null;
  return plainWords(await fetchVerse(reference, 'web').catch(() => null), maxVerses);
}
