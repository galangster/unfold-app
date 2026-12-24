import { getBibleDbStatus, type BibleTranslation } from '@/lib/bible-db';
import { getDayWords, setDayWords } from '@/lib/day-words';
import { scriptureWords } from '@/lib/scripture-words';

let latest = 0;

/** Looks up these passages. Resolves true when what `dayScripture` returns has changed. */
export async function loadDayWords(references: readonly string[], translation: BibleTranslation): Promise<boolean> {
  if (getBibleDbStatus().status !== 'ready') return false;
  const turn = ++latest;
  const next = new Map<string, string>();
  for (const reference of new Set(references.filter(Boolean))) {
    const before = getDayWords();
    const kept = translation === before.translation ? before.words.get(reference) : undefined;
    const found = kept
      ?? (await scriptureWords(reference, translation, { localOnly: true, maxVerses: Infinity }).catch(() => null))?.text;
    if (found) next.set(reference, found);
  }
  // A later call has the passages and translation to keep.
  if (turn !== latest) return false;
  const before = getDayWords();
  const changed = next.size !== before.words.size
    || (next.size > 0 && translation !== before.translation)
    || [...next].some(([reference, text]) => before.words.get(reference) !== text);
  setDayWords({ translation, words: next });
  return changed;
}
