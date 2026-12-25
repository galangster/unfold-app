import { labelReference } from '@/lib/bible-translations';
import { chapterOf, verseList } from '@/lib/method-experience';

/** Says where a page's quotes stand: a verse of the day's own chapter, or a place anywhere. */
export function citedIn(reference: string, translation: string) {
  const chapter = chapterOf(reference);
  return {
    verse: (...verses: number[]) => labelReference(verseList(chapter, [...new Set(verses)]), translation),
    at: (ref: string) => labelReference(ref, translation),
  };
}
