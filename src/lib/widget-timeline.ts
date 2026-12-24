/**
 * Pure widget-timeline computation. NO native/zustand imports — keep this
 * module unit-testable and side-effect free. widget-bridge.ts owns the
 * native push; this module owns ALL date math.
 *
 * Vault rules in force here:
 * - deterministic-paths-must-receive-now-as-parameter: never call new Date()
 *   in this module; `now`/`forDate` are always parameters.
 * - deterministic-twin-paths-must-share-one-helper: the "now" entry and the
 *   "midnight" entry are both built by buildWidgetSharedProps.
 */
import type { Devotional, DevotionalDay } from '@/lib/store';
import { hasNothingLeftToAnnounce } from './daily-reminder-content';
import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';
import { getDaysReadToday, getTodayDay, getTodayDayNumber, hasReadTodayGlobal } from './home-devotional-state';
import { countReadDaysWithinBoundary } from './series-path';
import { copyVariationAt, drawCopy } from './variation-bag';
import { dayScripture } from './day-words';
import { deriveLockLine } from './widget-lock-line';

export type WidgetSharedProps = {
  streakCount: number;
  streakLongest: number;
  hasReadToday: boolean;
  devotionalTitle: string;
  dayTitle: string;
  /**
   * The midnight entry's line for a day that is not on the device yet, and
   * '' otherwise. dayTitle carries it for Today and Dashboard; UnfoldVerse
   * shows it in place of its empty text.
   */
  dayReadyLine: string;
  dayNumber: number;
  totalDays: number;
  scriptureReference: string;
  scriptureText: string;
  /**
   * UnfoldVerse (Lock Screen) fields. They follow the day the reader is on
   * today, so a finished reading keeps its verse and day until midnight.
   */
  lockLine: string;
  lockReference: string;
  lockDayNumber: number;
  /** Days of the series the reader has finished: the fill of the Lock Screen ring. */
  lockDaysRead: number;
  /** A day of THIS series was read today (hasReadToday counts any series). */
  lockReadToday: boolean;
  quotableLine: string;
  readingMinutes: number;
  weeklyProgress: string;
  /** 0 = Monday … 6 = Sunday, the slot in weeklyProgress that is `forDate`. */
  weekTodayIndex: number;
  nextDayTitle: string;
};

export type WidgetStateSlice = {
  streakCurrent: number;
  streakLongest: number;
  streakLastReadDate: string | null;
  readingDuration: number;
  currentDevotional: Devotional | null | undefined;
  allDevotionals: Devotional[];
};

/** 00:00:00.000 of the next local calendar day. */
export function getNextMidnight(now: Date): Date {
  const next = new Date(now);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + 1);
  return next;
}

/**
 * Which timeline entry props are for. The app pushes the entry for `now`
 * while it runs. WidgetKit shows the `midnight` entry until the app opens
 * again, and a progressive series brings its next day to the device only
 * then.
 */
export type WidgetTimelineEntry = 'now' | 'midnight';

/** The timeline's entries, in order. Every builder below maps over this. */
function timelineEntries(now: Date): { date: Date; entry: WidgetTimelineEntry }[] {
  return [
    { date: now, entry: 'now' },
    { date: getNextMidnight(now), entry: 'midnight' },
  ];
}

/**
 * What the midnight entry says for a day that is not on the device yet: the
 * day the reader is on, named as the day ahead instead of as missing. No line
 * promises that the day is ready or comes when the app opens, because for
 * some readers it does not (a lapsed subscription, a paused series). Each
 * line also reads cleanly inside the widget labels: UnfoldToday reads
 * "Today's reading: <line>." and UnfoldDashboard reads "Unfold dashboard.
 * <line>. Day N of M." Each midnight draws one line from a seeded bag.
 */
export const WIDGET_DAY_READY_LINES: readonly ((dayNumber: number) => string)[] = [
  (day) => `Time for Day ${day}`,
  (day) => `Day ${day} is up next`,
  (day) => `On to Day ${day}`,
  (day) => `You’re on Day ${day}`,
];

/**
 * What the widgets say from the morning after the last day of a series, in
 * place of a reading that is done. It promises nothing, because what comes
 * next differs by reader.
 */
