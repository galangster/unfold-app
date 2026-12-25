import { findTodayMiddayCheckIn, resolveEveningWindDownDayNumber, resolveEveningWindDownReadiness, type EveningWindDownReadiness } from '@/lib/evening-wind-down-state';
import { openPrayerOf } from '@/lib/evening-words';
import type { ExamenContext, ExamenInput } from '@/lib/examen-service';
import type { CheckIn, Devotional, DevotionalDay, JournalEntry, UserProfile } from '@/lib/store';

export interface Evening {
  dayNumber: number;
  day: DevotionalDay | undefined;
  readiness: EveningWindDownReadiness;
  /** What its words are written from. Null without a day or a reader. */
  asks: { input: ExamenInput; context: ExamenContext } | null;
}

/**
 * The evening of a day: which reading it looks back on, and what of the day
 * goes into it. The screen and the writing ahead of time (`useEveningAhead`)
 * both go by this, so what is written ahead is what the screen asks for.
 */
export function eveningOf({ devotional, requestedDay = null, checkIns, entries, user, journalLocks, now }: {
  devotional: Devotional | undefined;
  /** The day a link named. */
  requestedDay?: number | null;
  checkIns: readonly CheckIn[];
  entries: readonly Pick<JournalEntry, 'prayerRequests'>[];
  user: Pick<UserProfile, 'currentSituation'> | null;
  /** The reader keeps the journal under lock. */
  journalLocks: boolean;
  now: Date;
}): Evening {
  const dayNumber = resolveEveningWindDownDayNumber(devotional, requestedDay, now);
  const day = devotional?.days.find((candidate) => candidate.dayNumber === dayNumber);
  const readiness = resolveEveningWindDownReadiness(devotional, dayNumber, now);
  if (!devotional || !day || !user) return { dayNumber, day, readiness, asks: null };
  // By date: midday check-ins target the readable day, the evening targets
  // the day completed today, so a day-number lookup drops the afternoon
  // check-in after a morning read.
  const checkIn = findTodayMiddayCheckIn(checkIns, devotional.id, dayNumber, now);
  return {
    dayNumber,
    day,
    readiness,
    asks: {
      input: {
        todayTheme: day.title,
        todayScripture: day.scriptureReference,
        middayCheckIn: checkIn && { mood: checkIn.mood, moodLabel: checkIn.moodLabel, chipAnswer: checkIn.chipAnswer, freeText: checkIn.freeText },
        currentSituation: user.currentSituation,
        openPrayer: openPrayerOf(entries, journalLocks, now),
      },
      context: { devotionalId: devotional.id, dayNumber },
    },
  };
}
