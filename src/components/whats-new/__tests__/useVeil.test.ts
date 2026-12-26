import { act, renderHook } from '@testing-library/react-native';
import { useVeil } from '../useVeil';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, in: () => 0, sin: 0, linear: 0 },
  useAnimatedStyle: (make: () => unknown) => make(),
  useSharedValue: (start: unknown) => jest.requireActual('react').useRef({ value: start }).current,
  withTiming: (to: unknown) => to,
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('makes a change once it is dark', () => {
  const change = jest.fn();
  const { result } = renderHook(useVeil);
  act(() => result.current.through(change));
  expect(change).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(2000); });
  expect(change).toHaveBeenCalledTimes(1);
});

it('makes no change once it is stopped or left', () => {
  const change = jest.fn();
  const { result, unmount } = renderHook(useVeil);
  act(() => {
    result.current.through(change);
    result.current.stop();
  });
  act(() => { jest.advanceTimersByTime(2000); });
  act(() => result.current.through(change));
  unmount();
  act(() => { jest.advanceTimersByTime(2000); });
  expect(change).not.toHaveBeenCalled();
});
