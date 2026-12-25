import {
  AFTER_SERIES_PICK_BODIES,
  AFTER_SERIES_PICK_TITLES,
  FIRST_DAY_BODIES,
  FIRST_DAY_TITLES,
  IDLE_BODIES,
  IDLE_TITLES,
  NEXT_DAY_BODIES,
  NEXT_DAY_TITLES,
  OVERDUE_BODIES,
  OVERDUE_TITLES,
  PAST_END_BODIES,
  PAUSED_NO_SERIES_BODIES,
  PAUSED_SERIES_BODIES,
  PAUSED_TITLES,
} from '@/constants/reading-reminder-messages';
import { PASSAGE_REMINDERS } from '@/constants/passage-reminders';
import { getStoredNextPick, isFirstDaysSeries, isFirstReadingRow } from './auto-trial-series';
import { isSeriesComplete } from './book-of-seasons';
import { getDaysLeftUnread } from './devotional-day-access';
import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';
import { policyForSeriesDays, type PremiumAccessPolicy } from './premium-access-policy';
import type { Devotional, DevotionalDay } from './store';
import { copyVariationAt, dayIndexFor, drawCopy, type CopyVariation } from './variation-bag';
import { dayScripture } from './day-words';
import { deriveLockLine } from './widget-lock-line';

export interface DailyReminderContentInput {
  currentDevotional: Devotional | null | undefined;
  premiumPolicy: PremiumAccessPolicy;
  now?: Date;
  /** The install's copy seed (copySeed()), so two readers draw different lines. */
  seed: string;
}

export interface DailyReminderFingerprintInput {
  reminderTime?: string | null;
  dailyReminderEnabled?: boolean;
  currentDevotional: Devotional | null | undefined;
  premiumPolicy: PremiumAccessPolicy;
  pushRegistered?: boolean;
  /** A read today changes the schedule (see buildDailyReminderSchedule). */
  readToday?: boolean;
}

export type DailyReminderOwner = 'local' | 'server';

/**
 * How many days ahead the morning reminder is pre-rolled. Same horizon as
 * the check-ins (check-in-schedule.ts), and the same budget: two check-in
 * slots plus this stay well inside the 64 pending requests iOS keeps, with
 * room for the act reminder and the trial-ending notice.
 */
export const DAILY_REMINDER_HORIZON_DAYS = 14;

export interface BuildDailyReminderScheduleArgs {
  clock: { hour: number; minute: number };
  owner: DailyReminderOwner;
  /** The reader finished a reading today, so today's slot stays quiet. */
  readToday: boolean;
  /** When the reader last finished a day of the current series, if ever. */
  lastReadAt: Date | null;
  now: Date;
  horizonDays?: number;
}

/**
 * The mornings the local reminder fires, soonest first: one dated request
 * per day, built the same way as the check-ins.
 *
 * A DAILY trigger cannot skip one occurrence, and a one-shot leaves nothing
 * behind once it fires. A dated horizon does both jobs: it skips today when
 * the reader already read (the reminder would otherwise announce a day the
 * app keeps locked until tomorrow), and every later morning stays queued
 * until an open or the BGAppRefresh task rolls it forward.
 *
 * When the server owns the slot, it owns one morning: the one on which the
 * day after the latest read opens, which its ready push takes. Every other
 * morning stays local, so one ignored push no longer silences the reminder.
 * That morning is anchored to the read, not to `now`, so a refill two days
 * later keeps today.
 *
 * The anchor matches the backend's ready-push send time (push-timing.ts,
 * readyPushSendAt) in the normal case, where the next day generates
 * overnight. When the push lands on a later morning, that morning gets two
 * banners: the local one here, and the server's, because the profile flag
 * says the local queue does not hold the handed-off morning. That happens
 * when generation slips past the morning the day opens, when a resumed
 * series has no recent read, or when the owner is 'server' with no read in
 * the series yet (`lastReadAt` null, so nothing is skipped). These are
 * failure paths; skipping more mornings to cover them would bring back the
 * silence this horizon exists to end.
 *
 * Dates are absolute instants built from the device's zone at `now`. The
 * callers rewrite the horizon when that zone changes (see
 * `withDeviceTimezone` in daily-reminder-sync.ts).
 */
