/** Everywhere else a reader may want to be, and the chat itself. */
import { Platform, Share } from 'react-native';
import { getFeeling, FEELINGS } from '@/constants/feelings';
import { BOOK_BY_ID, referenceToRoute } from '@/lib/bible-constants';
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import { useUnfoldStore } from '@/lib/store';
import { currentSeries } from './readings';
import type { ActionHref, ActionOutcome, CompanionActionDefinition } from './types';
import { tidy } from './values';

/** As long as a chat's or a folder's name can be typed. */
const LONGEST_NAME = 60;
const SHARE_MESSAGE = 'A daily reading, written for you: https://unfoldapp.co';

/** An action that only takes the reader somewhere. */
function place(
  definition: Omit<CompanionActionDefinition, 'run'>,
  text: string,
  href: ActionHref | (() => ActionHref),
  extra: Partial<ActionOutcome> = {},
): CompanionActionDefinition {
  return {
    ...definition,
    run: () => ({
      state: 'opened', go: true, text, title: definition.title, open: { label: 'Open', href: typeof href === 'function' ? href() : href }, ...extra,
    }),
  };
}

/** One chapter of the Psalms is a psalm. */
function chapterName(book = 'Bible', chapter: number, verse?: number | null): string {
  return `${book === 'Psalms' ? 'Psalm' : book} ${chapter}${verse ? `:${verse}` : ''}`;
}

