import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react-native';
import { useSideRail } from '@/hooks/useSideRail';
import { Covered } from '@/lib/covered';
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

it('leaves the side rail where it is, except on a page that is all night', () => {
  jest.mocked(useSideRail).mockReturnValue({ width: 80 } as never);
  renderHook(() => useHiddenTabBar());
  expect(hidden()).toBe(false);
  const { unmount } = renderHook(() => useHiddenTabBar({ rail: true }));
  expect(hidden()).toBe(true);
  unmount();
  expect(hidden()).toBe(false);
});

it('brings the lamp back while the page is under the journal lock', () => {
  jest.mocked(useSideRail).mockReturnValue(null as never);
  let covered = false;
  const wrapper = ({ children }: { children: ReactNode }) => createElement(Covered.Provider, { value: covered }, children);
  const { rerender, unmount } = renderHook(() => useHiddenTabBar(), { wrapper });
  for (const now of [true, false, true]) {
    covered = now;
    rerender({});
    expect(hidden()).toBe(!now);
  }
  unmount();
  expect(hidden()).toBe(false);
});
