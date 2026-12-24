import { useEffect, useState } from 'react';
import type { BibleTranslation } from '@/lib/bible-db';
import { scriptureWords, type ScriptureWords } from '@/lib/scripture-words';

const NONE: Record<string, ScriptureWords> = {};

/**
 * The Bible's own words for each related passage, by reference. A reference
 * is missing until its words load, or when no Bible text has it.
 */
export function useCrossReferenceWords(
  references: readonly { reference: string }[] | undefined,
  translation: BibleTranslation,
): Record<string, ScriptureWords> {
  // Compare by value: a sync pull rebuilds the day with equal references.
  const key = JSON.stringify([translation, ...(references ?? []).map((item) => item.reference)]);
  const [loaded, setLoaded] = useState<{ key: string; words: Record<string, ScriptureWords> }>({ key: '', words: NONE });

  useEffect(() => {
    const [savedTranslation, ...wanted] = JSON.parse(key) as [BibleTranslation, ...string[]];
    if (wanted.length === 0) return;
    let cancelled = false;
    // Each passage shows as it arrives, so a slow one does not hold the others.
    for (const reference of new Set(wanted)) {
      void scriptureWords(reference, savedTranslation).then((words) => {
        if (cancelled || words === null) return;
        setLoaded((prev) => ({ key, words: { ...(prev.key === key ? prev.words : NONE), [reference]: words } }));
      });
    }
    return () => { cancelled = true; };
  }, [key]);

  return loaded.key === key ? loaded.words : NONE;
}
