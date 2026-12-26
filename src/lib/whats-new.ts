import { WELCOME_ID, hasSeenAnnouncement, recordAnnouncement } from './feature-announcements';
import type { Devotional } from './store';
import type { VisibleTabGroup } from './visible-tabs';

/**
 * The welcome a reader gets once after updating to the new Unfold
 * (`app/whats-new.tsx`): one chapter for each place the lamp leads to. Take one
 * out of this list and the rest go on without it. With none left there is no
 * welcome. Its words have to match what the version holds and what every
 * reader can do. Where something needs Premium, they say so.
 */
export interface WelcomeChapter extends ChapterText {
  /** The place it is about, which opens it when it is chosen on the lamp. */
  place: VisibleTabGroup;
  /** Something that comes before it in the same chapter. Without it the chapter goes straight on. */
  first?: ChapterText;
}

interface ChapterText {
  title: string;
  /** The word of the title that is said in gold. */
  gold: string;
  line: string;
}

export const WELCOME_CHAPTERS: readonly WelcomeChapter[] = [
  {
    place: '(today)',
    title: 'Finish a day, and light comes up',
    gold: 'light',
    line: 'Every day opens in its own way and ends in one of 39 places. Tap for another.',
  },
  {
    place: '(study)',
    title: 'Carry the light to a word',
    gold: 'light',
    line: 'With Premium, a new series starts like this, and its days come in 32 different ways.',
  },
  {
    place: '(bible)',
    title: 'Every verse is a light',
    gold: 'light',
    line: 'Touch one to read it. The new Bible lets you search, mark and study them all.',
  },
  {
    place: '(ask)',
    first: {
      title: 'Your companion is made of light now',
      gold: 'light',
      line: 'Same companion, same chats. Choose a shape, or leave it just like this.',
    },
    title: 'Ask, and it’s taken care of',
    gold: 'Ask',
    line: 'It can find, open, remind and remember for you now. Try one of these.',
  },
  {
    place: '(journal)',
    title: 'A quieter page for your words',
    gold: 'words',
    line: 'Run a finger along it. You can lock your journal now, and save a copy of it.',
  },
  {
    place: '(you)',
    title: 'Your days draw pictures',
    gold: 'pictures',
    line: 'Every series you read becomes one in your own sky, and it stays there.',
  },
];

/** Things every reader can really ask, and what would happen. Nothing is done here, so it says what it would do. */
export const COMPANION_ASKS = [
  { ask: 'Open Psalm 23', form: 'book', title: 'Psalm 23, right away', line: 'I’d open it for you at the first verse.' },
  { ask: 'Remind me daily at 7 am', form: 'bell', title: 'Every morning at 7', line: 'I’d set your reminder, and you could change it by asking.' },
  { ask: 'Show my highlights', form: 'heart', title: 'All you’ve marked', line: 'I’d open every verse and line you kept, in one place.' },
] as const;

/** With the name the reader gave their companion, if they gave it one. */
export const byName = (title: string, name: string | null) => (name ? title.replace('Your companion', () => name) : title);

/** Whether the reader still has the welcome ahead of them. */
export const isWelcomeWaiting = () => WELCOME_CHAPTERS.length > 0 && !hasSeenAnnouncement(WELCOME_ID);

/** It doesn't open by itself again. */
export const settleWelcome = (how: 'seen' | 'dismissed') => recordAnnouncement(WELCOME_ID, how);

/** Every day someone has read, in every series. */
export const allDaysRead = (devotionals: readonly Pick<Devotional, 'days'>[]) => (
  devotionals.reduce((sum, { days }) => sum + days.filter((day) => day.isRead).length, 0)
);

/** What came along into the new version, said with their own number. */
export function cameWithYou(days: number): string {
  if (days < 1) return 'Everything you’ve kept is here too.';
  if (days === 1) return 'The day you’ve read is here too.';
  return `All ${days.toLocaleString('en-US')} days you’ve read are here too.`;
}

/** The chapter that comes after this one: the next that has not been seen, going round, or none. */
export function nextChapter(at: number, seen: ReadonlySet<number>, count: number): number | null {
  for (let step = 1; step <= count; step += 1) {
    const next = (at + step + count) % count;
    if (!seen.has(next)) return next;
  }
  return null;
}
