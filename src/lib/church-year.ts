import VERSES from '@/constants/year-verses.json';
import type { YearChoice } from './church-year-choice';

/**
 * The church year, worked out from the date alone: no network, nothing stored.
 * A day is a whole number, counted in UTC, so a clock change never moves one.
 */

const DAY_MS = 86_400_000;
export const DAYS_IN_RING = 365;

export interface YearDay {
  n: number;
  /** "Ash Wednesday", "Day 3 of Easter", or the weekday where nothing is kept. */
  name: string;
  verse: string;
  reference: string;
  /** How tall its light stands in the circle: 0 to 1. */
  height: number;
  /** It carries a light at its end. */
  feast: boolean;
}

export const dayNumber = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) / DAY_MS;
/** The day it is where the reader is. */
export const dayOfDate = (date: Date): number => dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate());

function partsOf(n: number) {
  const date = new Date(n * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay() };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'] as const;
const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** "December 25". */
export function dateName(n: number): string {
  const { month, day } = partsOf(n);
  return `${MONTHS[month - 1]} ${day}`;
}

/** Easter in Catholic and Protestant churches (the Gregorian reckoning of Meeus, Jones and Butcher). */
export function westernEaster(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const sum = h + l - 7 * m + 114;
  return dayNumber(year, Math.floor(sum / 31), (sum % 31) + 1);
}

/** Easter in Orthodox churches: the Julian reckoning, as a date of the calendar on the wall. */
export function easternEaster(year: number): number {
  const d = (19 * (year % 19) + 15) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const sum = d + e + 114;
  const behind = Math.floor(year / 100) - Math.floor(year / 400) - 2;
  return dayNumber(year, Math.floor(sum / 31), (sum % 31) + 1) + behind;
}

export const easterOf = (year: number, easter: YearChoice['easter']): number => (easter === 'eastern' ? easternEaster : westernEaster)(year);
/** The next Easter, or today's. */
export function nextEaster(today: number, easter: YearChoice['easter']): number {
  const { year } = partsOf(today);
  const own = easterOf(year, easter);
  return own >= today ? own : easterOf(year + 1, easter);
}

type Feast = keyof typeof VERSES.days;
type Pool = Exclude<keyof typeof VERSES, 'days'>;
const QUIET = 0.13;
const QUIET_SUNDAY = 0.2;

const feast = (n: number, name: string, key: Feast, height: number, carries = true): YearDay => {
  const [reference, verse] = VERSES.days[key];
  return { n, name, verse, reference, height, feast: carries };
};
/** `into` is how many days into its season it is, so no verse comes twice until all have been. */
const day = (n: number, name: string, pool: Pool, into: number, height: number): YearDay => {
  const [reference, verse] = VERSES[pool][into % VERSES[pool].length];
  return { n, name, verse, reference, height, feast: false };
};

function kept(n: number, eastern: boolean): YearDay {
  const { year, month, day: date, weekday } = partsOf(n);
  const christmas = dayNumber(year, 12, 25);
  if (n === christmas) return feast(n, 'Christmas Day', 'christmas', 1);
  if (month === 1 && date === 6) return feast(n, eastern ? 'Theophany' : 'Epiphany', 'epiphany', 0.8);
  if (n > christmas || (month === 1 && date < 6)) {
    const into = n > christmas ? n - christmas : date + 6;
    return day(n, `The ${NTH[into + 1]} day of Christmas`, 'christmas', into - 1, 0.62 - 0.02 * into);
  }

  // The fourth Sunday before Christmas, or the forty days before it.
  const advent = eastern ? dayNumber(year, 11, 15) : christmas - (partsOf(christmas).weekday || 7) - 21;
  if (n >= advent) {
    const into = n - advent;
    if (eastern) return into === 0 ? feast(n, 'The Nativity Fast begins', 'adventSunday', 0.41) : day(n, 'The Nativity Fast', 'advent', into - 1, 0.22 + (0.3 * into) / 40);
    const week = 1 + Math.floor(into / 7);
    if (into === 0) return feast(n, 'First Sunday of Advent', 'adventSunday', 0.41);
    return day(n, weekday === 0 ? `${capital(NTH[week])} Sunday of Advent` : `The ${NTH[week]} week of Advent`, 'advent', into - 1, 0.2 + 0.09 * week + (weekday === 0 ? 0.12 : 0));
  }

  const easter = easterOf(year, eastern ? 'eastern' : 'western');
  const lent = easter - (eastern ? 48 : 46);
  const left = easter - n;
  if (n >= lent && left > 7) {
    const into = n - lent;
    if (into === 0) return feast(n, eastern ? 'Clean Monday' : 'Ash Wednesday', 'ash', 0.42);
    if (eastern && left === 8) return day(n, 'Lazarus Saturday', 'lent', into - 1, 0.34);
    const height = 0.12 + (0.16 * into) / 40;
    if (!eastern && weekday === 0) return day(n, `${capital(NTH[Math.ceil(into / 7)])} Sunday in Lent`, 'lent', into - 1, height + 0.18);
    // Sundays are not counted among the forty in the West.
    const count = eastern ? into + 1 : into + 1 - Math.floor((into + 3) / 7);
    return day(n, `Day ${count} of Lent`, 'lent', into - 1, height);
  }
  if (left === 7) return feast(n, 'Palm Sunday', 'palm', 0.6);
  if (left === 3) return feast(n, eastern ? 'Holy Thursday' : 'Maundy Thursday', 'thursday', 0.4, false);
  // The light goes down on these two.
  if (left === 2) return feast(n, 'Good Friday', 'friday', 0.05);
  if (left === 1) return feast(n, 'Holy Saturday', 'saturday', 0.03, false);
  if (left > 0 && left < 7) return day(n, `${WEEKDAYS[weekday]} of Holy Week`, 'holy', 6 - left, 0.34 - 0.03 * (7 - left));

  const since = n - easter;
  if (since === 0) return feast(n, eastern ? 'Pascha' : 'Easter Sunday', 'easter', 1);
  if (since === 39) return feast(n, 'Ascension Day', 'ascension', 0.7);
  if (since === 49) return feast(n, 'Pentecost', 'pentecost', 0.9);
  if (since > 0 && since < 49) return day(n, `Day ${since + 1} of Easter`, 'easter', since - 1, 0.62 - (0.22 * since) / 49);
  return day(n, 'Ordinary time', 'ordinary', n, weekday === 0 ? QUIET_SUNDAY : QUIET);
}

/** What a day is, for someone who keeps the year this way. */
export function yearDay(n: number, { keep, easter }: YearChoice): YearDay {
  const own = kept(n, easter === 'eastern');
  if (keep === 'every') return own;
  if (keep === 'two' && own.height === 1) return own;
  return day(n, WEEKDAYS[partsOf(n).weekday], 'ordinary', n, QUIET);
}

export interface RingLabel { name: string; at: number }
export interface YearRing {
  /** The first and last day the ring can be turned to, from today. */
  from: number;
  to: number;
  /** One for each slot of the ring; slot 0 is today. */
  heights: number[];
  /** The days with a light at their end: how far from today, and how tall. */
  feasts: { at: number; height: number }[];
  /** The names that stand around it, each at a day counted from today. */
  labels: RingLabel[];
}

/** What stays behind today in the ring, so what has just been can still be turned back to. */
const BEHIND = 40;
const within = (at: number, { from, to }: { from: number; to: number }) => at >= from && at <= to;

export const slotOf = (at: number): number => ((at % DAYS_IN_RING) + DAYS_IN_RING) % DAYS_IN_RING;

/**
 * The 365 days the ring holds. Easter moves by up to five weeks, so a plain
 * year can hold it twice or not at all; the ring begins a little earlier or
 * later so that there is always one.
 */
export function yearRing(today: number, choice: YearChoice): YearRing {
  const { year } = partsOf(today);
  const easters = [year - 1, year, year + 1].map((one) => easterOf(one, choice.easter) - today);
  let from = -BEHIND;
  const inside = easters.filter((at) => within(at, { from, to: from + DAYS_IN_RING - 1 }));
  if (inside.length !== 1) {
    const last = Math.max(...easters.filter((at) => at < 0));
    from = inside.length === 0 ? last : last + 1;
  }
  // A leap year is a day longer than the ring, which can leave Christmas just before its first day.
  if (yearDay(today + from - 1, { keep: 'two', easter: choice.easter }).name === 'Christmas Day' && partsOf(today + from + DAYS_IN_RING).month === 12 && partsOf(today + from + DAYS_IN_RING).day === 25) from -= 1;
  const to = from + DAYS_IN_RING - 1;
  const heights = new Array<number>(DAYS_IN_RING);
  const feasts: YearRing['feasts'] = [];
  for (let at = from; at <= to; at += 1) {
    const one = yearDay(today + at, choice);
    heights[slotOf(at)] = one.height;
    if (one.feast) feasts.push({ at, height: one.height });
  }
  return { from, to, heights, feasts, labels: namesAround(today, choice, from, to) };
}

/** Names closer together than this would touch (days). */
const APART = 17;

/** Each season's name in its middle, or in what the ring holds of it, unless another name stands there. */
function namesAround(today: number, { keep, easter }: YearChoice, from: number, to: number): RingLabel[] {
  if (keep === 'none') return [];
  const { year } = partsOf(today);
  const eastern = easter === 'eastern';
  const names: RingLabel[] = [];
  /** A season from `first` to `last`, with its name at `middle`, all counted from its great day. */
  const name = (word: string, greatDay: (one: number) => number, first: number, middle: number, last: number) => {
    const places = [year - 1, year, year + 1].flatMap((one) => {
      const great = greatDay(one) - today;
      const start = Math.max(from, great + first);
      const end = Math.min(to, great + last);
      if (start > end) return [];
      const at = Math.min(end, Math.max(start, great + middle));
      return [{ at, off: Math.abs(at - great - middle) }];
    }).sort((a, b) => a.off - b.off || Math.abs(a.at) - Math.abs(b.at));
    const free = places.find(({ at }) => names.every((other) => {
      const between = slotOf(at - other.at);
      return Math.min(between, DAYS_IN_RING - between) >= APART;
    }));
    if (free) names.push({ name: word, at: free.at });
  };
  const christmas = (one: number) => dayNumber(one, 12, 25);
  const easterDay = (one: number) => easterOf(one, easter);
  const all = keep === 'every';
  name('Christmas', christmas, 0, all ? 5 : 0, all ? 12 : 0);
  name(eastern ? 'Pascha' : 'Easter', easterDay, 0, all ? 9 : 0, all ? 40 : 0);
  if (!all) return names;
  name('Pentecost', easterDay, 49, 50, 56);
  name('Lent', easterDay, eastern ? -48 : -46, -27, -8);
  name('Advent', christmas, eastern ? -40 : -27, eastern ? -22 : -18, -1);
  return names;
}
