import { Keyboard } from 'react-native';
import { Hold } from '@/constants/animations';
import { useStillness } from '../Hush';

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: 'View' }, Easing: { bezier: jest.fn(), inOut: jest.fn(), out: jest.fn(), in: jest.fn() }, useSharedValue: jest.fn(), useAnimatedStyle: jest.fn(), withTiming: jest.fn() }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));

const renderer = require('react-test-renderer');
const { act } = renderer;

let stillness: ReturnType<typeof useStillness>;
function Page() {
  stillness = useStillness();
  return null;
}

describe('stillness while writing', () => {
  let tree: any;
  let hideKeyboard = () => {};
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((_: string, heard: () => void) => {
      hideKeyboard = heard;
      return { remove: jest.fn() };
    }) as never);
    act(() => { tree = renderer.create(<Page />); });
  });
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('starts with the first letter, lasts through every other, and ends with a pause', () => {
    expect(stillness.writing).toBe(false);
    act(() => stillness.wrote());
    act(() => { jest.advanceTimersByTime(Hold.pause - 1); });
    act(() => stillness.wrote());
    act(() => { jest.advanceTimersByTime(Hold.pause - 1); });
    expect(stillness.writing).toBe(true);
    act(() => { jest.advanceTimersByTime(1); });
    expect(stillness.writing).toBe(false);
  });

  it('ends when the keyboard goes away', () => {
    act(() => stillness.wrote());
    act(() => hideKeyboard());
    expect(stillness.writing).toBe(false);
  });
});
