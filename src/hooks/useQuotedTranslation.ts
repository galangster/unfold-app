import { useEffect, useState } from 'react';
import type { BibleTranslation } from '@/lib/bible-db';
import { quotedTranslation } from '@/lib/quoted-translation';
import { useUnfoldStore } from '@/lib/store';

/** The translation these quoted words were found in, or null until they are. */
export function useQuotedTranslation(quotation: string | null | undefined, reference: string | undefined): BibleTranslation | null {
  const preferred = useUnfoldStore((s) => s.bibleReaderSettings.translation) as BibleTranslation;
  const key = quotation && reference ? JSON.stringify([quotation, reference, preferred]) : '';
  const [found, setFound] = useState<{ key: string; translation: BibleTranslation | null }>({ key: '', translation: null });

  useEffect(() => {
    if (!key) return;
    const [words, at, first] = JSON.parse(key) as [string, string, BibleTranslation];
    let cancelled = false;
    void quotedTranslation(words, at, first).then((translation) => {
      if (!cancelled) setFound({ key, translation });
    });
    return () => { cancelled = true; };
  }, [key]);

  return found.key === key ? found.translation : null;
}
