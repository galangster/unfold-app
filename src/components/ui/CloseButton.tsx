/**
 * Unfold Design System — CloseButton
 * The X that closes a page, a sheet or a card. Always the same gray, the same
 * thin line and at least 44 points to hit. `style` places it.
 */

import React, { type Ref } from 'react';
import { StyleSheet, type TouchableOpacityProps, type View } from 'react-native';
import { XIcon } from '@/components/icons';
import { IconSize, IconWeight, Reach, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { PressScale } from './PressScale';

const MARK = {
  /** A whole page. */
  page: { size: IconSize['2xl'], weight: IconWeight.base, box: Size.touch, reach: undefined },
  /** A sheet, a bar or a pop-up. */
  sheet: { size: IconSize.lg, weight: IconWeight.base, box: Size.touch, reach: undefined },
  /** A card or a hint inside a page. It takes less room and still answers on 44 points. */
  card: { size: IconSize.sm, weight: IconWeight.firm, box: Size.small, reach: Reach.tight },
} as const;

interface CloseButtonProps extends Omit<TouchableOpacityProps, 'children' | 'accessibilityLabel'> {
  on?: keyof typeof MARK;
  /** What it closes, such as "Close study method". */
  accessibilityLabel?: string;
  ref?: Ref<View>;
}

export function CloseButton({ on = 'sheet', accessibilityLabel = 'Close', disabled, style, ...rest }: CloseButtonProps) {
  const { colors } = useTheme();
  const { size, weight, box, reach } = MARK[on];
  return (
    <PressScale
      hitSlop={reach}
      {...rest}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={disabled === undefined || disabled === null ? undefined : { disabled }}
      style={[styles.button, { width: box, height: box }, style]}
    >
      <XIcon size={size} color={disabled ? colors.textHint : colors.textMuted} weight={weight} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
});