export function buildDailyReminderSchedule({
  clock,
  owner,
  readToday,
  lastReadAt,
  now,
  horizonDays = DAILY_REMINDER_HORIZON_DAYS,
}: BuildDailyReminderScheduleArgs): Date[] {
  const serverMorning = owner === 'server' && lastReadAt
    ? new Date(lastReadAt.getFullYear(), lastReadAt.getMonth(), lastReadAt.getDate() + 1).toDateString()
    : null;
  const dates: Date[] = [];

  for (let offset = 0; offset < horizonDays; offset += 1) {
    const fireAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    fireAt.setHours(clock.hour, clock.minute, 0, 0);
    if (fireAt.getTime() <= now.getTime()) continue;
    if (offset === 0 && readToday) continue;
    if (fireAt.toDateString() === serverMorning) continue;
    dates.push(fireAt);
  }

  return dates;
}

export interface DailyReminderOwnerInput {
  currentDevotional: Devotional | null | undefined;
  premiumPolicy: PremiumAccessPolicy;
  /** The backend holds an Expo push token for this device. */
  pushRegistered: boolean;
}

/**
 * Who fires the morning the next day opens.
 *
 * A local reminder bakes its copy at schedule time. When the next day is not
 * on the device yet (the normal bedtime state for a progressive series) that
 * copy can only say "your next reading is waiting". The server generates
 * that day overnight and knows its quotable line, so when it can reach the
 * device its ready push takes that one morning. The server pushes only when
 * a day finishes generating, so every later morning stays local
 * (buildDailyReminderSchedule): the local queue is the only guaranteed
 * channel, and its copy is specific whenever the day is already on device.
 */
export function getDailyReminderOwner({
  currentDevotional,
  premiumPolicy,
  pushRegistered,
}: DailyReminderOwnerInput): DailyReminderOwner {
  if (!pushRegistered) return 'local';
  if (!currentDevotional) return 'local';
  if (policyForSeriesDays(premiumPolicy, currentDevotional) !== 'granted') return 'local';
  if (getCurrentReminderDay(currentDevotional)) return 'local';
  const nextDayNumber = Math.max(1, currentDevotional.currentDay || 1);
  const inSeries = nextDayNumber <= getServerOwnedSeriesTotalDays(currentDevotional);
  return inSeries ? 'server' : 'local';
}

export interface DailyReminderContent {
  title: string;
  body: string;
  /** The Bible passage the reminder names, which a tap opens. */
  passage?: { bookId: number; chapter: number; verse: number };
}

function getCurrentReminderDay(devotional: Devotional | null | undefined): DevotionalDay | null {
  if (!devotional) return null;
  return devotional.days.find((day) => day.dayNumber === devotional.currentDay) ?? null;
}

// iOS shows about four lines of body when the reader expands a banner and
// two when it is collapsed. 150 characters keeps a long "act" readable
// without the OS cutting it mid-sentence.
export const MAX_NOTIFICATION_BODY = 150;

