/**
 * Unfold Design System — Button
 * Standardized button component with 5 variants and 4 sizes.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 */

import React, { useCallback } from 'react';
import {
  TouchableOpacity,
  TouchableOpacityProps,
  Text,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ReaderText } from '@/components/reading/ReaderText';
import { useTheme } from '@/lib/theme';
import { accentFillInk } from '@/lib/bible-hub-category-palette';
import { logger } from '@/lib/logger';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Typography } from '@/constants/typography';
import { renderIcon, DISABLED_OPACITY } from './utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'icon';
type ButtonSize = 'hero' | 'lg' | 'md' | 'sm';

interface ButtonProps extends Omit<TouchableOpacityProps, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  label?: string;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  fullWidth?: boolean;
  haptic?: boolean;
  destructiveStyle?: 'filled' | 'ghost';
}

// ---------------------------------------------------------------------------
// Size config
// ---------------------------------------------------------------------------

const SIZE_CONFIG = {
  hero: {
    height: Spacing[14],
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[4],
    iconSize: Spacing[6],
    radius: Radius.full,
    typography: Typography.uiHero,
  },
  lg: {
    height: 52,
    paddingHorizontal: Spacing[6], // 24
    paddingVertical: Spacing[3], // 12
    iconSize: 20,
    radius: Radius.lg, // 16
    typography: Typography.uiLg,
  },
  md: {
    height: 44,
    paddingHorizontal: Spacing[4], // 16
    paddingVertical: Spacing[2], // 8
    iconSize: 18,
    radius: Radius.md, // 12
    typography: Typography.uiMd,
  },
  sm: {
    height: 32,
    paddingHorizontal: Spacing[3], // 12
    paddingVertical: Spacing[1], // 4
    iconSize: 14,
    radius: Radius.sm, // 8
    typography: Typography.uiSm,
  },
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Button({
  variant = 'primary',
  size = 'md',
  label,
  icon,
  iconPosition = 'left',
  loading = false,
  fullWidth = false,
  haptic = true,
  destructiveStyle = 'filled',
  disabled = false,
  onPress,
  style,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const sizeConfig = SIZE_CONFIG[size];

  // Dev warning for icon variant without accessibility
  if (__DEV__ && variant === 'icon' && !label && !rest.accessibilityLabel) {
    logger.warn(
      '[Button] Icon variant without label or accessibilityLabel is inaccessible.'
    );
  }

  // --- Variant styles ---------------------------------------------------

  const getVariantStyles = () => {
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: colors.accent,
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'secondary':
        return {
          backgroundColor: colors.buttonBackground,
          borderWidth: 1,
          borderColor: colors.border,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'destructive':
        if (destructiveStyle === 'ghost') {
          return {
            backgroundColor: 'transparent',
            borderWidth: 0,
            borderColor: 'transparent',
          };
        }
        return {
          backgroundColor: colors.error,
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'icon':
        return {
          backgroundColor: colors.buttonBackground,
          borderWidth: 0,
          borderColor: 'transparent',
        };
      default:
        return {
          backgroundColor: colors.accent,
          borderWidth: 0,
          borderColor: 'transparent',
        };
    }
  };

  const getTextColor = () => {
    switch (variant) {
      case 'primary':
        return size === 'hero'
          ? accentFillInk(colors.accent, colors.contrastText ?? colors.background)
          : colors.contrastText ?? '#FFFFFF';
      case 'secondary':
        return colors.text;
      case 'ghost':
        return colors.accent;
      case 'destructive':
        if (destructiveStyle === 'ghost') return colors.error;
        return colors.contrastText ?? '#FFFFFF';
      case 'icon':
        return colors.text;
      default:
        return colors.contrastText ?? '#FFFFFF';
    }
  };

  const variantStyles = getVariantStyles();
  const textColor = getTextColor();

  // --- Haptic feedback ---------------------------------------------------

  const handlePress = useCallback(
    (e: any) => {
      if (haptic) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      onPress?.(e);
    },
    [haptic, onPress]
  );

  // --- Icon sizing -------------------------------------------------------

  const iconElement = renderIcon(icon, { size: sizeConfig.iconSize, color: textColor });

  // --- Render ------------------------------------------------------------

  const isIconOnly = variant === 'icon';
  // On live Dynamic Type changes only the text should remeasure, not the focused control.
  const LabelText = size === 'hero' ? ReaderText : Text;

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      disabled={disabled || loading}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      accessibilityLabel={label || rest.accessibilityLabel}
      style={[
        styles.base,
        {
          height: isIconOnly ? sizeConfig.height : undefined,
          minHeight: isIconOnly ? undefined : sizeConfig.height,
          borderRadius: isIconOnly ? sizeConfig.height / 2 : sizeConfig.radius,
          paddingHorizontal: isIconOnly ? 0 : sizeConfig.paddingHorizontal,
          paddingVertical: isIconOnly ? 0 : sizeConfig.paddingVertical,
          width: isIconOnly ? sizeConfig.height : undefined,
          ...variantStyles,
        },
        fullWidth && styles.fullWidth,
        disabled && styles.disabled,
        style,
      ]}
      {...rest}
    >
      <View style={styles.content}>
        {/* Left icon */}
        {iconElement && iconPosition === 'left' && !isIconOnly && (
          <View style={styles.iconLeft}>{iconElement}</View>
        )}

        {/* Icon-only center */}
        {isIconOnly && iconElement}

        {/* Loading indicator */}
        {loading && (
          <ActivityIndicator
            size="small"
            color={textColor}
          />
        )}

        {/* Label */}
        {label && !loading && !isIconOnly && (
          <LabelText
            style={[
              sizeConfig.typography,
              styles.label,
              { color: textColor },
            ]}
          >
            {label}
          </LabelText>
        )}

        {/* Right icon */}
        {iconElement && iconPosition === 'right' && !isIconOnly && (
          <View style={styles.iconRight}>{iconElement}</View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
  iconLeft: {
    marginRight: Spacing[2], // 8px
  },
  iconRight: {
    marginLeft: Spacing[2], // 8px
  },
});
