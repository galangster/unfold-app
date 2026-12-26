import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ChapterPager, type ChapterPagerHandle } from '@/components/bible/ChapterPager';

jest.mock('react-native-gesture-handler', () => {
  const gesture = () => {
    const handlers: Record<string, unknown> = {};
    const made: Record<string, unknown> = { handlers };
    for (const name of ['blocksExternalGesture', 'hitSlop', 'activeOffsetX', 'failOffsetY']) made[name] = () => made;
    for (const name of ['onStart', 'onUpdate', 'onEnd']) made[name] = (handler: unknown) => { handlers[name] = handler; return made; };
    return made;
  };
  return { Gesture: { Pan: gesture, Native: gesture }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  cancelAnimation: () => {},
  runOnJS: (call: unknown) => call,
  useAnimatedStyle: (style: () => object) => style(),
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  withDelay: (_wait: number, value: unknown) => value,
  withSequence: (...values: unknown[]) => values[values.length - 1],
  withSpring: (value: unknown) => value,
  withTiming: (value: unknown) => value,
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#fff', mode: 'dark' }) }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));

const { GestureDetector } = jest.requireMock('react-native-gesture-handler');
const WIDTH = 400;

describe('ChapterPager', () => {
  let tree: ReactTestRenderer;
  const onTurn = jest.fn();
  const ref = React.createRef<ChapterPagerHandle>();
  const shown: number[] = [];
  const element = (number: number) => (
    <ChapterPager
      ref={ref} number={number} width={WIDTH} onTurn={onTurn} peeks={false} onPeeked={() => {}}
      renderPage={({ number: page }) => { shown.push(page); return null; }}
    />
  );
  const draw = (number: number) => act(() => {
    if (tree) tree.update(element(number));
    else tree = renderer.create(element(number));
  });
  const flick = (dx: number, speed: number) => act(() => {
    const { handlers } = tree.root.findByType(GestureDetector).props.gesture;
    handlers.onStart();
    handlers.onUpdate({ translationX: dx });
    handlers.onEnd({ velocityX: speed });
  });

  beforeEach(() => {
    jest.useFakeTimers();
    onTurn.mockClear();
    shown.length = 0;
    tree = undefined as never;
  });
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  it('turns on with a flick to the left and back with one to the right', () => {
    draw(500);
    flick(-60, -900);
    expect(onTurn).toHaveBeenLastCalledWith(501, 500);
    draw(501);
    flick(60, 900);
    expect(onTurn).toHaveBeenLastCalledWith(500, 501);
  });

  it('places the chapters beside it by their own width, so none is on the page after the phone unfolds', () => {
    draw(500);
    const moved = tree.root.findAll((node) => typeof node.type === 'string')
      .flatMap(({ props }) => [props.style].flat(3))
      .flatMap((style) => style?.transform ?? [])
      .map(({ translateX }: { translateX?: unknown }) => translateX);
    expect(moved.length).toBeGreaterThan(0);
    for (const x of moved) expect(x).toMatch(/^-?[\d.]+%$/);
    expect(moved).toContain('0%');
  });

  it('goes on from the chapter it is turning to when flicks come faster than the page is drawn', () => {
    draw(500);
    flick(-60, -900);
    flick(-60, -900);
    expect(onTurn.mock.calls).toEqual([[501, 500], [502, 501]]);
    expect(shown).toContain(502);
    // The route shows the first turn late. The next flick still goes on from the second.
    draw(501);
    flick(-60, -900);
    expect(onTurn).toHaveBeenLastCalledWith(503, 502);
    draw(503);
    act(() => ref.current!.turn(-1));
    expect(onTurn).toHaveBeenLastCalledWith(502, 503);
  });

  it('stays at the first and the last chapter', () => {
    draw(1);
    flick(200, 900);
    act(() => ref.current!.turn(-1));
    expect(onTurn).not.toHaveBeenCalled();
    act(() => tree.unmount());
    tree = undefined as never;
    draw(1189);
    flick(-200, -900);
    expect(onTurn).not.toHaveBeenCalled();
  });
});
