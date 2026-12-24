/**
 * Unfold Design System — Toggle
 * The system's own switch in the app's colors.
 */

import React from 'react';
import { Switch, type SwitchProps } from 'react-native';
import { Fixed } from '@/constants/colors';
import { useTheme } from '@/lib/theme';

type ToggleProps = Omit<SwitchProps, 'trackColor' | 'thumbColor' | 'activeThumbColor' | 'accessibilityLabel'> & {
  /** What it turns on, for VoiceOver. The words beside it are a separate element. */
  accessibilityLabel: string;
};

export function Toggle(props: ToggleProps) {
  const { colors } = useTheme();
  return (
    <Switch
      accessibilityRole="switch"
      {...props}
      trackColor={{ false: colors.border, true: colors.accent }}
      thumbColor={Fixed.white}
      // Web only: the ON thumb otherwise falls back to RN-web's teal.
      activeThumbColor={Fixed.white}
    />
  );
}
