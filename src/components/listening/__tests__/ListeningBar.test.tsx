import { act, fireEvent, render } from '@testing-library/react-native';
import type { Recording } from '@/lib/listening/source';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useFloatingFloor, useFootCovered } from '@/lib/floating-floor';
import { useListening } from '@/lib/listening/player';
import { ListeningBar } from '../ListeningBar';

const mockPush = jest.fn();
const mockToggle = jest.fn();
const mockLeave = jest.fn();
let mockTyping = false;
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockPush }) }));
jest.mock('@/hooks/useAmbientSoundVisibility', () => ({ useAmbientSoundVisibility: () => ({ keyboardVisible: mockTyping }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const curve = () => (value: number) => value;
  return { __esModule: true, default: { View }, Easing: { bezier: curve, in: curve, inOut: curve, out: curve }, makeMutable: (value: unknown) => ({ value }), useAnimatedReaction: () => {}, useAnimatedStyle: (look: () => object) => look(), withTiming: (value: number) => value };
});
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined }, Leave: { quick: () => undefined } }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/lamp-read', () => jest.requireActual('@/lib/lamp-read'));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/hooks/useFloatingPlace', () => ({ useFloatingPlace: () => ({ left: 0, width: 300, bottom: 80 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/ui/FloatingBar', () => ({
  FloatingBar: ({ children, onClose, closeLabel, ...rest }: { children: React.ReactNode; onClose: () => void; closeLabel: string }) => {
    const { Pressable, View } = jest.requireActual('react-native');
    return <View {...rest}>{children}<Pressable accessibilityLabel={closeLabel} onPress={onClose} /></View>;
  },
}));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/listening/useVoice', () => ({ useToldSeconds: () => 10 }));
jest.mock('@/lib/listening/player', () => {
  const { create } = jest.requireActual('zustand');
  return {
    useListening: create(() => ({ status: 'idle', recording: null })),
    toggleListening: () => mockToggle(),
    leaveListening: () => mockLeave(),
  };
});
const { lampHeard } = jest.requireMock('@/lib/lamp-read') as { lampHeard: { value: number } };

const recording: Recording = { id: 'one', title: 'Mercy keeps its hours', sound: 1, narration: { seconds: 40, loudness: '', parts: [] } };
const hears = (status: 'playing' | 'paused' | 'ended') => act(() => useListening.setState({ status, recording }));

beforeEach(() => { jest.clearAllMocks(); mockTyping = false; act(() => useListening.setState({ status: 'idle', recording: null })); });

it('is there only while a reading is being heard', () => {
  const page = render(<ListeningBar />);
  expect(page.queryByTestId('listening-bar')).toBeNull();
  hears('playing');
  expect(page.getByText('Mercy keeps its hours')).toBeTruthy();
  expect(page.getByText('0:30 left')).toBeTruthy();
  hears('ended');
  expect(page.queryByTestId('listening-bar')).toBeNull();
});

it('fills the lamp with the reading, and empties it when it goes', () => {
  hears('playing');
  const page = render(<ListeningBar />);
  expect(lampHeard.value).toBeCloseTo(0.25);
  page.unmount();
  expect(lampHeard.value).toBe(0);
});

it('stops, goes on, opens and ends the reading', () => {
  hears('playing');
  const page = render(<ListeningBar />);
  fireEvent.press(page.getByLabelText('Pause the reading'));
  expect(mockToggle).toHaveBeenCalledTimes(1);
  hears('paused');
  expect(page.getByLabelText('Go on listening')).toBeTruthy();
  fireEvent.press(page.getByTestId('listening-bar-open'));
  expect(mockPush).toHaveBeenCalledWith('/listen');
  fireEvent.press(page.getByLabelText('Stop listening'));
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

it('tells other floating parts how tall it is, until it is gone', () => {
  hears('playing');
  const page = render(<ListeningBar />);
  fireEvent(page.getByTestId('listening-bar'), 'layout', { nativeEvent: { layout: { height: 56 } } });
  expect(useFloatingFloor.getState().voice).toBe(56);
  page.unmount();
  expect(useFloatingFloor.getState().voice).toBe(0);
});

it('goes dark with the page once goodnight is said, and keeps its place', () => {
  hears('playing');
  const page = render(<ListeningBar />);
  fireEvent(page.getByTestId('listening-bar'), 'layout', { nativeEvent: { layout: { height: 56 } } });
  act(() => useAmbientSoundChrome.getState().setAsleep(true));
  expect(page.queryByTestId('listening-bar')).toBeNull();
  expect(page.getByTestId('listening-bar', { includeHiddenElements: true })).toBeTruthy();
  expect(useFloatingFloor.getState().voice).toBe(56);
  act(() => useAmbientSoundChrome.getState().setAsleep(false));
  expect(page.getByTestId('listening-bar')).toBeTruthy();
});

it('makes way for the keyboard, and for what needs the whole page', () => {
  hears('playing');
  mockTyping = true;
  const page = render(<ListeningBar />);
  expect(page.queryByTestId('listening-bar')).toBeNull();
  mockTyping = false;
  page.rerender(<ListeningBar />);
  act(() => useFootCovered.setState({ covered: false }));
  expect(render(<ListeningBar />).getByTestId('listening-bar')).toBeTruthy();
  act(() => useFootCovered.setState({ covered: true }));
  expect(page.queryByTestId('listening-bar')).toBeNull();
  act(() => useFootCovered.setState({ covered: false }));
});

it('keeps its place when one of two sets of tabs goes', () => {
  hears('playing');
  const page = render(<><ListeningBar key="under" /><ListeningBar key="over" /></>);
  for (const bar of page.getAllByTestId('listening-bar')) fireEvent(bar, 'layout', { nativeEvent: { layout: { height: 56 } } });
  page.rerender(<><ListeningBar key="under" /></>);
  expect(useFloatingFloor.getState().voice).toBe(56);
  page.unmount();
  expect(useFloatingFloor.getState().voice).toBe(0);
});
