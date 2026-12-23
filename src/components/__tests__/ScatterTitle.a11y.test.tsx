import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ScatterTitle } from '../ScatterTitle';

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: { accent: '#c8a55c', background: '#000' } }),
}));

jest.mock('react-native-reanimated', () => {
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const same = (value: unknown) => value;
  const ease = () => same;
  return {
    __esModule: true,
    default: { Text, View },
    Easing: { bezier: ease, out: ease, in: ease, inOut: ease, cubic: same, quad: same, sin: same, linear: same },
    interpolateColor: () => '#fff',
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_ms: number, value: unknown) => value,
    withSequence: same,
    withTiming: same,
    cancelAnimation: () => undefined,
  };
});

describe('ScatterTitle', () => {
  it('is one heading for VoiceOver, not one element per letter', () => {
    render(<ScatterTitle text="A Quiet Yes" />);
    const title = screen.getByLabelText('A Quiet Yes');
    expect(title.props.accessible).toBe(true);
    expect(title.props.accessibilityRole).toBe('header');
  });
});
