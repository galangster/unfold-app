import { fireEvent, render } from '@testing-library/react-native';
import ListenScreen from '@/app/listen';

let mockOpen = true;
let mockTools = true;
let mockParams: { devotionalId?: string; dayNumber?: string } = {};
let mockNow: unknown = null;
const mockDismiss = jest.fn();
const mockLeave = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return { Stack: { Screen: () => null }, useRouter: () => 'router', useLocalSearchParams: () => mockParams, Redirect: ({ href }: { href: string }) => <Text testID="sent">{href}</Text> };
});
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('@/lib/navigation', () => ({ dismissOr: (...args: unknown[]) => mockDismiss(...args) }));
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockTools }));
jest.mock('@/lib/store', () => {
  const state = { devotionals: [{ id: 'series', days: [{ dayNumber: 2, title: 'The second day' }] }] };
  return { useUnfoldStore: (read: (from: typeof state) => unknown) => read(state) };
});
jest.mock('@/lib/listening/player', () => ({ leaveListening: () => mockLeave(), useListening: { getState: () => ({ recording: mockNow }) } }));
jest.mock('@/lib/listening/source', () => ({ isListeningOpen: () => mockOpen, isSameDay: (one: unknown, other: unknown) => !!one && JSON.stringify(one) === JSON.stringify(other), sampleRecording: () => ({ title: 'The sample' }) }));
jest.mock('@/components/listening/ListeningScreen', () => ({
  ListeningScreen: ({ recording, onClose }: { recording: { title: string }; onClose: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="screen" onPress={onClose}>{recording.title}</Text>;
  },
}));
jest.mock('@/components/listening/ListeningDay', () => ({
  ListeningDay: ({ day, onClose }: { day: { title: string }; onClose: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="screen" onPress={onClose}>{day.title}</Text>;
  },
}));

beforeEach(() => { mockOpen = true; mockTools = true; mockParams = {}; mockNow = null; mockDismiss.mockClear(); mockLeave.mockClear(); });

it('opens a day, and closes back to where the reader was', () => {
  mockTools = false;
  mockParams = { devotionalId: 'series', dayNumber: '2' };
  const page = render(<ListenScreen />);
  fireEvent.press(page.getByText('The second day'));
  expect(mockDismiss).toHaveBeenCalledWith('router', '/(tabs)/(today)');
});

it('goes back to the day being heard when none is named, as its bar does', () => {
  mockNow = { day: { devotionalId: 'series', dayNumber: 2 } };
  expect(render(<ListenScreen />).getByText('The second day')).toBeTruthy();
});

it('stays open for what is being heard when listening is closed', () => {
  mockNow = { day: { devotionalId: 'series', dayNumber: 2 } };
  mockOpen = false;
  mockTools = false;
  expect(render(<ListenScreen />).getByText('The second day')).toBeTruthy();
});

it('ends a reading whose series is gone', () => {
  mockNow = { day: { devotionalId: 'series', dayNumber: 9 } };
  expect(render(<ListenScreen />).getByTestId('sent')).toBeTruthy();
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('has the sample for test builds alone', () => {
  expect(render(<ListenScreen />).getByText('The sample')).toBeTruthy();
  mockTools = false;
  expect(render(<ListenScreen />).getByTestId('sent')).toBeTruthy();
});

it.each([
  ['until listening is open', () => { mockOpen = false; mockParams = { devotionalId: 'series', dayNumber: '2' }; }],
  ['when the day is gone', () => { mockParams = { devotionalId: 'series', dayNumber: '9' }; }],
])('sends readers home %s', (_when, happens) => {
  happens();
  const page = render(<ListenScreen />);
  expect(page.getByTestId('sent')).toHaveTextContent('/(tabs)/(today)');
  expect(page.queryByTestId('screen')).toBeNull();
});
