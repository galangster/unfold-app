jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/notifications', () => ({ commitDailyReminderSetting: jest.fn(async () => true), requestNotificationPermissions: jest.fn(async () => true) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
let mockPremium = 'granted';
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPremium }));
jest.mock('@/hooks/useStartNewSeries', () => ({ useStartNewSeries: () => jest.fn() }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn(), handleOfferVerifiedExit: jest.fn() }),
}));

import { AccessibilityInfo } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { selectActiveMessages, useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';
import { commitDailyReminderSetting } from '@/lib/notifications';
import { useUnfoldStore } from '@/lib/store';
import type { AskedAction } from '../asked';
import { useCompanionActions } from '../use-companion-actions';

const chat = () => useCompanionChatStore.getState();
const messages = () => selectActiveMessages(chat());
const last = () => messages()[messages().length - 1];
const settle = async () => { await act(async () => { await jest.advanceTimersByTimeAsync(600); }); };
const reply = (over: Partial<CompanionMessage>) => chat().addMessage({
  id: `r${messages().length}`, role: 'companion', content: 'I hear you.', timestamp: 1, status: 'complete', suggestions: [], ...over,
});
const setup = async () => (await renderHook(() => useCompanionActions({
  isReplying: false,
  newChat: jest.fn(), stopReply: jest.fn(), openChatHistory: jest.fn(), reducedMotion: false, screenReaderOn: false, isFocused: true,
}))).result;

beforeEach(() => {
  jest.useFakeTimers();
  mockNavigate.mockClear();
  mockPremium = 'granted';
  useUnfoldStore.setState({ user: { name: 'Sam', companionName: 'Theo', fontSize: 'medium', themeMode: 'dark', accentTheme: 'gold' } as never, devotionals: [], currentDevotionalId: null, journalEntries: [], notes: [] });
  chat().clearAllConversations();
  chat().startNewConversation();
});
afterEach(() => jest.useRealTimers());

describe('asking the companion to do something', () => {
  it('writes the words, does it, and leaves a card with the way back', async () => {
    const hook = await setup();
    await act(async () => { expect(hook.current.take('switch to light mode')).toBe(true); });
    await settle();
    expect(messages().map(({ role }) => role)).toEqual(['user', 'companion']);
    expect(useUnfoldStore.getState().user?.themeMode).toBe('light');
    await act(async () => { hook.current.take('undo that'); });
    await settle();
    expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
    expect(messages()[1].action?.state).toBe('undone');
  });

  it('leaves words about harm to the companion’s own reply, even under a card that asked for words', async () => {
    const hook = await setup();
    reply({ action: { id: 'prayer.add', state: 'asking', ask: 'text', title: 'Prayer request' } });
    expect(hook.current.take('I want to kill myself')).toBe(false);
    chat().addMessage({ id: 'u', role: 'user', content: 'I want to kill myself', timestamp: 2, status: 'sent' });
    reply({});
    expect(hook.current.take('switch to light mode')).toBe(false);
    expect(useUnfoldStore.getState().journalEntries).toEqual([]);
  });

  it('takes an older card about erasing to the page that erases', async () => {
    const hook = await setup();
    reply({ action: { id: 'account.reset', state: 'opened', title: 'Privacy and your data', open: { label: 'Take me there', href: { pathname: '/(tabs)/(you)/settings', params: { section: 'support' } } } } });
    act(() => { hook.current.open(last().id); });
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params: { section: 'data' } });
  });

  it('deletes a chat on yes, and only the one it asked about', async () => {
    const hook = await setup();
    const asked = chat().activeConversationId;
    await act(async () => { hook.current.take('delete this chat'); });
    await settle();
    expect(last().action?.state).toBe('offered');
    await act(async () => { hook.current.take('yes'); });
    await settle();
    expect(chat().conversations.some(({ id }) => id === asked)).toBe(false);
  });

  it('does not take back something older when the last thing has no way back', async () => {
    const hook = await setup();
    reply({ id: 'old', action: { id: 'look.theme', state: 'done', title: 'Theme', undo: { id: 'look.theme', args: { value: 'light' } } } });
    reply({ id: 'new', action: { id: 'prayer.add', state: 'done', title: 'Prayer request' } });
    expect(hook.current.take('undo that')).toBe(false);
    await settle();
    expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
  });

  it('never says undone when the way back failed', async () => {
    const hook = await setup();
    reply({ id: 'done', action: { id: 'journal.add', state: 'done', title: 'Journal', undo: { id: 'journal.restore', args: { entry: 'gone', added: 'words' } } } });
    await act(async () => { hook.current.take('undo that'); });
    await settle();
    expect(messages().find(({ id }) => id === 'done')?.action?.state).toBe('done');
    expect(last().action?.state).toBe('failed');
  });

  it('does both when a second is asked for right after the first', async () => {
    const hook = await setup();
    await act(async () => {
      hook.current.take('switch to light mode');
      hook.current.take('make the text bigger');
    });
    await settle();
    expect(useUnfoldStore.getState().user).toMatchObject({ themeMode: 'light', fontSize: 'large' });
  });

  it('drops the answer when the reader has moved to another chat', async () => {
    const hook = await setup();
    await act(async () => { hook.current.take('switch to light mode'); chat().startNewConversation(); });
    await settle();
    expect(messages()).toEqual([]);
    expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
  });

  it('keeps the words of a reply when the card under it is tapped', async () => {
    const hook = await setup();
    chat().addMessage({ id: 'u', role: 'user', content: 'Please pray for my mom', timestamp: 1, status: 'sent' });
    reply({ id: 'words' });
    await act(async () => { hook.current.follow('Please pray for my mom'); });
    expect(last().action).toMatchObject({ id: 'prayer.add', follows: true });
    await act(async () => { hook.current.choose('words', 0); });
    await settle();
    expect(messages().find(({ id }) => id === 'words')).toMatchObject({ content: 'I hear you.', action: undefined });
    expect(last()).toMatchObject({ role: 'companion', action: { id: 'prayer.add' } });
    expect(last().id).not.toBe('words');
  });

  describe('when the reply names what to do', () => {
    const answered = (text: string, actions: AskedAction[]) => {
      chat().addMessage({ id: 'u', role: 'user', content: text, timestamp: 1, status: 'sent' });
      reply({ id: 'words', content: 'Making the words bigger.' });
      return { replyId: 'words', actions };
    };
    const theme = (value: string): AskedAction => ({ id: 'look.theme', args: { value }, wanted: true });

    it('does it, and leaves the card under the reply’s own words', async () => {
      const hook = await setup();
      const asked = answered('These words are tiny', [{ id: 'look.size', args: { step: 1 }, wanted: true }]);
      await act(async () => { hook.current.follow('These words are tiny', asked); });
      await settle();
      expect(useUnfoldStore.getState().user?.fontSize).toBe('large');
      expect(messages()).toHaveLength(2);
      expect(last()).toMatchObject({ content: 'Making the words bigger.', action: { id: 'look.size', state: 'done', follows: true } });

      await act(async () => { hook.current.undo('words'); });
      await settle();
      expect(useUnfoldStore.getState().user?.fontSize).toBe('medium');
      expect(messages()).toHaveLength(2);
      expect(last()).toMatchObject({ content: 'Making the words bigger.', action: { id: 'look.size', state: 'undone', follows: true } });
    });

    it('does several in order, each with a card', async () => {
      const hook = await setup();
      const asked = answered('Light, and bigger', [theme('light'), { id: 'look.size', args: { step: 1 }, wanted: true }]);
      await act(async () => { hook.current.follow('Light, and bigger', asked); });
      await settle();
      expect(useUnfoldStore.getState().user).toMatchObject({ themeMode: 'light', fontSize: 'large' });
      expect(messages().slice(1).map(({ action }) => action?.id)).toEqual(['look.theme', 'look.size']);
    });

    it('still asks before it deletes, in words of its own', async () => {
      const hook = await setup();
      const asked = answered('Get rid of this whole conversation', [{ id: 'chat.delete', wanted: true }]);
      await act(async () => { hook.current.follow('Get rid of this whole conversation', asked); });
      await settle();
      expect(chat().conversations.some(({ id }) => id === chat().activeConversationId)).toBe(true);
      expect(messages()[1].action).toBeUndefined();
      expect(last()).toMatchObject({ action: { id: 'chat.delete', state: 'offered' } });
    });

    it('only offers what nobody asked for', async () => {
      const hook = await setup();
      const asked = answered('My mom is sick', [{ id: 'prayer.add', args: { text: 'My mom’s health' }, wanted: false }]);
      await act(async () => { hook.current.follow('My mom is sick', asked); });
      await settle();
      expect(last().action).toMatchObject({ id: 'prayer.add', state: 'offered', follows: true, detail: 'My mom’s health', keep: 'Not now' });
      expect(useUnfoldStore.getState().journalEntries).toEqual([]);
    });

    it('waits for the answer to its question before it goes on, and then goes on', async () => {
      const hook = await setup();
      const asked = answered('Delete this note, and go light', [{ id: 'note.delete', wanted: true }, theme('light')]);
      useUnfoldStore.getState().addNote({ title: '', content: 'An old thought', category: 'general', tags: [], isFavorite: false, scriptureRefs: [] });
      await act(async () => { hook.current.follow('Delete this note, and go light', asked); });
      await settle();
      expect(last().action).toMatchObject({ id: 'note.delete', state: 'offered' });
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      await act(async () => { hook.current.take('yes'); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('light');
      expect(last().action).toMatchObject({ id: 'look.theme', state: 'done' });
    });

    it.each([
      ['turned into something', { id: 'companion.turn', args: { form: 'star' }, wanted: true }, 'granted'],
      ['met something for members', { id: 'look.accent', args: { value: 'rose' }, wanted: true }, 'denied'],
      ['could not', { id: 'reminder.daily', args: { time: '7:00 AM' }, wanted: true }, 'granted'],
    ] as [string, AskedAction, string][])('goes on with the rest after it %s', async (_name, first, policy) => {
      mockPremium = policy;
      if (first.id === 'reminder.daily') jest.mocked(commitDailyReminderSetting).mockResolvedValueOnce(false);
      const hook = await setup();
      const asked = answered('That, and go light', [first, theme('light')]);
      await act(async () => { hook.current.follow('That, and go light', asked); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('light');
    });

    it('keeps the rest through a question for words, and through one question after another', async () => {
      const hook = await setup();
      const words = answered('Write a prayer down, and go light', [{ id: 'prayer.add', wanted: true }, theme('light')]);
      await act(async () => { hook.current.follow('Write a prayer down, and go light', words); });
      await settle();
      expect(last().action).toMatchObject({ id: 'prayer.add', state: 'asking' });
      await act(async () => { hook.current.take('For my mom’s health'); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('light');

      chat().clearAllConversations();
      chat().startNewConversation();
      for (const content of ['An old thought', 'Another one']) {
        useUnfoldStore.getState().addNote({ title: '', content, category: 'general', tags: [], isFavorite: false, scriptureRefs: [] });
      }
      const two = answered('Delete a note, and go dark', [{ id: 'note.delete', wanted: true }, theme('dark')]);
      await act(async () => { hook.current.follow('Delete a note, and go dark', two); });
      await settle();
      for (let asks = 0; asks < 3 && last().action?.state === 'offered'; asks += 1) {
        const { id } = last();
        await act(async () => { hook.current.choose(id, 0); });
        await settle();
      }
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      expect(useUnfoldStore.getState().notes.filter(({ category }) => category === 'general')).toHaveLength(1);
    });

    it('never does the rest in a chat that was opened meanwhile', async () => {
      const hook = await setup();
      let scheduled = (_done: boolean) => {};
      jest.mocked(commitDailyReminderSetting).mockImplementationOnce(() => new Promise((resolve) => { scheduled = resolve; }));
      const asked = answered('Remind me at 7, and go light', [{ id: 'reminder.daily', args: { time: '7:00 AM' }, wanted: true }, theme('light')]);
      await act(async () => { hook.current.follow('Remind me at 7, and go light', asked); });
      await act(async () => { chat().startNewConversation(); scheduled(true); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      expect(messages()).toEqual([]);
    });

    it('offers nothing that has to be paid for, and still does it when asked', async () => {
      mockPremium = 'denied';
      const hook = await setup();
      const prayer: AskedAction = { id: 'prayer.add', args: { text: 'My mom’s health' }, wanted: false };
      await act(async () => { hook.current.follow('My mom is sick', answered('My mom is sick', [prayer])); });
      await settle();
      expect(last().action).toBeUndefined();
      await act(async () => { hook.current.follow('Write it down', { replyId: 'words', actions: [{ ...prayer, wanted: true }] }); });
      await settle();
      expect(last().action).toMatchObject({ id: 'prayer.add' });
    });

    it('saves nothing twice when a new try words it anew, and redoes nothing that was undone', async () => {
      const hook = await setup();
      const note = (text: string): AskedAction => ({ id: 'note.add', args: { text }, wanted: true });
      await act(async () => { hook.current.follow('Note that', answered('Note that', [note('I felt peace today')])); });
      await settle();
      await act(async () => { hook.current.follow('Note that', { replyId: 'words', actions: [note('Today I felt at peace')] }); });
      await settle();
      expect(useUnfoldStore.getState().notes).toHaveLength(1);
      await act(async () => { hook.current.undo('words'); });
      await settle();
      await act(async () => { hook.current.follow('Note that', { replyId: 'words', actions: [note('I felt peace today')] }); });
      await settle();
      expect(useUnfoldStore.getState().notes).toHaveLength(0);
    });

    it('leaves a setting as it is when the reader took it back and tries the reply again', async () => {
      const hook = await setup();
      await act(async () => { hook.current.follow('Go light', answered('Go light', [theme('light')])); });
      await settle();
      await act(async () => { hook.current.undo('words'); });
      await settle();
      await act(async () => { hook.current.follow('Go light', { replyId: 'words', actions: [theme('light')] }); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
    });

    it('leaves a button when the reader has gone to another page or another chat', async () => {
      const view = await renderHook(({ isFocused }: { isFocused: boolean }) => useCompanionActions({
        isReplying: false, newChat: jest.fn(), stopReply: jest.fn(), openChatHistory: jest.fn(), reducedMotion: false, screenReaderOn: false, isFocused,
      }), { initialProps: { isFocused: false } });
      const asked = answered('Go light', [theme('light')]);
      const home = chat().activeConversationId!;
      await act(async () => { view.result.current.follow('Go light', asked); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      expect(last().action).toMatchObject({ id: 'look.theme', state: 'offered', follows: true });

      chat().updateMessage('words', { action: undefined });
      await view.rerender({ isFocused: true });
      chat().startNewConversation();
      await act(async () => { view.result.current.follow('Go light', asked); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      expect(messages()).toEqual([]);
      expect(chat().conversations.find(({ id }) => id === home)?.messages.at(-1)?.action).toMatchObject({ state: 'offered' });
    });

    it('saves an offered prayer once when the reader says yes in words, and leaves no button for it', async () => {
      const hook = await setup();
      const prayer = (wanted: boolean): AskedAction => ({ id: 'prayer.add', args: { text: 'Heal Ann' }, wanted });
      reply({ id: 'offers' });
      await act(async () => { hook.current.follow('Ann is sick', { replyId: 'offers', actions: [prayer(false)] }); });
      await settle();
      expect(last().action?.state).toBe('offered');

      await act(async () => { hook.current.follow('yes', answered('yes', [prayer(true)])); });
      await settle();
      const cards = messages().flatMap(({ action }) => action ?? []);
      expect(cards.map(({ state }) => state)).toEqual(['dismissed', 'done']);
      expect(cards[0].options).toBeUndefined();
    });

    it('lets the reply be read out before it says what was done', async () => {
      const now = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      const next = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
      now.mockClear();
      next.mockClear();
      const hook = await setup();
      await act(async () => {
        hook.current.follow('Go light and bigger', answered('Go light and bigger', [theme('light'), { id: 'look.size', args: { step: 1 }, wanted: true }]));
      });
      await settle();
      expect(next).toHaveBeenCalledTimes(2);
      expect(now).not.toHaveBeenCalled();
    });

    it('does something else on a second try, never the same thing twice, and keeps the first card', async () => {
      const hook = await setup();
      const bigger: AskedAction = { id: 'look.size', args: { step: 1 }, wanted: true };
      await act(async () => { hook.current.follow('Change the words', answered('Change the words', [bigger])); });
      await settle();
      await act(async () => { hook.current.follow('Change the words', { replyId: 'words', actions: [bigger] }); });
      await settle();
      expect(useUnfoldStore.getState().user?.fontSize).toBe('large');
      await act(async () => { hook.current.follow('Change the words', { replyId: 'words', actions: [{ ...bigger, args: { step: -1 } }] }); });
      await settle();
      expect(useUnfoldStore.getState().user?.fontSize).toBe('medium');
      expect(messages()[1].action).toMatchObject({ detail: 'Large', state: 'done' });
      expect(last()).toMatchObject({ content: 'Smaller.', action: { detail: 'Medium' } });
    });

    it('says what the card cannot, such as that it is as large as it goes', async () => {
      const hook = await setup();
      useUnfoldStore.getState().updateUser({ fontSize: 'xxlarge' });
      const asked = answered('Bigger', [{ id: 'look.size', args: { step: 1 }, wanted: true }]);
      await act(async () => { hook.current.follow('Bigger', asked); });
      await settle();
      expect(last().content).toBe('That’s as large as it goes.');
    });

    it('does not guess from the words when the reply asks for nothing', async () => {
      const hook = await setup();
      const asked = answered('Please pray for my mom', []);
      await act(async () => { hook.current.follow('Please pray for my mom', asked); });
      expect(last().action).toBeUndefined();
    });

    it('does nothing in a crisis, for an unknown action, or for one of the app’s own ways back', async () => {
      const hook = await setup();
      const crisis = answered('I want to kill myself', [theme('light')]);
      await act(async () => { hook.current.follow('I want to kill myself', crisis); });
      chat().clearAllConversations();
      chat().startNewConversation();
      const unknown = answered('Do it', [{ id: 'nope', wanted: true }, { id: 'note.restore', args: { note: 'n' }, wanted: true }]);
      await act(async () => { hook.current.follow('Do it', unknown); });
      await settle();
      expect(useUnfoldStore.getState().user?.themeMode).toBe('dark');
      expect(last().action).toBeUndefined();
    });

    it('opens a page only after there was time to read the reply', async () => {
      const hook = await setup();
      const asked = answered('I want to see how far I have come', [{ id: 'story.open', wanted: true }]);
      await act(async () => { hook.current.follow('I want to see how far I have come', asked); });
      await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
      expect(mockNavigate).not.toHaveBeenCalled();
      await act(async () => { await jest.advanceTimersByTimeAsync(400); });
      expect(mockNavigate).toHaveBeenCalledTimes(1);
      expect(last()).toMatchObject({ id: 'words', action: { state: 'opened' } });

      mockNavigate.mockClear();
      chat().clearAllConversations();
      chat().startNewConversation();
      const both = answered('Bigger, then my story', [{ id: 'look.size', args: { step: 1 }, wanted: true }, { id: 'story.open', wanted: true }, { id: 'sky.open', wanted: true }]);
      await act(async () => { hook.current.follow('Bigger, then my story', both); });
      await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
      expect(mockNavigate).not.toHaveBeenCalled();
      await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
      expect(mockNavigate).toHaveBeenCalledTimes(1);
    });
  });

  it('puts no card in a chat that was opened while the reply came in', async () => {
    const hook = await setup();
    chat().addMessage({ id: 'u', role: 'user', content: 'Something else', timestamp: 1, status: 'sent' });
    reply({});
    await act(async () => { hook.current.follow('Please pray for my mom'); });
    expect(last().action).toBeUndefined();
  });

  it('is answering from the words until the card', async () => {
    const hook = await setup();
    await act(async () => { hook.current.take('switch to light mode'); });
    expect(hook.current.isAnswering).toBe(true);
    await settle();
    expect(hook.current.isAnswering).toBe(false);
  });

  it('lets a reply that is coming in finish before a card above it is done', async () => {
    const view = await renderHook(({ isReplying }: { isReplying: boolean }) => useCompanionActions({
      isReplying, newChat: jest.fn(), stopReply: jest.fn(), openChatHistory: jest.fn(), reducedMotion: false, screenReaderOn: false, isFocused: true,
    }), { initialProps: { isReplying: true } });
    reply({ id: 'words', action: { id: 'look.theme', follows: true, state: 'offered', title: 'Theme', options: [{ label: 'Light', call: { id: 'look.theme', args: { value: 'light' } } }] } });
    await act(async () => { view.result.current.choose('words', 0); });
    await settle();
    expect(view.result.current.workingId).toBe('words');
    expect(messages()).toHaveLength(1);
    await view.rerender({ isReplying: false });
    await settle();
    expect(messages()).toHaveLength(2);
    expect(view.result.current.workingId).toBeNull();
  });
});
