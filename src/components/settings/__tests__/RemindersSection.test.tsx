import React from 'react';
import { AccessibilityInfo, Linking } from 'react-native';
import { RemindersSection } from '../RemindersSection';
import { onNotificationPermissionMaybeChanged, resetNotificationAskBaseline } from '@/lib/notification-ask';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockCommitDailyReminderSetting = jest.fn();
const mockGetPermissionsAsync = jest.fn();
const mockRequest = jest.fn();
const mockSyncTrialEndingNotification = jest.fn();

jest.mock('@/constants/animations', () => ({
  Duration: { normal: 220 },
  Ease: { out: jest.fn() },
}));

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: jest.fn(),
}));

jest.mock('@/lib/notifications', () => ({
  commitDailyReminderSetting: (...args: unknown[]) => mockCommitDailyReminderSetting(...args),
  beginDailyReminderOperation: jest.fn(),
  getScheduledNotifications: jest.fn(async () => []),
  NOTIFICATION_IDS: {},
  requestNotificationPermissions: () => mockRequest(),
}));

jest.mock('@/lib/trial-notification', () => ({
  syncTrialEndingNotification: (...args: unknown[]) => mockSyncTrialEndingNotification(...args),
}));

jest.mock('@/lib/push-notifications', () => ({
  registerPushToken: jest.fn(async () => 'registered'),
}));

jest.mock('@/lib/auto-trial-telemetry', () => ({
  trackNotificationPermissionAnswered: jest.fn(),
}));

let mockFocused = true;
let mockPolicy = 'granted';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
  useRouter: () => ({ push: mockPush }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  FadeIn: { duration: () => ({ easing: () => undefined }) },
  useReducedMotion: () => true,
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      text: '#F5F0EB',
      textMuted: 'rgba(245,240,235,0.6)',
      textSubtle: 'rgba(245,240,235,0.4)',
      background: '#0B0A09',
      buttonBackgroundPressed: 'rgba(245,240,235,0.12)',
      border: 'rgba(245,240,235,0.08)',
      inputBackground: '#141210',
      accent: '#C8A55C',
    },
    isDark: true,
  }),
}));

const mockUpdateUser = jest.fn();

let mockStore: { getState: () => any; setState: (next: object) => void };

jest.mock('@/lib/store', () => {
  const { create } = jest.requireActual('zustand');
  const useUnfoldStore = create((set: (next: any) => void) => ({
    user: { reminderTime: '8:00 AM', dailyReminderEnabled: false },
    updateUser: (updates: object) => {
      mockUpdateUser(updates);
      set((state: any) => ({ user: { ...state.user, ...updates } }));
    },
    middayCheckInEnabled: false,
    eveningWindDownEnabled: false,
    setMiddayCheckInEnabled: (middayCheckInEnabled: boolean) => set({ middayCheckInEnabled }),
    setEveningWindDownEnabled: (eveningWindDownEnabled: boolean) => set({ eveningWindDownEnabled }),
    middayCheckInTime: '12:00 PM',
    eveningWindDownTime: '8:00 PM',
    devotionals: [],
  }));
  return { useUnfoldStore };
});

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({
  usePremiumAccessPolicy: () => mockPolicy,
}));

jest.mock('@/lib/reminder-time-suggestion', () => ({
  suggestReminderTime: () => null,
}));

jest.mock('@/lib/analytics', () => ({
  logEvent: jest.fn(),
}));

jest.mock('../SettingsSectionHeader', () => ({
  SettingsSectionHeader: ({ label }: { label: string }) => label,
  getSettingsCardStyle: () => ({}),
}));

describe('G11 RemindersSection toggle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetNotificationAskBaseline();
    mockCommitDailyReminderSetting.mockResolvedValue(true);
  });

  it('calls syncTrialEndingNotification once after a toggle grant', async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await onNotificationPermissionMaybeChanged();
    expect(mockSyncTrialEndingNotification).not.toHaveBeenCalled();

    mockGetPermissionsAsync.mockResolvedValue({ status: 'granted' });

    let tree: { root: { findAll: (fn: (n: { props?: { accessibilityLabel?: string; onValueChange?: (next: boolean) => void } }) => boolean) => { props: { onValueChange: (next: boolean) => void } }[] }; unmount: () => void };
    await act(async () => {
      tree = renderer.create(<RemindersSection />);
      await Promise.resolve();
    });

    const toggle = tree!.root.findAll(
      (n) => n.props?.accessibilityLabel === 'Daily reminder' && typeof n.props?.onValueChange === 'function',
    )[0];
    if (!toggle) throw new Error('Daily reminders toggle not found');

    await act(async () => {
      await toggle.props.onValueChange(true);
    });

    expect(mockCommitDailyReminderSetting).toHaveBeenCalled();
    expect(mockSyncTrialEndingNotification).toHaveBeenCalledTimes(1);
    await act(async () => tree!.unmount());
  });
});

