import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NewsRow } from '../NewsRow';

let mockUser: { newsNotifications?: boolean } | null = {};
let mockPermission: 'granted' | 'undetermined' | 'denied' = 'granted';
const mockUpdateUser = jest.fn();
const mockAsk = jest.fn(async (_input: object) => 'granted');
const mockReread = jest.fn(async () => undefined);

jest.mock('@/lib/store', () => ({
  useUnfoldStore: (pick: (state: object) => unknown) => pick({ user: mockUser, updateUser: mockUpdateUser }),
}));
jest.mock('@/hooks/useNotificationPermission', () => ({
  useNotificationPermission: () => ({ permission: mockPermission, reread: mockReread }),
}));
jest.mock('@/lib/notification-ask', () => ({ askNotificationPermissionInContext: (input: object) => mockAsk(input) }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn() } }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors }) }));
jest.mock('../SettingsRow', () => ({ SettingsIcon: () => null }));

const flip = async (next: boolean) => {
  await act(async () => { fireEvent(screen.getByLabelText('News from Unfold'), 'valueChange', next); });
};
beforeEach(() => {
  jest.clearAllMocks();
  mockUser = {};
  mockPermission = 'granted';
});

it('is off until the reader turns it on', async () => {
  render(<NewsRow />);
  expect(screen.getByLabelText('News from Unfold').props.value).toBe(false);
  await flip(true);
  expect(mockUpdateUser).toHaveBeenCalledWith({ newsNotifications: true });
  expect(mockAsk).not.toHaveBeenCalled();
});

it('can always be turned off again', async () => {
  mockUser = { newsNotifications: true };
  mockPermission = 'undetermined';
  render(<NewsRow />);
  expect(screen.getByLabelText('News from Unfold').props.value).toBe(true);
  await flip(false);
  expect(mockUpdateUser).toHaveBeenCalledWith({ newsNotifications: false });
  expect(mockAsk).not.toHaveBeenCalled();
});

it('asks for notifications when the phone has not been asked yet', async () => {
  mockPermission = 'undetermined';
  render(<NewsRow />);
  await flip(true);
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(mockReread).toHaveBeenCalledTimes(1);
});

it('tells VoiceOver when nothing will come', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  mockPermission = 'denied';
  render(<NewsRow />);
  await flip(true);
  expect(say).toHaveBeenCalledWith('Notifications are off in your phone’s settings');
  say.mockClear();
  await flip(false);
  expect(say).not.toHaveBeenCalled();
});

it('tells VoiceOver when the reader refuses the question', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  mockPermission = 'undetermined';
  mockAsk.mockResolvedValueOnce('denied');
  render(<NewsRow />);
  await flip(true);
  expect(say).toHaveBeenCalledWith('Notifications are off in your phone’s settings');
});

it('says why nothing comes when the phone blocks notifications', () => {
  mockUser = { newsNotifications: true };
  mockPermission = 'denied';
  render(<NewsRow />);
  expect(screen.getByText('Notifications are off in your phone’s settings')).toBeTruthy();
});
