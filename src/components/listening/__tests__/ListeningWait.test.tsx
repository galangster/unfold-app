import { fireEvent, render } from '@testing-library/react-native';
import type { WhyNot } from '@/lib/listening/recordings';
import { ListeningWait } from '../ListeningWait';

jest.mock('react-native-reanimated', () => {
  const curve = () => (value: number) => value;
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, Easing: { bezier: curve, in: curve, inOut: curve, out: curve } };
});
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ entering: () => undefined }) }));
jest.mock('@/hooks/useAdaptiveLayout', () => ({ useAdaptiveLayout: () => ({ insetTop: 0, insetBottom: 0, insetLeft: 0, insetRight: 0 }) }));
const mockAwake = jest.fn();
jest.mock('@/hooks/useIdleKeepAwake', () => ({ useIdleKeepAwake: (how: unknown) => mockAwake(how) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/icons', () => ({ SpeakerHighIcon: 'Icon' }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: ({ onBack }: { onBack: () => void }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text onPress={onBack}>Back</Text>;
} }));
jest.mock('@/components/ui/Button', () => ({ Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
  const { Text } = jest.requireActual('react-native');
  return <Text onPress={onPress}>{label}</Text>;
} }));

const [retry, close] = [jest.fn(), jest.fn()];
const page = (why: WhyNot | null) => render(<ListeningWait title="Mercy keeps its hours" voice="Emma" share={0.3} why={why} onRetry={retry} onClose={close} />);

it('says who is getting ready, keeps the phone awake, and can be left', () => {
  const { getByText, queryByText } = page(null);
  expect(getByText('Mercy keeps its hours')).toBeTruthy();
  expect(getByText(/^Emma is getting ready/)).toBeTruthy();
  expect(queryByText('Try again')).toBeNull();
  expect(mockAwake).toHaveBeenLastCalledWith(expect.objectContaining({ active: true }));
  fireEvent.press(getByText('Back'));
  expect(close).toHaveBeenCalled();
});

it.each<[WhyNot, RegExp, boolean]>([
  ['offline', /needs a connection/, true],
  ['away', /isn’t available right now/, true],
  ['limit', /There’s more tomorrow/, false],
  ['long', /too long/, false],
])('says why not (%s), and offers another try only where one can help', (why, words, again) => {
  const { getByText, queryByText } = page(why);
  expect(getByText(words)).toBeTruthy();
  expect(mockAwake).toHaveBeenLastCalledWith(expect.objectContaining({ active: false }));
  expect(queryByText('Try again') !== null).toBe(again);
});
