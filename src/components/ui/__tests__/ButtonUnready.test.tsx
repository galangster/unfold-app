import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { Button } from '@/components/ui/Button';
import { DarkColors, LightColors } from '@/constants/colors';

let mockColors = LightColors;
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: mockColors, isDark: false }) }));

type Rgb = number[];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const over = (rgba: string, under: Rgb): Rgb => {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  return [r, g, b].map((c, i) => a * c + (1 - a) * under[i]);
};
const luminance = (color: Rgb) => {
  const [r, g, b] = color
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it.each([['light', LightColors], ['dark', DarkColors]])(
  'keeps the words of a main button readable before it can be used, %s',
  (_name, colors) => {
    mockColors = colors as typeof LightColors;
    const view = render(<Button label="Create folder" disabled onPress={jest.fn()} />);
    const label = StyleSheet.flatten(view.getByText('Create folder').props.style);
    const fill = over(colors.buttonBackground, rgb(colors.background));

    expect(contrast(over(label.color as string, fill), fill)).toBeGreaterThanOrEqual(4.5);
    expect(view.getByLabelText('Create folder').props.accessibilityState).toMatchObject({ disabled: true });
  },
);
