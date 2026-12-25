import { fireEvent, render } from '@testing-library/react-native';
import MethodScreen from '@/app/method';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';

let mockEnabled = true;
let mockAnswer: { experience: unknown; checking: boolean };
let mockFound: unknown;
const mockAsked = jest.fn();
const mockDismiss = jest.fn();

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ devotionalId: 'd1', dayNumber: '2' }),
  useRouter: () => ({}),
}));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: () => () => undefined }));
jest.mock('@/hooks/useMethodExperience', () => ({
  useMethodExperience: (...args: unknown[]) => { mockAsked(...args); return mockAnswer; },
}));
jest.mock('@/lib/devotional-canonical-days', () => ({ selectRenderableDevotionalDay: () => mockFound }));
jest.mock('@/lib/navigation', () => ({ dismissOr: (...args: unknown[]) => mockDismiss(...args) }));
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockEnabled }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (s: unknown) => unknown) => read({ devotionals: [{ id: 'd1' }] }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { background: 'black' } }) }));
jest.mock('@/components/MissingContent', () => ({
  MissingContent: ({ onAction, testID }: { onAction: () => void; testID: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID={testID} onPress={onAction}>missing</Text>;
  },
}));
jest.mock('@/components/methods/MethodReader', () => ({
  MethodReader: ({ reference }: { reference: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="method-reader">{reference}</Text>;
  },
}));

const sample = METHOD_SAMPLES[0];
const day = { scriptureReference: sample.reference };

beforeEach(() => {
  mockEnabled = true;
  mockFound = { status: 'ready', day };
  mockAnswer = { experience: sample.experience, checking: false };
  mockAsked.mockClear();
});

it('opens the day’s method', () => {
  expect(render(<MethodScreen />).getByText(sample.reference)).toBeTruthy();
  expect(mockAsked).toHaveBeenCalledWith(day, true);
});

it('asks for nothing outside test builds', () => {
  mockEnabled = false;
  render(<MethodScreen />);
  expect(mockAsked).toHaveBeenCalledWith(day, false);
});

it('waits with an empty page while the quotes are checked', () => {
  mockAnswer = { experience: null, checking: true };
  const { queryByTestId } = render(<MethodScreen />);
  expect(queryByTestId('method-reader')).toBeNull();
  expect(queryByTestId('method-missing')).toBeNull();
});

it.each<[string, () => void]>([
  ['the day is gone', () => { mockFound = { status: 'missing' }; }],
  ['a quote does not stand', () => { mockAnswer = { experience: null, checking: false }; }],
])('says the page is not here, with a way back, when %s', (_why, spoil) => {
  spoil();
  fireEvent.press(render(<MethodScreen />).getByTestId('method-missing'));
  expect(mockDismiss).toHaveBeenCalled();
});
