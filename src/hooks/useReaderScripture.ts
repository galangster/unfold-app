import { useEffect, useState } from 'react';
import { fetchVerse, fetchVerseLocal, type VerseResult } from '@/lib/bible-api';
import type { BibleTranslation } from '@/lib/bible-db';
import { useUnfoldStore } from '@/lib/store';

export interface ReaderScripture {
  text: string | undefined;
  translation?: string;
}

/**
 * The passage words the devotional reader shows for a reference: the local
 * Bible in the reader's translation, then the remote WEB text, else the day's
 * own text. It follows the lookup in DevotionalContent, so a screen opened
 * from the reader shows the same words the person was reading. The day's own
 * text comes without a translation, because nothing says which it is.
 */
export function useReaderScripture(reference: string | undefined, fallbackText: string | undefined): ReaderScripture {
  const translation = useUnfoldStore((s) => s.bibleReaderSettings.translation) as BibleTranslation;
  const [fetched, setFetched] = useState<VerseResult | null>(null);

  useEffect(() => {
    setFetched(null);
    if (!reference) return;
    let cancelled = false;
    fetchVerseLocal(reference, translation).then(async (result) => {
      if (result?.text) {
        if (!cancelled) setFetched(result);
        return;
      }
      try {
        const remote = await fetchVerse(reference, 'web');
        if (remote?.text && !cancelled) setFetched(remote);
      } catch {
        // Keep the day's own text.
      }
    }).catch(() => {
      // Keep the day's own text.
    });
    return () => { cancelled = true; };
  }, [reference, translation]);

  return fetched ? { text: fetched.text, translation: fetched.translation } : { text: fallbackText };
}
