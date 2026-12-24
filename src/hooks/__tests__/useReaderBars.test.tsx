import { act, renderHook } from '@testing-library/react-native';
import { useUIState } from '@/lib/ui-state';
import { useReaderBars } from '../useReaderBars';

jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  withTiming: (value: unknown) => value,
}));
jest.mock('@/constants/animations', () => ({ Move: {} }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/lib/bible-reader-visuals', () => ({
  nextBibleTabBarStateAfterActions: () => ({ hidden: false, mode: 'instant' }),
}));

const openReader = () => renderHook(() => useReaderBars({ choosing: false, hasSideRail: false, fixed: false }));

it('brings back a tab bar it put away when the reader closes', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  reader.unmount();
  expect(useUIState.getState().tabBarHidden).toBe(false);
});

it('leaves a tab bar that another page put away', () => {
  const reader = openReader();
  act(() => useUIState.getState().setTabBarHidden(true));
  reader.unmount();
  expect(useUIState.getState().tabBarHidden).toBe(true);
});
