import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';
import { TopFade } from '../TopFade';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useAnimatedStyle: (style: () => object) => style(),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { background: '#0a0a0a' } }) }));

const at = (y: number) => {
  const { getByTestId, unmount } = render(<TopFade scrollY={{ value: y } as SharedValue<number>} top={82} />);
  const fade = getByTestId('top-fade');
  const read = { style: StyleSheet.flatten(fade.props.style), touch: fade.props.pointerEvents };
  unmount();
  return read;
};

it('is not there at rest or when the page is pulled down, and comes in as it scrolls', () => {
  expect(at(0).style.opacity).toBe(0);
  expect(at(-40).style.opacity).toBe(0);
  expect(at(12).style.opacity).toBe(0.5);
  expect(at(400).style.opacity).toBe(1);
});

it('begins under the clock and never takes a touch', () => {
  expect(at(0).style.top).toBe(82);
  expect(at(0).touch).toBe('none');
});
