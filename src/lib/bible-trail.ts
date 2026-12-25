import { chapterNumber } from '@/lib/bible-chapter-order';
import type { VersePlace } from '@/lib/bible-study';

/**
 * The verses a reader left by following a passage, the last one last. The way
 * back holds while they stay on the chapter it brought them to, or turn its pages.
 */
export interface BibleTrail {
  left: readonly VersePlace[];
  /** The chapter the trail has come to, by its number. */
  at: number;
}

export const NO_TRAIL: BibleTrail = { left: [], at: 0 };

/** The chapter on the page, or nothing if the reader came to it some other way. */
const holds = (trail: BibleTrail, number: number) => trail.left.length > 0 && trail.at === number;

export function lastLeft(trail: BibleTrail, number: number): VersePlace | null {
  return holds(trail, number) ? trail.left[trail.left.length - 1] : null;
}

/** The reader goes from one verse to a passage linked to it. */
export function followPassage(trail: BibleTrail, from: VersePlace, to: VersePlace): BibleTrail {
  const left = holds(trail, chapterNumber(from)) ? trail.left : [];
  return { left: [...left, from], at: chapterNumber(to) };
}

/** The reader turns the page from `number` to `next`. */
export function turnPage(trail: BibleTrail, number: number, next: number): BibleTrail {
  // Two quick taps report one turn twice.
  if (holds(trail, next)) return trail;
  return holds(trail, number) ? { ...trail, at: next } : NO_TRAIL;
}

/** The trail as it is on this chapter: gone if the reader came here some other way. */
export function endUnlessAt(trail: BibleTrail, number: number): BibleTrail {
  return trail === NO_TRAIL || holds(trail, number) ? trail : NO_TRAIL;
}

/** The reader takes the way back, one passage at a time. */
export function goBack(trail: BibleTrail): BibleTrail {
  const back = trail.left[trail.left.length - 1];
  return back && trail.left.length > 1 ? { left: trail.left.slice(0, -1), at: chapterNumber(back) } : NO_TRAIL;
}
