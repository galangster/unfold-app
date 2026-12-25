import { getStoredNextPick } from '@/lib/auto-trial-series';
import type { YearKeep } from '@/lib/church-year-choice';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import type { useUnfoldStore } from '@/lib/store';
import type { DoorReader } from './suggest';

type Kept = Pick<ReturnType<typeof useUnfoldStore.getState>, 'devotionals' | 'currentDevotionalId' | 'checkIns' | 'bibleHighlights'>;

const LATELY = 14;
const PSALMS = 19;

/** A finished evening and the answer about a first day are kept as check-ins too, but nobody said there how they were. */
const saysHow = ({ moodLabel, chipAnswer }: Kept['checkIns'][number]) => moodLabel !== 'completed' && !chipAnswer?.startsWith('day1-pulse:');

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
    moods: newest(checkIns.filter(saysHow)).slice(0, LATELY).map(({ mood }) => mood),
    psalms: marked.size,
    next: current && pick ? { theme: pick.theme, after: current.title } : null,
    leavesYear: year === 'none',
  };
}
