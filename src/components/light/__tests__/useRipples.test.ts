import { act, renderHook } from '@testing-library/react-native';
import { Ripple } from '@/constants/light';
import { Touch } from '@/lib/haptics';
import { useRipples } from '../useRipples';

jest.mock('@/lib/haptics', () => ({ Touch: { soft: jest.fn() } }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: () => 0, inOut: () => 0, out: () => 0, in: () => 0, ease: 0, quad: 0, linear: 0 },
  ReduceMotion: { Never: 'never' },
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  withTiming: jest.fn(() => 'going'),
}));
const { withTiming } = jest.requireMock('react-native-reanimated');

const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y } }) as never;
const start = () => renderHook(() => useRipples()).result.current;
const going = ({ touches }: ReturnType<typeof start>) => touches.filter(({ gone }) => (gone.value as unknown) === 'going').length;

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('runs nothing until there is a touch', () => {
  const ripples = start();
  expect(withTiming).not.toHaveBeenCalled();
  expect(ripples.touches.map(({ gone }) => gone.value)).toEqual([1, 1, 1, 1]);
});

it('sends one ring out from the finger and lets it go', () => {
  const ripples = start();
  act(() => ripples.listen.onTouchStart(at(40, 60)));
  expect(ripples.touches[0]).toMatchObject({ x: { value: 40 }, y: { value: 60 } });
  expect(withTiming.mock.calls).toEqual([[1, expect.objectContaining({ duration: Ripple.lasts, reduceMotion: 'never' })]]);
  expect(Touch.soft).toHaveBeenCalledTimes(1);
});

it('leaves more behind a moving finger, but not close together, and is felt once', () => {
  const ripples = start();
  act(() => ripples.listen.onTouchStart(at(40, 60)));
  act(() => ripples.listen.onTouchMove(at(200, 60)));
  expect(going(ripples)).toBe(1);
  jest.advanceTimersByTime(Ripple.apart.time);
  act(() => ripples.listen.onTouchMove(at(50, 60)));
  expect(going(ripples)).toBe(1);
  act(() => ripples.listen.onTouchMove(at(200, 60)));
  expect(going(ripples)).toBe(2);
  expect(Touch.soft).toHaveBeenCalledTimes(1);
});

it('never cuts one off, however fast the taps come, and takes new ones once there is room', () => {
  const ripples = start();
  for (let i = 0; i < 9; i++) act(() => ripples.listen.onTouchStart(at(i, i)));
  expect(withTiming).toHaveBeenCalledTimes(4);
  expect(ripples.touches.map(({ x }) => x.value)).toEqual([0, 1, 2, 3]);
  jest.advanceTimersByTime(Ripple.lasts);
  act(() => ripples.listen.onTouchStart(at(77, 77)));
  expect(ripples.touches[0].x.value).toBe(77);
});
