/**
 * Unfold Design System — Button
 * Standardized button component with 6 variants and 4 sizes.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  TouchableOpacityProps,
  View,
  StyleSheet,
} from 'react-native';
import { ReaderText } from '@/components/reading/ReaderText';
import { useTheme } from '@/lib/theme';
import { accentFillInk } from '@/constants/contrast';
import { logger } from '@/lib/logger';
import { IconSize, PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { Corner, Radius } from '@/constants/radius';
import { PressScale } from './PressScale';
import { EmberDots } from '@/components/light/EmberDots';
import { FirstLight } from '@/components/light/FirstLight';
import { LightPass } from '@/components/light/LightPass';
import { Sheen } from '@/components/light/Sheen';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { Typography } from '@/constants/typography';
import { alpha, renderIcon } from './utils';
import { Touch } from '@/lib/haptics';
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
  /** With `ghost`: gray, for a way out or back such as Skip or Not now. Plain ghost is gold, for a way forward. */
  quiet?: boolean;
  /**
   * With `primary`: its light reaches further around it. For the one thing to
   * do now, at most once on a screen.
   */
  lit?: boolean;
}

// ---------------------------------------------------------------------------
// Size config
// ---------------------------------------------------------------------------

const SIZE_CONFIG = {
  hero: {
    height: Size.action,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[4],
    iconSize: Spacing[6],
    radius: Corner.buttonMain,
    typography: Typography.uiHero,
  },
  lg: {
    height: Size.field,
    paddingHorizontal: Spacing[6], // 24
    paddingVertical: Spacing[3], // 12
    iconSize: IconSize.xl,
    radius: Corner.button, // 16
    typography: Typography.uiLg,
  },
  md: {
    height: Size.touch,
    paddingHorizontal: Spacing[4], // 16
    paddingVertical: Spacing[2], // 8
    iconSize: IconSize.lg,
    radius: Corner.buttonCompact, // 12
    typography: Typography.uiMd,
  },
  sm: {
    height: Size.small,
    paddingHorizontal: Spacing[3], // 12
    paddingVertical: Spacing[1], // 4
    iconSize: IconSize.sm,
    radius: Corner.buttonSmall, // 8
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
  lit = false,
  disabled = false,
  onPress,
  onPressIn,
  onPressOut,
  style,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const { state: touchState, touch, answers } = useTouchLight();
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

  // --- Light ---------------------------------------------------------------

  const corner = variant === 'icon' || shape === 'pill' ? Radius.full : sizeConfig.radius;
  const glossy = filled && variant !== 'soft' && !unavailable;
  /** Gold, with the sunrise in it. A filled red button keeps a plain gloss. */
  const sunlit = glossy && variant !== 'destructive';
  const surfaced = variant !== 'ghost' && !(variant === 'destructive' && destructiveStyle === 'ghost') && !unavailable;

  // A band of light passes once over a main action that has just become usable.
  const [readied, setReadied] = useState<number | null>(null);
  const wasUnavailable = useRef(unavailable);
  // Once touched, the finger's own light is the only one on the label.
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (wasUnavailable.current && !unavailable && variant === 'primary') {
      setPressed(false);
      setReadied((times) => (times ?? 0) + 1);
    }
    wasUnavailable.current = unavailable;
  }, [unavailable, variant]);

  // --- Haptic feedback ---------------------------------------------------

  const handlePress = useCallback(
    (e: any) => {
      if (haptic) {
        if (haptic === 'medium') Touch.press();
        else Touch.tap();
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
      // The light under the finger answers instead of a fade.
      activeOpacity={surfaced && answers ? PressOpacity.none : PressOpacity.default}
      disabled={disabled || loading}
      onPress={handlePress}
      onPressIn={(event) => {
        setPressed(true);
        if (surfaced) touch.onPressIn(event);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        touch.onPressOut();
        onPressOut?.(event);
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      accessibilityLabel={label || rest.accessibilityLabel}
      style={[
        styles.base,
        {
          height: isIconOnly ? sizeConfig.height : undefined,
          minHeight: isIconOnly ? undefined : sizeConfig.height,
          borderRadius: corner,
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
      {sunlit ? <FirstLight fill={colors.accent} radius={corner} touch={touchState} lit={lit} /> : null}
      {glossy && !sunlit ? <Sheen radius={corner} /> : null}
      {readied === null || pressed || !glossy ? null : <LightPass playKey={readied} radius={corner} />}
      {surfaced && !sunlit ? <TouchLight state={touchState} on={glossy ? 'fill' : 'surface'} radius={corner} /> : null}
      {/* Touches belong to the button, so the light knows where they are in it. */}
      <View pointerEvents="none" style={styles.content}>
        {/* Left icon */}
        {iconElement && iconPosition === 'left' && !isIconOnly && !loading && (
          <View style={styles.iconLeft}>{iconElement}</View>
        )}

        {/* Icon-only center */}
        {isIconOnly && iconElement}

        {/* Loading indicator */}
        {loading && (
          <View style={visibleLabel ? styles.iconLeft : undefined}>
            <EmberDots color={textColor} />
          </View>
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
