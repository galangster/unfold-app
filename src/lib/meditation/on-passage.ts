import { parseCitationSpans } from '@/lib/bible-constants';
import { MEDITATIONS } from './library';
import type { Meditation } from './model';

/** A meditation on these verses, if there is one. */
export const meditationOn = (bookId: number, chapter: number, verses: ReadonlySet<number>): Meditation | undefined =>
  MEDITATIONS.find(({ reference }) => (parseCitationSpans(reference) ?? []).some((span) => span.bookId === bookId && span.chapter === chapter
    && [...verses].some((verse) => verse >= (span.verse ?? 1) && verse <= (span.verse === undefined || span.toChapterEnd ? Infinity : span.verseEnd ?? span.verse))));
