import React from 'react';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { PlacePicker } from '@/components/bible/PlacePicker';
import { booksGrid, numbersGrid, pickCell, type PickGrid, type PickRoom } from '@/lib/place-picker';

/** The gestures as they were last built, by the order they are drawn in. */
type Touches = Record<'onBegin' | 'onUpdate' | 'onFinalize', (event: { absoluteX: number; absoluteY: number; x: number; state: number }) => void>;

jest.mock('react-native-gesture-handler', () => {
  const pan = () => {
    const handlers: Record<string, unknown> = {};
    const gesture: Record<string, unknown> = { handlers };
    for (const name of ['minDistance', 'maxPointers', 'shouldCancelWhenOutside', 'enabled']) gesture[name] = () => gesture;
    for (const name of ['onBegin', 'onUpdate', 'onFinalize']) gesture[name] = (handler: unknown) => { handlers[name] = handler; return gesture; };
    return gesture;
  };
  return { Gesture: { Pan: pan }, GestureDetector: ({ children }: { children: React.ReactNode }) => children, State: { CANCELLED: 3, END: 5 } };
});
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: new Proxy({}, { get: () => () => (value: number) => value }),
    interpolate: (value: number) => value,
    runOnJS: (call: unknown) => call,
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/arrive', () => ({ Arrive: new Proxy({}, { get: () => () => undefined }), Leave: { drop: () => undefined, quick: () => undefined } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: () => null }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/light/LightPool', () => ({ LightPool: () => null }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: {}, mode: 'dark' }) }));
jest.mock('@/components/navigation/BesideLamp', () => ({ BesideLamp: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/bible-db', () => ({ getChapterVerseCount: jest.fn(async () => 36) }));
jest.mock('@/components/bible/PickerSearch', () => ({ PickerSearch: () => null }));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: () => null, useTabBarContentHeight: () => 60 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 60, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: object) => unknown) => pick({ bibleReadingHistory: [], bibleChaptersRead: [] }) }));

const { GestureDetector } = jest.requireMock('react-native-gesture-handler');
const { width, height } = jest.requireActual('react-native').Dimensions.get('window');
const WIDTH = Math.min(width, 600);
const LEFT = width >= 900 ? width - WIDTH - 16 : (width - WIDTH) / 2;
const ROOM: PickRoom = { width: WIDTH, top: 56, bottom: height - 60 - 34 - 4 };
const BOOKS = booksGrid(ROOM, 8);