export const WIDGET_SERIES_DONE_LINE = 'Ready for what’s next';

/** The passages the timeline shows, for looking their words up ahead. */
export function widgetPassages(devotional: Devotional | null | undefined, now: Date): string[] {
  return timelineEntries(now).flatMap(({ date }) => getWidgetDay(devotional, date).day?.scriptureReference ?? []);
}

/**
 * The day the widgets show. A series finished on an earlier date rests on its
 * last day, also when sync has moved `currentDay` past the end.
 */
function getWidgetDay(
  devotional: Devotional | null | undefined,
  forDate: Date,
): { day: DevotionalDay | null; dayNumber: number; isDone: boolean } {
  if (devotional && getDaysReadToday(devotional, forDate).length === 0 && hasNothingLeftToAnnounce(devotional)) {
    const dayNumber = getServerOwnedSeriesTotalDays(devotional);
    return { day: devotional.days.find((day) => day.dayNumber === dayNumber) ?? null, dayNumber, isDone: true };
  }
  return {
    day: getTodayDay(devotional, forDate),
    dayNumber: getTodayDayNumber(devotional, forDate) ?? 0,
    isDone: false,
  };
}

function dayReadyLine(devotional: Devotional, dayNumber: number, forDate: Date): string {
  return drawCopy(WIDGET_DAY_READY_LINES, copyVariationAt(devotional.id, forDate), 'widget-day-ready')(dayNumber);
}

/**
 * Build a comma-separated "1"/"0" string for M-Su of forDate's week.
 * Scans ALL devotionals (RT-WIDGETS-6): a day counts as read if any series
 * has a readAt on that calendar date.
 */
export function getWeeklyProgress(devotionals: Devotional[], forDate: Date): string {
  const dayOfWeek = forDate.getDay(); // 0=Sun, 1=Mon...
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const bits: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(forDate);
    d.setDate(d.getDate() + mondayOffset + i);
    const dateStr = d.toDateString();

    const wasRead = devotionals.some((devotional) =>
      (devotional.days ?? []).some(
        (dayItem) => dayItem.readAt && new Date(dayItem.readAt).toDateString() === dateStr
      )
    );
    bits.push(wasRead ? '1' : '0');
  }

  return bits.join(',');
}

type LockScreenProps = Pick<
  WidgetSharedProps,
  'lockLine' | 'lockReference' | 'lockDayNumber' | 'lockDaysRead' | 'lockReadToday'
>;

/**
 * The UnfoldVerse (Lock Screen) fields. The timeline and the sync fingerprint
 * both use this, so a change the widget shows always triggers a push.
 */
export function getLockScreenProps(
  devotional: Devotional | null | undefined,
  forDate: Date
): LockScreenProps {
  const { day: todayDay, dayNumber } = getWidgetDay(devotional, forDate);
  const scripture = dayScripture(todayDay);
  return {
    lockLine: deriveLockLine(scripture.text),
    lockReference: scripture.reference,
    lockDayNumber: dayNumber,
    lockDaysRead: devotional ? countReadDaysWithinBoundary(devotional) : 0,
    lockReadToday: getDaysReadToday(devotional, forDate).length > 0,
  };
}

type TodayReadingProps = Pick<
  WidgetSharedProps,
  | 'dayTitle'
  | 'dayReadyLine'
  | 'dayNumber'
  | 'scriptureReference'
  | 'scriptureText'
  | 'quotableLine'
  | 'nextDayTitle'
>;

/**
 * The UnfoldToday and UnfoldDashboard reading fields. Like the Lock Screen,
 * they name the day Today shows: finishing a reading calls `advanceDay`, so
 * `currentDay` alone is tomorrow's locked day. A day whose content is not on
 * the device yet is named by its number: the midnight entry names it as the
 * day ahead, and the entry for now says it is not here yet. A series finished
 * on an earlier date keeps the verse of its last day under a line that points ahead. The timeline and
 * the sync fingerprint both use this, so a change the widget shows triggers a
 * push. The one exception is the midnight line's text: the fingerprint holds
 * only whether it shows (getWidgetSeriesFields).
 */
