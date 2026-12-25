import { getStoredNextPick } from '@/lib/auto-trial-series';
import type { YearKeep } from '@/lib/church-year-choice';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import type { useUnfoldStore } from '@/lib/store';
import type { DoorReader } from './suggest';

type Kept = Pick<ReturnType<typeof useUnfoldStore.getState>, 'devotionals' | 'currentDevotionalId' | 'checkIns' | 'bibleHighlights'>;

const LATELY = 14;
const PSALMS = 19;

/** What the phone knows about a reader that has to do with which series comes next. */
export function doorReader({ devotionals, currentDevotionalId, checkIns, bibleHighlights }: Kept, year: YearKeep): DoorReader {
  const newest = <T extends { createdAt: string }>(rows: readonly T[]) => [...rows].sort((one, other) => Date.parse(other.createdAt) - Date.parse(one.createdAt));
  const current = getCurrentDevotional(devotionals, currentDevotionalId);
  const pick = current && getStoredNextPick(current);
  // A mark can hold several verses, one without a color is only a note, and a verse can be marked in two translations.
  const marked = new Set(bibleHighlights.filter(({ bookId, color }) => bookId === PSALMS && color !== null).flatMap(({ chapter, verseStart, verseEnd }) => (
    Array.from({ length: Math.max(1, verseEnd - verseStart + 1) }, (_, at) => `${chapter}:${verseStart + at}`)
  )));
  return {
    series: newest(devotionals).map(({ title, themeCategory, devotionalType, studySubject }) => ({ title, theme: themeCategory, type: devotionalType, subject: studySubject })),
    moods: newest(checkIns).slice(0, LATELY).map(({ mood }) => mood),
    psalms: marked.size,
    next: current && pick ? { theme: pick.theme, after: current.title } : null,
    leavesYear: year === 'none',
  };
}
