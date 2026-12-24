jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/notifications', () => ({ commitDailyReminderSetting: jest.fn(async () => true), requestNotificationPermissions: jest.fn(async () => true) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/hooks/useStartNewSeries', () => ({ useStartNewSeries: () => jest.fn() }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn(), handleOfferVerifiedExit: jest.fn() }),
}));

import { act, renderHook } from '@testing-library/react-native';
import { selectActiveMessages, useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';
import { useUnfoldStore } from '@/lib/store';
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
  useUnfoldStore.setState({ user: { name: 'Sam', companionName: 'Theo', fontSize: 'medium', themeMode: 'dark', accentTheme: 'gold' } as never, devotionals: [], currentDevotionalId: null, journalEntries: [], notes: [] });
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
