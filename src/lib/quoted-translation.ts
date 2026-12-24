import type { BibleTranslation } from '@/lib/bible-db';
import { scriptureWords } from '@/lib/scripture-words';

const TRANSLATIONS: readonly BibleTranslation[] = ['BSB', 'KJV'];
/** Fewer words in a row than this could stand in any translation. */
const ENOUGH_WORDS = 3;

/** Only the words, so quote marks, capitals and dashes make no difference. */
function wordsOnly(text: string): string {
  return ` ${text.toLowerCase().replace(/[’'‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/**
 * The translation a quotation was taken from, or null when neither Bible on
 * the phone has those words at that reference. `preferred` is tried first,
 * for a phrase that reads the same in both. Never throws.
 */
export async function quotedTranslation(
  quotation: string,
  reference: string,
  preferred: BibleTranslation,
): Promise<BibleTranslation | null> {
  // An ellipsis leaves words out, so each part is looked for on its own.
  const parts = quotation.split(/…|\.{3}/).map(wordsOnly).filter((part) => part.trim());
  if (!parts.some((part) => part.trim().split(' ').length >= ENOUGH_WORDS)) return null;
  for (const translation of [preferred, ...TRANSLATIONS.filter((item) => item !== preferred)]) {
    const passage = await scriptureWords(reference, translation, { localOnly: true, maxVerses: Infinity }).catch(() => null);
    if (!passage) continue;
    const whole = wordsOnly(passage.text);
    if (parts.every((part) => whole.includes(part))) return translation;
  }
  return null;
}
