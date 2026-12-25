import { act, renderHook } from '@testing-library/react-native';
import { Touch } from '@/lib/haptics';
import { useHold } from '../kit/useHold';
import { useHum } from '../kit/useHum';
import { useSteps } from '../kit/useSteps';

jest.mock('@/lib/haptics');
/** Holds what the drawing side has to say, for as long as it is a list. */
let mockLate: (() => void)[] | null = null;
const mockHeld: Record<string, (...said: unknown[]) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const gesture: unknown = new Proxy({}, {
    get: (_held, name: string) => (value: unknown) => {
      if (name.startsWith('on')) mockHeld[name] = value as (typeof mockHeld)[string];
      return gesture;
    },
  });
  return { Gesture: { Pan: () => gesture, Tap: () => gesture, Race: () => gesture } };
});
jest.mock('react-native-reanimated', () => {
  const { useEffect, useRef } = jest.requireActual('react');
  const last = (...all: unknown[]) => all.at(-1);
  return {
    ReduceMotion: { Never: 'never' },
    Easing: { ease: 0, quad: 0, linear: 0, out: () => 0, in: () => 0, inOut: () => 0, bezier: () => 0 },
    cancelAnimation: () => undefined,
    runOnJS: (run: (...said: unknown[]) => void) => (...said: unknown[]) => { if (mockLate) mockLate.push(() => run(...said)); else run(...said); },
    useSharedValue: (first: unknown) => useRef({ value: first }).current,
    useAnimatedReaction: (read: () => unknown, react: (now: unknown, before: unknown) => void) => {
      const before = useRef(null);
      useEffect(() => { const now = read(); react(now, before.current); before.current = now; });
    },
    // Moves end at once.
    withTiming: (to: number, _how?: unknown, done?: (ended: boolean) => void) => { done?.(true); return to; },
    withDelay: last, withSequence: last, withRepeat: () => 0,
  };
});

beforeEach(() => { jest.clearAllMocks(); mockLate = null; });

describe('a method gone through by steps', () => {
  const start = (still = false) => renderHook(() => useSteps({ count: 3, way: 'up', reach: 100, still }));
  const go = (view: ReturnType<typeof start>, move: 'next' | 'previous' | 'again') => { act(() => view.result.current[move]()); view.rerender({}); };

  it('has a notch for each step, the later ones crisper, and arrives at its end once', () => {
    const view = start();
    go(view, 'next');
    expect(Touch.notch).toHaveBeenLastCalledWith(0.5);
    expect(Touch.arrives).not.toHaveBeenCalled();
    go(view, 'next');
    expect(Touch.notch).toHaveBeenLastCalledWith(1);
    expect(Touch.arrives).toHaveBeenCalledTimes(1);
    go(view, 'previous');
    go(view, 'next');
    expect(Touch.arrives).toHaveBeenCalledTimes(1);
  });

  it('goes back to the start in silence, and arrives anew after it', () => {
    const view = start();
    go(view, 'next');
    go(view, 'next');
    jest.clearAllMocks();
    go(view, 'again');
    expect(Touch.notch).not.toHaveBeenCalled();
    go(view, 'next');
    go(view, 'next');
    expect(Touch.arrives).toHaveBeenCalledTimes(1);
  });

  it('is told of the end once where nothing moves', () => {
    const view = start(true);
    go(view, 'next');
    jest.clearAllMocks();
    go(view, 'next');
    expect(Touch.notch).not.toHaveBeenCalled();
    expect(Touch.arrives).toHaveBeenCalledTimes(1);
  });
});

describe('something held until it is full', () => {
  it('hums as it fills, and stops when the thumb lifts, even for a step still on its way', () => {
    const held = { value: 0 };
    const view = renderHook(({ holding }: { holding: boolean }) => useHum(held as never, holding), { initialProps: { holding: true } });
    held.value = 0.5;
    view.rerender({ holding: true });
    expect(Touch.hold).toHaveBeenLastCalledWith(0.5);
    mockLate = [];
    held.value = 0.75;
    view.rerender({ holding: true });
    expect(mockLate).toHaveLength(1);
    view.rerender({ holding: false });
    expect(Touch.letGo).toHaveBeenCalledTimes(1);
    mockLate.forEach((say) => say());
    expect(Touch.hold).toHaveBeenCalledTimes(1);
  });

  it('has a notch for each part that fills, over the hum, until the thumb slips', () => {
    const view = renderHook(() => useHold({ still: false, beats: 4, onLetGo: jest.fn() }));
    mockLate = [];
    act(() => mockHeld.onBegin());
    const say = () => act(() => { mockLate!.splice(0).forEach((one) => one()); });
    const fillTo = (share: number) => { view.result.current.held.value = share; view.rerender({}); };
    // Here the move ends at once, so how full it is comes by hand, and its end is never told.
    say();
    fillTo(0.25);
    mockLate.length = 0;
    fillTo(0.5);
    say();
    expect(Touch.hold).toHaveBeenLastCalledWith(0.5);
    expect(Touch.notch).toHaveBeenLastCalledWith(0.5);
    act(() => mockHeld.onFinalize());
    say();
    expect(Touch.letGo).toHaveBeenCalledTimes(1);
    expect(Touch.arrives).not.toHaveBeenCalled();
  });

  it('says that it is full, and opens when it is let go', () => {
    const letGo = jest.fn();
    const view = renderHook(() => useHold({ still: false, beats: 4, onLetGo: letGo }));
    act(() => mockHeld.onBegin());
    expect(view.result.current.full).toBe(true);
    expect(Touch.arrives).toHaveBeenCalledTimes(1);
    expect(Touch.blooms).not.toHaveBeenCalled();
    act(() => mockHeld.onFinalize());
    expect(letGo).toHaveBeenCalledTimes(1);
    expect(Touch.blooms).toHaveBeenCalledTimes(1);
  });
});
