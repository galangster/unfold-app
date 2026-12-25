import { renderHook } from '@testing-library/react-native';
import { cancelAnimation, withTiming } from 'react-native-reanimated';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Flow } from '@/constants/light';
import { useLampClock } from '../useLampClock';

jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: jest.fn(() => true) }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    default: {},
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: jest.fn(),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withTiming: jest.fn((to: unknown) => to),
  };
});

beforeEach(() => {
  jest.mocked(useLightSeen).mockReturnValue(true);
  jest.mocked(withTiming).mockClear();
  jest.mocked(cancelAnimation).mockClear();
});

it('runs as the lamp comes, and goes on past its first rest each time the lamp is woken', () => {
  const { result } = renderHook(() => useLampClock(false));
  expect(result.current.clock.value).toBe(Flow.still + Flow.lasts);
  result.current.wake();
  result.current.wake();
  expect(result.current.clock.value).toBe(Flow.still + 3 * Flow.lasts);
});

it('never moves under Reduce Motion', () => {
  const { result } = renderHook(() => useLampClock(true));
  result.current.wake();
  expect(withTiming).not.toHaveBeenCalled();
  expect(result.current.clock.value).toBe(Flow.still);
});

it('only runs while the lamp is in use when the phone saves power', () => {
  jest.mocked(useLightSeen).mockReturnValue(false);
  const { result } = renderHook(() => useLampClock(false));
  expect(withTiming).not.toHaveBeenCalled();
  result.current.wake();
  expect(withTiming).toHaveBeenCalledTimes(1);
  result.current.rest();
  expect(cancelAnimation).toHaveBeenCalledTimes(1);
});

it('leaves the breath of the lamp running when it closes', () => {
  const { result } = renderHook(() => useLampClock(false));
  result.current.rest();
  expect(cancelAnimation).not.toHaveBeenCalled();
});
