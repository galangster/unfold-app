import { act, fireEvent, render } from '@testing-library/react-native';
import type { DevotionalDay } from '@/lib/store';
import { LISTENING_DEFAULTS, useListeningChoices } from '@/lib/listening/choices';
import { ListenButton } from '../ListenButton';

let mockOpen = true;
const mockPush = jest.fn();
const mockMake = jest.fn(async () => {});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/haptics');
jest.mock('@/components/ui/Button', () => ({ Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text testID={testID} onPress={onPress}>{label}</Text>;
} }));
jest.mock('@/lib/listening/player', () => ({ useListening: jest.requireActual('zustand').create(() => ({ status: 'idle', recording: null })) }));
jest.mock('@/lib/listening/recordings', () => ({ nameOf: ({ voice }: { voice: string }) => voice, recordingOf: () => mockMake() }));
jest.mock('@/lib/listening/source', () => ({ isSameDay: (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other), useListeningOpen: () => mockOpen }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (from: object) => unknown) => read({ bibleReaderSettings: { translation: 'BSB' } }) }));
const { useListening } = jest.requireMock('@/lib/listening/player') as { useListening: { setState: (to: object) => void } };

const day = { dayNumber: 2, title: 'One', scriptureReference: 'Psalm 23', scriptureText: '', bodyText: 'a'.repeat(4800), quotableLine: '', isRead: false } as DevotionalDay;
const button = (over: Partial<DevotionalDay> = {}) => render(<ListenButton devotionalId="series" day={{ ...day, ...over }} />);
const now = 1_800_000_000_000;

beforeEach(() => {
  jest.useFakeTimers({ now });
  jest.clearAllMocks();
  mockOpen = true;
  useListeningChoices.setState(LISTENING_DEFAULTS);
  act(() => useListening.setState({ status: 'idle', recording: null }));
});
afterEach(() => jest.useRealTimers());

it('opens the day to be heard, and says how long it takes', () => {
  const page = button();
  fireEvent.press(page.getByText('Listen, 6 min'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/listen', params: { devotionalId: 'series', dayNumber: '2' } });
});

it('is not there until listening is open', () => {
  mockOpen = false;
  useListeningChoices.setState({ heardAt: now });
  expect(button().queryByTestId('reading-listen')).toBeNull();
  jest.advanceTimersByTime(5000);
  expect(mockMake).not.toHaveBeenCalled();
});

it('goes on with the day that is being heard', () => {
  const page = button();
  act(() => useListening.setState({ status: 'paused', recording: { day: { devotionalId: 'series', dayNumber: 2 } } }));
  expect(page.getByText('Go on listening')).toBeTruthy();
});

it.each([
  ['someone who listened yesterday', now - 86_400_000, false, 1],
  ['someone who never listened', null, false, 0],
  ['someone who listened a month ago', now - 30 * 86_400_000, false, 0],
  ['a day that was read', now, true, 0],
])('gets a day ready ahead only for a reader who will want it: %s', (_who, heardAt, isRead, times) => {
  useListeningChoices.setState({ heardAt });
  button({ isRead });
  jest.advanceTimersByTime(2900);
  expect(mockMake).not.toHaveBeenCalled();
  jest.advanceTimersByTime(200);
  expect(mockMake).toHaveBeenCalledTimes(times);
});
