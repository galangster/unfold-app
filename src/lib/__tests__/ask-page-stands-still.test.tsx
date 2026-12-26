/**
 * Where the page stands as a message is sent, answered and followed by a
 * card: the reader's words at the top, and nothing under their eyes moves.
 */
import React from 'react';
import { FlatList, Keyboard, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

type Message = { id: string; role: 'user' | 'companion'; content: string; status: string; timestamp: number };

const mockChat = { messages: [] as Message[], isStreaming: false, send: async () => 'sent' };
const mockDrawer: { onOpenMessage?: (messageId: string) => void } = {};
const mockInput: { onSend?: (text: string) => boolean } = {};

jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => false }));
jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useIsFocused: () => true,
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Warning: 'warning' },
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: (style: () => unknown) => style(),
  Easing: { bezier: () => (value: number) => value, out: (fn: unknown) => fn, in: (fn: unknown) => fn, inOut: (fn: unknown) => fn, cubic: 'cubic' },
  useSharedValue: (value: unknown) => ({ value }),
  withSpring: (value: unknown) => value,
}));
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout({
    width: 390, height: 844, insetTop: 47, insetBottom: 34, insetLeft: 0, insetRight: 0,
  }),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'denied' }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: false, colors: new Proxy({}, { get: () => '#888888' }) }),
}));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ devotionals: [], currentDevotionalId: null, user: null }),
  FONT_SIZE_VALUES: { medium: { body: 17, scripture: 21, title: 32 } },
}));
jest.mock('@/lib/home-devotional-state', () => ({ getCurrentDevotional: () => undefined }));
jest.mock('@/hooks/useReaderScripture', () => ({ useReaderScripture: () => ({ text: undefined }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'SourceSerif' }) }));
jest.mock('@/lib/companion-personality', () => ({ resolveCompanionPersonality: () => 'warm' }));
jest.mock('@/lib/premium-gating', () => ({
  canSendCompanionMessage: () => true,
  incrementCompanionDailyCount: () => undefined,
  getCompanionDailyUsage: () => ({ remaining: 10 }),
  FREE_COMPANION_DAILY_LIMIT: 10,
}));
jest.mock('@/lib/use-companion-chat', () => ({
  COMPANION_MESSAGE_MAX_CHARS: 2000,
  useCompanionChat: () => ({
    messages: mockChat.messages,
    activeConversationId: 'a',
    isStreaming: mockChat.isStreaming,
    activeRequestCompanionId: null,
    suggestions: [],
    sendMessage: () => mockChat.send(),
    answerLastMessage: jest.fn(),
    regenerateReply: jest.fn(),
    takeAsked: () => null,
    stopGeneration: jest.fn(),
    startNewConversation: jest.fn(),
  }),
}));
jest.mock('@/components/icons', () => ({ CrownIcon: () => null, List: () => null, NotePencil: () => null, SidebarSimpleIcon: () => null }));
jest.mock('@/components/companion/ThinksInPlace', () => ({
  ThinksInPlace: ({ children }: { children: React.ReactNode }) => children,
  ThoughtProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/companion/CompanionActionsSheet', () => ({ CompanionActionsSheet: () => null }));
jest.mock('@/components/companion/CompanionActionCard', () => ({ CompanionActionCard: () => null }));
jest.mock('@/components/companion/RichMessageText', () => ({ plainReply: (text: string) => text }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/lib/companion-look', () => ({ useCompanionLook: () => 'pearl' }));
jest.mock('@/lib/companion-actions/use-companion-actions', () => ({
  useCompanionActions: () => ({ take: () => false, follow: () => undefined, start: () => undefined, keepReply: () => undefined, workingId: null, offer: {} }),
}));
jest.mock('@/components/CompanionOrb', () => ({ CompanionOrb: () => null }));
jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));
jest.mock('@/components/companion/CompanionTalkSheet', () => ({ CompanionTalkSheet: () => null, useCompanionLabel: () => 'Companion', useCompanionTalkTitle: () => 'How your companion talks' }));
jest.mock('@/components/ScriptureTapSheet', () => ({ ScriptureTapSheet: () => null }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/companion/StepAside', () => ({ StepAside: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/companion/CompanionPresence', () => ({ CompanionPresence: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/companion/CompanionEmptyState', () => ({ CompanionEmptyState: () => null }));
jest.mock('@/components/companion/ScrollToLatestButton', () => ({ ScrollToLatestButton: () => null }));
jest.mock('@/components/companion/MessageListFade', () => ({ MessageListFade: () => null }));
jest.mock('@/components/companion/UserMessageBubble', () => ({ UserMessageBubble: () => null }));
jest.mock('@/components/companion/CompanionMessageContent', () => ({
  CompanionMessageContent: () => null,
}));
jest.mock('@/components/companion/CompanionActions', () => ({ CompanionActions: () => null }));
jest.mock('@/components/companion/SuggestionChips', () => ({ SuggestionChips: () => null }));
jest.mock('@/components/companion/CompanionInput', () => ({
  CompanionInput: ({ onSend }: { onSend: (text: string) => boolean }) => {
    mockInput.onSend = onSend;
    return null;
  },
}));
jest.mock('@/components/companion/CompanionDrawer', () => ({
  CompanionDrawer: ({ onOpenMessage }: { onOpenMessage: (messageId: string) => void }) => {
    mockDrawer.onOpenMessage = onOpenMessage;
    return null;
  },
  useDrawerGesture: () => ({}),
}));

// eslint-disable-next-line import/first
import CompanionScreen from '@/app/(tabs)/(ask)/index';
// eslint-disable-next-line import/first
import { useFloatingFloor } from '@/lib/floating-floor';

const PAGE = 600;
const say = (id: string, role: Message['role'], timestamp = Date.now()): Message => ({ id, role, content: id, status: 'complete', timestamp });

let tree: renderer.ReactTestRenderer;
let scrolls: jest.SpyInstance;
let atStart = 0;
let page: renderer.ReactTestInstance;
const list = () => tree.root.findByType(FlatList);
const redraw = () => act(() => tree.update(<CompanionScreen />));
/** Tells the list's page, or a row in it, how tall it is. */
const layOut = (node: renderer.ReactTestInstance, height: number) => act(() => node.props.onLayout({ nativeEvent: { layout: { height } } }));
const rowOf = (item: Message) => {
  const index = (list().props.data as Message[]).findIndex(({ id }) => id === item.id);
  return list().props.renderItem({ item, index }) as React.ReactElement<{ style?: { minHeight: number }; children: React.ReactElement<{ onLayout: (event: unknown) => void }> }>;
};
const measure = (item: Message, height: number) => act(() => rowOf(item).props.children.props.onLayout({ nativeEvent: { layout: { height } } }));
const holdsRow = () => list().props.maintainVisibleContentPosition.minIndexForVisible;

describe('Ask page while a message is answered', () => {
  const question = () => mockChat.messages[2];
  const answer = () => mockChat.messages[3];

  beforeEach(async () => {
    jest.useFakeTimers();
    scrolls = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
    mockChat.messages = [say('earlier', 'user', 1), say('earlier answer', 'companion', 2)];
    mockChat.isStreaming = false;
    let turns = 0;
    mockChat.send = () => {
      mockChat.messages = [...mockChat.messages, say(`question${turns || ''}`, 'user'), say(`answer${turns || ''}`, 'companion')];
      turns += 1;
      mockChat.isStreaming = true;
      return new Promise(() => undefined);
    };
    act(() => { tree = renderer.create(<CompanionScreen />); });
    // The page the list stands in.
    page = list().parent!;
    while (!page.props.onLayout) page = page.parent!;
    layOut(page, PAGE);
    expect(scrolls).not.toHaveBeenCalled();
    act(() => { mockInput.onSend!('question'); });
    atStart = scrolls.mock.calls.length;
    measure(question(), 84);
  });

  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('puts the message at the top at once, with room below it for the answer', () => {
    expect(atStart).toBe(1);
    // Again once the message has its height, and never anywhere else.
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }], [{ offset: 0, animated: false }]]);
    expect(rowOf(answer()).props.style?.minHeight).toBe(PAGE - 16 - 84);
    expect(rowOf(question()).props.style).toBeUndefined();
  });

  it('holds the words being read from the first words on until the answer is complete', () => {
    // Their heights are still settling, and holding would move the page with them.
    expect(holdsRow()).toBe(0);
    measure(answer(), 26);
    // From here on much can arrive in one step.
    expect(holdsRow()).toBe(1);
    measure(answer(), 450);
    mockChat.isStreaming = false;
    redraw();
    // Its last words and its actions arrive with this step and the next.
    expect(holdsRow()).toBe(1);
    act(() => { jest.advanceTimersByTime(1000); });
    expect(holdsRow()).toBe(0);
  });

  it('adds a card in the room that is left without moving the page', () => {
    measure(answer(), 100);
    mockChat.isStreaming = false;
    scrolls.mockClear();
    mockChat.messages = [...mockChat.messages, say('card', 'companion')];
    redraw();
    expect(rowOf(mockChat.messages[4]).props.style?.minHeight).toBe(PAGE - 16 - 84 - 100);
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }]]);
  });

  it('glides to a card that is taller than the room that is left', () => {
    measure(answer(), 400);
    mockChat.isStreaming = false;
    scrolls.mockClear();
    Object.defineProperty(View.prototype, 'offsetHeight', { value: 160, configurable: true });
    mockChat.messages = [...mockChat.messages, say('card', 'companion')];
    redraw();
    // First where the words stood, and on from there.
    expect(scrolls.mock.calls).toEqual([[{ offset: 60, animated: false }], [{ offset: 0, animated: false }]]);
    delete (View.prototype as { offsetHeight?: number }).offsetHeight;
  });

  it('keeps the message at the top when the page grows, as after a keyboard on Android', () => {
    measure(answer(), 26);
    expect(holdsRow()).toBe(1);
    scrolls.mockClear();
    layOut(page, PAGE + 300);
    expect(rowOf(answer()).props.style?.minHeight).toBe(PAGE + 300 - 16 - 84);
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }]]);
  });

  it('keeps the message at the top when the bar of a reading comes and goes', () => {
    measure(answer(), 100);
    const room = () => rowOf(answer()).props.style!.minHeight;
    const before = room();
    scrolls.mockClear();
    act(() => useFloatingFloor.setState({ voice: 60 }));
    expect(room()).toBeLessThanOrEqual(before - 60);
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }]]);
    act(() => useFloatingFloor.setState({ voice: 0 }));
    expect(room()).toBe(before);
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }], [{ offset: 0, animated: false }]]);
  });

  it('leaves a reader who is among older messages without a finger on the page', () => {
    measure(answer(), 100);
    mockChat.isStreaming = false;
    redraw();
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 300 } } }));
    scrolls.mockClear();
    layOut(page, PAGE - 200);
    expect(scrolls).not.toHaveBeenCalled();
    mockChat.messages = [...mockChat.messages, say('elsewhere', 'companion')];
    redraw();
    expect(scrolls.mock.calls).toEqual([[{ offset: 300, animated: false }]]);
  });

  it('shows a reply whole when it finds room again, but not to a reader who has gone back to older messages', () => {
    measure(answer(), 400);
    mockChat.isStreaming = false;
    redraw();
    act(() => { jest.advanceTimersByTime(1000); });
    layOut(page, PAGE - 200);
    // The reply goes 100 past its room now, and the list holds it there.
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 100 } } }));
    scrolls.mockClear();
    layOut(page, PAGE);
    expect(scrolls.mock.calls).toEqual([[{ offset: 0, animated: false }]]);

    layOut(page, PAGE - 200);
    // As a screen reader does, with no finger on the page.
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 700 } } }));
    scrolls.mockClear();
    layOut(page, PAGE);
    expect(scrolls).not.toHaveBeenCalled();
  });

  it('hears where the list stands on every frame, so a page that was put back counts as being at its end', () => {
    // Android drops scroll events that come sooner than this, with no later one to make up for it.
    expect(list().props.scrollEventThrottle).toBeLessThan(17);
    measure(answer(), 26);
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 300 } } }));
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
    mockChat.isStreaming = false;
    redraw();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(holdsRow()).toBe(0);
  });

  it('stays at an older message that was opened from the search', () => {
    measure(answer(), 100);
    mockChat.isStreaming = false;
    redraw();
    act(() => { jest.advanceTimersByTime(1000); });
    const seek = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    act(() => { mockDrawer.onOpenMessage!('earlier'); });
    act(() => { jest.advanceTimersByTime(50); });
    expect(seek).toHaveBeenCalledWith(expect.objectContaining({ index: 3 }));
    scrolls.mockClear();
    layOut(page, PAGE - 200);
    expect(scrolls).not.toHaveBeenCalled();
  });

  it('leaves a reader far from the end alone when another device adds a message', () => {
    mockChat.isStreaming = false;
    redraw();
    // A search opens a chat at its match, with no finger on the page.
    measure(answer(), 2000);
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 1800 } } }));
    scrolls.mockClear();
    mockChat.messages = [...mockChat.messages, say('elsewhere', 'companion')];
    redraw();
    expect(scrolls).not.toHaveBeenCalled();
  });

  it('leaves a reader who has scrolled up a little where they are when a card comes', () => {
    measure(answer(), 100);
    act(() => list().props.onScrollBeginDrag());
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 90 } } }));
    scrolls.mockClear();
    mockChat.messages = [...mockChat.messages, say('card', 'companion')];
    redraw();
    expect(scrolls.mock.calls).toEqual([[{ offset: 90, animated: false }]]);
  });

  it('takes a reader far back in the chat to what they send, and keeps them there', () => {
    mockChat.isStreaming = false;
    redraw();
    act(() => list().props.onScrollBeginDrag());
    act(() => list().props.onScroll({ nativeEvent: { contentOffset: { y: 900 } } }));
    scrolls.mockClear();
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => { mockInput.onSend!('again'); });
    // Its height arrives before the list has said where it stands.
    measure(mockChat.messages[4], 84);
    expect(new Set(scrolls.mock.calls.map(([to]) => to.offset))).toEqual(new Set([0]));
  });

  it('puts an on-screen keyboard away, and leaves a hardware one in the field', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const metrics = jest.spyOn(Keyboard, 'metrics');
    mockChat.isStreaming = false;
    redraw();
    metrics.mockReturnValue({ height: 55 } as never);
    act(() => { mockInput.onSend!('again'); });
    expect(dismiss).not.toHaveBeenCalled();
    mockChat.isStreaming = false;
    redraw();
    metrics.mockReturnValue({ height: 336 } as never);
    act(() => { mockInput.onSend!('again'); });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
