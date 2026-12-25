import { act, renderHook } from '@testing-library/react-native';
import { useUIState } from '@/lib/ui-state';
import { useReaderBars } from '../useReaderBars';

jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  withTiming: (value: unknown) => value,
}));
jest.mock('@/constants/animations', () => ({ Move: {} }));
let mockReducedMotion = true;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));

const openReader = () => renderHook(
  ({ inFront, choosing, fixed }: { inFront: boolean; choosing: boolean; fixed?: boolean }) => (
    useReaderBars({ choosing, hasSideRail: false, fixed: fixed ?? false, inFront })
  ),
  { initialProps: { inFront: true, choosing: false } as { inFront: boolean; choosing: boolean; fixed?: boolean } },
);
/** What the lamp is told. 'slide' sinks it, 'instant' takes it away. */
const lamp = () => {
  const { tabBarHidden, tabBarHideMode } = useUIState.getState();
  return tabBarHidden ? tabBarHideMode : 'up';
};

afterEach(() => {
  mockReducedMotion = true;
  act(() => useUIState.getState().setTabBarHidden(false));
});

it('brings back a lamp it put away when the reader closes', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  reader.unmount();
  expect(useUIState.getState().tabBarHidden).toBe(false);
});

it('leaves a lamp that another page put away', () => {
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

it('keeps the lamp away from chosen verses when Reduce Motion is switched', () => {
  const reader = openReader();
  reader.rerender({ inFront: true, choosing: true });
  mockReducedMotion = false;
  reader.rerender({ inFront: true, choosing: true });
  expect(lamp()).toBe('instant');
});

it('keeps the lamp away from chosen verses when a screen reader comes back to them', () => {
  const reader = openReader();
  reader.rerender({ inFront: true, choosing: true, fixed: true });
  reader.rerender({ inFront: false, choosing: true, fixed: true });
  expect(lamp()).toBe('up');
  reader.rerender({ inFront: true, choosing: true, fixed: true });
  expect(lamp()).toBe('instant');
  reader.rerender({ inFront: true, choosing: false, fixed: true });
  expect(lamp()).toBe('up');
});

it('does not take the tray for a scroll when a screen reader goes on and off over chosen verses', () => {
  const reader = openReader();
  reader.rerender({ inFront: true, choosing: true });
  reader.rerender({ inFront: true, choosing: true, fixed: true });
  expect(lamp()).toBe('instant');
  reader.rerender({ inFront: true, choosing: true });
  expect(lamp()).toBe('instant');
  reader.rerender({ inFront: true, choosing: false });
  expect(lamp()).toBe('up');
});

it('comes back to a lamp that a scroll has raised since verses were let go', () => {
  const reader = openReader();
  act(() => reader.result.current.chrome.onHidden(true));
  reader.rerender({ inFront: true, choosing: true });
  reader.rerender({ inFront: true, choosing: false });
  act(() => reader.result.current.chrome.onHidden(false));
  reader.rerender({ inFront: false, choosing: false });
  reader.rerender({ inFront: true, choosing: false });
  expect(lamp()).toBe('up');
});
