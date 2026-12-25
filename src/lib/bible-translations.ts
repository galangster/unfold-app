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

export interface SourceNotice {
  name: string;
  notice: string;
  link?: { label: string; url: string };
}

/** Where the reader's Study pages come from. The first one's license asks for this credit. */
export const STUDY_NOTICES: readonly SourceNotice[] = [
  {
    name: 'Linked passages',
    notice: 'From OpenBible.info, under a Creative Commons Attribution license. Unfold shows the ones its readers rate highest for each verse.',
    link: { label: 'openbible.info', url: 'https://www.openbible.info/labs/cross-references/' },
  },
  {
    name: 'Hebrew and Greek words',
    notice: 'The word behind each English word comes from the Berean Standard Bible, and its meaning from James Strong’s dictionaries of 1890. Both are in the public domain. Unfold puts the most common words in plainer English.',
  },
  {
    name: 'Translators’ notes',
    notice: 'From the Berean Standard Bible, dedicated to the public domain.',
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