export function getTodayReadingProps(
  devotional: Devotional | null | undefined,
  forDate: Date,
  entry: WidgetTimelineEntry
): TodayReadingProps {
  const { day: todayDay, dayNumber, isDone } = getWidgetDay(devotional, forDate);
  const scripture = dayScripture(todayDay);
  const nextDay = devotional?.days?.find((d) => d.dayNumber === dayNumber + 1);
  const readyLine =
    devotional && !todayDay && !isDone && entry === 'midnight' ? dayReadyLine(devotional, dayNumber, forDate) : '';
  const missingDayTitle = devotional
    ? readyLine || `Day ${dayNumber} isn’t available yet`
    : 'Start your series';
  return {
    dayTitle: isDone ? WIDGET_SERIES_DONE_LINE : todayDay?.title ?? missingDayTitle,
    dayReadyLine: readyLine,
    dayNumber,
    scriptureReference: scripture.reference,
    scriptureText: scripture.text,
    quotableLine: todayDay?.quotableLine ?? '',
    nextDayTitle: nextDay?.title ?? '',
  };
}

/**
 * The series fields the widgets show, built as the timeline builds them: the
 * reading of both entries (the day Today shows, its verse and quote, the next
 * day, and whether the midnight line for a day not on the device shows), the
 * day total, the weekly checks and the Lock Screen fields. The sync
 * fingerprint and Today's sync key both compare these, so a change the
 * widget shows triggers a push. Writing on a day does not change them.
 *
 * The midnight line turns over each day, so the fields keep only whether it
 * shows (readyLineShows), not its text, and blank the dayTitle that carries
 * it. They are a sync key, not the pushed props. A reader whose day
 * stays off the device gets no extra push each day, and the widget keeps the
 * line of its last push.
 */
export function getWidgetSeriesFields(
  devotional: Devotional | null | undefined,
  devotionals: Devotional[],
  now: Date
) {
  return {
    reading: timelineEntries(now).map(({ date, entry }) => {
      const props = getTodayReadingProps(devotional, date, entry);
      const { dayReadyLine: readyLine, ...rest } = props;
      const readyLineShows = readyLine !== '';
      return { ...rest, dayTitle: readyLineShows ? '' : props.dayTitle, readyLineShows };
    }),
    totalDays: getServerOwnedSeriesTotalDays(devotional),
    weeklyProgress: getWeeklyProgress(devotionals, now),
    lock: getLockScreenProps(devotional, now),
  };
}

/** Snapshot of widget props as they should appear AT forDate, for the timeline entry it builds. */
export function buildWidgetSharedProps(
  slice: WidgetStateSlice,
  forDate: Date,
  entry: WidgetTimelineEntry
): WidgetSharedProps {
  const devotional = slice.currentDevotional;

  const hasReadToday = hasReadTodayGlobal({
    streakLastReadDate: slice.streakLastReadDate,
    now: forDate,
  });

  const reading = getTodayReadingProps(devotional, forDate, entry);
  return {
    streakCount: slice.streakCurrent,
    streakLongest: slice.streakLongest,
    hasReadToday,
    devotionalTitle: devotional?.title ?? 'Unfold',
    dayTitle: reading.dayTitle,
    dayReadyLine: reading.dayReadyLine,
    dayNumber: reading.dayNumber,
    totalDays: getServerOwnedSeriesTotalDays(devotional),
    scriptureReference: reading.scriptureReference,
    scriptureText: reading.scriptureText,
    ...getLockScreenProps(devotional, forDate),
    quotableLine: reading.quotableLine,
    readingMinutes: slice.readingDuration,
    weeklyProgress: getWeeklyProgress(slice.allDevotionals, forDate),
    weekTodayIndex: (forDate.getDay() + 6) % 7,
    nextDayTitle: reading.nextDayTitle,
  };
}

/**
 * Two-entry timeline: current state now + recomputed state at next midnight,
 * so WidgetKit flips "read today" off at 00:00 without the app running
 * (RT-WIDGETS-5). Streak count intentionally stays as-last-synced; streak
 * reconciliation is app-side.
 */
export function buildWidgetTimelineEntries(
  slice: WidgetStateSlice,
  now: Date
): { date: Date; props: WidgetSharedProps }[] {
  return timelineEntries(now).map(({ date, entry }) => ({
    date,
    props: buildWidgetSharedProps(slice, date, entry),
  }));
}
