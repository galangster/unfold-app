import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Switch } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import CheckInScheduleScreen from '@/app/(tabs)/(you)/checkin-schedule';

const mockBack = jest.fn();
const mockStore = {
  middayCheckInTime: '12:30',
  eveningWindDownTime: '20:30',
  middayCheckInByDay: null,
  eveningWindDownByDay: null,
  setMiddayCheckInTime: jest.fn(),
  setEveningWindDownTime: jest.fn(),
  setMiddayCheckInByDay: jest.fn(),
  setEveningWindDownByDay: jest.fn(),
};

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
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
jest.mock('@/lib/store', () => ({
  useUnfoldStore: (select: (state: typeof mockStore) => unknown) => select(mockStore),
}));

function render() {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<CheckInScheduleScreen />);
  });
  const press = (label: string) =>
    act(() => {
      tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();
    });
  const has = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label).length > 0;
  return { tree, press, has };
}

describe('check-in schedule', () => {
  beforeEach(() => jest.clearAllMocks());

  it('names the time, each day and what each control does', () => {
    const { tree, has } = render();
    expect(has('Check-in time, 12:30 PM')).toBe(true);
    act(() => tree.root.findByType(Switch).props.onValueChange(true));
    expect(tree.root.findByType(Switch).props.value).toBe(true);
    expect(has('Monday, 12:30 PM')).toBe(true);
    expect(has('Skip Monday')).toBe(true);
  });

  it('leaves at once when nothing changed', () => {
    render().press('Go back');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('asks before dropping changes, and saves the days when told to', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { tree, press } = render();
    act(() => tree.root.findByType(Switch).props.onValueChange(true));
    press('Skip Monday');
    press('Go back');
    expect(mockBack).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(['Save', 'Discard', 'Keep editing']);
    act(() => buttons[0].onPress!());
    expect(mockStore.setMiddayCheckInByDay).toHaveBeenCalledWith(expect.objectContaining({ Mon: null, Tue: '12:30' }));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  // The wheel reports every value it passes, so the days have to follow each one, not only the first.
  it('keeps days on the default time while the wheel turns, and leaves skipped days alone', () => {
    const { tree, press } = render();
    act(() => tree.root.findByType(Switch).props.onValueChange(true));
    press('Skip Monday');
    press('Check-in time, 12:30 PM');
    for (const minute of [31, 32]) {
      const picker = tree.root.findByType(DateTimePicker);
      act(() => picker.props.onChange({}, new Date(2026, 11, 23, 12, minute)));
    }
    press('Save');
    expect(mockStore.setMiddayCheckInTime).toHaveBeenCalledWith('12:32');
    expect(mockStore.setMiddayCheckInByDay).toHaveBeenCalledWith(expect.objectContaining({ Mon: null, Tue: '12:32', Sun: '12:32' }));
  });
});