export const PLACE_ACTIONS: CompanionActionDefinition[] = [
  place({ id: 'today.open', group: 'readings', icon: 'sun', title: 'Go to Today', example: 'Go to Today' }, 'Back to today.', { pathname: '/(tabs)/(today)' }, { form: 'sun' }),
  {
    id: 'bible.open', group: 'bible', icon: 'book', title: 'Open the Bible', example: 'Open Psalm 23',
    run: ({ reference }) => {
      const route = reference ? referenceToRoute(String(reference)) : null;
      if (!route) {
        return { state: 'opened', go: true, text: 'Here it is.', title: 'Bible', open: { label: 'Open', href: { pathname: '/(tabs)/(bible)' } }, form: 'book' };
      }
      const name = chapterName(BOOK_BY_ID[route.bookId]?.name, route.chapter, route.verse);
      return {
        state: 'opened', go: true, text: `Here’s ${name}.`, title: name, form: 'book',
        open: {
          label: 'Open',
          href: {
            pathname: '/(tabs)/(bible)/reader',
            params: { bookId: String(route.bookId), chapter: String(route.chapter), ...(route.verse ? { verse: String(route.verse) } : {}) },
          },
        },
      };
    },
  },
  {
    id: 'bible.search', group: 'bible', icon: 'search', title: 'Search the Bible', example: 'Search the Bible for hope',
    run: ({ query }) => {
      const words = String(query ?? '').trim();
      return {
        state: 'opened', go: true, text: words ? `Looking for “${words}”.` : 'What are you looking for?', title: 'Bible search', detail: words || undefined,
        open: { label: 'Open', href: { pathname: '/(tabs)/(bible)/search', ...(words ? { params: { q: words } } : {}) } }, form: 'book',
      };
    },
  },
  {
    id: 'bible.resume', group: 'bible', icon: 'play', title: 'Pick up where I left off', example: 'Continue where I left off in the Bible',
    run: () => {
      const last = useUnfoldStore.getState().getLastBiblePosition();
      if (!last) return { state: 'opened', go: true, text: 'Let’s begin.', title: 'Bible', open: { label: 'Open', href: { pathname: '/(tabs)/(bible)' } }, form: 'book' };
      const name = chapterName(last.bookName ?? BOOK_BY_ID[last.bookId]?.name, last.chapter);
      return {
        state: 'opened', go: true, text: `You were in ${name}.`, title: name, form: 'book',
        open: { label: 'Open', href: { pathname: '/(tabs)/(bible)/reader', params: { bookId: String(last.bookId), chapter: String(last.chapter) } } },
      };
    },
  },
  {
    id: 'feeling.open', group: 'you', icon: 'heart', title: 'Tell you how I feel', example: 'Check in on how I feel',
    run: ({ feeling }) => {
      const known = getFeeling(String(feeling ?? '')) ?? FEELINGS.find(({ word }) => word.toLowerCase() === String(feeling ?? '').toLowerCase());
      return {
        state: 'opened', go: true, text: known ? 'Thank you for telling me. Here’s a passage for that.' : 'Come as you are.', title: known?.label ?? 'How you feel',
        open: { label: 'Open', href: { pathname: '/feelings', ...(known ? { params: { feeling: known.id } } : {}) } }, form: 'heart', mood: 'tender',
      };
    },
  },
  {
    id: 'stay.open', group: 'readings', icon: 'pray', title: 'Stay with today’s prayer', example: 'Sit with me in prayer',
    run: ({ focus }, { now }) => {
      const series = currentSeries();
      if (!series) return { state: 'opened', go: true, text: 'Start with a reading.', title: 'Today', open: { label: 'Go to Today', href: { pathname: '/(tabs)/(today)' } } };
      return {
        state: 'opened', go: true, text: 'Let’s be still a moment.', title: 'Stay', form: 'flame', mood: 'praying',
        open: {
          label: 'Open',
          href: { pathname: '/stay', params: { devotionalId: series.id, dayNumber: String(getTodayReaderDayNumber(series, now)), focus: focus === 'passage' ? 'passage' : 'prayer' } },
        },
      };
    },
  },
  {
    id: 'evening.open', group: 'readings', icon: 'moon', title: 'Wind down for the night', example: 'Help me wind down tonight',
    run: (_args, { now }) => {
      const series = currentSeries();
      return {
        state: 'opened', go: true, text: 'The day is done. Let’s set it down.', title: 'Evening wind-down', form: 'moon', mood: 'sleepy',
        open: {
          label: 'Open',
          href: {
            pathname: '/(tabs)/(today)/evening-wind-down',
            ...(series ? { params: { devotionalId: series.id, dayNumber: String(getTodayReaderDayNumber(series, now)) } } : {}),
          },
        },
      };
    },
  },
  place({ id: 'streak.open', group: 'you', icon: 'fire', title: 'My streak', example: 'Show my streak' }, 'Every one of those days counts.', { pathname: '/streak-settings' }, { form: 'flame' }),
  {
    id: 'streak.weekends', group: 'you', icon: 'fire', title: 'Rest on weekends', example: 'Let my streak rest on weekends',
    run: ({ on }) => {
      const { streakWeekendAmnesty, toggleWeekendAmnesty } = useUnfoldStore.getState();
      const next = on !== false;
      if (streakWeekendAmnesty !== next) toggleWeekendAmnesty();
      return {
        state: 'done', title: 'Weekend rest', detail: next ? 'On' : 'Off', text: next ? 'Weekends won’t break your streak.' : 'Weekends count again.',
        undo: { id: 'streak.weekends', args: { on: streakWeekendAmnesty } }, reaction: 'nod',
      };
    },
  },
  place({ id: 'doors.open', group: 'readings', icon: 'compass', title: 'See what’s next', example: 'What should I read next?' }, 'Five doors, picked for you.', { pathname: '/doors' }, { mood: 'wonder' }),
  place({ id: 'year.open', group: 'you', icon: 'sun', title: 'The church year', example: 'Show me the church year' }, 'Here’s the year, from today.', { pathname: '/year' }, { form: 'sun', mood: 'wonder' }),
  place({ id: 'story.open', group: 'you', icon: 'spark', title: 'See my story so far', example: 'Show my story' }, 'Look how far you’ve come.', { pathname: '/unfolded' }, { form: 'star', mood: 'wonder' }),
  place({ id: 'sky.open', group: 'you', icon: 'spark', title: 'See my sky', example: 'Show my sky' }, 'Every star is a day you read.', { pathname: '/(tabs)/(you)/past-devotionals' }, { form: 'star', mood: 'wonder' }),
  place({ id: 'you.open', group: 'you', icon: 'user', title: 'Open my profile', example: 'Open my profile' }, 'This is you.', { pathname: '/(tabs)/(you)' }),
  {
    id: 'chat.new', group: 'companion', icon: 'chat', title: 'Start a new chat', example: 'Start a new chat',
    run: (_args, { newChat }) => {
      newChat();
      return { state: 'dismissed', text: '', title: 'New chat', reaction: 'greet' };
    },
  },
  {
    id: 'chat.history', group: 'companion', icon: 'clock', title: 'Find an earlier chat', example: 'Show my past chats',
    run: (_args, { openChatHistory }) => {
      openChatHistory();
      return { state: 'dismissed', text: 'Here’s what we’ve talked about.', title: 'Chat history' };
    },
  },
  {
    id: 'chat.rename', group: 'companion', icon: 'pencil', title: 'Rename this chat', example: 'Rename this chat to Marriage',
    run: ({ name, chat: asked }) => {
      const { conversations, updateConversation, ...store } = useCompanionChatStore.getState();
      const activeConversationId = asked ? String(asked) : store.activeConversationId;
      if (!activeConversationId) return { state: 'failed', text: 'There’s no chat to name yet.', title: 'This chat' };
      const title = tidy(String(name ?? '')).slice(0, LONGEST_NAME);
      if (!title) return { state: 'asking', ask: 'name', text: 'What shall we call it?', title: 'This chat', keep: 'Never mind' };
      const before = conversations.find((chat) => chat.id === activeConversationId)?.title;
      updateConversation(activeConversationId, { title });
      return {
        state: 'done', text: 'Named.', title: 'This chat', detail: title,
        ...(before ? { undo: { id: 'chat.rename', args: { name: before, chat: activeConversationId } } } : {}), reaction: 'nod',
      };
    },
  },
  {
    id: 'chat.pin', group: 'companion', icon: 'bookmark', title: 'Pin this chat', example: 'Pin this chat',
    run: ({ on, chat: asked }) => {
      const { updateConversation, ...store } = useCompanionChatStore.getState();
      const activeConversationId = asked ? String(asked) : store.activeConversationId;
      const wasPinned = store.conversations.find(({ id }) => id === activeConversationId)?.pinned === true;
      if (!activeConversationId) return { state: 'failed', text: 'There’s no chat to pin yet.', title: 'This chat' };
      const pinned = on !== false;
      updateConversation(activeConversationId, { pinned });
      return { state: 'done', text: pinned ? 'It stays at the top.' : 'Unpinned.', title: 'This chat', detail: pinned ? 'Pinned' : 'Not pinned', undo: { id: 'chat.pin', args: { on: wasPinned, chat: activeConversationId } } };
    },
  },
  {
    id: 'chat.delete', group: 'companion', icon: 'trash', title: 'Delete this chat', example: 'Delete this chat',
    run: ({ confirmed, chat: asked }, { stopReply }) => {
      const { deleteConversation, ...store } = useCompanionChatStore.getState();
      const activeConversationId = asked ? String(asked) : store.activeConversationId;
      if (!activeConversationId) return { state: 'failed', text: 'There’s no chat to delete.', title: 'This chat' };
      if (!confirmed) {
        return {
          state: 'offered', text: 'Delete everything we said here? It can’t be undone.', title: 'This chat',
          options: [{ label: 'Delete it', call: { id: 'chat.delete', args: { confirmed: true, chat: activeConversationId } }, destructive: true }], keep: 'Keep it', mood: 'tender',
        };
      }
      stopReply();
      deleteConversation(activeConversationId);
      return { state: 'dismissed', text: '', title: 'This chat', reaction: 'letGo' };
    },
  },
  {
    id: 'app.share', group: 'help', icon: 'share', title: 'Share Unfold with someone', example: 'Share this app with a friend',
    run: async () => {
      try {
        await Share.share({ title: 'Unfold', message: SHARE_MESSAGE });
      } catch {
        return { state: 'failed', text: 'That didn’t open. Try again.', title: 'Share Unfold' };
      }
      return { state: 'dismissed', text: 'Good things are for sharing.', title: 'Share Unfold', form: 'heart' };
    },
  },
  {
    id: 'gift.open', group: 'help', icon: 'gift', title: 'Give Unfold as a gift', example: 'Gift Unfold to someone',
    run: () => (Platform.OS === 'ios'
      ? { state: 'opened', go: true, text: 'What a kind thing to do.', title: 'Gifts', open: { label: 'Open', href: { pathname: '/(tabs)/(you)/gifts' } }, form: 'heart' }
      : { state: 'dismissed', text: 'Gifts can only be bought on an iPhone for now.', title: 'Gifts' }),
  },
  {
    id: 'premium.open', group: 'help', icon: 'crown', title: 'Premium', example: 'Show me Premium',
    run: (_args, { isPremium }) => (isPremium
      ? { state: 'opened', text: 'You already have Premium. Thank you.', title: 'Premium', open: { label: 'Manage it', href: { pathname: '/(tabs)/(you)/settings', params: { section: 'premium' } } }, form: 'heart' }
      : { state: 'opened', go: true, text: 'Here’s what comes with it.', title: 'Premium', open: { label: 'Open', href: { pathname: '/paywall' } } }),
  },
  {
    id: 'premium.cancel', group: 'help', icon: 'crown', title: 'Manage or cancel Premium', example: 'Cancel my subscription',
    run: (_args, { isPremium }) => (isPremium
      ? {
        state: 'opened', text: 'The store you bought it from manages it. I’ll take you to the page that opens it.', title: 'Subscription',
        open: { label: 'Take me there', href: { pathname: '/(tabs)/(you)/settings', params: { section: 'premium' } } },
      }
      : { state: 'dismissed', text: 'You don’t have a subscription here, so there’s nothing to cancel.', title: 'Subscription' }),
  },
  place(
    { id: 'support.open', group: 'help', icon: 'help', title: 'Send feedback or report a bug', example: 'Report a bug' },
    'Tell us what happened, or what you wish it did.', { pathname: '/(tabs)/(you)/settings', params: { section: 'support' } },
  ),
  place({ id: 'how.open', group: 'help', icon: 'help', title: 'How Unfold works', example: 'How does Unfold work?' }, 'Here’s how it all fits together.', { pathname: '/how-it-works' }),
  place({ id: 'new.open', group: 'help', icon: 'help', title: 'What’s new in Unfold', example: 'What’s new in Unfold?' }, 'Here’s everything that’s new.', { pathname: '/whats-new' }),
];