/** Trims and cuts notification copy at a word boundary with an ellipsis. */
export function truncateNotificationBody(text: string, max = MAX_NOTIFICATION_BODY): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = trimmed.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`;
}

function truncateBody(text: string, maxLength = 100): string {
  return truncateNotificationBody(text, maxLength);
}

/**
 * Bible reading and a renewal invitation, with no claim that anything is
 * being written. Only a reader whose series still has days ahead gets lines
 * that name it and say it goes on.
 */
function pausedContent(variation: CopyVariation, seriesAhead: boolean): DailyReminderContent {
  return {
    title: drawCopy(PAUSED_TITLES, variation, 'reminder-paused-title'),
    body: seriesAhead
      ? drawCopy(PAUSED_SERIES_BODIES, variation, 'reminder-paused-series-body')
      : drawCopy(PAUSED_NO_SERIES_BODIES, variation, 'reminder-paused-body'),
  };
}

function passageContent(variation: CopyVariation): DailyReminderContent {
  const { title, body, bookId, chapter, verse } = drawCopy(PASSAGE_REMINDERS, variation, 'reminder-passage');
  return { title, body, passage: { bookId, chapter, verse } };
}

/** Day 1 is unread, on the device or not: no claim of a return or of earlier progress. */
function firstDayContent(variation: CopyVariation, series: string): DailyReminderContent {
  return {
    title: drawCopy(FIRST_DAY_TITLES, variation, 'reminder-first-day-title'),
    body: drawCopy(FIRST_DAY_BODIES, variation, 'reminder-first-day-body')(1, series),
  };
}

/**
 * Six days without a read, first missed day first, then round again. The reading
 * speaks for itself on two of them; the plain lines between keep one sentence
 * from coming round more than three times in the 14-day horizon.
 */
const RETURN_TURNS = ['verse', 'plain', 'line', 'plain', 'plain', 'plain'] as const;

/**
 * What the reading says to a reader who has not opened it for `daysLeft`
 * days, or null on a day that belongs to the plain lines. The day it opened
 * already led with the quotable line, so the first missed day turns to the
 * passage. Only words that sit on the card of an unread day: the questions
 * and the act are written to the reader's own life, and stay off a lock screen.
 */
function readingInItsOwnWords(day: DevotionalDay, daysLeft: number): DailyReminderContent | null {
  const turn = RETURN_TURNS[(daysLeft - 1) % RETURN_TURNS.length];
  const { text, reference } = dayScripture(day);
  const verse = deriveLockLine(text);
  if (turn === 'verse' && verse && reference) {
    return { title: day.title, body: `${verse} (${reference})` };
  }
  if (turn === 'line' && day.quotableLine) return { title: day.title, body: truncateBody(day.quotableLine) };
  return null;
}

/**
 * Nothing in this series is left to announce. Usually every day is read.
 * `advanceDay` stops at the last day, so `currentDay` can still name a reading
 * that is done; past the total covers a pointer that sync moved on. Either can
 * come with an earlier read missing on this phone.
 */
export function hasNothingLeftToAnnounce(devotional: Devotional): boolean {
  if (isSeriesComplete(devotional)) return true;
  const totalDays = getServerOwnedSeriesTotalDays(devotional);
  if (totalDays <= 0) return false;
  if (devotional.currentDay > totalDays) return true;
  return devotional.currentDay === totalDays && Boolean(getCurrentReminderDay(devotional)?.isRead);
}

/** The local day of the latest read in the series, as a day index, or null before the first. */
function getLatestReadDay(devotional: Devotional | null | undefined): number | null {
  const latest = (devotional?.days ?? []).reduce((time, day) => (
    day.isRead ? Math.max(time, Date.parse(day.readAt ?? '') || 0) : time
  ), 0);
  return latest > 0 ? dayIndexFor(new Date(latest)) : null;
}

/**
 * After the last day. The first morning names the series already picked for
 * this reader, which Today offers, and every second morning after it does the
 * same. The mornings between ask for nothing in particular.
 */
function finishedContent(devotional: Devotional, variation: CopyVariation): DailyReminderContent {
  const pick = isSeriesComplete(devotional) ? getStoredNextPick(devotional) : null;
  const daysSince = variation.dayIndex - (getLatestReadDay(devotional) ?? variation.dayIndex - 1);
  if (pick && daysSince % 2 !== 0) {
    return {
      title: drawCopy(AFTER_SERIES_PICK_TITLES, variation, 'reminder-pick-title')(pick.themeName),
      body: drawCopy(AFTER_SERIES_PICK_BODIES, variation, 'reminder-pick-body')(pick.suggestedLength),
    };
  }
  return { title: devotional.title, body: drawCopy(PAST_END_BODIES, variation, 'reminder-past-end-body') };
}

/**
 * Copy for the reminder that fires at `now`. Each pre-rolled occurrence
 * passes its own fire date, so it draws that day's lines from the bag.
 */
export function getDailyReminderContent({
  currentDevotional,
  premiumPolicy,
  now = new Date(),
  seed,
}: DailyReminderContentInput): DailyReminderContent {
  const currentDay = getCurrentReminderDay(currentDevotional);
  const variation = copyVariationAt(seed, now);

  // No active devotional
  if (!currentDevotional) {
    if (premiumPolicy === 'denied') return pausedContent(variation, false);

    return {
      title: drawCopy(IDLE_TITLES, variation, 'reminder-idle-title'),
      body: drawCopy(IDLE_BODIES, variation, 'reminder-idle-body'),
    };
  }

  if (hasNothingLeftToAnnounce(currentDevotional)) {
    // The first reading and the first three days are free, so this reader may never have had Premium to renew.
    if (premiumPolicy === 'denied' && (isFirstReadingRow(currentDevotional) || isFirstDaysSeries(currentDevotional))) {
      return passageContent(variation);
    }
    // The paused lines name no series here, so none says this one goes on.
    if (premiumPolicy === 'denied') return pausedContent(variation, false);
    return finishedContent(currentDevotional, variation);
  }

  // Existing generated readings should remain specific and useful. Churned users
  // may still have a readable day in their local store; the misleading case is
  // a missing next day, not already-generated content.
  if (currentDay) {
    const daysLeft = getDaysLeftUnread(currentDevotional, currentDay, now);

    if (daysLeft > 0) {
      const ownWords = readingInItsOwnWords(currentDay, daysLeft);
      if (ownWords) return ownWords;
      // An overdue Day 1 was never read, so there is nothing to return to.
      if (currentDay.dayNumber <= 1) return firstDayContent(variation, currentDevotional.title);
      return {
        title: drawCopy(OVERDUE_TITLES, variation, 'reminder-overdue-title'),
        body: drawCopy(OVERDUE_BODIES, variation, 'reminder-overdue-body')(currentDay.dayNumber, currentDevotional.title),
      };
    }

    if (currentDay.quotableLine) {
      return {
        title: currentDay.title,
        body: truncateBody(currentDay.quotableLine),
      };
    }

    if (currentDay.scriptureReference) {
      return {
        title: currentDay.title,
        body: `Today's reading: ${currentDay.scriptureReference}`,
      };
    }

    return { title: currentDay.title, body: 'Your next reading is waiting.' };
  }

  // The next day is not on device yet. This is the NORMAL state at bedtime:
  // today's reading is done, tomorrow's is generated overnight and only
  // arrives when the app next opens. The reminder is baked into the OS at
  // schedule time, so "being prepared — check back soon" fired every morning
  // on a day that was already waiting. Name the day instead and let the app
  // fetch it on open.
  const nextDayNumber = Math.max(1, currentDevotional.currentDay || 1);
  const totalDays = getServerOwnedSeriesTotalDays(currentDevotional);

  // Premium-denied users should never see generation or "next day is being
  // prepared" copy. That implies work is happening when the series is paused.
  if (policyForSeriesDays(premiumPolicy, currentDevotional) === 'denied') return pausedContent(variation, true);

  if (nextDayNumber === 1) return firstDayContent(variation, currentDevotional.title);
  const inSeries = nextDayNumber <= totalDays;
  return {
    title: inSeries
      ? drawCopy(NEXT_DAY_TITLES, variation, 'reminder-next-title')(nextDayNumber, currentDevotional.title)
      : currentDevotional.title,
    body: drawCopy(NEXT_DAY_BODIES, variation, 'reminder-next-body'),
  };
}

