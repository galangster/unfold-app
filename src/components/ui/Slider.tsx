/**
 * Unfold Design System — Slider
 * The system's own slider in the app's colors, tall enough for a thumb.
 */

import React, { type ComponentProps } from 'react';
import LibrarySlider from '@react-native-community/slider';
import { Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

type SliderProps = Omit<ComponentProps<typeof LibrarySlider>, 'minimumTrackTintColor' | 'maximumTrackTintColor' | 'thumbTintColor' | 'accessibilityLabel'> & {
  /** What it changes, for VoiceOver. */
  accessibilityLabel: string;
};

export function Slider({ style, ...rest }: SliderProps) {
  const { colors } = useTheme();
  return (
    <LibrarySlider
      accessibilityRole="adjustable"
      {...rest}
      minimumTrackTintColor={colors.accent}
      maximumTrackTintColor={colors.borderStrong}
      thumbTintColor={colors.accent}
      style={[{ height: Size.touch }, style]}
    />
  );
}
