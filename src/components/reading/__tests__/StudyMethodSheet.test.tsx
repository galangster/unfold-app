import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { Page } from '@/constants/spacing';
import { StudyMethodSheet } from '../StudyMethodSheet';

jest.mock('@/lib/theme', () => {
  const { DarkColors } = jest.requireActual('@/constants/colors');
  return { useTheme: () => ({ colors: DarkColors, isDark: true }) };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 44, bottom: 0, left: 0 }),
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'Animated.View' },
  Easing: { bezier: () => (value: number) => value, out: jest.fn(), in: jest.fn(), inOut: jest.fn(), cubic: 'cubic' },
  runOnJS: (fn: unknown) => fn,
  useAnimatedStyle: (factory: () => unknown) => factory(),
  useReducedMotion: () => true,
  useSharedValue: (value: unknown) => ({ value }),
  withTiming: (value: unknown) => value,
}));

jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual('react-native');
  const pan: object = new Proxy({}, { get: () => () => pan });
  return { Gesture: { Pan: () => pan }, GestureDetector: View, GestureHandlerRootView: View };
});

jest.mock('@/components/ui/PressFade', () => ({ PressFade: 'PressFade' }));
jest.mock('@/components/ui/CloseButton', () => ({ CloseButton: 'CloseButton' }));

const card = (methodId?: string) => render(<StudyMethodSheet methodId={methodId} visible onClose={jest.fn()} />);

describe('the card that explains a way to study', () => {
  it('says what it is, how deep it goes, what to do and what it suits', () => {
    const { getByText } = card('lectio_divina');
    getByText('Lectio divina');
    getByText('Easy to begin');
    getByText(/A very old way to pray/);
    getByText('Then stop, and rest quietly with Him.');
    getByText('Good for psalms, the Gospels and short passages.');
  });

  it.each([undefined, 'a_method_from_a_newer_server'])('stays away for a method it does not know (%s)', (id) => {
    expect(card(id).toJSON()).toBeNull();
  });

  it('keeps the page’s side margins, on top of what the phone itself needs', () => {
    let node = card('word_study').getByText('Word study').parent;
    const sides: unknown[] = [];
    while (node) {
      const { paddingLeft, paddingRight } = StyleSheet.flatten(node.props.style) ?? {};
      sides.push([paddingLeft, paddingRight]);
      node = node.parent;
    }
    expect(sides).toContainEqual([Page.gutter, 44 + Page.gutter]);
  });
});