export function buildDailyReminderFingerprint({
  reminderTime,
  dailyReminderEnabled = Boolean(reminderTime),
  currentDevotional,
  premiumPolicy,
  pushRegistered = false,
  readToday = false,
}: DailyReminderFingerprintInput): string {
  const currentDay = getCurrentReminderDay(currentDevotional);
  const nextPick = currentDevotional ? getStoredNextPick(currentDevotional) : null;

  const scripture = dayScripture(currentDay);

  // JSON.stringify prevents collisions from content containing separators.
  // Keep this aligned with getDailyReminderContent().
  return JSON.stringify([
    'reading-calendar-v2',
    dailyReminderEnabled ? 'enabled' : 'disabled',
    reminderTime ?? '',
    premiumPolicy,
    pushRegistered ? 'push' : 'nopush',
    readToday ? 'read-today' : '',
    currentDevotional?.id ?? '',
    currentDevotional?.title ?? '',
    currentDevotional?.currentDay ?? '',
    currentDevotional?.seriesStartDate ?? '',
    // A read on another device decides whether the current day is late.
    getLatestReadDay(currentDevotional) ?? '',
    currentDevotional && hasNothingLeftToAnnounce(currentDevotional) ? 'finished' : '',
    isSeriesComplete(currentDevotional) ? 'complete' : '',
    currentDevotional ? getServerOwnedSeriesTotalDays(currentDevotional) : '',
    currentDay?.dayNumber ?? '',
    currentDay ? 'day' : currentDevotional ? 'pending' : 'empty',
    currentDay?.title ?? '',
    currentDay?.quotableLine ?? '',
    scripture.reference,
    deriveLockLine(scripture.text),
    currentDay?.isRead ? '1' : '0',
    nextPick?.themeName ?? '',
    nextPick?.suggestedLength ?? '',
    currentDay?.generatedAt ?? '',
  ]);
}
