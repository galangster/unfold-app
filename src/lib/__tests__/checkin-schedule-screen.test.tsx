import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Switch } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { HourSky } from '@/components/light/HourSky';
import CheckInScheduleScreen from '@/app/(tabs)/(you)/checkin-schedule';

const mockBack = jest.fn();
const mockBeginOperation = jest.fn();
const mockPermission = jest.fn();
const mockScheduled = jest.fn();
let mockType = 'midday';
let mockPolicy = 'granted';
let mockStore: { getState: () => any; setState: (next: object) => void };
const days = () => mockStore.getState().middayCheckInByDay;

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({ type: mockType }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-reanimated', () => {
  const native = jest.requireActual('react-native');
  return { __esModule: true, default: { View: native.View }, FadeIn: {}, FadeInDown: {}, Easing: { bezier: () => 'bezier', linear: 'linear', out: () => 'out', inOut: () => 'inOut', in: () => 'in', cubic: 'cubic', sin: 'sin' }, useReducedMotion: () => true };
});
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));
jest.mock('@/lib/notification-ask', () => ({
  readNotificationPermissionState: () => mockPermission(),
  askNotificationPermissionInContext: jest.fn(),
  onNotificationPermissionMaybeChanged: jest.fn(),
}));
jest.mock('@/lib/notifications', () => ({
  NOTIFICATION_IDS: { DAILY_REMINDER: 'daily', MIDDAY_CHECKIN: 'midday', EVENING_WINDDOWN: 'evening' },
  beginDailyReminderOperation: () => mockBeginOperation(),
  commitDailyReminderSetting: jest.fn(),
  getScheduledNotifications: () => mockScheduled(),
}));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => mockBack }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/lib/store', () => {
  const { create } = jest.requireActual('zustand');
  const useUnfoldStore = create((set: (next: any) => void) => ({
    user: { reminderTime: '8:00 AM', dailyReminderEnabled: false },
    updateUser: (updates: object) => set((state: any) => ({ user: { ...state.user, ...updates } })),
    middayCheckInEnabled: true,
    eveningWindDownEnabled: true,
    setMiddayCheckInEnabled: (middayCheckInEnabled: boolean) => set({ middayCheckInEnabled }),
    setEveningWindDownEnabled: (eveningWindDownEnabled: boolean) => set({ eveningWindDownEnabled }),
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

let shown: renderer.ReactTestRenderer | null = null;
afterEach(() => {
  act(() => shown?.unmount());
  shown = null;
});

async function render() {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<CheckInScheduleScreen />);
  });
  shown = tree;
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
    mockType = 'midday';
    mockPolicy = 'granted';
    mockPermission.mockResolvedValue('granted');
    mockScheduled.mockResolvedValue([]);
    mockStore = jest.requireMock('@/lib/store').useUnfoldStore;
    mockStore.setState({ middayCheckInTime: '12:30', middayCheckInByDay: null, middayCheckInEnabled: true, user: { reminderTime: '8:00 AM', dailyReminderEnabled: false } });
  });

  it('names the time, each day and what each control does', async () => {
    const { tree, has } = await render();
    expect(has('Check-in time, 12:30 PM')).toBe(true);
    act(() => tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === 'Different days')!.props.onValueChange(true));
    expect(tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === 'Different days')!.props.value).toBe(true);
    expect(has('Monday, 12:30 PM')).toBe(true);
    expect(has('Monday')).toBe(true);
  });

  it('saves each change as it is made, with nothing to confirm', async () => {
    const { tree, press, flip, has } = await render();
    expect(has('Save')).toBe(false);
    act(() => tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === 'Different days')!.props.onValueChange(true));
    flip('Monday');
    expect(days()).toEqual(expect.objectContaining({ Mon: null, Tue: '12:30' }));
    flip('Monday');
    expect(days().Mon).toBe('12:30');
    press('Go back');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('brings the days back when Customize by day goes off and on again', async () => {
    const { tree, press, flip } = await render();
    const toggle = (on: boolean) => act(() => tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === 'Different days')!.props.onValueChange(on));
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
  it('keeps days on the default time while the wheel turns, and leaves skipped days alone', async () => {
    const { tree, press, flip } = await render();
    act(() => tree.root.findAllByType(Switch).find((n) => n.props.accessibilityLabel === 'Different days')!.props.onValueChange(true));
    flip('Monday');
    press('Check-in time, 12:30 PM');
    for (const minute of [31, 32]) {
      const picker = tree.root.findByType(DateTimePicker);
      act(() => picker.props.onChange({}, new Date(2026, 11, 23, 12, minute)));
    }
    expect(mockStore.getState().middayCheckInTime).toBe('12:32');
    expect(days()).toEqual(expect.objectContaining({ Mon: null, Tue: '12:32', Sun: '12:32' }));
  });

  it('sets the daily reminder to any minute, in the form the profile keeps', async () => {
    mockType = 'daily';
    const { tree, press, has } = await render();
    expect(has('Reminder time, 8:00 AM')).toBe(true);
    // It comes every day, so there are no days to pick.
    expect(has('Different days')).toBe(false);
    press('Reminder time, 8:00 AM');
    act(() => tree.root.findByType(DateTimePicker).props.onChange({}, new Date(2026, 11, 23, 19, 7)));
    expect(mockStore.getState().user).toEqual({ reminderTime: '7:07 PM', dailyReminderEnabled: false });
    expect(mockBeginOperation).toHaveBeenCalledTimes(1);
  });

  it.each(['denied', 'unknown'])('lets a reader whose Premium is %s move the daily reminder', async (policy) => {
    mockType = 'daily';
    mockPolicy = policy;
    const { tree, has } = await render();
    expect(has('Unlock Premium')).toBe(false);
    act(() => tree.root.findByType(HourSky).props.onCommit(6 * 60 + 40));
    expect(mockStore.getState().user.reminderTime).toBe('6:40 AM');
    expect(has('Reminder time, 6:40 AM')).toBe(true);
  });

  it.each(['midday', 'evening'])('keeps the %s check-in with Premium', async (kind) => {
    mockType = kind;
    mockPolicy = 'denied';
    const { tree, has } = await render();
    expect(has('Unlock Premium')).toBe(true);
    expect(tree.root.findAllByType(HourSky)).toHaveLength(0);
  });

  it('shows the hour while the sun is carried and saves it when it is let go', async () => {
    const { tree, has } = await render();
    act(() => tree.root.findByType(HourSky).props.onChange(13 * 60));
    expect(has('Check-in time, 1:00 PM')).toBe(true);
    expect(mockStore.getState().middayCheckInTime).toBe('12:30');
    act(() => tree.root.findByType(HourSky).props.onCommit(13 * 60 + 15));
    expect(mockStore.getState().middayCheckInTime).toBe('13:15');
    expect(has('Check-in time, 1:15 PM')).toBe(true);
  });

  it('leaves a day with its own time alone when the shared time passes through it', async () => {
    mockStore.setState({ middayCheckInByDay: { Mon: '12:30', Tue: '12:30', Wed: '14:00', Thu: null, Fri: '12:30', Sat: '12:30', Sun: '12:30' } });
    const { tree, press } = await render();
    press('Check-in time, 12:30 PM');
    for (const hour of [13, 14, 15]) {
      act(() => tree.root.findByType(DateTimePicker).props.onChange({}, new Date(2026, 11, 23, hour, 0)));
    }
    expect(days()).toEqual(expect.objectContaining({ Mon: '15:00', Wed: '14:00', Thu: null }));
  });

  it('shows the words of the soonest reminder of its own kind', async () => {
    const waiting = (identifier: string, title: string) => ({ identifier, content: { title, body: `${title} body` } });
    mockScheduled.mockResolvedValue([waiting('midday-10', 'Tenth'), waiting('evening-0', 'Evening'), waiting('midday-mon', 'Retired'), waiting('midday-1', 'Soonest')]);
    const { tree } = await render();
    const words = JSON.stringify(tree.toJSON());
    expect(words).toContain('Soonest body');
    expect(words).not.toMatch(/Tenth|Retired|Evening body/);
  });

  it('says when notifications are off, and does not promise a reminder', async () => {
    mockPermission.mockResolvedValue('denied');
    mockScheduled.mockResolvedValue([{ identifier: 'midday-0', content: { title: 'Soonest', body: 'body' } }]);
    const { tree } = await render();
    expect(tree.root.findAllByProps({ testID: 'notifications-off' }).length).toBeGreaterThan(0);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Soonest');
  });

  it('starts afresh when a link turns the open page into another reminder', async () => {
    const evening = { Mon: '20:30', Tue: '20:30', Wed: '14:00', Thu: '20:30', Fri: '20:30', Sat: '20:30', Sun: '20:30' };
    mockStore.setState({ eveningWindDownTime: '20:30', eveningWindDownByDay: evening });
    const { tree, press } = await render();
    mockType = 'evening';
    await act(async () => tree.update(<CheckInScheduleScreen />));
    press('Wind-down time, 8:30 PM');
    act(() => tree.root.findByType(DateTimePicker).props.onChange({}, new Date(2026, 11, 23, 21, 0)));
    expect(mockStore.getState().eveningWindDownByDay).toEqual(expect.objectContaining({ Mon: '21:00', Wed: '14:00' }));
  });
});
