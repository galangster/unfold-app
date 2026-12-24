import { getBibleDbStatus, type BibleTranslation } from '@/lib/bible-db';
import { getDayWords, setDayWords } from '@/lib/day-words';
import { scriptureWords } from '@/lib/scripture-words';

let wanted: BibleTranslation = 'BSB';

/**
 * Looks up these passages and keeps them with the ones already here, since the
 * widgets and the reminder can ask for different days. Resolves true when what
 * `dayScripture` returns has changed.
 */
export async function loadDayWords(references: readonly string[], translation: BibleTranslation): Promise<boolean> {
  wanted = translation;
  if (getBibleDbStatus().status !== 'ready') return false;
  const known = getDayWords();
  const missing = [...new Set(references)].filter((reference) =>
    reference && !(known.translation === translation && known.words.has(reference)));
  const found = new Map<string, string>();
  for (const reference of missing) {
    const passage = await scriptureWords(reference, translation, { localOnly: true, maxVerses: Infinity }).catch(() => null);
    if (passage) found.set(reference, passage.text);
  }
  // The reader has changed translation since, and that call brings its own words.
  if (translation !== wanted) return false;
  const now = getDayWords();
  const kept = now.translation === translation ? now.words : new Map<string, string>();
  const changed = found.size > 0 || kept.size !== now.words.size;
  if (changed) setDayWords({ translation, words: new Map([...kept, ...found]) });
  return changed;
}
