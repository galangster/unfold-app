import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { ChapterPage, type ChapterPageHandle } from '@/components/bible/ChapterPage';
import type { BlockPlace } from '@/components/bible/ReaderBlock';
import { useUnfoldStore } from '@/lib/store';

const PSALM_117 = 478 + 117;
const mockVerses = [
  { id: 1, bookId: 19, chapter: 117, verse: 1, text: 'Praise the LORD, all you nations! Extol Him, all you peoples!', translation: 'BSB' },
  { id: 2, bookId: 19, chapter: 117, verse: 2, text: 'For great is His loving devotion toward us, and the faithfulness of the LORD endures forever. Hallelujah!', translation: 'BSB' },
];

jest.mock('@/lib/store', () => ({
  useUnfoldStore: jest.requireActual('zustand').create((set: (next: (s: { bibleChaptersRead: number[] }) => object) => void) => ({
    bibleHighlights: [],
    bibleChaptersRead: [],
    finishBibleChapter: (number: number) => set((s) => ({ bibleChaptersRead: [...s.bibleChaptersRead, number] })),
  })),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: true }) }));
jest.mock('react-native-gesture-handler', () => {
  const pan = () => {
    const handlers: Record<string, unknown> = {};
    const gesture: Record<string, unknown> = { handlers };
    for (const name of ['activateAfterLongPress', 'maxPointers', 'shouldCancelWhenOutside']) gesture[name] = () => gesture;
    for (const name of ['onStart', 'onUpdate', 'onFinalize']) gesture[name] = (handler: unknown) => { handlers[name] = handler; return gesture; };
    return gesture;
  };
  return { Gesture: { Pan: pan }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('@/lib/haptics');
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: native.View, ScrollView: native.ScrollView },
    runOnJS: (fn: unknown) => fn,
    scrollTo: (_list: unknown, _x: number, y: number) => { mockFrame.scrolledTo = y; },
    useFrameCallback: (each: (frame: { timeSincePreviousFrame: number }) => void) => {
      mockFrame.next = () => each({ timeSincePreviousFrame: 16 });
      return { setActive: () => {} };
    },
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
type Placed = (contentKey: string, layoutKey: string, places: { verse: number; opens: boolean; top: number; bottom: number }[], stands: BlockPlace) => void;
/** One block with two verses, the second one from 400 on. */
const STANDS: BlockPlace = { id: 'a', top: 0, bottom: 460, verseUnder: (_x, y) => (y < 400 ? 1 : 2) };
const mockFrame = { next: () => {}, scrolledTo: 0 };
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
      ], STANDS);
      jest.advanceTimersByTime(1_000);
    });
    onReadTo.mockClear();
    act(() => ref.current!.follow(2, false));
    expect(onReadTo).not.toHaveBeenCalled();
    act(() => ref.current!.follow(9, true));
    expect(onReadTo).toHaveBeenCalledWith(PSALM_117, 2);
  });

  it('marks today’s reading as a thread and an older one where it begins, one for each place', () => {
    const reading = (key: string, from: number, to: number, today: boolean) => ({ kind: 'reading' as const, key, from, to, today, now: today, at: 0, devotionalId: 'd', series: '', dayNumber: 1, title: '', words: '' });
    const place = (secondBottom: number) => act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, 'phone', [
        { verse: 1, opens: true, top: 0, bottom: 400 },
        { verse: 2, opens: true, top: 400, bottom: secondBottom },
      ], STANDS);
      jest.advanceTimersByTime(1_000);
    });
    const marks = () => tree!.root.findAll((node) => typeof node.props.now === 'boolean' && typeof node.type !== 'string').map(({ props: { now, top, bottom } }) => ({ now, top, bottom }));
    draw({ story: [reading('today', 2, Infinity, true), reading('old', 2, 2, false), reading('older', 1, 1, false)] });
    expect(marks()).toEqual([]);
    place(460);
    expect(marks()).toEqual([{ now: true, top: 400, bottom: 460 - 12 }, { now: false, top: 18, bottom: 400 - 12 }]);
    // The verses moved, as when a larger type arrives.
    place(520);
    expect(marks()[0].bottom).toBe(520 - 12);
  });

  it('moves the thread aside for a psalm’s numbers, and keeps it in the middle where the numbers stand in the words', () => {
    const story = [{ kind: 'reading' as const, key: 'today', from: 1, to: 2, today: true, now: true, at: 0, devotionalId: 'd', series: '', dayNumber: 1, title: '', words: '' }];
    const threadAt = (layout: Partial<React.ComponentProps<typeof ChapterPage>>) => {
      draw({ story, showNumbers: true, side: 32, ...layout });
      act(() => {
        mockBlock.onPlace!(mockBlock.contentKey!, 'phone', [{ verse: 1, opens: true, top: 0, bottom: 400 }, { verse: 2, opens: true, top: 400, bottom: 460 }], STANDS);
        jest.advanceTimersByTime(1_000);
      });
      return tree!.root.findAll((node) => typeof node.props.now === 'boolean' && typeof node.type !== 'string')[0].props.left;
    };
    expect(threadAt({ pageLayout: 'verses' })).toBe(16);
    expect(threadAt({ pageLayout: 'paragraphs' })).toBeLessThan(16);
    expect(threadAt({ pageLayout: 'paragraphs', showNumbers: false })).toBe(16);
  });

  it('marks a reading that begins or ends on a verse this translation leaves out by the verses that are here', () => {
    const reading = (key: string, from: number, to: number) => ({ kind: 'reading' as const, key, from, to, today: true, now: true, at: 0, devotionalId: 'd', series: '', dayNumber: 1, title: '', words: '' });
    draw({ story: [reading('ends', 2, 3), reading('begins', 5, 6)] });
    act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, 'phone', [
        { verse: 1, opens: true, top: 0, bottom: 400 }, { verse: 2, opens: true, top: 400, bottom: 460 },
        { verse: 4, opens: true, top: 460, bottom: 500 }, { verse: 6, opens: true, top: 500, bottom: 600 },
      ], STANDS);
      jest.advanceTimersByTime(1_000);
    });
    const marks = tree!.root.findAll((node) => typeof node.props.now === 'boolean' && typeof node.type !== 'string').map(({ props: { top, bottom } }) => [top, bottom]);
    expect(marks).toEqual([[400, 460 - 12], [500, 600 - 12]]);
  });

  it('takes the verses a held finger goes over, and goes along at the foot of the screen', () => {
    const onHoldVerse = jest.fn();
    draw({ onHoldVerse, contentStyle: { paddingTop: 60 } });
    measure(3_000);
    act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, 'phone', [
        { verse: 1, opens: true, top: 0, bottom: 400 },
        { verse: 2, opens: true, top: 400, bottom: 460 },
      ], STANDS);
      jest.advanceTimersByTime(1_000);
    });
    const { GestureDetector } = jest.requireMock('react-native-gesture-handler');
    const { handlers } = tree!.root.findAllByType(GestureDetector)[1].props.gesture;
    // The column starts 60 below the head of the screen.
    const finger = (absoluteY: number) => ({ x: 40, y: absoluteY - 60, absoluteY });
    act(() => handlers.onStart(finger(300)));
    expect(onHoldVerse).toHaveBeenLastCalledWith(1, true);
    act(() => { handlers.onUpdate(finger(500)); mockFrame.next(); });
    expect(onHoldVerse).toHaveBeenLastCalledWith(2, false);
    expect(onHoldVerse).toHaveBeenCalledTimes(2);
    expect(mockFrame.scrolledTo).toBe(0);
    act(() => { handlers.onUpdate(finger(790)); mockFrame.next(); });
    expect(mockFrame.scrolledTo).toBeGreaterThan(5);
    act(() => handlers.onFinalize());
    const stopped = mockFrame.scrolledTo;
    act(() => mockFrame.next());
    expect(mockFrame.scrolledTo).toBe(stopped);
  });

  it('leaves the title and the card for the next chapter to a slow press', () => {
    draw({});
    const { GestureDetector } = jest.requireMock('react-native-gesture-handler');
    const { ChapterOpening } = jest.requireMock('@/components/bible/ChapterOpening');
    const { ChapterEnd } = jest.requireMock('@/components/bible/ChapterEnd');
    const words = tree!.root.findAllByType(GestureDetector)[1];
    expect(tree!.root.findAllByType(ChapterOpening)).toHaveLength(1);
    expect(words.findAllByType(ChapterOpening)).toHaveLength(0);
    expect(words.findAllByType(ChapterEnd)).toHaveLength(0);
  });

  describe('with a verse chosen, when the window changes', () => {
    const scrolls: number[] = [];
    const place = (layoutKey: string, secondTop: number, secondBottom: number) => act(() => {
      mockBlock.onPlace!(mockBlock.contentKey!, layoutKey, [
        { verse: 1, opens: true, top: 0, bottom: secondTop },
        { verse: 2, opens: true, top: secondTop, bottom: secondBottom },
      ], STANDS);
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
