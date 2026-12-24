/**
 * The four starters under a new conversation's greeting.
 *
 * Each one has to be answerable: a starter about prayers shows only when a
 * prayer is waiting, one about the week only when there are days to look back
 * on, and the reading is named, so the reader sees what they are asking about.
 * The text is sent as written, so it reads as the reader's own words.
 */
import type { Devotional, JournalEntry } from './store';

export type StarterKind = 'do' | 'reading' | 'week' | 'prayers' | 'hard' | 'passage' | 'question' | 'pray';

export interface CompanionStarter {
  kind: StarterKind;
  text: string;
}

/** Longer titles would wrap the card past two lines. */
const MAX_TITLE_CHARS = 44;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** One day is not a pattern to look back on. */
const MIN_DAYS_TO_LOOK_BACK = 2;
const STARTER_COUNT = 4;

/** Things to have done, said as a reader would. One a day, so the list stays short. */
export const THINGS_TO_DO = [
  'Write a prayer request',
  'Take my readings a new direction',
  'Start a journal entry',
  'Remind me to read every day',
  'Turn into a star',
] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export function companionStarters({
  readingTitle,
  devotionals,
  journalEntries,
  now,
}: {
  readingTitle?: string | null;
  devotionals: readonly Pick<Devotional, 'days'>[];
  journalEntries: readonly Pick<JournalEntry, 'prayerRequests'>[];
  now: number;
}): CompanionStarter[] {
  const title = readingTitle?.trim();
  const readThisWeek = devotionals
    .flatMap((devotional) => devotional.days ?? [])
    .filter((day) => day.isRead && day.readAt && now - Date.parse(day.readAt) < WEEK_MS).length;
  const hasOpenPrayer = journalEntries.some((entry) =>
    (entry.prayerRequests ?? []).some((prayer) => !prayer.isAnswered && prayer.text.trim() !== ''));

  const starters: (CompanionStarter | false)[] = [
    Boolean(title) && {
      kind: 'reading',
      text: title!.length <= MAX_TITLE_CHARS
        ? `Walk me through “${title}”`
        : 'Walk me through today’s reading',
    },
    readThisWeek >= MIN_DAYS_TO_LOOK_BACK && { kind: 'week', text: 'What have I been learning this week?' },
    hasOpenPrayer && { kind: 'prayers', text: 'Look back at my prayers with me' },
    { kind: 'hard', text: 'I’m going through something hard' },
    { kind: 'pray', text: 'Help me put a prayer into words' },
    { kind: 'passage', text: 'Help me understand a passage' },
    { kind: 'question', text: 'I have a question about my faith' },
  ];
  const fitting = starters.filter((starter): starter is CompanionStarter => starter !== false);
  const toAsk = fitting.slice(0, STARTER_COUNT - 1);
  // A hard day always has a way in, however much else there is to ask.
  if (!toAsk.some(({ kind }) => kind === 'hard')) toAsk[toAsk.length - 1] = fitting.find(({ kind }) => kind === 'hard')!;
  return [...toAsk, { kind: 'do', text: THINGS_TO_DO[Math.floor(now / DAY_MS) % THINGS_TO_DO.length] }];
}
