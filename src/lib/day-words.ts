/**
 * The Bible's own words for the passages that leave the app: the widgets and
 * the reading reminder. Both are built in one go, so `load-day-words` looks
 * the words up ahead and keeps them here. Until then a day keeps its own text
 * and a plain reference, because the translation of that text is not known.
 */
import { labelReference } from '@/lib/bible-translations';
import type { BibleTranslation } from '@/lib/bible-db';
import type { DevotionalDay } from '@/lib/store';

export interface DayWords {
  translation: BibleTranslation;
  /** Passage words by reference. */
  words: ReadonlyMap<string, string>;
}

let current: DayWords = { translation: 'BSB', words: new Map() };

export function getDayWords(): DayWords {
  return current;
}

export function setDayWords(next: DayWords): void {
  current = next;
}

/** A day's passage: the Bible's words with their translation named, or the day's own text. */
export function dayScripture(day: Pick<DevotionalDay, 'scriptureReference' | 'scriptureText'> | null | undefined): {
  reference: string;
  text: string;
} {
  const reference = day?.scriptureReference ?? '';
  const text = current.words.get(reference);
  return text
    ? { reference: labelReference(reference, current.translation), text }
    : { reference, text: day?.scriptureText ?? '' };
}
