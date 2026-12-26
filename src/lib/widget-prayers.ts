import { prayerDay } from './prayed-today';
import { lampSeed } from './prayer-wall';
import type { Prayer } from './prayers';

/** One prayer as the widget "Prayer lights" gets it. */
export type PrayerLight = {
  id: string;
  /** The start of the prayer, or nothing while the journal is locked. */
  words: string;
  /** The day it was written, or answered, as yyyy-MM-dd. */
  day: string;
  isAnswered?: true;
  /** What its window shows, the same as on the wall in the app: hills, mountains or the sea. */
  morning?: number;
};

/** What a tap on a lamp changes. The widget keeps it, and the app takes it over. */
export type PrayedToday = {
  prayedOn?: string;
  /** The ids of the prayers prayed for on that day. */
  prayed?: string[];
};

export type PrayersProps = PrayedToday & {
  /** In the order of the wall: open prayers first, then answered ones. */
  lights: PrayerLight[];
  /** The reader is through the welcome, so the widget may lead past it. */
  canOpen: boolean;
};

/** Two lines of the largest widget hold less than this. */
const MOST_LETTERS = 80;
/** Each widget has nine places at most, and open prayers take turns in them. */
const MOST_OPEN = 200;
const MOST_ANSWERED = 9;

export function dayKey(moment: Date): string {
  return Number.isNaN(moment.getTime()) ? '' : prayerDay(moment);
}

/**
 * `prayed` are the prayers prayed for on the day `today`, on the widget or in the app.
 */
export function prayersProps(
  prayers: readonly Prayer[],
  { isPrivate, canOpen, today, prayed }: { isPrivate: boolean; canOpen: boolean; today: string; prayed: readonly string[] },
): PrayersProps {
  const open = prayers.filter((prayer) => !prayer.isAnswered).slice(0, MOST_OPEN);
  const answered = prayers.filter((prayer) => prayer.isAnswered).slice(0, MOST_ANSWERED);
  const known = new Set(open.map(({ id }) => id));
  const bright = prayed.filter((id) => known.has(id));
  return {
    canOpen,
    lights: [...open, ...answered].map(({ id, text, isAnswered, answeredAt, createdAt }) => ({
      id,
      words: isPrivate ? '' : startOf(text),
      day: dayKey(new Date((isAnswered && answeredAt) || createdAt)),
      // iOS stores the props as a property list, so what isn't so has no key.
      ...(isAnswered && { isAnswered, morning: Math.floor(lampSeed(id)) % 3 }),
    })),
    ...(bright.length > 0 && { prayedOn: today, prayed: bright }),
  };
}

function startOf(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  // By whole characters, so that an emoji isn't cut in half.
  const letters = Array.from(line);
  if (letters.length <= MOST_LETTERS) return line;
  const cut = letters.slice(0, MOST_LETTERS).join('');
  const end = cut.lastIndexOf(' ');
  return `${(end > 0 ? cut.slice(0, end) : cut).trimEnd()}…`;
}
