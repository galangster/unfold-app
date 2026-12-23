/**
 * Unfold Design System — Card
 * Standardized card container with 4 variants.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 *
 * Variants:
 *   default  — Elevated surface with border and subtle shadow (notes, series)
 *   subtle   — Muted background with border, no shadow (streak, highlights)
 *   accent   — Accent-tinted background and border (premium nudges, prompts)
 *   elevated — Strong shadow, no border (floating overlays, toasts)
 */

import React from 'react';
import {
  View,
  ViewProps,
  TouchableOpacity,
  TouchableOpacityProps,
  StyleSheet,
} from 'react-native';
import { useTheme } from '@/lib/theme';
import { Spacing, PressOpacity, Stroke } from '@/constants/spacing';
import { elevated } from '@/constants/shadows';
import { Radius } from '@/constants/radius';
import { alpha } from './utils';
import { Tint } from '@/constants/tint';
import { Touch } from '@/lib/haptics';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CardVariant = 'default' | 'subtle' | 'accent' | 'elevated';

interface CardProps extends Omit<ViewProps, 'children'> {
  variant?: CardVariant;
  /** Inner padding — number or Spacing token value. Default: 16 */
  padding?: number;
  /** When set, card becomes pressable with haptic feedback */
  onPress?: () => void;
  onLongPress?: () => void;
  /** Disable haptic on press */
  haptic?: boolean;
  children: React.ReactNode;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Card({
  variant = 'default',
  padding = Spacing[4], // 16
  onPress,
  onLongPress,
  haptic = true,
  children,
  style,
  ...rest
}: CardProps) {
  const { colors, isDark } = useTheme();

  const getVariantStyles = () => {
    switch (variant) {
      case 'default':
        return {
          backgroundColor: colors.backgroundElevated,
          borderWidth: Stroke.line,
          borderColor: colors.border,
          ...elevated('sm', isDark),
        };
      case 'subtle':
        return {
          backgroundColor: colors.inputBackground,
          borderWidth: Stroke.line,
          borderColor: colors.border,
        };
      case 'accent':
        return {
          backgroundColor: alpha(colors.accent, Tint.soft),
          borderWidth: Stroke.line,
          borderColor: alpha(colors.accent, Tint.line),
        };
      case 'elevated':
        return {
          backgroundColor: colors.backgroundElevated,
          borderWidth: 0,
          borderColor: 'transparent',
          ...elevated('lg', isDark),
        };
      default:
        return {
          backgroundColor: colors.backgroundElevated,
          borderWidth: Stroke.line,
          borderColor: colors.border,
          ...elevated('sm', isDark),
        };
    }
  };

  const variantStyles = getVariantStyles();
  const cardStyle = [
    styles.base,
    { padding, ...variantStyles },
    style,
  ];

  if (onPress || onLongPress) {
    const handlePress = () => {
      if (haptic) {
        Touch.tap();
      }
      onPress?.();
    };

    return (
      <TouchableOpacity
        activeOpacity={PressOpacity.default}
        onPress={onPress ? handlePress : undefined}
        onLongPress={onLongPress}
        style={cardStyle}
        {...(rest as TouchableOpacityProps)}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={cardStyle} {...rest}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.card,
    overflow: 'hidden',
  },
});
