/**
 * What happens when someone comes back after days away: one of four welcomes
 * over Today, and kinder words on Today itself for the rest of that day. Time
 * away never counts against a reader, so nothing here is ever said as a number.
 * It is kept on this phone and never synced.
 */
import { create } from 'zustand';
import type { WelcomePlace } from '@/components/welcome/welcome-touch';
import { mmkvStorage } from '@/lib/mmkv-storage';

export const WELCOME_BACK_KEY = 'welcome-back';

/**
 * The welcomes. Each is one verse and one thing to do with a thumb;
 * `components/welcome/scenes` draws them and `welcome-touch` says what a touch does.
 */
export const WELCOMES = {
  /** The stars turned while they were away. A finger brings their own ones home. */
  sky: { ask: 'Turn the sky with your finger.', verse: '“He calls each one by name … not one of them is missing.”', from: 'Isaiah 40:26' },
  /** They take a few steps, and a light runs out of the house to meet them. */
  road: { ask: 'Hold to walk.', verse: '“But while he was still in the distance, his father saw him and was filled with compassion.”', from: 'Luke 15:20' },
  /** The ember never went out. Held close, it burns again. */
  wick: { ask: 'Hold close to the light.', verse: '“… a smoldering wick He will not extinguish.”', from: 'Isaiah 42:3' },
  /** What they read went on growing. */
  field: { ask: 'Run your hand through the field.', verse: '“Night and day he sleeps and wakes, and the seed sprouts and grows, though he knows not how.”', from: 'Mark 4:27' },
} as const;
export type Welcome = keyof typeof WELCOMES;
export const ALL_WELCOMES = Object.keys(WELCOMES) as Welcome[];

/** How long someone was away, as the welcomes see it. */
export type Away = 'days' | 'weeks' | 'months';
/** The first day of each. Anyone back sooner finds Today as it always is. */
const FROM_DAYS: Record<Away, number> = { days: 3, weeks: 14, months: 60 };
/** The welcomes that suit it best. */
export const SUITS: Record<Away, readonly Welcome[]> = {
  days: ['wick', 'field'],
  weeks: ['sky', 'field'],
  months: ['road', 'sky'],
};

export function awayFor(days: number): Away | null {
  if (!(days >= FROM_DAYS.days)) return null;
  if (days >= FROM_DAYS.months) return 'months';
  return days >= FROM_DAYS.weeks ? 'weeks' : 'days';
}

/** The same as a share, for the drawings: the longer it was, the more there is to see. */
const RICHER = [[3, 0.2], [21, 0.6], [90, 1]] as const;
export function goneFor(days: number): number {
  const next = RICHER.findIndex(([from]) => days < from);
  if (next === 0) return RICHER[0][1];
  if (next < 0) return 1;
  const [[from, less], [to, more]] = [RICHER[next - 1], RICHER[next]];
  return less + ((more - less) * (days - from)) / (to - from);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const calendarDay = (date: Date) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);

/**
 * One of the welcomes that suit this long, at random. None comes back until all
 * of them have been seen, so a time whose own ones are used up borrows another.
 */
export function pickWelcome({ away, seen, hasStars, random = Math.random }: {
  away: Away;
  /** Oldest first. */
  seen: readonly Welcome[];
  /** The sky needs a star to bring home. */
  hasStars: boolean;
  random?: () => number;
}): Welcome {
  const possible = ALL_WELCOMES.filter((welcome) => hasStars || welcome !== 'sky');
  let fresh = possible.filter((welcome) => !seen.includes(welcome));
  if (!fresh.length) fresh = possible.filter((welcome) => welcome !== seen.at(-1));
  const fitting = fresh.filter((welcome) => SUITS[away].includes(welcome));
  const from = fitting.length ? fitting : fresh;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}

/** What is remembered once a welcome has been seen. A new round begins with the last one of the old. */
export function withSeen(seen: readonly Welcome[], welcome: Welcome): Welcome[] {
  return seen.includes(welcome) ? [welcome] : [...seen, welcome];
}

