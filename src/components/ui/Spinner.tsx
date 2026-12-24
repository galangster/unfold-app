/**
 * Unfold Design System — Spinner
 * The one way the app says that something short is on its way: three embers
 * passing a light along, small and in the accent unless a screen says
 * otherwise. A wait long enough to read uses words.
 */

import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { EmberDots } from '@/components/light/EmberDots';
import { useTheme } from '@/lib/theme';

/** The room it keeps, so nothing moves when it comes and goes. */
const ROOM = { small: 20, large: 36 };
/** One dot's share of that room. */
const DOT = 0.24;

interface SpinnerProps extends ViewProps {
  size?: keyof typeof ROOM | number;
  color?: string;
}

export function Spinner({ size = 'small', color, style, ...rest }: SpinnerProps) {
  const { colors } = useTheme();
  const room = typeof size === 'number' ? size : ROOM[size];
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" {...rest} style={[styles.room, { minWidth: room, height: room }, style]}>
      <EmberDots size={room * DOT} color={color ?? colors.accent} waiting />
    </View>
  );
}

const styles = StyleSheet.create({ room: { alignItems: 'center', justifyContent: 'center' } });
