/**
 * Which doors stand on the tower for a reader, and why. It weighs what the
 * phone already knows: the series they had, how they said they were, the verses
 * they marked and the day of the year. The weights are the server's own for a
 * next series. Nothing is sent and nothing is asked, so it works offline.
 */
import type { DevotionalType, ThemeCategory } from '@/constants/devotional-types';
import { DOORS, type Door } from './catalog';

export interface DoorReader {
  /** The series they had, the newest first. */
  series: readonly { title: string; theme?: ThemeCategory; type?: DevotionalType; subject?: string }[];
  /** How they said they were lately, 1 to 8. */
  moods: readonly number[];
  /** How many verses they marked in the Psalms. */
  psalms: number;
  /** The theme that was picked to come after a series, and that series' name. */
  next?: { theme: string; after: string } | null;
  /** They chose to have nothing of the church year on Today, so Christmas isn't offered either. */
  leavesYear?: boolean;
}

export interface SuggestedDoor extends Door {
  /** Why it is there for them. Not every door has a reason to tell. */
  why?: string;
}

/** As many as fit on the sides without a reader losing count. */
export const DOORS_SHOWN = 5;

const WEIGHTS: Record<Door['place'], number> = {
  ark: 14, fold: 14, tent: 10, tomb: 10, beautiful: 9, narrow: 9, prison: 8, courts: 7, veil: 7, house: 6, ruin: 6, heaven: 6, ancient: 6,
  sea: 5, garden: 5, cave: 5, book: 5, city: 4, pillars: 4, stable: 0,
};
/** The next one after a series, and Christmas while it lasts, come before every other. */
const FIRST = 40;
const CHRISTMAS = 30;

const MOODS: readonly { upTo: number; themes: readonly ThemeCategory[] }[] = [
  { upTo: 3, themes: ['healing', 'hope', 'rest', 'lament'] },
  { upTo: 5, themes: ['identity', 'purpose', 'discipline'] },
  { upTo: 8, themes: ['gratitude', 'joy', 'wonder', 'courage'] },
];
const LENT = ['surrender', 'lament', 'courage'] as const;
const SUMMER = ['rest', 'gratitude', 'presence'] as const;
/** What fits a month, from January. */
const MONTHS: Partial<Record<number, readonly ThemeCategory[]>> = {
  0: ['purpose', 'discipline', 'identity'], 1: LENT, 2: LENT, 3: LENT, 5: SUMMER, 6: SUMMER, 7: SUMMER, 11: ['hope', 'wonder', 'joy'],
};
/** One mark in the Psalms can be chance. */
const MARKED_ENOUGH = 3;

/** The week before Christmas until Epiphany's eve. */
const isChristmas = (day: Date) => (day.getMonth() === 11 && day.getDate() >= 18) || (day.getMonth() === 0 && day.getDate() <= 5);

const sameSeries = (door: Door, series: DoorReader['series'][number]) => (
  door.theme ? door.theme === series.theme && (!series.type || series.type === 'personal') : door.type === series.type && (!door.subject || door.subject === series.subject)
);

/** One of their last two. */
const justRead = (door: Door, series: DoorReader['series']) => series.slice(0, 2).some((one) => sameSeries(door, one));

export function suggestDoors({ series, moods, psalms, next, leavesYear }: DoorReader, today: Date): SuggestedDoor[] {
  const mood = moods.length ? moods.reduce((sum, value) => sum + value, 0) / moods.length : null;
  const suits = mood === null ? [] : MOODS.find(({ upTo }) => mood <= upTo)?.themes ?? [];
  const month = MONTHS[today.getMonth()] ?? [];

  const weighed = DOORS.map((door): { door: SuggestedDoor; weight: number } => {
    if (next && door.theme === next.theme) {
      return { door: { ...door, why: `It goes on from ${next.after}.` }, weight: FIRST };
    }
    if (door.place === 'stable') {
      if (leavesYear || !isChristmas(today) || justRead(door, series)) return { door, weight: 0 };
      const coming = today.getMonth() === 11 && today.getDate() < 25;
      return { door: { ...door, why: coming ? 'Christmas is near.' : 'It’s Christmas.' }, weight: CHRISTMAS };
    }
    let weight = WEIGHTS[door.place];
    let why: string | undefined;
    if (door.place === 'ancient' && psalms >= MARKED_ENOUGH) {
      weight = 12 + psalms;
      why = `You’ve marked ${psalms} verses in the Psalms.`;
    }
    if (door.place === 'ark' && !series.length) {
      weight += 12;
      why = 'A good first door.';
    }
    if (door.theme && suits.includes(door.theme)) weight *= 1.5;
    if (door.theme && month.includes(door.theme)) weight *= 1.15;
    // What they have just read can wait. Older ones are welcome again.
    const ago = series.findIndex((one) => sameSeries(door, one));
    if (ago >= 0) weight *= ago < 2 ? 0.5 : ago < 4 ? 0.75 : 1;
    return { door: why ? { ...door, why } : door, weight };
  });
  return weighed
    .filter(({ weight }) => weight > 0)
    .sort((one, other) => other.weight - one.weight)
    .slice(0, DOORS_SHOWN)
    .map(({ door }) => door);
}
