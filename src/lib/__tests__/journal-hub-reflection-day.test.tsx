jest.mock('@/components/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));

/**
 * The Journal hub reflects on the LAST READ day (currentDayData), not on
 * `currentDevotional.currentDay`, which has already advanced to the next day
 * once a day is finished. The questions, counts and "Write today" card
 * already used currentDayData; the "N more reflections" row pushed the next
 * day's editor and the Completed/Continue meta looked for the next day's
 * entry, so after finishing day 1 the row opened day 2 and the meta never
 * left Reflect. This drives the REAL hub screen.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { FlatList, Text, TouchableOpacity, StyleSheet } from 'react-native';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ canGoBack: () => true, push: (...args: unknown[]) => mockPush(...args),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
    back: jest.fn(),
    replace: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

let mockWindow = { width: 393, height: 852 };
jest.mock('@/hooks/useAdaptiveLayout', () => ({
  useAdaptiveLayout: () => jest.requireActual('@/lib/adaptive-layout').resolveAdaptiveLayout({ ...mockWindow, fontScale: 1 }),
}));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({
    reducedMotion: true,
    entering: () => undefined,
    exiting: () => undefined,
  }),
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText, FlatList, ScrollView } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, FlatList, ScrollView, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeInDown: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    runOnJS: (fn: unknown) => fn,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolateColor: () => '#000000',
    useReducedMotion: () => true,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const chainable = (): any => {
    const chain: any = new Proxy({}, { get: (_target, prop) => (prop === 'then' ? undefined : () => chain) });
    return chain;
  };
  return {
    Gesture: { Pan: () => chainable(), Fling: () => chainable(), Exclusive: () => chainable() },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    Directions: { LEFT: 1, RIGHT: 2 },
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Every icon renders as a host component named after itself.
jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));

jest.mock('@/components/notebook/NoteCard', () => ({ NoteCard: () => null }));
jest.mock('@/components/notebook/SwipeableNoteCard', () => ({ SwipeableNoteCard: () => null }));
jest.mock('@/components/notebook/FolderChips', () => ({ FolderChips: () => null }));
jest.mock('@/components/notebook/CreateFolderSheet', () => ({ CreateFolderSheet: () => null }));
jest.mock('@/components/notebook/MoveFolderSheet', () => ({ MoveFolderSheet: () => null }));
jest.mock('@/components/ui/Toast', () => ({ Toast: () => null }));
jest.mock('@/components/saved/SavedSegment', () => ({
  SavedSegment: () => null,
  SavedMoreHint: () => null,
  useSavedList: () => ({ entries: [], visible: [] }),
  useSavedUndo: () => ({ visible: false, message: '', duration: 3000, remove: jest.fn(), undo: jest.fn(), dismiss: jest.fn() }),
}));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color, Sheet: () => null }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn() }),
}));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/sync-ids', () => ({
  newId: jest.fn(() => `test-id-${Math.random().toString(36).slice(2, 8)}`),
  compositeId: jest.fn((...parts: unknown[]) => parts.join(':')),
}));
jest.mock('@/lib/mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device-id',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

import JournalHubScreen from '../../app/(tabs)/(journal)/index';
import { EntryRow } from '@/components/journal/EntryRow';
import { RuledPage } from '@/components/journal/RuledPage';
import { useUnfoldStore } from '@/lib/store';

const DAY_1_QUESTIONS = ['Q1: What stood out to you?', 'Q1: Where do you need rest?', 'Q1: Who can you encourage?'];
const DAY_2_QUESTIONS = ['Q2: What is next?', 'Q2: What do you fear?', 'Q2: What would change?'];

function day(dayNumber: number, isRead: boolean, reflectionQuestions: string[]) {
  return {
    id: `d${dayNumber}`,
    devotionalId: 'dev-1',
    dayNumber,
    title: `Day ${dayNumber}`,
    scriptureReference: 'Psalm 23',
    scriptureText: 'x',
    bodyText: 'x',
    quotableLine: 'x',
    isRead,
    reflectionQuestions,
  };
}

// Day 1 has been read and currentDay already advanced to 2.
const DEVOTIONAL: any = {
  id: 'dev-1',
  title: 'Test Series',
  totalDays: 3,
  currentDay: 2,
  createdAt: '2026-09-01T00:00:00.000Z',
  generationMode: 'batch',
  userContext: { name: '', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: [day(1, true, DAY_1_QUESTIONS), day(2, false, DAY_2_QUESTIONS)],
};

const textOf = (node: any) => [].concat(node.props.children).join('');

function findTouchable(tree: any, predicate: (node: any) => boolean) {
  return tree.root.findAll((node: any) => node.type === TouchableOpacity && predicate(node))[0];
}

describe('journal hub: the day the reflections row and badge point at', () => {
  beforeEach(() => {
    mockPush.mockClear();
    useUnfoldStore.getState().reset();
    useUnfoldStore.setState({
      devotionals: [DEVOTIONAL],
      currentDevotionalId: 'dev-1',
      journalEntries: [
        {
          id: 'journal-day-1',
          devotionalId: 'dev-1',
          dayNumber: 1,
          content: '',
          createdAt: '2026-09-01T08:00:00.000Z',
          updatedAt: '2026-09-01T08:00:00.000Z',
          questionResponses: [{ question: DAY_1_QUESTIONS[0], response: 'One answered' }],
        },
      ],
    });
  });

  it('the question on the card opens the last read day, focused on its first unanswered question', () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });

    const row = findTouchable(tree, (node) => node.props.accessibilityLabel === `Answer: ${DAY_1_QUESTIONS[1]}`);
    expect(row).toBeTruthy();
    act(() => { row.props.onPress(); });

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/(journal)/entry',
      params: { devotionalId: 'dev-1', dayNumber: '1', focusQuestion: '1' },
    });
    act(() => tree.unmount());
  });

  it('keeps the last unanswered question one tap away, and the card keeps free write', () => {
    useUnfoldStore.setState({
      journalEntries: [
        {
          id: 'journal-day-1',
          devotionalId: 'dev-1',
          dayNumber: 1,
          content: '',
          createdAt: '2026-09-01T08:00:00.000Z',
          updatedAt: '2026-09-01T08:00:00.000Z',
          questionResponses: [
            { question: DAY_1_QUESTIONS[0], response: 'One answered' },
            { question: DAY_1_QUESTIONS[1], response: 'Two answered' },
          ],
        },
      ],
    });
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });

    const row = findTouchable(tree, (node) => node.props.accessibilityLabel === `Answer: ${DAY_1_QUESTIONS[2]}`);
    act(() => { row.props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/(journal)/entry',
      params: { devotionalId: 'dev-1', dayNumber: '1', focusQuestion: '2' },
    });

    // The card still opens free write, where Go deeper and saved prompts live.
    const card = findTouchable(tree, (node) => node.props.accessibilityLabel === "Continue today's reflection");
    act(() => { card.props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/(journal)/entry',
      params: { devotionalId: 'dev-1', dayNumber: '1' },
    });
    act(() => tree.unmount());
  });

  it('the reflection card knows the last read day already has an entry', () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });

    expect(findTouchable(tree, (node) => node.props.accessibilityLabel === "Continue today's reflection")).toBeTruthy();
    expect(findTouchable(tree, (node) => node.props.accessibilityLabel === "Start today's reflection")).toBeUndefined();
    const dayMeta = tree.root.findAll((node: any) => node.type === Text && /^Day \d+ of \d+( · .+)?$/.test(textOf(node)));
    expect(dayMeta.length).toBe(1);
    act(() => tree.unmount());
  });
});

describe('journal hub: the open page', () => {
  const page = (tree: any) => tree.root.findAll((node: any) => node.type === TouchableOpacity && node.props.testID === 'journal-open-page')[0];
  const turnTo = (tree: any, tab: string) => act(() => {
    tree.root.findAll((node: any) => node.props.tabs && node.props.onChange)[0].props.onChange(tab);
  });
  const render = () => {
    let tree: any;
    act(() => { tree = renderer.create(<JournalHubScreen />); });
    return tree;
  };

  beforeEach(() => {
    mockWindow = { width: 393, height: 852 };
    mockPush.mockClear();
    useUnfoldStore.getState().reset();
  });

  it('asks the first question of a day with nothing written, and still offers a free page', () => {
    useUnfoldStore.setState({ devotionals: [DEVOTIONAL], currentDevotionalId: 'dev-1', journalEntries: [] });
    const tree = render();
    act(() => { page(tree).props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith(expect.objectContaining({ params: { devotionalId: 'dev-1', dayNumber: '1', focusQuestion: '0' } }));
    act(() => { findTouchable(tree, (node) => node.props.accessibilityLabel === "Start today's reflection").props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith(expect.objectContaining({ params: { devotionalId: 'dev-1', dayNumber: '1' } }));
    act(() => tree.unmount());
  });

  it('shows what was written today, and opens the answer it came from', () => {
    const now = new Date().toISOString();
    useUnfoldStore.setState({
      devotionals: [DEVOTIONAL],
      currentDevotionalId: 'dev-1',
      journalEntries: [{ id: 'e', devotionalId: 'dev-1', dayNumber: 1, content: '', createdAt: now, updatedAt: now, questionResponses: DAY_1_QUESTIONS.map((question, index) => ({ question, response: `Answer ${index}` })) }],
    });
    const tree = render();
    expect(page(tree).props.accessibilityValue).toEqual({ text: 'Answer 0' });
    act(() => { page(tree).props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith(expect.objectContaining({ params: { devotionalId: 'dev-1', dayNumber: '1', focusQuestion: '0' } }));
    act(() => tree.unmount());
  });

  it('is a new page on a new day, once the last reading has its words', () => {
    const then = '2026-09-01T08:00:00.000Z';
    useUnfoldStore.setState({
      devotionals: [DEVOTIONAL],
      currentDevotionalId: 'dev-1',
      journalEntries: [{ id: 'e', devotionalId: 'dev-1', dayNumber: 1, content: '', createdAt: then, updatedAt: then, questionResponses: DAY_1_QUESTIONS.map((question) => ({ question, response: 'Old words' })) }],
    });
    const tree = render();
    expect(page(tree).props.accessibilityValue).toBeUndefined();
    act(() => { page(tree).props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true' } });
    act(() => tree.unmount());
  });

  it('stands older pages beside the open one on a wide window, with one title over both', () => {
    mockWindow = { width: 1210, height: 834 };
    const then = '2026-09-01T08:00:00.000Z';
    useUnfoldStore.setState({
      devotionals: [DEVOTIONAL],
      currentDevotionalId: 'dev-1',
      journalEntries: [{ id: 'e', devotionalId: 'dev-1', dayNumber: 1, content: 'Old words', createdAt: then, updatedAt: then }],
    });
    const tree = render();
    const archive = () => tree.root.findAllByProps({ testID: 'journal-archive' });
    expect(archive()[0].findAllByType(EntryRow)).toHaveLength(1);
    expect(tree.root.findAllByType(EntryRow)).toHaveLength(1);
    expect(archive()[0].findAllByProps({ testID: 'journal-open-page' })).toHaveLength(0);
    expect(page(tree)).toBeTruthy();
    expect(tree.root.findByType(RuledPage).props.contained).toBe(true);
    expect(tree.root.findAll((node: any) => node.type === Text && textOf(node) === 'Journal')).toHaveLength(1);

    // The other tabs are one page.
    turnTo(tree, 'notebook');
    expect(archive()).toHaveLength(0);
    act(() => tree.unmount());
  });

  it.each([
    ['opens a tab at its top on two pages, where the tabs never scroll away', { width: 1210, height: 834 }, 1],
    ['leaves the list where it is on a phone', { width: 393, height: 852 }, 0],
  ])('%s', (_name, size, times) => {
    mockWindow = size;
    const tree = render();
    expect(tree.root.findByType(RuledPage).props.contained).toBe(times === 1);
    const toTop = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    turnTo(tree, 'saved');
    expect(toTop).toHaveBeenCalledTimes(times);
    if (times) expect(toTop).toHaveBeenCalledWith({ offset: 0, animated: false });
    toTop.mockRestore();
    act(() => tree.unmount());
  });

  it.each([
    ['at the edge of a phone', { width: 393, height: 852 }, 24],
    ['at the edge of the list in a wide window', { width: 1376, height: 1032 }, 24 + (1376 - 720) / 2],
  ])('puts the button for a new note %s', (_where, size, right) => {
    useUnfoldStore.setState({ folders: [{ id: 'f', name: 'Sermons', sortOrder: 0, createdAt: '', updatedAt: '' }] });
    mockWindow = size;
    const tree = render();
    turnTo(tree, 'notebook');
    const places = tree.root.findAllByProps({ accessibilityLabel: 'Create new note' }).map((node: any) => {
      let at = node;
      while (at && StyleSheet.flatten(at.props.style)?.right === undefined) at = at.parent;
      return at && StyleSheet.flatten(at.props.style).right;
    });
    expect(places[0]).toBe(right);
    act(() => tree.unmount());
  });

  it('starts a search at its top, and keeps the place in the list when only the window turns', () => {
    const at = '2026-06-01T08:00:00.000Z';
    useUnfoldStore.setState({ journalEntries: [{ id: 'e', devotionalId: 'dev-1', dayNumber: 1, content: 'The sea', createdAt: at, updatedAt: at }] });
    mockWindow = { width: 1210, height: 834 };
    const tree = render();
    const list = tree.root.findByType(FlatList);
    expect(list.findAll((node: any) => node.type === Text && textOf(node) === 'Journal')).toHaveLength(0);
    const toTop = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    const turn = (size: typeof mockWindow) => {
      mockWindow = size;
      act(() => tree.update(<JournalHubScreen />));
    };
    turnTo(tree, 'notebook');
    toTop.mockClear();
    turn({ width: 834, height: 1210 });
    turn({ width: 1210, height: 834 });
    expect(toTop).not.toHaveBeenCalled();

    // The older pages the open page was scrolled down to are on the facing page now.
    turnTo(tree, 'reflections');
    toTop.mockClear();
    turn({ width: 834, height: 1210 });
    expect(toTop).not.toHaveBeenCalled();
    turn({ width: 1210, height: 834 });
    expect(toTop).toHaveBeenCalledTimes(1);
    toTop.mockClear();
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Search journal' })[0].props.onPress());
    expect(toTop).toHaveBeenCalledTimes(1);
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Search entries, notes and saved things' })[0].props.onChangeText('sea'));
    expect(toTop).toHaveBeenCalledTimes(2);
    toTop.mockRestore();
    act(() => tree.unmount());
  });

  it.each([
    ['a phone', { width: 393, height: 852 }],
    ['two pages', { width: 1210, height: 834 }],
  ])('draws a long journal a stretch at a time on %s, down to its oldest page', (_name, size) => {
    mockWindow = size;
    useUnfoldStore.setState({
      journalEntries: Array.from({ length: 60 }, (_, index) => {
        const at = new Date(Date.UTC(2026, 5, 60 - index)).toISOString();
        return { id: `e${index}`, devotionalId: 'dev-1', dayNumber: index + 1, content: `Page number ${index}`, createdAt: at, updatedAt: at };
      }),
    });
    const tree = render();
    const drawn = () => tree.root.findAllByType(EntryRow).length;
    const list = () => (tree.root.findAllByProps({ testID: 'journal-archive' })[0]
      ?? tree.root.findAll((node: any) => typeof node.props.onScroll === 'function')[0]);
    const scrollTo = (y: number) => act(() => {
      list().props.onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height: 4000 }, layoutMeasurement: { height: 800 } } });
    });
    expect(drawn()).toBe(24);
    scrollTo(200);
    expect(drawn()).toBe(24);
    scrollTo(2000);
    expect(drawn()).toBe(48);
    scrollTo(2400);
    scrollTo(2800);
    expect(drawn()).toBe(60);
    act(() => tree.unmount());
  });

  it('opens a note when there is no series to answer', () => {
    const tree = render();
    act(() => { page(tree).props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true' } });
    act(() => tree.unmount());
  });

  it('leaves an entry with nothing in it out of the list, and finds words in a prayer', () => {
    const entry = (id: string, dayNumber: number, extra: object) => ({
      id, devotionalId: 'dev-1', dayNumber, content: '', createdAt: '2026-09-01T08:00:00.000Z', updatedAt: '2026-09-01T08:00:00.000Z', ...extra,
    });
    useUnfoldStore.setState({
      devotionals: [DEVOTIONAL],
      currentDevotionalId: 'dev-1',
      journalEntries: [
        entry('blank', 1, {}),
        entry('prayer', 2, { prayerRequests: [{ id: 'p', text: 'For the crossing', isAnswered: false, createdAt: '2026-09-01T08:00:00.000Z' }] }),
      ],
    });
    const tree = render();
    const rows = tree.root.findAll((node: any) => node.type === TouchableOpacity && /^Reflection, day/.test(node.props.accessibilityLabel ?? ''));
    expect(rows).toHaveLength(1);
    expect(rows[0].props.accessibilityLabel).toContain('For the crossing');
    act(() => tree.unmount());
  });
});

describe('journal hub leftover eyebrow copy', () => {
  it('deletes leftover eyebrow copy instead of restyling it quieter', () => {
    const hub = readFileSync(join(process.cwd(), 'src/app/(tabs)/(journal)/index.tsx'), 'utf8');
    const compose = readFileSync(join(process.cwd(), 'src/app/(tabs)/(today)/journal.tsx'), 'utf8');
    const detail = readFileSync(join(process.cwd(), 'src/app/(tabs)/(today)/journal-detail.tsx'), 'utf8');

    expect(hub).not.toContain('FROM YOUR BIBLE');
    expect(hub).not.toContain('From your Bible');
    expect(hub).not.toContain('WRITTEN REFLECTIONS');
    expect(hub).not.toContain('Written reflections');
    expect(hub).not.toContain("'COMPLETED'");
    expect(hub).not.toContain("'CONTINUE'");
    expect(hub).not.toContain("'REFLECT'");
    expect(hub).not.toContain("textTransform: 'uppercase'");
    expect(hub).not.toContain('Your story is unfolding');
    expect(compose).not.toContain('DAY {');
    expect(compose).not.toContain('SOAP Journal');
    expect(compose).not.toContain('Take a moment to reflect');
    expect(compose).not.toContain('Beautiful reflection');
    expect(compose).not.toContain('Prayer Requests');
    expect(detail).not.toContain('Journal Entry');
    expect(detail).not.toContain('Prayer Requests');
    expect(detail).toContain('label="Scripture"');
    expect(detail).toContain('label="Observation"');
    expect(detail).toContain('label="Application"');
    expect(detail).toContain('label="Prayer"');
    expect(detail).toMatch(/SoapSectionDisplay[\s\S]*?Typography\.cardMeta[\s\S]*?colors\.textMuted/);
    expect(detail).toContain("Answered ${format(new Date(prayer.answeredAt), 'MMM d, yyyy')}");
  });
});
