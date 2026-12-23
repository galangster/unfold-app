/**
 * Unfold Design System — Button
 * Standardized button component with 6 variants and 4 sizes.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 */

import React, { useCallback } from 'react';
import {
  TouchableOpacityProps,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ReaderText } from '@/components/reading/ReaderText';
import { useTheme } from '@/lib/theme';
import { accentFillInk } from '@/constants/contrast';
import { logger } from '@/lib/logger';
import { IconSize, PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { PressScale } from './PressScale';
import { Typography } from '@/constants/typography';
import { alpha, renderIcon } from './utils';
import { Tint } from '@/constants/tint';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'soft' | 'secondary' | 'ghost' | 'destructive' | 'icon';
type ButtonSize = 'hero' | 'lg' | 'md' | 'sm';

interface ButtonProps extends Omit<TouchableOpacityProps, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  label?: string;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  fullWidth?: boolean;
  /** Press feedback. `true` is light; pass `false` when `onPress` plays its own. */
  haptic?: boolean | 'light' | 'medium';
  /** `pill` for bars and voice controls; `rounded` follows the size. */
  shape?: 'rounded' | 'pill';
  /** Text shown beside the spinner while `loading`. */
  loadingLabel?: string;
  destructiveStyle?: 'filled' | 'outline' | 'ghost';
  /** With `ghost`: gray, for a way out such as Skip or Not now. Plain ghost is gold, for a way forward. */
  quiet?: boolean;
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
    iconSize: IconSize.xl,
    radius: Radius.lg, // 16
    typography: Typography.uiLg,
  },
  md: {
    height: Size.touch,
    paddingHorizontal: Spacing[4], // 16
    paddingVertical: Spacing[2], // 8
    iconSize: IconSize.lg,
    radius: Radius.md, // 12
    typography: Typography.uiMd,
  },
  sm: {
    height: 32,
    paddingHorizontal: Spacing[3], // 12
    paddingVertical: Spacing[1], // 4
    iconSize: IconSize.sm,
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
  shape = variant === 'soft' ? 'pill' : 'rounded',
  loadingLabel,
  destructiveStyle = 'filled',
  quiet = false,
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
      case 'soft':
        // The quiet main action on a page that is mostly words, such as Today.
        return {
          backgroundColor: alpha(colors.accent, Tint.fill),
          borderWidth: Stroke.line,
          borderColor: alpha(colors.accent, Tint.ring),
        };
      case 'secondary':
        return {
          backgroundColor: colors.buttonBackground,
          borderWidth: Stroke.line,
          borderColor: colors.border,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'destructive':
        if (destructiveStyle !== 'filled') {
          return {
            backgroundColor: 'transparent',
            borderWidth: destructiveStyle === 'outline' ? Stroke.line : 0,
            borderColor: destructiveStyle === 'outline' ? colors.border : 'transparent',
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
        return accentFillInk(colors.accent, colors.contrastText ?? colors.background);
      case 'soft':
      case 'secondary':
        return colors.text;
      case 'ghost':
        return quiet ? colors.textMuted : colors.accent;
      case 'destructive':
        if (destructiveStyle !== 'filled') return colors.error;
        return colors.contrastText ?? colors.background;
      case 'icon':
        return colors.text;
      default:
        return colors.contrastText ?? colors.background;
    }
  };

  // A button that cannot be used yet loses its color, not its words: fading the
  // label would leave it too faint to read.
  const unavailable = disabled && !loading;
  const filled = variant === 'primary' || variant === 'soft' || (variant === 'destructive' && destructiveStyle === 'filled');
  const variantStyles = unavailable && filled
    ? { backgroundColor: colors.buttonBackground, borderWidth: Stroke.line, borderColor: colors.border }
    : getVariantStyles();
  const textColor = unavailable ? colors.textMuted : getTextColor();

  // --- Haptic feedback ---------------------------------------------------

  const handlePress = useCallback(
    (e: any) => {
      if (haptic) {
        Haptics.impactAsync(
          haptic === 'medium'
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Light,
        );
      }
      onPress?.(e);
    },
    [haptic, onPress]
  );

  // --- Icon sizing -------------------------------------------------------

  const iconElement = renderIcon(icon, {
    size: variant === 'soft' ? IconSize.sm : sizeConfig.iconSize,
    color: variant === 'soft' && !unavailable ? colors.accent : textColor,
  });

  // --- Render ------------------------------------------------------------

  const isIconOnly = variant === 'icon';
  const visibleLabel = loading ? loadingLabel : label;

  return (
    <PressScale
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
          borderRadius: isIconOnly ? Radius.full : shape === 'pill' ? Radius.full : sizeConfig.radius,
          paddingHorizontal: isIconOnly ? 0 : sizeConfig.paddingHorizontal,
          paddingVertical: isIconOnly ? 0 : sizeConfig.paddingVertical,
          width: isIconOnly ? sizeConfig.height : undefined,
          ...variantStyles,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
      {...rest}
    >
      <View style={styles.content}>
        {/* Left icon */}
        {iconElement && iconPosition === 'left' && !isIconOnly && !loading && (
          <View style={styles.iconLeft}>{iconElement}</View>
        )}

        {/* Icon-only center */}
        {isIconOnly && iconElement}

        {/* Loading indicator */}
        {loading && (
          <ActivityIndicator
            size="small"
            color={textColor}
            style={visibleLabel ? styles.iconLeft : undefined}
          />
        )}

        {/* Label */}
        {visibleLabel && !isIconOnly && (
          // ReaderText remeasures on live Dynamic Type changes, so the label
          // grows without remounting the focused control.
          <ReaderText
            style={[
              sizeConfig.typography,
              styles.label,
              { color: textColor },
            ]}
          >
            {visibleLabel}
          </ReaderText>
        )}

        {/* Right icon */}
        {iconElement && iconPosition === 'right' && !isIconOnly && !loading && (
          <View style={styles.iconRight}>{iconElement}</View>
        )}
      </View>
    </PressScale>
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
  iconLeft: {
    marginRight: Spacing[2], // 8px
  },
  iconRight: {
    marginLeft: Spacing[2], // 8px
  },
});
