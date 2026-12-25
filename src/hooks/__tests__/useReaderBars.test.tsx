import { act, renderHook } from '@testing-library/react-native';
import { useUIState } from '@/lib/ui-state';
import { useReaderBars } from '../useReaderBars';

jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  withTiming: (value: unknown) => value,
}));
jest.mock('@/constants/animations', () => ({ Move: {} }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));

const openReader = () => renderHook(
  ({ inFront, choosing }: { inFront: boolean; choosing: boolean }) => useReaderBars({ choosing, hasSideRail: false, fixed: false, inFront }),
  { initialProps: { inFront: true, choosing: false } },
);
/** What the lamp is told. 'slide' sinks it, 'instant' takes it away. */
const lamp = () => {
  const { tabBarHidden, tabBarHideMode } = useUIState.getState();
  return tabBarHidden ? tabBarHideMode : 'up';
};

afterEach(() => act(() => useUIState.getState().setTabBarHidden(false)));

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
  reader.rerender({ inFront: false, choosing: false });
  expect(useUIState.getState().tabBarHidden).toBe(false);
  expect(reader.result.current.chrome.hidden.value).toBe(false);
  expect(reader.result.current.isAway).toBe(false);
});

it('takes a sunk lamp away while verses are chosen, and leaves it sunk after', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  expect(lamp()).toBe('slide');
  reader.rerender({ inFront: true, choosing: true });
  expect(lamp()).toBe('instant');
  reader.rerender({ inFront: true, choosing: false });
  expect(lamp()).toBe('slide');
});

it('raises the lamp when the page is left with verses chosen, and takes it away again on return', () => {
  const reader = openReader();
  reader.rerender({ inFront: true, choosing: true });
  reader.rerender({ inFront: false, choosing: true });
  expect(lamp()).toBe('up');
  expect(reader.result.current.chrome.held.value).toBe(true);
  reader.rerender({ inFront: true, choosing: true });
  expect(lamp()).toBe('instant');
});

it('raises a sunk lamp when verses are let go as the page is left', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  reader.rerender({ inFront: true, choosing: true });
  reader.rerender({ inFront: false, choosing: false });
  expect(lamp()).toBe('up');
  reader.rerender({ inFront: true, choosing: false });
  expect(lamp()).toBe('up');
});
