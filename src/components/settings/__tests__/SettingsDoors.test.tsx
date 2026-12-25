import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
let mockPolicy = 'granted';
let mockAllowed = true;
let mockState: Record<string, unknown> = {};

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/store', () => ({ ACCENT_THEMES: jest.requireActual('@/constants/colors').ACCENT_THEMES, useUnfoldStore: (pick: (state: unknown) => unknown) => pick(mockState) }));
jest.mock('@/lib/notification-ask', () => ({ readNotificationPermissionState: () => Promise.resolve(mockAllowed ? 'granted' : 'denied') }));
jest.mock('@/lib/ui-state', () => ({ useUIState: (pick: (state: unknown) => unknown) => pick({ notificationPermissionEpoch: 0 }) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));

jest.mock('@/components/appearance/ThemePages', () => ({ THEME_PAGES: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] }));

import { alpha } from '@/components/ui/utils/alpha';
import { Tint } from '@/constants/tint';
import { SettingsDoors, remindersSummary } from '../SettingsDoors';

const show = async () => { render(<SettingsDoors />); await act(async () => {}); };

describe('SettingsDoors', () => {
  const heardByPhone = jest.spyOn(AppState, 'addEventListener');
  beforeEach(() => {
    heardByPhone.mockClear();
    heardByPhone.mockReturnValue({ remove: jest.fn() } as never);
    mockPush.mockClear();
    mockPolicy = 'granted';
    mockAllowed = true;
    mockState = {
      user: { reminderTime: '8:00 AM', writingStyle: { tone: 'poetic', depth: 'simple' } },
      middayCheckInEnabled: true,
      eveningWindDownEnabled: false,
    };
  });

  it('says what is chosen now', async () => {
    await show();
    expect(screen.getByText('With beauty')).toBeTruthy();
    expect(screen.getByText('8:00 AM, midday')).toBeTruthy();
  });

  it('opens a page of its own, or the group beside it and says which is open', async () => {
    await show();
    fireEvent.press(screen.getByRole('button', { name: 'Reminders' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params: { section: 'reminders' } });
    expect(screen.queryAllByRole('button', { selected: true })).toHaveLength(0);
    screen.unmount();

    mockPush.mockClear();
    const onShow = jest.fn();
    render(<SettingsDoors beside={{ shown: 'companion', onShow }} />);
    await act(async () => {});
    expect(screen.getAllByRole('button', { selected: true }).map((row) => row.props.accessibilityLabel)).toEqual(['Companion']);
    // Lit for the eye too, and only that one.
    const fill = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor;
    expect(fill('Companion')).toBe(alpha('#888888', Tint.firm));
    expect(fill('Reminders')).toBeUndefined();
    fireEvent.press(screen.getByRole('button', { name: 'Reminders' }));
    expect(onShow).toHaveBeenCalledWith('reminders');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not count reminders that cannot arrive', async () => {
    mockAllowed = false;
    await show();
    expect(screen.getByText('Off')).toBeTruthy();
  });

  it('reads the phone again when the reader comes back from Settings', async () => {
    mockAllowed = false;
    await show();
    mockAllowed = true;
    await act(async () => { heardByPhone.mock.calls.forEach(([, heard]) => heard('active')); });
    expect(screen.getByText('8:00 AM, midday')).toBeTruthy();
  });

  it.each([
    ['Your readings', { section: 'readings' }],
    ['Companion', { section: 'companion' }],
    ['Reminders', { section: 'reminders' }],
    ['Look and sound', { section: 'appearance' }],
    ['Premium', { section: 'premium' }],
    ['Help and feedback', { section: 'support' }],
    ['Privacy and your data', { section: 'data' }],
  ])('opens the page for %s', async (label, params) => {
    await show();
    fireEvent.press(screen.getByLabelText(label));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params });
  });

  it('shows the look the app has, not a Premium accent that has ended', async () => {
    (mockState.user as Record<string, unknown>).accentTheme = 'ocean';
    await show();
    expect(screen.getByText('Dark · Ocean')).toBeTruthy();
    screen.unmount();
    mockPolicy = 'denied';
    await show();
    expect(screen.getByText('Dark · Gold')).toBeTruthy();
  });

  it('reads out what is chosen as the value of its row', async () => {
    await show();
    expect(screen.getByLabelText('Look and sound').props.accessibilityValue).toEqual({ text: 'Dark · Gold' });
  });

  it('does not offer Gifts to a member whose access is still being checked', async () => {
    mockPolicy = 'unknown';
    await show();
    expect(screen.getByLabelText('Premium')).toBeTruthy();
    expect(screen.queryByLabelText('Gifts and purchases')).toBeNull();
  });

  it('says what else is there for a reader without Premium', async () => {
    mockPolicy = 'denied';
    await show();
    expect(screen.queryByLabelText('Premium')).toBeNull();
    fireEvent.press(screen.getByLabelText('Gifts and purchases'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params: { section: 'premium' } });
  });

  it('lists them in the order people look for them', async () => {
    await show();
    expect(screen.getAllByRole('button').map((row) => row.props.accessibilityLabel)).toEqual([
      'Reminders', 'Look and sound', 'Your readings', 'Companion', 'Premium', 'Help and feedback', 'Privacy and your data',
    ]);
  });

  it('says when the daily reminder comes, and names one alone with a capital', () => {
    expect(remindersSummary({ daily: '07:00', midday: false, evening: true })).toBe('7:00 AM, evening');
    expect(remindersSummary({ daily: false, midday: false, evening: true })).toBe('Evening');
  });
});
