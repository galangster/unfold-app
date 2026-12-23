import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { XIcon } from '@/components/icons';
import type { ColorTheme } from '@/constants/colors';
import { PressOpacity, IconSize } from '@/constants/spacing';

interface Props {
  colors: ColorTheme;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function DismissCircleButton({
  colors,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
}: Props) {
  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={[styles.button, style]}
    >
      <XIcon size={IconSize.xs} color={colors.textSubtle} weight="regular" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
