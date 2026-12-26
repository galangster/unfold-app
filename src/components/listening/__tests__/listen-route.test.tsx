import { fireEvent, render } from '@testing-library/react-native';
import ListenScreen from '@/app/listen';

let mockOpen = true;
const mockDismiss = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return { Stack: { Screen: () => null }, useRouter: () => 'router', Redirect: ({ href }: { href: string }) => <Text testID="sent">{href}</Text> };
});
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('@/lib/navigation', () => ({ dismissOr: (...args: unknown[]) => mockDismiss(...args) }));
jest.mock('@/lib/listening/source', () => ({ isListeningOpen: () => mockOpen, sampleRecording: () => ({ title: 'Mercy keeps its hours' }) }));
jest.mock('@/components/listening/ListeningScreen', () => ({
  ListeningScreen: ({ recording, onClose }: { recording: { title: string }; onClose: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="screen" onPress={onClose}>{recording.title}</Text>;
  },
}));

it('opens the reading, and closes back to where the reader was', () => {
  mockOpen = true;
  const page = render(<ListenScreen />);
  fireEvent.press(page.getByText('Mercy keeps its hours'));
  expect(mockDismiss).toHaveBeenCalledWith('router', '/(tabs)/(today)');
});

it('sends readers home until listening is open', () => {
  mockOpen = false;
  const page = render(<ListenScreen />);
  expect(page.getByTestId('sent')).toHaveTextContent('/(tabs)/(today)');
  expect(page.queryByTestId('screen')).toBeNull();
});
