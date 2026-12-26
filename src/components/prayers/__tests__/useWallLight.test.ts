import { renderHook } from '@testing-library/react-native';
import { useWallLight } from '../useWallLight';

const mockTimed = jest.fn((to: number, _how: { reduceMotion?: string }) => to);
jest.mock('react-native-reanimated', () => ({
  Easing: new Proxy({}, { get: () => () => 0 }),
  ReduceMotion: { Never: 'never' },
  useSharedValue: (first: unknown) => jest.requireActual('react').useRef({ value: first }).current,
  withTiming: (to: number, how: { reduceMotion?: string }) => mockTimed(to, how),
}));

const hook = (still: boolean) => renderHook(() => useWallLight({ still, near: null, answered: false })).result.current;
beforeEach(() => mockTimed.mockClear());

it('travels nowhere under Reduce Motion, and still fades over and lets the flame grow', () => {
  const wall = hook(true);
  wall.wake();
  wall.goTo(2);
  wall.pray(true);
  wall.turnTo(3);
  wall.goBack();
  expect(mockTimed).toHaveBeenCalledTimes(5);
  // Without this Reanimated drops exactly these for whoever asked for less motion.
  for (const [, how] of mockTimed.mock.calls) expect(how.reduceMotion).toBe('never');
});

it('walks along the wall otherwise', () => {
  const wall = hook(false);
  wall.goTo(2);
  wall.turnTo(3);
  expect(wall.light.before.value).toBe(2);
  expect(wall.light.current.value).toBe(3);
  expect(mockTimed.mock.calls.map(([to]) => to)).toEqual([1, 1]);
});
