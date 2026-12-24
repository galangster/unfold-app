import { useEffect, useMemo, useState } from 'react';
import { fetchVerseLocal } from '@/lib/bible-api';
import { subscribeBibleDbStatus, type BibleTranslation } from '@/lib/bible-db';
import { parseMethodExperience, quotesStand, type MethodExperience } from '@/lib/method-experience';
import type { DevotionalDay } from '@/lib/store';

/** The translations on the phone, the only ones a quote can be checked against. */
const HELD: readonly string[] = ['BSB', 'KJV'];

interface Checked {
  experience: MethodExperience | null;
  /** The passage is still being looked up. */
  checking: boolean;
}

/**
 * The day's study method as something to read by hand, once every quote in it
 * has been found in the passage on this phone. Whenever anything is off there
 * is none, and the reading page stands on its own.
 */
export function useMethodExperience(day: DevotionalDay | undefined, enabled = true): Checked {
  const reference = day?.scriptureReference;
  // By what it says: a sync brings the same words in a new object, and must not close the page being read.
  const written = useMemo(() => (enabled && day?.experience ? JSON.stringify(day.experience) : null), [day?.experience, enabled]);
  const parsed = useMemo(() => {
    const read = written && reference ? parseMethodExperience(day?.studyMethod, JSON.parse(written)) : null;
    return read && HELD.includes(read.translation) ? read : null;
  }, [day?.studyMethod, reference, written]);
  const [answer, setAnswer] = useState<{ about: MethodExperience; reference: string; stands: boolean } | null>(null);

  useEffect(() => {
    if (!parsed || !reference) return;
    let cancelled = false;
    let stood = false;
    const say = (stands: boolean) => {
      if (cancelled || stood) return;
      stood = stands;
      setAnswer({ about: parsed, reference, stands });
    };
    const look = () => {
      if (stood) return;
      fetchVerseLocal(reference, parsed.translation as BibleTranslation)
        .then((found) => say(!!found?.passage && quotesStand(parsed, found.passage.verses)))
        // No passage to check against, so no method screen.
        .catch(() => say(false));
    };
    look();
    // The Bible may still be downloading while the reading is open.
    const unsubscribe = subscribeBibleDbStatus(look);
    return () => { cancelled = true; unsubscribe(); };
  }, [parsed, reference]);

  const known = answer !== null && answer.about === parsed && answer.reference === reference;
  return { experience: known && answer.stands ? parsed : null, checking: parsed !== null && !known };
}
