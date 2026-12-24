import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { UndoToast } from '../UndoToast';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: { View }, useReducedMotion: () => true };
});
jest.mock('@/lib/arrive', () => ({ Arrive: {}, Leave: {} }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: () => null }));
const mockLineStarted = jest.fn();
jest.mock('@/components/light/TimeLeft', () => ({
  TimeLeft: () => {
    require('react').useEffect(() => { mockLineStarted(); }, []);
    return null;
  },
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));

describe('UndoToast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives a second deletion the whole time to undo', () => {
    const onDismiss = jest.fn();
    const toast = (message: string) => (
      <UndoToast visible message={message} onUndo={jest.fn()} onDismiss={onDismiss} duration={5000} />
    );
    let tree: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(toast('Note removed')); });
    act(() => { jest.advanceTimersByTime(4000); });
    act(() => tree.update(toast('2 items removed')));
    expect(mockLineStarted).toHaveBeenCalledTimes(2);
    act(() => { jest.advanceTimersByTime(4000); });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => { jest.advanceTimersByTime(1000); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});
