import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useAccessibleAnimation } from '../useAccessibility';

let mockAtLaunch = true;
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockAtLaunch }));

it('starts a part that mounts later from the live setting, not from the launch', async () => {
  let tell: (on: boolean) => void = () => undefined;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_, listener) => { tell = listener as never; return { remove: jest.fn() } as never; });
  const page = renderHook(() => useAccessibleAnimation());
  expect(page.result.current.reducedMotion).toBe(true);
  await act(async () => undefined);
  act(() => tell(false));
  expect(page.result.current.reducedMotion).toBe(false);

  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(new Promise(() => undefined));
  const renders: boolean[] = [];
  renderHook(() => { renders.push(useAccessibleAnimation().reducedMotion); });
  expect(renders).toEqual([false]);

  act(() => tell(true));
  mockAtLaunch = false;
  renders.length = 0;
  renderHook(() => { renders.push(useAccessibleAnimation().reducedMotion); });
  expect(renders).toEqual([true]);
});
