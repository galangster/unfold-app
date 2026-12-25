import React from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AnnounceScreen, { findBlocker } from '@/app/(tabs)/(you)/announce';
import { describeProgress } from '../SentAnnouncements';
import { AnnouncementError, type AnnouncementDesk, type SentAnnouncement } from '@/lib/announcements';

const mockLoad = jest.fn();
const mockTry = jest.fn();
const mockSend = jest.fn();
const mockStop = jest.fn();
jest.mock('@/lib/announcements', () => ({
  ...jest.requireActual('@/lib/announcements'),
  loadAnnouncements: () => mockLoad(),
  tryAnnouncement: (...args: unknown[]) => mockTry(...args),
  sendAnnouncement: (input: unknown) => mockSend(input),
  stopAnnouncement: (id: string) => mockStop(id),
}));
jest.mock('@/lib/api-config', () => ({ PRIMARY_BACKEND_URL: 'https://example.test', getAuthHeaders: jest.fn() }));
jest.mock('@/lib/device-credential', () => ({ authenticatedFetch: jest.fn() }));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${mockIds += 1}` }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.1.40' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => true,
  useSharedValue: (value: number) => ({ value }),
  withTiming: (value: number) => value,
}));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: jest.requireActual('react-native').ScrollView }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));
jest.mock('@/lib/haptics', () => ({ Touch: { tap: jest.fn(), press: jest.fn(), warning: jest.fn(), error: jest.fn(), success: jest.fn() } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').Colors, isDark: true }) }));

const DESK: AnnouncementDesk = { storeVersion: '1.1.40', audience: { app_update: 214, news: 3 }, announcements: [] };
const past = (changes: Partial<SentAnnouncement> = {}): SentAnnouncement => ({
  id: 'old', kind: 'news', title: 'Hello', body: 'There', version: null, recipients: 5,
  createdAt: new Date().toISOString(), stoppedAt: null, sent: 5, waiting: 0, failed: 0, ...changes,
});

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
/** Presses the button of the question that is open. */
const answerAlert = async (label: string) => {
  const buttons = alert.mock.calls[alert.mock.calls.length - 1][2]!;
  await act(async () => { buttons.find((button) => button.text === label)!.onPress?.(); });
};
const open = async () => {
  render(<AnnounceScreen />);
  await waitFor(() => expect(screen.getByTestId('announce-reach')).toBeTruthy());
};
const disabled = (label: string) => screen.getByLabelText(label).props.accessibilityState.disabled;

beforeEach(() => {
  jest.clearAllMocks();
  mockIds = 0;
  mockLoad.mockResolvedValue(DESK);
});

it('sends nothing until the question is answered with Send', async () => {
  mockSend.mockResolvedValue({ recipients: 214 });
  await open();
  fireEvent.press(screen.getByLabelText('Send to 214 phones'));
  expect(alert.mock.calls[0][0]).toBe('Send to 214 phones?');
  expect(mockSend).not.toHaveBeenCalled();
  await answerAlert('Send');
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ kind: 'app_update', title: 'The new Unfold is here', storeVersion: '1.1.40', appVersion: '1.1.40' }));
  expect(screen.getByTestId('announce-answer').props.children).toBe('On its way to 214 phones.');
});

it('tries the words as they stand on this phone only', async () => {
  mockTry.mockResolvedValue(undefined);
  await open();
  fireEvent.changeText(screen.getByLabelText('Title'), '  New words ');
  await act(async () => { fireEvent.press(screen.getByLabelText('Try it on this phone')); });
  expect(mockTry).toHaveBeenCalledWith('app_update', expect.objectContaining({ title: 'New words' }));
  expect(mockSend).not.toHaveBeenCalled();
  expect(screen.getByTestId('announce-answer').props.children).toBe('Sent to this phone.');
});

it('sends again under the same id after a failure, and under a new one after it went out', async () => {
  mockSend.mockRejectedValueOnce(new AnnouncementError('No answer.')).mockResolvedValue({ recipients: 3 });
  await open();
  fireEvent.press(screen.getByLabelText('News tab, 2 of 2'));
  expect(disabled('Send to 3 phones')).toBe(true);
  fireEvent.changeText(screen.getByLabelText('Title'), 'Hello');
  fireEvent.changeText(screen.getByLabelText('Message'), 'There');
  for (let i = 0; i < 3; i += 1) {
    fireEvent.press(screen.getByLabelText('Send to 3 phones'));
    await answerAlert('Send');
  }
  expect(mockSend.mock.calls.map(([input]) => input.id)).toEqual(['id-1', 'id-1', 'id-2']);
});

it('asks once when Send is tapped twice, and again after Cancel or a send', async () => {
  mockSend.mockResolvedValue({ recipients: 214 });
  await open();
  const tapTwice = () => {
    fireEvent.press(screen.getByLabelText('Send to 214 phones'));
    fireEvent.press(screen.getByLabelText('Send to 214 phones'));
  };
  tapTwice();
  expect(alert).toHaveBeenCalledTimes(1);
  await answerAlert('Cancel');
  expect(mockSend).not.toHaveBeenCalled();
  tapTwice();
  expect(alert).toHaveBeenCalledTimes(2);
  await answerAlert('Send');
  expect(mockSend).toHaveBeenCalledTimes(1);
  tapTwice();
  expect(alert).toHaveBeenCalledTimes(3);
});

it('knows it went out when only the answer was lost', async () => {
  mockSend.mockRejectedValueOnce(new AnnouncementError('No answer.'));
  await open();
  mockLoad.mockResolvedValue({ ...DESK, audience: { app_update: 0, news: 3 }, announcements: [past({ id: 'id-1', kind: 'app_update', version: '1.1.40', recipients: 214, sent: 0, waiting: 214 })] });
  fireEvent.press(screen.getByLabelText('Send to 214 phones'));
  await answerAlert('Send');
  expect(screen.getByTestId('announce-answer').props.children).toBe('On its way to 214 phones.');
  expect(screen.queryByLabelText(/^Send to/)).toBeNull();
});

it('shows the server’s reason when it refuses', async () => {
  mockSend.mockRejectedValueOnce(new AnnouncementError('Every phone we can reach has 1.1.40, or has been told about it.', 'NOBODY_LEFT'));
  await open();
  fireEvent.press(screen.getByLabelText('Send to 214 phones'));
  await answerAlert('Send');
  expect(screen.getByTestId('announce-answer').props.children).toBe('Every phone we can reach has 1.1.40, or has been told about it.');
});

it('stops what has not left yet', async () => {
  mockLoad.mockResolvedValue({ ...DESK, announcements: [past({ sent: 2, waiting: 3 }), past({ id: 'done', title: 'Done' })] });
  mockStop.mockResolvedValue({ heldBack: 3 });
  await open();
  expect(screen.queryByLabelText('Stop sending Done')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByLabelText('Stop sending Hello')); });
  expect(mockStop).toHaveBeenCalledWith('old');
  expect(screen.getByTestId('announce-answer').props.children).toBe('Stopped. 3 phones won’t get it. If you send a corrected one, readers who got this one get both.');
});

it('offers to look again when the server did not answer', async () => {
  mockLoad.mockRejectedValueOnce(new AnnouncementError('No answer.'));
  render(<AnnounceScreen />);
  await waitFor(() => screen.getByText('No answer.'));
  await act(async () => { fireEvent.press(screen.getByLabelText('Check again')); });
  expect(screen.getByLabelText('Send to 214 phones')).toBeTruthy();
  expect(screen.queryByTestId('announce-answer')).toBeNull();
});

it('can look again while something holds the notice back', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  mockLoad.mockResolvedValueOnce({ ...DESK, storeVersion: null }).mockResolvedValueOnce({ ...DESK, storeVersion: null });
  await open();
  expect(screen.queryByLabelText(/^Send to/)).toBeNull();
  expect(say).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getByLabelText('Check again')); });
  expect(say).toHaveBeenLastCalledWith(expect.stringMatching(/didn’t say/));
  await act(async () => { fireEvent.press(screen.getByLabelText('Check again')); });
  expect(say).toHaveBeenLastCalledWith('Ready. Reaches 214 phones.');
  expect(screen.getByLabelText('Send to 214 phones')).toBeTruthy();
});

describe('what holds an update notice back', () => {
  it('waits for the version on this phone to be in the App Store', () => {
    expect(findBlocker('app_update', { ...DESK, storeVersion: '1.1.29' }, '1.1.40')).toBe('Version 1.1.40 isn’t in the App Store yet. It still has 1.1.29.');
    expect(findBlocker('app_update', { ...DESK, storeVersion: null }, '1.1.40')).toMatch(/didn’t say/);
    expect(findBlocker('app_update', DESK, null)).toMatch(/isn’t in the App Store yet/);
    expect(findBlocker('app_update', DESK, '1.1.40')).toBeNull();
  });

  it('needs someone to send to, and nothing from the App Store for news', () => {
    expect(findBlocker('news', { ...DESK, audience: { app_update: 0, news: 0 } }, '1.1.40')).toMatch(/No reader/);
    expect(findBlocker('app_update', { ...DESK, audience: { app_update: 0, news: 0 } }, '1.1.40')).toMatch(/Every phone/);
    expect(findBlocker('news', { ...DESK, storeVersion: null }, '1.1.40')).toBeNull();
  });
});

it('says how far each one has come', () => {
  expect(describeProgress(past())).toBe('Today. Sent to 5');
  expect(describeProgress(past({ sent: 3, failed: 2 }))).toBe('Today. Sent to 3, 2 didn’t go through');
  expect(describeProgress(past({ sent: 2, waiting: 3 }))).toBe('Today. Sent to 2 of 5, 3 still waiting');
  expect(describeProgress(past({ sent: 2, stoppedAt: new Date().toISOString() }))).toBe('Today. Stopped after 2');
});
