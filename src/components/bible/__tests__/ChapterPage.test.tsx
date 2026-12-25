import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { ChapterPage, type ChapterPageHandle } from '@/components/bible/ChapterPage';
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
    scrollTo: () => {},
    useAnimatedReaction: () => {},
    useAnimatedRef: () => () => {},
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
type Placed = (contentKey: string, layoutKey: string, places: { verse: number; opens: boolean; top: number; bottom: number }[]) => void;
const mockBlock: { onPlace?: Placed; contentKey?: string } = {};
jest.mock('@/components/bible/ReaderBlock', () => ({
  ReaderBlock: ({ onPlace, contentKey }: { onPlace: Placed; contentKey: string }) => {
    Object.assign(mockBlock, { onPlace, contentKey });
    return null;
  },
}));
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
        inks={{ isDark: true, text: '#fff', number: '#888', accent: '#c8a55c', red: '#e88', onInk: { text: '#fff', red: '#fbb' } }}
        layoutKey="phone" width={390} side={32} frameStyle={{}} contentStyle={{}} chosen={noVerses} coveredBelow={0} target={null}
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

  it('goes along with a finger on the line of verses, and stays where it lets go', () => {
    const ref = React.createRef<ChapterPageHandle>();
    draw({ ref });
    measure(3_000);
    act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, 'phone', [
        { verse: 1, opens: true, top: 0, bottom: 400 },
        { verse: 2, opens: true, top: 400, bottom: 460 },
      ]);
      jest.advanceTimersByTime(1_000);
    });
    onReadTo.mockClear();
    act(() => ref.current!.follow(2, false));
    expect(onReadTo).not.toHaveBeenCalled();
    act(() => ref.current!.follow(9, true));
    expect(onReadTo).toHaveBeenCalledWith(PSALM_117, 2);
  });

  describe('with a verse chosen, when the window changes', () => {
    const scrolls: number[] = [];
    const place = (layoutKey: string, secondTop: number, secondBottom: number) => act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, layoutKey, [
        { verse: 1, opens: true, top: 0, bottom: secondTop },
        { verse: 2, opens: true, top: secondTop, bottom: secondBottom },
      ]);
      jest.advanceTimersByTime(1_000);
    });
    const list = () => tree!.root.findByType(ScrollView);
    const page = { contentStyle: { paddingTop: 60 }, coveredBelow: 300 };
    /** A page 800 high, with the second verse at 400 and the tray from 500. */
    const open = (chosen: ReadonlySet<number>, coveredBelow = page.coveredBelow) => {
      draw({ ...page, coveredBelow, chosen, layoutKey: 'wide' });
      jest.spyOn(list().instance as ScrollView, 'scrollTo').mockImplementation((to) => { scrolls.push((to as { y: number }).y); });
      measure(3_000);
      place('wide', 400, 460);
    };
    const rest = (y: number) => {
      act(() => list().props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { y } } }));
      scrolls.length = 0;
    };
    const narrow = (chosen: ReadonlySet<number>, coveredBelow = page.coveredBelow) => {
      draw({ ...page, coveredBelow, chosen, layoutKey: 'narrow' });
      place('narrow', 504, 590);
    };
    const shorten = (height: number) => act(() => {
      list().props.onLayout({ nativeEvent: { layout: { height } } });
      jest.advanceTimersByTime(1_000);
    });
    /** Where the foot of the second verse stands on the screen. */
    const footAt = (bottom: number) => bottom + 60 - scrolls.at(-1)!;
    beforeEach(() => { scrolls.length = 0; });

    it('lifts a verse clear of the tray as it is chosen', () => {
      open(noVerses, 0);
      rest(0);
      draw({ ...page, chosen: new Set([2]), layoutKey: 'wide' });
      expect(scrolls).toHaveLength(1);
      expect(footAt(460)).toBeLessThanOrEqual(500);
    });

    it('keeps the verse where it stood on the screen', () => {
      open(new Set([2]), 0);
      rest(0);
      narrow(new Set([2]), 0);
      expect(scrolls).toEqual([104]);
    });

    it('lifts it clear of the tray when its longer text would reach under it', () => {
      open(new Set([2]));
      rest(0);
      narrow(new Set([2]));
      expect(footAt(590)).toBeLessThanOrEqual(500);
      expect(scrolls.at(-1)).toBeLessThanOrEqual(504);
    });

    it('does so with an earlier chosen verse above the screen', () => {
      open(new Set([1, 2]));
      rest(10);
      narrow(new Set([1, 2]));
      expect(footAt(590)).toBeLessThanOrEqual(500);
    });

    it('brings a verse from below the foot of a shorter window', () => {
      open(new Set([2]));
      rest(0);
      draw({ ...page, chosen: new Set([2]), layoutKey: 'narrow' });
      shorten(420);
      place('narrow', 504, 590);
      expect(footAt(590)).toBeLessThanOrEqual(420);
      expect(scrolls.at(-1)).toBeLessThanOrEqual(504);
    });

    it('does so when the words keep their width', () => {
      open(new Set([2]));
      rest(0);
      shorten(420);
      expect(scrolls.at(-1)).toBeGreaterThan(0);
      expect(footAt(460)).toBeLessThanOrEqual(420);
      expect(scrolls.at(-1)).toBeLessThanOrEqual(400);
    });

    it('stays at the verse it was on with none chosen', () => {
      open(noVerses, 0);
      rest(0);
      narrow(noVerses, 0);
      expect(scrolls).toEqual([0]);
      scrolls.length = 0;
      shorten(420);
      expect(scrolls).toEqual([]);
    });
  });
});
