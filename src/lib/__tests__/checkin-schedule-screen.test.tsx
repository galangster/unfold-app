import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Switch } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import CheckInScheduleScreen from '@/app/(tabs)/(you)/checkin-schedule';

const mockBack = jest.fn();
let mockStore: { getState: () => any; setState: (next: object) => void };
const days = () => mockStore.getState().middayCheckInByDay;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ type: 'midday' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  return { __esModule: true, default: { View: native.View }, FadeIn: {}, FadeInDown: {}, Easing: { bezier: () => 'bezier', linear: 'linear', out: () => 'out', inOut: () => 'inOut', in: () => 'in', cubic: 'cubic', sin: 'sin' }, useReducedMotion: () => true };
});
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@/lib/store', () => {
  const { create } = jest.requireActual('zustand');
  const useUnfoldStore = create((set: (next: object) => void) => ({
    middayCheckInTime: '12:30',
    eveningWindDownTime: '20:30',
    middayCheckInByDay: null,
    eveningWindDownByDay: null,
    setMiddayCheckInTime: (middayCheckInTime: string) => set({ middayCheckInTime }),
    setEveningWindDownTime: (eveningWindDownTime: string) => set({ eveningWindDownTime }),
    setMiddayCheckInByDay: (middayCheckInByDay: object | null) => set({ middayCheckInByDay }),
    setEveningWindDownByDay: (eveningWindDownByDay: object | null) => set({ eveningWindDownByDay }),
  }));
  return { useUnfoldStore };
});

function render() {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<CheckInScheduleScreen />);
  });
  const press = (label: string) =>
    act(() => {
      tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();
    });
  const flip = (label: string) =>
    act(() => {
      tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === label)!.props.onValueChange();
    });
  const has = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label).length > 0;
  return { tree, press, flip, has };
}

describe('check-in schedule', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStore = jest.requireMock('@/lib/store').useUnfoldStore;
    mockStore.setState({ middayCheckInTime: '12:30', middayCheckInByDay: null });
  });

  it('names the time, each day and what each control does', () => {
    const { tree, has } = render();
    expect(has('Check-in time, 12:30 PM')).toBe(true);
    act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(true));
    expect(tree.root.findAllByType(Switch)[0].props.value).toBe(true);
    expect(has('Monday, 12:30 PM')).toBe(true);
    expect(has('Monday')).toBe(true);
  });

  it('saves each change as it is made, with nothing to confirm', () => {
    const { tree, press, flip, has } = render();
    expect(has('Save')).toBe(false);
    act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(true));
    flip('Monday');
    expect(days()).toEqual(expect.objectContaining({ Mon: null, Tue: '12:30' }));
    flip('Monday');
    expect(days().Mon).toBe('12:30');
    press('Go back');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('brings the days back when Customize by day goes off and on again', () => {
    const { tree, press, flip } = render();
    const toggle = (on: boolean) => act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(on));
    toggle(true);
    flip('Monday');
    toggle(false);
    expect(days()).toBeNull();
    press('Check-in time, 12:30 PM');
    act(() => tree.root.findByType(DateTimePicker).props.onChange({}, new Date(2026, 11, 23, 13, 0)));
    toggle(true);
    expect(days()).toEqual(expect.objectContaining({ Mon: null, Tue: '13:00' }));
  });

  // The wheel reports every value it passes, so the days have to follow each one, not only the first.
  it('keeps days on the default time while the wheel turns, and leaves skipped days alone', () => {
    const { tree, press, flip } = render();
    act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(true));
    flip('Monday');
    press('Check-in time, 12:30 PM');
    for (const minute of [31, 32]) {
      const picker = tree.root.findByType(DateTimePicker);
      act(() => picker.props.onChange({}, new Date(2026, 11, 23, 12, minute)));
    }
    expect(mockStore.getState().middayCheckInTime).toBe('12:32');
    expect(days()).toEqual(expect.objectContaining({ Mon: null, Tue: '12:32', Sun: '12:32' }));
  });
});
