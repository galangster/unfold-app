/**
 * Greptile A7 regression: two quick chapter taps resolve their verse-count
 * lookups in any order; only the latest tap may open the verse grid.
 */
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { BookChapterNavigator } from '../BookChapterNavigator';

const mockGetChapterVerseCount = jest.fn();

jest.mock('@/lib/bible-db', () => ({
  getChapterVerseCount: (...args: unknown[]) => mockGetChapterVerseCount(...args),
}));

jest.mock('@/hooks/useBibleSearch', () => ({
  useBibleSearch: () => ({ query: '', setQuery: jest.fn(), results: [], isSearching: false }),
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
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

  it('keeps the books and the close button out of the strip', () => {
    mockInsetRight = 84;
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BookChapterNavigator visible currentBookId={19} currentChapter={23} translation="BSB" onSelect={jest.fn()} onClose={jest.fn()} />,
      );
    });
    const layer = tree.root.findAll(node => typeof node.type === 'string' && node.props.testID === 'bible-navigator')[0];
    expect(StyleSheet.flatten(layer.props.style)).toMatchObject({ paddingLeft: 16, paddingRight: 100 });
  });
});

describe('BookChapterNavigator chapter selection (Greptile A7)', () => {
  beforeEach(() => {
    mockGetChapterVerseCount.mockReset();
  });

  it('opens the verse grid for the last tapped chapter when lookups resolve out of order', async () => {
    const deferred = new Map<number, (count: number) => void>();
    mockGetChapterVerseCount.mockImplementation(
      (_book: number, chapter: number) => new Promise<number>((resolve) => { deferred.set(chapter, resolve); }),
    );

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BookChapterNavigator visible currentBookId={43} currentChapter={1} translation="BSB" onSelect={jest.fn()} onClose={jest.fn()} />,
      );
    });
    await act(async () => {
      pressable(tree!.root, 'John, current book').props.onPress();
    });

    await act(async () => {
      void pressable(tree!.root, 'Chapter 2').props.onPress();
      void pressable(tree!.root, 'Chapter 3').props.onPress();
    });
    expect([...deferred.keys()]).toEqual([2, 3]);

    // Chapter 3 answers first, then the stale chapter 2 lookup lands.
    await act(async () => {
      deferred.get(3)!(36);
      await Promise.resolve();
    });
    await act(async () => {
      deferred.get(2)!(25);
      await Promise.resolve();
    });

    expect(pressable(tree!.root, 'Chapter 2')).toBeUndefined();
    expect(countVerseButtons(tree!.root)).toBe(36);
  });

  it('drops a chapter lookup that resolves after the navigator closed', async () => {
    let resolveCount: (count: number) => void = () => undefined;
    mockGetChapterVerseCount.mockImplementation(() => new Promise<number>((resolve) => { resolveCount = resolve; }));
    const props = { currentBookId: 43, currentChapter: 1, translation: 'BSB', onSelect: jest.fn(), onClose: jest.fn() };

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<BookChapterNavigator visible {...props} />);
    });
    await act(async () => {
      pressable(tree!.root, 'John, current book').props.onPress();
    });
    await act(async () => {
      void pressable(tree!.root, 'Chapter 3').props.onPress();
    });
    await act(async () => {
      tree!.update(<BookChapterNavigator visible={false} {...props} />);
    });
    await act(async () => {
      tree!.update(<BookChapterNavigator visible {...props} />);
    });
    await act(async () => {
      resolveCount(36);
      await Promise.resolve();
    });
    expect(countVerseButtons(tree!.root)).toBe(0);
  });

  it('drops a chapter lookup when the user switches to the Book tab first', async () => {
    let resolveCount: (count: number) => void = () => undefined;
    mockGetChapterVerseCount.mockImplementation(() => new Promise<number>((resolve) => { resolveCount = resolve; }));

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BookChapterNavigator visible currentBookId={43} currentChapter={1} translation="BSB" onSelect={jest.fn()} onClose={jest.fn()} />,
      );
    });
    await act(async () => {
      pressable(tree!.root, 'John, current book').props.onPress();
    });
    await act(async () => {
      void pressable(tree!.root, 'Chapter 3').props.onPress();
    });
    await act(async () => {
      pressable(tree!.root, 'Book tab, 1 of 3').props.onPress();
    });
    await act(async () => {
      resolveCount(36);
      await Promise.resolve();
    });
    expect(countVerseButtons(tree!.root)).toBe(0);
    expect(pressable(tree!.root, 'John, current book')).toBeDefined();
  });

  it('stays on the chapter grid when the verse-count lookup fails', async () => {
    mockGetChapterVerseCount.mockRejectedValue(new Error('db closed'));

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BookChapterNavigator visible currentBookId={43} currentChapter={1} translation="BSB" onSelect={jest.fn()} onClose={jest.fn()} />,
      );
    });
    await act(async () => {
      pressable(tree!.root, 'John, current book').props.onPress();
    });
    await act(async () => {
      await pressable(tree!.root, 'Chapter 1, current chapter').props.onPress();
    });
    expect(pressable(tree!.root, 'Chapter 1, current chapter')).toBeDefined();
    expect(countVerseButtons(tree!.root)).toBe(0);
  });
});
