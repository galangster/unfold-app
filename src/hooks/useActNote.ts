import { useMemo } from 'react';
import { actOutcomeNote, completionVariation } from '@/constants/daily-copy';
import { actNoteOrdinal, copySeed } from '@/lib/copy-variation';
import { useUnfoldStore, type DevotionalDay } from '@/lib/store';

/** The words under a day's act once it is marked, wherever the act shows. */
export function useActNote(day: DevotionalDay, devotionalId?: string, dayNumber?: number): string | null {
  // The act note is drawn for this day's completion, at the order this device
  // holds for the day (actNoteOrdinal): the order its overlay took, or, for a
  // day finished on another device, before this build, or in onboarding, the
  // one it kept when its act was first marked here (its place in the history,
  // or the next order when another day holds that place). Two days one after
  // the other get different notes, on one day, across midnight, or with a
  // series deleted between them, unless their orders end up two or more apart
  // and meet across a lap of the bag. Worked out only once the act is marked,
  // and again only when the day or the history changes.
  const { readAt } = day;
  const devotionals = useUnfoldStore((s) => s.devotionals);
  return useMemo(() => {
    if (!day.actOutcome) return null;
    const ordinal = actNoteOrdinal(devotionals, { devotionalId, dayNumber, readAt });
    return actOutcomeNote(day.actOutcome, completionVariation(copySeed(), ordinal));
  }, [day.actOutcome, devotionals, devotionalId, dayNumber, readAt]);
}