interface Kept {
  /** The calendar day the app was last open. */
  here: number | null;
  seen: Welcome[];
  /** The last return worth a welcome, and the day it was. */
  back: { on: number; days: number } | null;
}

function read(): Kept {
  try {
    const kept = JSON.parse((mmkvStorage.getItem(WELCOME_BACK_KEY) as string | null) ?? '{}') as Partial<Kept> | null;
    const back = kept?.back;
    return {
      here: typeof kept?.here === 'number' ? kept.here : null,
      seen: Array.isArray(kept?.seen) ? kept.seen.filter((one) => ALL_WELCOMES.includes(one)) : [],
      back: back && typeof back.on === 'number' && typeof back.days === 'number' ? { on: back.on, days: back.days } : null,
    };
  } catch {
    return { here: null, seen: [], back: null };
  }
}

const keep = (kept: Kept) => mmkvStorage.setItem(WELCOME_BACK_KEY, JSON.stringify(kept));

/** Someone who goes elsewhere first is not stopped later: the welcome waits this long for Today (ms). */
const WAITS = 60_000;

/** The welcome being shown, with what it needs from Today. */
export interface WelcomeShown {
  welcome: Welcome;
  gone: number;
  /** The reader's first name, where they gave one. */
  name: string;
  /** Where Today's horizon and stars are. */
  place: WelcomePlace;
}

interface WelcomeBackState {
  back: Kept['back'];
  /** Until when a welcome may still begin. */
  until: number;
  shown: WelcomeShown | null;
}

export const useWelcomeBack = create<WelcomeBackState>(() => ({ back: read().back, until: 0, shown: null }));

/** The app is open: today is a day the reader was here. */
export function noteHere(lastReadAt: string | null | undefined, now = new Date()): void {
  const kept = read();
  const today = calendarDay(now);
  if (kept.here === today) return;
  const lastRead = lastReadAt ? calendarDay(new Date(lastReadAt)) : NaN;
  // A reading done on another device was a day here too.
  const last = Math.max(kept.here ?? -Infinity, Number.isFinite(lastRead) ? lastRead : -Infinity);
  const days = Number.isFinite(last) ? today - last : 0;
  const back = awayFor(days) ? { on: today, days } : kept.back;
  keep({ ...kept, here: today, back });
  if (back !== kept.back) useWelcomeBack.setState({ back, until: now.getTime() + WAITS });
}

/** Today is in front and nothing stands in the way. */
export function beginWelcome({ name, place, now = new Date(), random }: {
  name: string;
  place: WelcomePlace;
  now?: Date;
  random?: () => number;
}): void {
  const { back, until, shown } = useWelcomeBack.getState();
  const away = back && awayFor(back.days);
  if (!away || shown || now.getTime() >= until) return;
  const kept = read();
  const welcome = pickWelcome({ away, seen: kept.seen, hasStars: place.stars.length > 0, random });
  keep({ ...kept, seen: withSeen(kept.seen, welcome) });
  useWelcomeBack.setState({ until: 0, shown: { welcome, gone: goneFor(back.days), name, place } });
}

/** It is over, or it is not to come: a screen reader is on. */
export const endWelcome = () => useWelcomeBack.setState({ until: 0, shown: null });

/** For trying them out: as if the reader had been away this long. */
export const pretendAway = (days: number, now = new Date()) =>
  useWelcomeBack.setState({ back: { on: calendarDay(now), days }, until: now.getTime() + WAITS, shown: null });

/** Everything was erased. */
export const forgetReturn = () => useWelcomeBack.setState({ back: null, until: 0, shown: null });

/** How long the reader was away, on the day they came back. Null on every other day. */
export function useBackFrom(now: Date): Away | null {
  const back = useWelcomeBack((state) => state.back);
  return back && back.on === calendarDay(now) ? awayFor(back.days) : null;
}

/** "31 days read, all still yours". What stands where a lost streak would leave a gap. */
export function stillYours(daysRead: number): string | null {
  if (daysRead < 1) return null;
  return daysRead === 1 ? '1 day read, still yours' : `${daysRead} days read, all still yours`;
}
