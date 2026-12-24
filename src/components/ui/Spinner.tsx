/**
 * Unfold Design System — Spinner
 * The one way the app says that something short is on its way. Small and in the
 * accent unless a screen says otherwise. A wait long enough to read uses words.
 */

import React from 'react';
import { ActivityIndicator, type ActivityIndicatorProps } from 'react-native';
import { useTheme } from '@/lib/theme';

export function Spinner({ size = 'small', color, ...rest }: ActivityIndicatorProps) {
  const { colors } = useTheme();
  return <ActivityIndicator size={size} color={color ?? colors.accent} {...rest} />;
}