describe('RemindersSection with VoiceOver', () => {
  // A switch inside an element that VoiceOver reads as one piece can't be reached.
  it.each(['Midday', 'Evening'])('keeps the %s switch beside the row, not inside it', async (label) => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<RemindersSection />);
    });
    let node = tree.root.findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onValueChange === 'function')[0];
    expect(node).toBeTruthy();
    for (node = node.parent; node; node = node.parent) expect(node.props.onPress).toBeUndefined();

    const row = tree.root.findAll((n: any) => n.props.onPress && String(n.props.accessibilityLabel).startsWith(`${label}, `))[0];
    expect(row.props.accessibilityHint).toBe('Opens the schedule');
    await act(async () => tree.unmount());
  });
});

describe('RemindersSection without Premium', () => {
  afterEach(() => { mockPolicy = 'granted'; });

  it.each(['denied', 'unknown'])('opens the daily reminder, and the plans for the check-ins (%s)', async (policy) => {
    mockPush.mockClear();
    mockPolicy = policy;
    let tree: any;
    await act(async () => { tree = renderer.create(<RemindersSection />); });
    const open = (label: string) => act(async () => {
      tree.root.findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress({ nativeEvent: {} });
    });
    await open('Daily reminder, 8:00 AM');
    expect(mockPush.mock.calls).toEqual([[{ pathname: '/(tabs)/(you)/checkin-schedule', params: { type: 'daily' } }]]);
    mockPush.mockClear();
    await open('Midday, Premium');
    await open('Evening, Premium');
    expect(mockPush.mock.calls).toEqual([['/paywall'], ['/paywall']]);
    await act(async () => tree.unmount());
  });
});

