import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccentRow } from '../AccentRow';

const mockTiming = jest.fn((value: number) => value);
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
    useReducedMotion: () => false,
    useSharedValue: (value: number) => useRef({ value }).current,
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: number) => mockTiming(value),
  };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/lib/store', () => ({
  ACCENT_THEMES: ['gold', 'rose', 'sage', 'ocean', 'plum', 'ember', 'sky'].map((id) => ({ id, name: id, dark: '#5B9BD5', light: '#366794' })),
}));

const row = (value: string) => <AccentRow value={value as never} onChange={jest.fn()} isPremium onLockedPress={jest.fn()} />;

it.each([256, 325])('finds the chosen accent in place in a row %i wide, and glides only to a new one', (width) => {
  render(row('ember'));
  fireEvent(screen.getByTestId('accent-row'), 'layout', { nativeEvent: { layout: { width } } });
  expect(mockTiming).not.toHaveBeenCalled();
  screen.rerender(row('sky'));
  expect(mockTiming).toHaveBeenCalled();
  mockTiming.mockClear();
});
