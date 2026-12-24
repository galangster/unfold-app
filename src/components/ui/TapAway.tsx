/**
 * Unfold Design System — TapAway
 * The space around a sheet or menu, which closes it when touched.
 * With a label it is a button for VoiceOver; without one VoiceOver skips it,
 * because the surface has a Close button of its own.
 */

import React from 'react';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

type TapAwayProps = Pick<PressableProps, 'style' | 'testID' | 'disabled'> & {
  onPress: () => void;
  label?: string;
};

export function TapAway({ onPress, label, style = StyleSheet.absoluteFill, ...rest }: TapAwayProps) {
  return (
    <Pressable
      {...rest}
      onPress={onPress}
      accessible={label ? undefined : false}
      accessibilityRole={label ? 'button' : undefined}
      accessibilityLabel={label}
      style={style}
    />
  );
}