describe('PlacePicker', () => {
  let tree: ReactTestRenderer;
  const onGo = jest.fn();
  const onClose = jest.fn();
  const onOpen = jest.fn();
  const onScrub = jest.fn();
  const draw = (open: boolean, chapter = 3) => {
    const element = (
      <PlacePicker
        bookId={43} chapter={chapter} translation="BSB" open={open} onOpen={onOpen} onClose={onClose} onGo={onGo} onScrub={onScrub}
        teaches={false} away={{ value: 0 } as never} isAway={false} inFront hidden={false} beside={0}
      />
    );
    act(() => { if (tree) tree.update(element); else tree = renderer.create(element); });
  };
  const touches = (index: number): Touches => tree.root.findAllByType(GestureDetector)[index].props.gesture.handlers;
  const button = () => touches(0);
  const page = () => touches(1);
  const on = (grid: PickGrid, number: number) => {
    const cell = pickCell(grid, number - 1);
    return { absoluteX: LEFT + cell.x + cell.width / 2, absoluteY: 60 + cell.y + cell.height / 2, x: 0, state: 5 };
  };
  const PILL = { absoluteX: width - 40, absoluteY: height - 60, x: 0, state: 5 };
  const near = (event: { absoluteX: number; absoluteY: number }) => ({ x: event.absoluteX - LEFT, y: event.absoluteY - 60 });
  const chapters = (book: number, count: number) => numbersGrid({ id: `${book}`, count, room: ROOM, edge: 12, near: near(on(BOOKS, book)) });
  const wait = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
  const press = () => {
    act(() => button().onBegin(PILL));
    expect(onOpen).toHaveBeenCalled();
    draw(true);
  };
  const says = (node: ReactTestInstance): string => node.children.map((child) => (typeof child === 'string' ? child : says(child))).join('');
  const title = () => says(tree.root.findAll((node) => (node.type as unknown) === 'Text' && node.props.accessibilityRole === 'header')[0]);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    tree = undefined as never;
    draw(false);
  });
  afterEach(async () => {
    // The verses of the chapter it went to are counted last.
    await wait(0);
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  it('goes to a book, a chapter and a verse in one slide', async () => {
    press();
    act(() => button().onUpdate(on(BOOKS, 45)));
    expect(title()).toBe('Romans');
    await wait(430);
    const romans = chapters(45, 16);
    act(() => button().onUpdate(on(romans, 8)));
    act(() => button().onUpdate(on(romans, 1)));
    act(() => button().onUpdate(on(romans, 8)));
    expect(title()).toBe('Romans 8');
    await wait(620);
    expect(title()).toBe('Romans 8, which verse?');
    const at = on(romans, 8);
    const verses = numbersGrid({ id: '45:8', count: 36, room: ROOM, edge: 12, near: near(at) });
    act(() => button().onUpdate(on(verses, 1)));
    act(() => button().onUpdate(on(verses, 28)));
    expect(title()).toBe('Romans 8:28');
    await act(async () => button().onFinalize(on(verses, 28)));
    expect(onGo).toHaveBeenCalledWith(45, 8, 28);
  });

  it('goes to the chapter when the finger lifts on it, also just after its verses opened', async () => {
    press();
    act(() => button().onUpdate(on(BOOKS, 45)));
    await wait(430);
    const eight = on(chapters(45, 16), 8);
    act(() => button().onUpdate(on(chapters(45, 16), 1)));
    act(() => button().onUpdate(eight));
    await act(async () => button().onFinalize(eight));
    expect(onGo).toHaveBeenLastCalledWith(45, 8, undefined);

    draw(false);
    await wait(400);
    press();
    act(() => button().onUpdate(on(BOOKS, 45)));
    await wait(430);
    act(() => button().onUpdate(on(chapters(45, 16), 1)));
    act(() => button().onUpdate(eight));
    await wait(620);
    await act(async () => button().onFinalize(eight));
    expect(onGo).toHaveBeenCalledTimes(2);
    expect(onGo).toHaveBeenLastCalledWith(45, 8, undefined);
  });

  it('chooses nothing that opened under a finger at rest', async () => {
    press();
    const romans = on(BOOKS, 45);
    act(() => button().onUpdate(romans));
    await wait(430);
    act(() => button().onUpdate({ ...romans, absoluteX: romans.absoluteX + 5 }));
    await act(async () => button().onFinalize({ ...romans, absoluteX: romans.absoluteX + 5 }));
    expect(onGo).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(title()).toBe('Romans');
  });

  it('stays open after a tap on the button, and then takes one tap for a book and one for a chapter', async () => {
    press();
    await act(async () => button().onFinalize(PILL));
    expect(onClose).not.toHaveBeenCalled();
    act(() => { page().onBegin(on(BOOKS, 19)); page().onFinalize(on(BOOKS, 19)); });
    expect(title()).toBe('Psalms');
    const psalm = on(chapters(19, 150), 23);
    await act(async () => { page().onBegin(psalm); page().onFinalize(psalm); });
    expect(onGo).toHaveBeenCalledWith(19, 23, undefined);
  });

  it('counts the verses again after there was no Bible to count them in', async () => {
    const { getChapterVerseCount } = jest.requireMock('@/lib/bible-db');
    getChapterVerseCount.mockResolvedValueOnce(0);
    draw(true);
    const named = (label: string) => tree.root.findAll((node) => node.props.accessibilityLabel === label && Boolean(node.props.onAccessibilityAction))[0];
    act(() => named('Ruth').props.onAccessibilityTap());
    const ask = () => act(async () => { named('Chapter 2').props.onAccessibilityAction({ nativeEvent: { actionName: 'verses' } }); });
    await ask();
    expect(title()).toBe('Ruth');
    await ask();
    expect(title()).toBe('Ruth 2, which verse?');
  });

  it('goes straight to a book with one chapter', async () => {
    press();
    act(() => button().onUpdate(on(BOOKS, 65)));
    await act(async () => button().onFinalize(on(BOOKS, 65)));
    expect(onGo).toHaveBeenCalledWith(65, 1, undefined);
  });

  it('puts the verses of the chapter at the foot after a jump, and lets the page follow a finger along them', async () => {
    press();
    act(() => button().onUpdate(on(BOOKS, 43)));
    await wait(430);
    act(() => button().onUpdate(on(chapters(43, 21), 1)));
    act(() => button().onUpdate(on(chapters(43, 21), 15)));
    await act(async () => button().onFinalize(on(chapters(43, 21), 15)));
    draw(false, 15);
    await wait(0);
    const strip = () => tree.root.findAll((node) => node.props.testID === 'bible-verse-strip');
    expect(strip().length).toBeGreaterThan(0);
    const along = touches(0);
    act(() => along.onBegin({ absoluteX: 0, absoluteY: 0, x: 0, state: 2 }));
    expect(onScrub).toHaveBeenLastCalledWith(1, false);
    act(() => along.onUpdate({ absoluteX: 0, absoluteY: 0, x: width, state: 4 }));
    expect(onScrub).toHaveBeenLastCalledWith(36, false);
    act(() => along.onFinalize({ absoluteX: 0, absoluteY: 0, x: width, state: 5 }));
    expect(onScrub).toHaveBeenLastCalledWith(36, true);
    await wait(1400);
    expect(strip()).toHaveLength(0);
  });

  it('closes when a slide ends away from every book, or the phone takes the touch', async () => {
    press();
    act(() => button().onUpdate({ ...PILL, absoluteX: 2, absoluteY: 62 }));
    await act(async () => button().onFinalize({ ...PILL, absoluteX: 2, absoluteY: 62 }));
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => button().onBegin(PILL));
    await act(async () => button().onFinalize({ ...PILL, state: 3 }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onGo).not.toHaveBeenCalled();
  });

  it('gives a screen reader every book, and the verses of a chapter', async () => {
    draw(true);
    const named = (label: string) => tree.root.findAll((node) => node.props.accessibilityLabel === label && Boolean(node.props.onAccessibilityAction))[0];
    expect(named('John, current book').props.accessibilityState).toEqual({ selected: true });
    act(() => named('Ruth').props.onAccessibilityTap());
    await act(async () => { named('Chapter 2').props.onAccessibilityAction({ nativeEvent: { actionName: 'verses' } }); });
    await act(async () => named('Verse 4').props.onAccessibilityTap());
    expect(onGo).toHaveBeenCalledWith(8, 2, 4);
  });
});
