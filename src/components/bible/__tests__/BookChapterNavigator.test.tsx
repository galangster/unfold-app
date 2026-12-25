import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { BookChapterNavigator } from '../BookChapterNavigator';

const mockGetChapterVerseCount = jest.fn();

jest.mock('@/lib/bible-db', () => ({
  getChapterVerseCount: (...args: unknown[]) => mockGetChapterVerseCount(...args),
}));

jest.mock('@/hooks/useBibleSearch', () => ({
  useBibleSearch: () => {
    const [query, setQuery] = jest.requireActual('react').useState('');
    const books = query === 'rom' ? [{ id: 45, name: 'Romans', abbreviation: 'Rom', chapterCount: 16 }] : [];
    return { query, setQuery, reference: null, books, counts: [], results: [], isSearching: false };
  },
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: jest.requireActual('react-native').FlatList }));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined, quick: () => undefined }, Leave: { quick: () => undefined } }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: object) => unknown) => selector({
    bibleChaptersRead: [],
    bibleReadingHistory: [
      { bookId: 43, bookName: 'John', chapter: 3, translation: 'BSB', lastReadAt: '' },
      { bookId: 19, bookName: 'Psalms', chapter: 23, verse: 4, translation: 'BSB', lastReadAt: '' },
    ],
  }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

let mockInsetRight = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: mockInsetRight }),
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }),
}));

jest.mock('@/components/ui', () => ({ alpha: (c: string) => c }));

jest.mock('@/components/icons', () => new Proxy({}, {
  get: (_target, name) => (name === '__esModule' ? true : () => null),
}));

function pressable(root: renderer.ReactTestInstance, accessibilityLabel: string) {
  return root.findAll(
    (node) => node.type === TouchableOpacity && node.props.accessibilityLabel === accessibilityLabel,
  )[0];
}

function countVerseButtons(root: renderer.ReactTestInstance) {
  return root.findAll(
    (node) => node.type === TouchableOpacity && /^Verse \d+/.test(String(node.props.accessibilityLabel ?? '')),
  ).length;
}

describe('BookChapterNavigator beside the iPhone Duo side strip', () => {
  afterEach(() => { mockInsetRight = 0; });

  it('keeps the books and the close button out of the strip', async () => {
    mockInsetRight = 84;
    mockGetChapterVerseCount.mockResolvedValue(6);
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BookChapterNavigator visible currentBookId={19} currentChapter={23} translation="BSB" onSelect={jest.fn()} onClose={jest.fn()} />,
      );
    });
    const layer = tree.root.findAll(node => typeof node.type === 'string' && node.props.testID === 'bible-navigator')[0];
    expect(StyleSheet.flatten(layer.props.style)).toMatchObject({ paddingLeft: 16, paddingRight: 100 });
  });
});

describe('BookChapterNavigator', () => {
  const onSelect = jest.fn();
  const open = async (props: Partial<React.ComponentProps<typeof BookChapterNavigator>> = {}) => {
    let tree!: renderer.ReactTestRenderer;
    const element = (extra = {}) => (
      <BookChapterNavigator visible currentBookId={43} currentChapter={1} translation="BSB" onSelect={onSelect} onClose={jest.fn()} {...props} {...extra} />
    );
    await act(async () => { tree = renderer.create(element()); });
    return { root: tree.root, update: (extra: object) => act(async () => { tree.update(element(extra)); }) };
  };
  const tap = (root: renderer.ReactTestInstance, label: string) => act(async () => { pressable(root, label).props.onPress(); });

  beforeEach(() => {
    onSelect.mockReset();
    mockGetChapterVerseCount.mockReset().mockResolvedValue(51);
  });

  it('opens a chapter as soon as it is tapped', async () => {
    const { root } = await open();
    await tap(root, 'Romans');
    await tap(root, 'Chapter 8');
    expect(onSelect).toHaveBeenCalledWith(45, 8);
  });

  it('goes back to another book where it was left', async () => {
    const { root } = await open();
    await tap(root, 'Continue reading Psalm 23');
    expect(onSelect).toHaveBeenCalledWith(19, 23, 4);
  });

  it('opens a book of one chapter at once', async () => {
    const { root } = await open();
    await tap(root, 'Jude');
    expect(onSelect).toHaveBeenCalledWith(65, 1);
  });

  it('offers the verses of the chapter that is open', async () => {
    const { root } = await open();
    await tap(root, 'Verse tab, 3 of 3');
    expect(countVerseButtons(root)).toBe(51);
    await tap(root, 'Verse 14');
    expect(onSelect).toHaveBeenCalledWith(43, 1, 14);
  });

  it('puts the steps away while a search shows its matches', async () => {
    const { root } = await open();
    await act(async () => { root.findAll((node) => typeof node.props.onChangeText === 'function')[0].props.onChangeText('rom'); });
    expect(pressable(root, 'Verse tab, 3 of 3')).toBeUndefined();
    await act(async () => { root.findAll((node) => typeof node.props.onChangeText === 'function')[0].props.onChangeText(''); });
    expect(pressable(root, 'Verse tab, 3 of 3')).toBeDefined();
  });

  it('goes on to the chapters of a book that the search names', async () => {
    const { root } = await open();
    await act(async () => { root.findAll((node) => typeof node.props.onChangeText === 'function')[0].props.onChangeText('rom'); });
    await tap(root, 'Go to Romans');
    await tap(root, 'Chapter 8');
    expect(onSelect).toHaveBeenCalledWith(45, 8);
  });

  it('never shows one chapter the verses of another when lookups finish out of order', async () => {
    const finish = new Map<number, (count: number) => void>();
    mockGetChapterVerseCount.mockImplementation(
      (_book: number, chapter: number) => new Promise<number>((resolve) => { finish.set(chapter, resolve); }),
    );
    const { root, update } = await open({ currentChapter: 2 });
    await update({ currentChapter: 3 });
    await tap(root, 'Verse tab, 3 of 3');
    await act(async () => { finish.get(3)!(36); });
    await act(async () => { finish.get(2)!(25); });
    expect(countVerseButtons(root)).toBe(36);
  });
});
