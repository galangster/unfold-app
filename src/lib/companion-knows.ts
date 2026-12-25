/**
 * What the companion is told about the reader and the app with each message:
 * what they said about themselves, how things are set, and what was just done
 * here. Short lines, so it can say "your reminder is at 7" and know who Ellie is.
 */
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import type { ActionState, CompanionActionRecord } from '@/lib/companion-actions/types';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import { resolveCompanionMemory } from '@/lib/companion-notes';
import type { useUnfoldStore, UserProfile } from '@/lib/store';

type AppState = ReturnType<typeof useUnfoldStore.getState>;

const MAX_WORDS = 500;
const MAX_PEOPLE = 6;
const RECENT_ACTIONS = 5;
const MAX_ABOUT = 80;
const STATE_WORDS: Partial<Record<ActionState, string>> = {
  done: 'done', undone: 'undone by the reader', failed: 'did not work', opened: 'opened', offered: 'offered, not answered', dismissed: 'turned down',
};

const line = (label: string, value: string | undefined | null) => {
  const text = value?.replace(/\s+/g, ' ').trim();
  return text ? [`${label}: ${text.slice(0, MAX_WORDS)}`] : [];
};

/** What the reader told Unfold about themselves, mostly when they set it up. */
function aboutReader(user: UserProfile): string[] {
  const people = (user.keyPeople ?? []).slice(0, MAX_PEOPLE).filter(({ name }) => name?.trim())
    .map(({ name, relationship }) => (relationship?.trim() ? `${name.trim()} (${relationship.trim()})` : name.trim()));
  const event = user.upcomingEvent;
  return [
    ...line('About them', user.aboutMe),
    ...line('What is going on in their life', user.currentSituation),
    ...line('Their people', people.join(', ')),
    ...line('Coming up', event?.label && `${event.label}${event.date ? `, ${event.date}` : ''}`),
    ...line('They hope to grow in', user.growthGoals?.join(', ')),
    ...line('What gets in the way', user.obstacles?.join(', ')),
  ];
}

/** How the app is set for this reader today. */
function appNow(state: AppState, user: UserProfile, isPremium: boolean | undefined, now: Date): string[] {
  const series = state.devotionals.find(({ id }) => id === state.currentDevotionalId);
  const today = series && getTodayReaderDayNumber(series, now);
  const reading = series?.days.find(({ dayNumber }) => dayNumber === today);
  const isDailyOn = user.dailyReminderEnabled ?? Boolean(user.reminderTime);
  return [
    series && today
      ? `Today's reading: day ${today} of ${series.totalDays}${reading?.title ? `, "${reading.title}"` : ''}, ${reading?.isRead ? 'read' : reading ? 'not read yet' : 'still being written'}`
      : 'No series right now',
    ...line('Daily reminder', isDailyOn ? user.reminderTime : 'off'),
    `Midday check-in: ${state.middayCheckInEnabled ? 'on' : 'off'}`,
    `Evening wind-down: ${state.eveningWindDownEnabled ? 'on' : 'off'}`,
    ...line('Theme', user.themeMode),
    ...line('Text size', user.fontSize),
    ...line('Bible translation', user.bibleTranslation),
    ...line('Reading length', user.readingDuration ? `${user.readingDuration} minutes` : undefined),
    `Remembering things about them: ${resolveCompanionMemory(user.companionMemory).on ? 'on' : 'off'}`,
    `Looking at their Bible highlights, Bible notes and notebook: ${resolveCompanionMemory(user.companionMemory).readsNotes ? 'on' : 'off'}`,
    // Unknown for a moment after a cold start. Then nothing is said, rather than "no" to a member.
    ...line('Premium', isPremium === undefined ? undefined : isPremium ? 'yes' : 'no'),
  ];
}

/** What a card says while the journal is locked: that it wrote there, and never the words. */
function withoutTheirWords({ id, title }: CompanionActionRecord): string | undefined {
  if (id === 'journal.add' || id.startsWith('prayer.')) return title;
  return id.startsWith('folder.') ? 'A folder in their notebook' : undefined;
}

/** The cards of this chat, so "did you do it?" and "put it back" have an answer. */
function recentActions(messages: readonly CompanionMessage[], journalLocked: boolean): string[] {
  return messages
    .flatMap(({ action }) => {
      const state = action && STATE_WORDS[action.state];
      // Without a choice on it, a card that is over was not turned down: sharing ends that way too.
      if (!state || (action.state === 'dismissed' && !action.options?.length)) return [];
      // A note's card is named after its first words, and a deleted one is not told about again. Nor is what they had forgotten.
      const about = action.id.startsWith('note.') ? 'A note'
        : action.id === 'memory.keep' ? 'Remembering things about them'
          : action.id === 'memory.notes' ? 'Looking at their Bible highlights, Bible notes and notebook'
          : action.id.startsWith('memory.') ? 'Something you remembered'
            : (journalLocked && withoutTheirWords(action)) || [action.title, action.detail].filter(Boolean).join(', ').replace(/\s+/g, ' ').slice(0, MAX_ABOUT);
      return [`${state}: ${about}`];
    })
    .slice(-RECENT_ACTIONS);
}

/** `without` holds the notes of a reply that is being written anew, so it can keep them again. */
export function companionKnows(state: AppState, messages: readonly CompanionMessage[], isPremium: boolean | undefined, now = new Date(), without: readonly string[] = [], journalLocked = false) {
  const { user } = state;
  const memory = resolveCompanionMemory(user?.companionMemory);
  return {
    aboutReader: user ? aboutReader(user) : [],
    remembered: memory.on ? memory.notes.filter(({ id }) => !without.includes(id)).map(({ text }) => text) : [],
    appState: user ? appNow(state, user, isPremium, now) : [],
    recentActions: recentActions(messages, journalLocked),
  };
}