describe('RemindersSection when the phone does not allow notifications', () => {
  let tree: any;
  const control = (label: string) => tree.root.findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onValueChange === 'function')[0];
  const note = () => tree.root.findAll((n: any) => n.props.testID === 'notifications-off').length > 0;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockStore = jest.requireMock('@/lib/store').useUnfoldStore;
    mockStore.setState({ user: { reminderTime: '8:00 AM', dailyReminderEnabled: false }, middayCheckInEnabled: false, eveningWindDownEnabled: false });
    mockGetPermissionsAsync.mockResolvedValue({ status: 'denied' });
    mockCommitDailyReminderSetting.mockImplementation(async (enabled: boolean, _time: string, save: (updates: object) => void) => {
      if (enabled) return false;
      save({ dailyReminderEnabled: false });
      return true;
    });
    await act(async () => {
      tree = renderer.create(<RemindersSection />);
    });
  });
  afterEach(async () => {
    await act(async () => tree.unmount());
  });

  it('keeps the wish and says what stands in its way', async () => {
    expect(note()).toBe(false);
    await act(async () => control('Daily reminder').props.onValueChange(true));
    expect(mockStore.getState().user).toEqual({ reminderTime: '8:00 AM', dailyReminderEnabled: true });
    expect(control('Daily reminder').props.value).toBe(true);
    expect(note()).toBe(true);
  });

  it.each(['Daily reminder', 'Midday', 'Evening'])('still lets the reader turn %s off', async (label) => {
    await act(async () => control(label).props.onValueChange(true));
    expect(control(label).props.value).toBe(true);
    await act(async () => control(label).props.onValueChange(false));
    expect(control(label).props.value).toBe(false);
    expect(note()).toBe(false);
  });

  const press = (label: string) => act(async () => {
    tree.root.findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress({ nativeEvent: {} });
  });

  it('opens Settings once the phone has refused, and does not ask again', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await act(async () => control('Midday').props.onValueChange(true));
    await press('Open phone settings');
    expect(open).toHaveBeenCalledTimes(1);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('asks once for a phone that was never asked, and leaves when the answer is yes', async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    await act(async () => tree.unmount());
    mockStore.setState({ user: { reminderTime: '8:00 AM', dailyReminderEnabled: true } });
    await act(async () => { tree = renderer.create(<RemindersSection />); });
    expect(note()).toBe(true);
    mockRequest.mockImplementation(async () => { mockGetPermissionsAsync.mockResolvedValue({ status: 'granted' }); return true; });
    await press('Allow notifications');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(note()).toBe(false);
  });

  it('asks when a check-in is turned on for the first time, not when it is turned off', async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    await act(async () => tree.unmount());
    await act(async () => { tree = renderer.create(<RemindersSection />); });
    mockRequest.mockResolvedValue(false);
    await act(async () => control('Midday').props.onValueChange(true));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => control('Midday').props.onValueChange(false));
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  // A change of time can take over the write while the phone is still answering.
  it.each([true, false])('keeps a daily choice of %s that lost its write to a newer time', async (choice) => {
    mockGetPermissionsAsync.mockResolvedValue({ status: 'granted' });
    await act(async () => mockStore.setState({ user: { reminderTime: '8:00 AM', dailyReminderEnabled: !choice } }));
    mockCommitDailyReminderSetting.mockImplementation(async () => {
      mockStore.setState({ user: { ...mockStore.getState().user, reminderTime: '9:15 AM' } });
      return false;
    });
    await act(async () => control('Daily reminder').props.onValueChange(choice));
    expect(mockStore.getState().user).toEqual({ reminderTime: '9:15 AM', dailyReminderEnabled: choice });
  });

  describe('what VoiceOver is told', () => {
    const OFF = 'Notifications are off for Unfold, so reminders can’t reach you.';
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const reopen = async (status: string, state: object = {}) => {
      await act(async () => tree.unmount());
      mockGetPermissionsAsync.mockResolvedValue({ status });
      mockStore.setState(state);
      await act(async () => { tree = renderer.create(<RemindersSection />); });
    };

    it('is silent when the page opens with the note', async () => {
      await reopen('denied', { middayCheckInEnabled: true });
      expect(note()).toBe(true);
      expect(announce).not.toHaveBeenCalled();
    });

    it.each(['Daily reminder', 'Midday'])('says once why %s cannot arrive', async (label) => {
      await act(async () => control(label).props.onValueChange(true));
      expect(announce.mock.calls).toEqual([[OFF]]);
    });

    /** Holds the phone's question open until it is answered. */
    const holdQuestion = () => {
      let settle: (allowed: boolean) => void = () => undefined;
      const open = () => new Promise<boolean>((resolve) => { settle = resolve; });
      mockRequest.mockImplementation(open);
      mockCommitDailyReminderSetting.mockImplementation(open);
      return async (status: 'granted' | 'denied') => {
        mockGetPermissionsAsync.mockResolvedValue({ status });
        await act(async () => settle(status === 'granted'));
      };
    };
    const turnOn = (label: string) => act(async () => { void control(label).props.onValueChange(true); });

    it.each([
      ['Daily reminder', 'granted', []],
      ['Midday', 'granted', []],
      ['Daily reminder', 'denied', [[OFF]]],
      ['Midday', 'denied', [[OFF]]],
    ] as const)('waits for the answer: %s, %s', async (label, status, told) => {
      await reopen('undetermined');
      const answer = holdQuestion();
      await turnOn(label);
      expect(note()).toBe(false);
      expect(announce).not.toHaveBeenCalled();
      await answer(status);
      expect(announce.mock.calls).toEqual(told);
    });

    it('says the new words after the note itself asked', async () => {
      await reopen('undetermined', { middayCheckInEnabled: true });
      const answer = holdQuestion();
      await press('Allow notifications');
      expect(announce).not.toHaveBeenCalled();
      await answer('denied');
      expect(announce.mock.calls).toEqual([[OFF]]);
    });

    it('leaves the telling to the page in front', async () => {
      mockFocused = false;
      await reopen('denied');
      await act(async () => mockStore.setState({ middayCheckInEnabled: true }));
      expect(note()).toBe(true);
      mockFocused = true;
      await act(async () => tree.update(<RemindersSection />));
      expect(announce).not.toHaveBeenCalled();
    });

    it('keeps the note in place while another reminder is switched on', async () => {
      await reopen('denied', { middayCheckInEnabled: true });
      const answer = holdQuestion();
      await turnOn('Daily reminder');
      expect(note()).toBe(true);
      await answer('denied');
      expect(note()).toBe(true);
      expect(announce).not.toHaveBeenCalled();
    });
  });
});
