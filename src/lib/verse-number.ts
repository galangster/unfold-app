import { BIBLE_VERSE_LAYOUT } from '@/constants/bible-verse-layout';
import { referenceToRoute } from '@/lib/bible-constants';
import { expectedVerseNumbers } from '@/lib/bible-verse-integrity';

const { lastVerses, omissions } = BIBLE_VERSE_LAYOUT.BSB;

let before = 0;
/** How many verses the Berean Standard Bible has before each chapter, by book. */
const VERSES_BEFORE = lastVerses.map((chapters, book) => chapters.map((last, chapter) => {
  const start = before;
  before += last - (omissions[`${book + 1}:${chapter + 1}`]?.length ?? 0);
  return start;
}));

/** Which verse of the whole Bible a reference begins with, counted from 0, as the lights are. */
export function verseNumber(reference: string | null | undefined): number | null {
  // Only where it begins counts, so a passage may run into the next chapter or name more verses.
  const place = reference ? referenceToRoute(reference.split(/[-–—,;]/)[0]) : null;
  if (!place) return null;
  const { bookId, chapter, verse = 1 } = place;
  const upTo = expectedVerseNumbers({ translation: 'BSB', bookId, chapter, verseStart: 1, verseEnd: verse });
  return upTo?.at(-1) === verse ? VERSES_BEFORE[bookId - 1][chapter - 1] + upTo.length - 1 : null;
}
