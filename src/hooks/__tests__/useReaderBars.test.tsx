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

const openReader = () => renderHook(
  ({ inFront }: { inFront: boolean }) => useReaderBars({ choosing: false, hasSideRail: false, fixed: false, inFront }),
  { initialProps: { inFront: true } },
);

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

it('raises the lamp again when it leads to another place while the reader stays open', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  expect(useUIState.getState().tabBarHidden).toBe(true);
  reader.rerender({ inFront: false });
  expect(useUIState.getState().tabBarHidden).toBe(false);
  expect(reader.result.current.chrome.hidden.value).toBe(false);
  expect(reader.result.current.isAway).toBe(false);
});
