import React from 'react';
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
jest.mock('@/lib/store', () => ({ useUnfoldStore: (pick: (state: unknown) => unknown) => pick(mockState) }));
jest.mock('@/lib/notifications', () => ({ areNotificationsEnabled: () => Promise.resolve(mockAllowed) }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));

import { SettingsDoors, remindersSummary } from '../SettingsDoors';

const show = async () => { render(<SettingsDoors />); await act(async () => {}); };

describe('SettingsDoors', () => {
  beforeEach(() => {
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
    expect(screen.getByText('With beauty · Keep it simple')).toBeTruthy();
    expect(screen.getByText('Daily, midday')).toBeTruthy();
  });

  it('does not count reminders that cannot arrive', async () => {
    mockAllowed = false;
    mockPolicy = 'denied';
    await show();
    expect(screen.getByText('Off')).toBeTruthy();
  });

  it.each([
    ['Your readings', {}],
    ['Companion', { section: 'companion' }],
    ['Reminders', { section: 'reminders' }],
    ['Preferences', { section: 'appearance' }],
    ['Premium, help and data', { section: 'premium' }],
  ])('opens Settings at %s', async (label, params) => {
    await show();
    fireEvent.press(screen.getByLabelText(label));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/(you)/settings', params });
  });

  it('names one reminder with a capital', () => {
    expect(remindersSummary({ daily: false, midday: false, evening: true })).toBe('Evening');
  });
});
