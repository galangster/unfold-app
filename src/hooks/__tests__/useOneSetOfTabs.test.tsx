import { Platform } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { useOneSetOfTabs } from '../useOneSetOfTabs';

type Route = { key: string; name: string; state?: object };
let mockFocused = true;
let mockRoutes: Route[] = [];
const mockDispatch = jest.fn();
const mockNavigation = {
  getState: () => ({ key: 'root', stale: false, index: mockRoutes.length - 1, routes: mockRoutes }),
  dispatch: mockDispatch,
};
jest.mock('expo-router/react-navigation', () => ({
  CommonActions: { reset: (state: object) => ({ type: 'RESET', payload: state }) },
  useIsFocused: () => mockFocused,
  useNavigation: () => mockNavigation,
}));

const tabs = (key: string): Route => ({ key, name: '(tabs)', state: { key: `${key}-inside` } });
const settle = () => {
  const hook = renderHook(() => useOneSetOfTabs());
  jest.advanceTimersByTime(2000);
  return hook;
};

describe('useOneSetOfTabs', () => {
  const os = Platform.OS;
  beforeEach(() => {
    jest.useFakeTimers();
    mockDispatch.mockClear();
    mockFocused = true;
    Platform.OS = 'ios';
  });
  afterEach(() => {
    jest.useRealTimers();
    Platform.OS = os;
  });

  it('lets go of the covered set and keeps the one showing as it is', () => {
    const intro = { key: 'intro', name: 'index' };
    const showing = tabs('new');
    mockRoutes = [intro, tabs('old'), showing];
    settle();
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    const { type, payload } = mockDispatch.mock.calls[0][0];
    expect(type).toBe('RESET');
    expect(payload).toMatchObject({ key: 'root', index: 1 });
    expect(payload.routes[0]).toBe(intro);
    expect(payload.routes[1]).toBe(showing);
  });

  it('waits for the hand-over from the reveal', () => {
    mockRoutes = [tabs('old'), tabs('new')];
    renderHook(() => useOneSetOfTabs());
    jest.advanceTimersByTime(700);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('does nothing with a single set, or while another screen covers the tabs', () => {
    mockRoutes = [{ key: 'intro', name: 'index' }, tabs('only')];
    settle();
    mockRoutes = [tabs('only'), { key: 'reveal', name: 'reveal' }];
    settle();
    mockFocused = false;
    mockRoutes = [tabs('old'), tabs('new')];
    settle();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('drops the plan when the tabs go away before it settles', () => {
    mockRoutes = [tabs('old'), tabs('new')];
    const { unmount } = renderHook(() => useOneSetOfTabs());
    jest.advanceTimersByTime(700);
    unmount();
    jest.advanceTimersByTime(2000);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('leaves the set below on Android, where the back button uses it', () => {
    Platform.OS = 'android';
    mockRoutes = [tabs('old'), tabs('new')];
    settle();
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});
