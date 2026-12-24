import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { ChapterPage } from '@/components/bible/ChapterPage';
import { useUnfoldStore } from '@/lib/store';

const PSALM_117 = 478 + 117;
const mockVerses = [
  { id: 1, bookId: 19, chapter: 117, verse: 1, text: 'Praise the LORD, all you nations!', translation: 'BSB' },
  { id: 2, bookId: 19, chapter: 117, verse: 2, text: 'For great is His loving devotion toward us.', translation: 'BSB' },
];

jest.mock('@/lib/store', () => ({
  useUnfoldStore: jest.requireActual('zustand').create((set: (next: (s: { bibleChaptersRead: number[] }) => object) => void) => ({
    bibleHighlights: [],
    bibleChaptersRead: [],
    finishBibleChapter: (number: number) => set((s) => ({ bibleChaptersRead: [...s.bibleChaptersRead, number] })),
  })),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: true }) }));
jest.mock('react-native-gesture-handler', () => ({ GestureDetector: ({ children }: { children: unknown }) => children }));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: native.View, ScrollView: native.ScrollView },
    runOnJS: (fn: unknown) => fn,
    useAnimatedScrollHandler: () => () => {},
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
    useReducedMotion: () => true,
    withTiming: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    Easing: new Proxy({}, { get: () => () => (value: number) => value }),
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/hooks/useBibleChapter', () => ({ useBibleChapter: () => ({ verses: mockVerses, isLoading: false, isError: false, refetch: () => {} }) }));
jest.mock('@/components/bible/ReaderBlock', () => ({ ReaderBlock: () => null }));
jest.mock('@/components/bible/ChapterOpening', () => ({ ChapterOpening: () => null }));
jest.mock('@/components/bible/ChapterEnd', () => ({ ChapterEnd: () => null }));
jest.mock('@/components/bible/VerseLight', () => ({ VerseLight: () => null }));
jest.mock('@/components/ui', () => ({ Button: () => null }));
jest.mock('@/components/light/LinesToCome', () => ({ LinesToCome: () => null }));

const shared = <T,>(value: T) => ({ value }) as never;
const chrome = { hidden: shared(false), held: shared(false), offset: shared(0), progress: shared(0), onHidden: () => {} };
const noVerses: ReadonlySet<number> = new Set();

describe('ChapterPage', () => {
  let tree: ReactTestRenderer | undefined;
  const onReadTo = jest.fn();
  const draw = (props: Partial<React.ComponentProps<typeof ChapterPage>>) => {
    const element = (
      <ChapterPage
        number={PSALM_117} active settled translation="BSB" pageLayout="paragraphs" showNumbers redLetters
        inks={{ isDark: true, text: '#fff', number: '#888', accent: '#c8a55c', red: '#e88' }}
        layoutKey="phone" width={390} frameStyle={{}} contentStyle={{}} chosen={noVerses} coveredBelow={0} target={null}
        chrome={chrome} scrollGesture={{} as never} onPressVerse={() => {}} onHoldVerse={() => {}} onReadTo={onReadTo}
        onNext={() => {}} onOpenNavigator={() => {}} fontSize={20} lineHeight={36} fontFamily="SourceSerif" fontScale={1}
        {...props}
      />
    );
    act(() => { if (tree) tree.update(element); else tree = renderer.create(element); });
  };
  const measure = (height: number) => {
    const scroll = tree!.root.findByType(ScrollView);
    act(() => {
      scroll.props.onLayout({ nativeEvent: { layout: { height: 800 } } });
      scroll.props.onContentSizeChange(390, height);
    });
  };
  const read = () => useUnfoldStore.getState().bibleChaptersRead;

  beforeEach(() => {
    jest.useFakeTimers();
    onReadTo.mockClear();
    useUnfoldStore.setState({ bibleChaptersRead: [] });
  });
  afterEach(() => {
    act(() => tree?.unmount());
    tree = undefined;
    jest.useRealTimers();
  });

  it('counts a chapter that fits the screen as read when the reader turned to it', () => {
    draw({ active: false, settled: false });
    measure(500);
    act(() => { jest.advanceTimersByTime(10_000); });
    expect(read()).toEqual([]);
    draw({ active: true });
    act(() => { jest.advanceTimersByTime(5_000); });
    expect(read()).toEqual([]);
    act(() => { jest.advanceTimersByTime(2_000); });
    expect(read()).toEqual([PSALM_117]);
  });

  it('does not count a chapter the reader only flicked past, or one with more below', () => {
    draw({});
    measure(500);
    act(() => { jest.advanceTimersByTime(1_000); });
    draw({ active: false });
    act(() => { jest.advanceTimersByTime(10_000); });
    draw({ active: true });
    measure(5_000);
    act(() => { jest.advanceTimersByTime(10_000); });
    expect(read()).toEqual([]);
  });

  it('says where it stands as it becomes the page being read, at a verse this translation has', () => {
    draw({ active: false });
    expect(onReadTo).not.toHaveBeenCalled();
    draw({ active: true, target: { key: 'a', verse: 9, found: true } });
    expect(onReadTo).toHaveBeenLastCalledWith(PSALM_117, 2);
  });
});
