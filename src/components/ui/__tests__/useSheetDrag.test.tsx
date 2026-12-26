import React from 'react';
import { useSheetDrag } from '../useSheetMotion';

const renderer = require('react-test-renderer');
const { act } = renderer;

type DragEvent = { translationY: number; velocityY: number };
type Handlers = { start?: () => void; update?: (e: DragEvent) => void; end?: (e: DragEvent) => void };

const mockHandlers: Handlers = {};
const mockSpring = jest.fn((to: number, _config?: { velocity?: number }) => to);

jest.mock('react-native-gesture-handler', () => ({
  Gesture: {
    Pan: () => {
      const pan = {
        activeOffsetY: () => pan,
        failOffsetX: () => pan,
        onStart: (fn: () => void) => { mockHandlers.start = fn; return pan; },
        onUpdate: (fn: (e: DragEvent) => void) => { mockHandlers.update = fn; return pan; },
        onEnd: (fn: (e: DragEvent) => void) => { mockHandlers.end = fn; return pan; },
      };
      return pan;
    },
  },
}));
jest.mock('react-native-reanimated', () => ({
  Easing: { bezier: () => 'curve', out: () => 'curve', inOut: () => 'curve' },
  runOnJS: (fn: () => void) => fn,
  useAnimatedStyle: (fn: () => object) => fn(),
  useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
  withSpring: (to: number, config?: { velocity?: number }) => mockSpring(to, config),
  withTiming: (to: number) => to,
}));

function setup(startAt = 0, reducedMotion = false) {
  const translateY = { value: startAt };
  const thrown = { value: 0 };
  const onDismiss = jest.fn();
  function Probe() {
    useSheetDrag({ translateY: translateY as never, thrown: thrown as never, reducedMotion }, onDismiss);
    return null;
  }
  act(() => { renderer.create(<Probe />); });
  const drag = (translation: number, velocityY: number) => {
    mockHandlers.start?.();
    mockHandlers.update?.({ translationY: translation, velocityY });
    const held = translateY.value;
    mockHandlers.end?.({ translationY: translation, velocityY });
    return held;
  };
  return { translateY, thrown, onDismiss, drag };
}

describe('useSheetDrag', () => {
  beforeEach(() => mockSpring.mockClear());

  it('dismisses on a short quick flick', () => {
    const { drag, onDismiss, thrown } = setup();
    drag(20, 900);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    // The slide out goes on at that speed.
    expect(thrown.value).toBe(900);
  });

  it('keeps the sheet when a long drag ends with a flick back up', () => {
    const { drag, onDismiss, translateY } = setup();
    drag(140, -900);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(translateY.value).toBe(0);
  });

  it('returns at the speed the finger left it', () => {
    const { drag } = setup();
    drag(40, 220);
    expect(mockSpring).toHaveBeenCalledWith(0, expect.objectContaining({ velocity: 220, dampingRatio: 1 }));
  });

  it('continues from where it was caught, and resists past the top', () => {
    expect(setup(100).drag(30, 0)).toBe(130);
    expect(setup(0).drag(-50, 0)).toBe(-10);
  });

  it('snaps back without a spring under reduced motion', () => {
    const { drag, translateY } = setup(0, true);
    drag(40, 0);
    expect(translateY.value).toBe(0);
    expect(mockSpring).not.toHaveBeenCalled();
  });
});
