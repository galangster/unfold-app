/**
 * What the end of a reading offers. Not a list: the one thing most likely to
 * help this reader today, then the prayer. Plain rules over what is already on
 * the device, so it works offline and sends nothing.
 *
 * The choice reads only the days finished before this one, so it never changes
 * while the reader writes, and two devices with the same history agree.
 */
import type { CheckIn, Devotional, DevotionalDay, JournalEntry } from './store';
import { localDayKey, localDayKeyFromIso } from './home-devotional-state';

/** `rest` asks nothing on a hard day. `none` leaves the prayer alone. */
export type OneThing = 'question' | 'act' | 'rest' | 'none';

/** Check-in answers that make a hard day (CheckInSheet's labels, and the companion's). */
const HARD_MOODS: ReadonlySet<string> = new Set(['Struggling', 'Anxious', 'Low', 'Heavy']);
/** Every mood a reader can pick. Other rows, such as a finished wind-down, name no mood. */
const MOODS: ReadonlySet<string> = new Set([
  ...HARD_MOODS, 'Tired', 'Okay', 'Peaceful', 'Good', 'Grateful', 'Hopeful', 'Restless', 'Confused',
]);

/** How many finished days the choice looks back on. */
const LOOK_BACK = 5;
/** Answers in those days that make someone who writes. */
const WRITES_AT = 2;
/** Days one kind may go unused before the other gets a turn, and how many first days alternate. */
const RUN = 3;

/** Whether the last mood the reader gave, today or yesterday, was a hard one. */
export function hadHardDay(checkIns: readonly CheckIn[], now: Date): boolean {
  const last = checkIns.reduce<CheckIn | null>((latest, row) => (
    MOODS.has(row.moodLabel) && (!latest || Date.parse(row.createdAt) > Date.parse(latest.createdAt)) ? row : latest
  ), null);
  if (!last || !HARD_MOODS.has(last.moodLabel)) return false;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const day = localDayKeyFromIso(last.createdAt);
  return day === localDayKey(now) || day === localDayKey(yesterday);
}

/** The reader's words for a day: an answer, or something of their own. */
function wroteOn(entries: readonly JournalEntry[], devotionalId: string, dayNumber: number): boolean {
  return entries.some((entry) => (
    entry.devotionalId === devotionalId
    && entry.dayNumber === dayNumber
    && (Boolean(entry.content?.trim()) || Boolean(entry.questionResponses?.some((row) => row.response?.trim())))
  ));
}

export interface OneThingInput {
  day: DevotionalDay;
  devotionalId: string;
  devotionals: readonly Devotional[];
  journalEntries: readonly JournalEntry[];
  checkIns: readonly CheckIn[];
  /** False when the reader cannot write here, so a question would only be a locked field. */
  canWrite: boolean;
  now: Date;
}

export function chooseOneThing({
  day, devotionalId, devotionals, journalEntries, checkIns, canWrite, now,
}: OneThingInput): OneThing {
  if (hadHardDay(checkIns, now)) return 'rest';

  const hasQuestion = canWrite && Boolean(day.reflectionQuestions?.[0]?.trim());
  const hasAct = Boolean(day.act?.trim());
  if (!hasQuestion || !hasAct) return hasQuestion ? 'question' : hasAct ? 'act' : 'none';

  const until = day.isRead && day.readAt ? Date.parse(day.readAt) : Infinity;
  const finished = devotionals
    .flatMap((devotional) => devotional.days.map((row) => ({ id: devotional.id, row, at: Date.parse(row.readAt ?? '') })))
    .filter(({ id, row, at }) => (
      row.isRead && at < until && !(id === devotionalId && row.dayNumber === day.dayNumber)
    ))
    .sort((a, b) => b.at - a.at);

  // The first days take turns, so Unfold learns without asking.
  if (finished.length < RUN) return finished.length % 2 === 0 ? 'question' : 'act';

  const recent = finished.slice(0, LOOK_BACK).map(({ id, row }) => ({
    wrote: wroteOn(journalEntries, id, row.dayNumber),
    did: row.actOutcome === 'done',
  }));
  if (recent.filter(({ wrote }) => wrote).length >= WRITES_AT) return 'question';
  // Neither has been used for three days: each kind gets three days in turn.
  if (!recent.slice(0, RUN).some(({ wrote, did }) => wrote || did)) {
    return Math.floor(finished.length / RUN) % 2 === 0 ? 'question' : 'act';
  }
  return 'act';
}

/**
 * What this visit to the reading ends with. A finished day asks for nothing
 * new, and an answer already given stays where the reader can change it. Help
 * on a hard day is shown apart from this choice (HelpNow).
 */
export function chooseEnding({ openedForAct, answered, questionsBeside, ...input }: OneThingInput & {
  /** The act's reminder brought the reader to this very day. */
  openedForAct: boolean;
  /** The day's first question has the reader's words. */
  answered: boolean;
  /** The facing page already holds the questions. */
  questionsBeside: boolean;
}): OneThing {
  if (openedForAct && input.day.act?.trim()) return 'act';
  const hard = hadHardDay(input.checkIns, input.now);
  const choice = answered && (input.day.isRead || !hard) ? 'question'
    : hard ? 'rest'
      : input.day.isRead ? 'none' : chooseOneThing(input);
  return choice === 'question' && questionsBeside ? 'none' : choice;
}

/**
 * The seven days a progress row shows: the whole series when it is a week or
 * less, otherwise the seven this day belongs to.
 */
export function progressWeek(
  dayNumber: number,
  totalDays: number,
  days: readonly Pick<DevotionalDay, 'dayNumber' | 'isRead'>[],
): { first: number; done: boolean[] } {
  const first = Math.floor((dayNumber - 1) / 7) * 7 + 1;
  const read = new Set(days.filter((day) => day.isRead).map((day) => day.dayNumber)).add(dayNumber);
  const count = Math.max(1, Math.min(7, totalDays - first + 1));
  return { first, done: Array.from({ length: count }, (_, index) => read.has(first + index)) };
}

/** The prayer without its own closing amen, for the page where the reader says it. */
export function withoutAmen(prayer: string): string {
  const trimmed = prayer.trim();
  const rest = trimmed.replace(/[\s,;–—-]*\bamen\b[.!”"]*$/i, '');
  if (!rest || rest === trimmed) return trimmed;
  return /[.!?”"]$/.test(rest) ? rest : `${rest}.`;
}
