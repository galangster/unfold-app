import { useEffect, useMemo, useState } from 'react';
import { fetchVerseLocal } from '@/lib/bible-api';
import { subscribeBibleDbStatus, type BibleTranslation } from '@/lib/bible-db';
import { chapterOf, parseMethodExperience, quotesOf, quotesStand, type MethodExperience, type Verse } from '@/lib/method-experience';
import { standsAt, standsIn } from '@/lib/method-shapes';
import type { DevotionalDay } from '@/lib/store';

/** The translations on the phone, the only ones a quote can be checked against. */
const HELD: readonly string[] = ['BSB', 'KJV'];

const lookUp = async (reference: string, translation: BibleTranslation): Promise<Verse[]> =>
  (await fetchVerseLocal(reference, translation))?.passage?.verses ?? [];

/** The day's verses, if every quote on the page was found where it says it stands. */
async function versesBehind(experience: MethodExperience, reference: string): Promise<Verse[] | null> {
  const translation = experience.translation as BibleTranslation;
  const verses = await lookUp(reference, translation);
  if (!quotesStand(experience, verses)) return null;
  const { cites, other } = quotesOf(experience);
  const found = await Promise.all([
    ...cites.map(async (cite) => standsAt(cite, await lookUp(cite.ref, translation))),
    ...other.map(async (quote) => standsIn(quote, await lookUp(`${chapterOf(reference)}:${quote.verse}`, translation === 'BSB' ? 'KJV' : 'BSB'))),
  ]);
  return found.every(Boolean) ? verses : null;
}

const NO_VERSES: Verse[] = [];

interface Checked {
  experience: MethodExperience | null;
  /** The day's passage, verse by verse, in the experience's translation. */
  verses: Verse[];
  /** The passage is still being looked up. */
  checking: boolean;
}

/**
 * The day's study method as something to read by hand, once every quote in it
 * has been found in the passage on this phone. Whenever anything is off there
 * is none, and the reading page stands on its own.
 */
export function useMethodExperience(day: DevotionalDay | undefined): Checked {
  const reference = day?.scriptureReference;
  // By what it says: a sync brings the same words in a new object, and must not close the page being read.
  const written = useMemo(() => (day?.experience ? JSON.stringify(day.experience) : null), [day?.experience]);
  const parsed = useMemo(() => {
    const read = written && reference ? parseMethodExperience(day?.studyMethod, JSON.parse(written)) : null;
    return read && HELD.includes(read.translation) ? read : null;
  }, [day?.studyMethod, reference, written]);
  const [answer, setAnswer] = useState<{ about: MethodExperience; reference: string; verses: Verse[] | null } | null>(null);

  useEffect(() => {
    if (!parsed || !reference) return;
    let cancelled = false;
    let stood = false;
    const say = (verses: Verse[] | null) => {
      if (cancelled || stood) return;
      stood = verses !== null;
      setAnswer({ about: parsed, reference, verses });
    };
    const look = () => {
      if (stood) return;
      versesBehind(parsed, reference)
        .then(say)
        // No passage to check against, so no method screen.
        .catch(() => say(null));
    };
    look();
    // The Bible may still be downloading while the reading is open.
    const unsubscribe = subscribeBibleDbStatus(look);
    return () => { cancelled = true; unsubscribe(); };
  }, [parsed, reference]);

  const known = answer !== null && answer.about === parsed && answer.reference === reference;
  return { experience: known && answer.verses ? parsed : null, verses: (known && answer.verses) || NO_VERSES, checking: parsed !== null && !known };
}
