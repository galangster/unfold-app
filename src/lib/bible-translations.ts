/** The Bibles the app shows words from, and the notice each one asks for. */

/** WEB is only shown while the Bible is not on the phone, or when a reference is not in it. */
export type ShownTranslation = 'BSB' | 'KJV' | 'WEB';

export interface TranslationNotice {
  id: ShownTranslation;
  name: string;
  notice: string;
  /** The publisher's own page. */
  link?: { label: string; url: string };
}

export const TRANSLATION_NOTICES: readonly TranslationNotice[] = [
  {
    id: 'BSB',
    name: 'Berean Standard Bible',
    // The publisher's suggested wording, word for word.
    notice: 'The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com, and the Berean Bible Translation Committee. This text of God’s Word has been dedicated to the public domain.',
    link: { label: 'berean.bible', url: 'https://berean.bible' },
  },
  {
    id: 'KJV',
    name: 'King James Version',
    notice: 'The King James Version is in the public domain in the United States.',
  },
  {
    id: 'WEB',
    name: 'World English Bible',
    notice: 'The World English Bible is in the public domain. “World English Bible” is a trademark of eBible.org.',
    link: { label: 'ebible.org', url: 'https://ebible.org' },
  },
];

/**
 * A reference with the translation its words come from: "Psalm 23:1-4 BSB".
 * Pass the translation only when it is known. Words from anywhere else keep
 * the plain reference, because a wrong label is worse than none.
 */
export function labelReference(reference: string, translation: string | null | undefined): string {
  const label = translation?.trim().toUpperCase();
  return label && reference ? `${reference} ${label}` : reference;
}
