import { renderHook } from '@testing-library/react-native';
import { useSideRail } from '@/hooks/useSideRail';
import { useUIState } from '@/lib/ui-state';
import { useHiddenTabBar } from '../useHiddenTabBar';

jest.mock('expo-router', () => ({ useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]) }));
jest.mock('@/hooks/useSideRail', () => ({ useSideRail: jest.fn() }));

const hidden = () => useUIState.getState().tabBarHidden;

it('puts the lamp away while the page is in front, and brings it back', () => {
  jest.mocked(useSideRail).mockReturnValue(null as never);
  const { unmount } = renderHook(() => useHiddenTabBar());
  expect(hidden()).toBe(true);
  // Any other way it would only sink.
  expect(useUIState.getState().tabBarHideMode).toBe('instant');
  unmount();
  expect(hidden()).toBe(false);
});

it('leaves the side rail where it is', () => {
  jest.mocked(useSideRail).mockReturnValue({ width: 80 } as never);
  renderHook(() => useHiddenTabBar());
  expect(hidden()).toBe(false);
});
