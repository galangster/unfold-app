/**
 * Unfold Design System — Chip
 * Standardized chip/pill component with 3 variants and 2 sizes.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 *
 * Variants:
 *   filter     — Toggle-able filter pills (folders, theme selection)
 *   answer     — An answer to a question, picked or not (onboarding)
 *   suggestion — Tappable action chips (companion prompts)
 *   reference  — Compact inline refs (scripture pills)
 */

import React, { useCallback } from 'react';
import {
  TouchableOpacityProps,
  View,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { IconSize, PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { PressScale } from './PressScale';
import { Flood } from '@/components/light/Flood';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { accentFillInk, selectedAccentSurface } from '@/constants/contrast';
import { alpha, renderIcon } from './utils';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ChipVariant = 'filter' | 'answer' | 'suggestion' | 'reference';
type ChipSize = 'sm' | 'md' | 'touch' | 'lg';

interface ChipProps extends Omit<TouchableOpacityProps, 'children'> {
  variant?: ChipVariant;
  size?: ChipSize;
  label: string;
  icon?: React.ReactNode;
  /** Whether the chip is in its active/selected state (filter and answer) */
  selected?: boolean;
  /** Color dot indicator (e.g. folder color) */
  colorDot?: string;
  /** Numbered badge for selection order (e.g. onboarding themes) */
  badge?: number;
  /** Trailing item count (e.g. saved filters) */
  count?: number;
  onPress: () => void;
  onLongPress?: () => void;
  haptic?: boolean;
}

// ---------------------------------------------------------------------------
// Size config
// ---------------------------------------------------------------------------

const SIZE_CONFIG = {
  lg: {
    height: Size.medium,
    paddingHorizontal: Spacing[5],
    paddingVertical: Spacing['2.5'],
    fontSize: FontSize.sm,
    iconSize: IconSize.md,
    badgeSize: 20,
    badgeFontSize: FontSize.xs,
    colorDotSize: 8,
  },
  /** Meets the 44 point touch area on its own. */
  touch: {
    height: Size.touch,
    paddingHorizontal: Spacing['3.5'],
    paddingVertical: Spacing['3'],
    fontSize: FontSize.sm,
    iconSize: IconSize.sm,
    badgeSize: 18,
    badgeFontSize: FontSize.micro,
    colorDotSize: 8,
  },
  md: {
    height: Size.small,
    paddingHorizontal: Spacing['3.5'], // 14
    paddingVertical: Spacing['1.5'],   // 6
    fontSize: FontSize.footnote,
    iconSize: IconSize.sm,
    badgeSize: 18,
    badgeFontSize: FontSize.micro,
    colorDotSize: 8,
  },
  sm: {
    height: undefined, // intrinsic
    paddingHorizontal: Spacing['2'],   // 8
    paddingVertical: Spacing[1],
    fontSize: FontSize.xs,
    iconSize: IconSize.xs,
    badgeSize: 16,
    badgeFontSize: FontSize.micro,
    colorDotSize: 6,
  },
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Chip({
  variant = 'filter',
  size = 'md',
  label,
  icon,
  selected = false,
  colorDot,
  badge,
  count,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  haptic = true,
  disabled = false,
  style,
  ...rest
}: ChipProps) {
  const { colors } = useTheme();
  const { state: touchState, touch } = useTouchLight();
  const config = SIZE_CONFIG[size];

  // --- Haptic feedback -----------------------------------------------------

  const handlePress = useCallback(() => {
    if (haptic) {
      Touch.tap();
    }
    onPress?.();
  }, [haptic, onPress]);

  // --- Variant styles ------------------------------------------------------

  const getVariantStyles = () => {
    switch (variant) {
      case 'filter':
        return {
          backgroundColor: 'transparent',
          borderWidth: Stroke.line,
          borderColor: selected ? colors.accent : colors.border,
          borderRadius: Corner.chip, // 20 — pill shape
        };
      case 'answer':
        return {
          // The fill replaces the ground, so the gold label stays readable on it.
          backgroundColor: selected ? 'transparent' : colors.inputBackground,
          borderWidth: Stroke.line,
          borderColor: selected ? colors.accent : colors.border,
          borderRadius: Corner.chip,
        };
      case 'suggestion':
        return {
          backgroundColor: colors.inputBackground,
          borderWidth: Stroke.line,
          borderColor: alpha(colors.accent, Tint.line),
          borderRadius: Corner.chip, // 20 — rounder pill
        };
      case 'reference':
        return {
          backgroundColor: alpha(colors.accent, Tint.whisper),
          borderWidth: 0,
          borderColor: 'transparent',
          borderRadius: Corner.chipSmall, // 6 — compact tag
        };
      default:
        return {
          backgroundColor: colors.buttonBackground,
          borderWidth: Stroke.line,
          borderColor: colors.border,
          borderRadius: Corner.chipPanel,
        };
    }
  };

  const getTextColor = () => {
    // Gray, not faded: the words stay readable.
    if (disabled) return colors.textMuted;
    switch (variant) {
      case 'filter':
        return selected
          ? accentFillInk(colors.accent, colors.contrastText ?? colors.background)
          : colors.textMuted;
      case 'answer':
        return selected ? colors.accent : colors.text;
      case 'suggestion':
        return colors.text;
      case 'reference':
        return colors.accent;
      default:
        return colors.text;
    }
  };

  const getFontFamily = () => {
    switch (variant) {
      case 'filter':
        return selected ? FontFamily.uiSemiBold : FontFamily.ui;
      case 'answer':
        return selected ? FontFamily.uiMedium : FontFamily.ui;
      case 'suggestion':
        return FontFamily.body;
      case 'reference':
        return FontFamily.uiMedium;
      default:
        return FontFamily.ui;
    }
  };

  const variantStyles = getVariantStyles();
  const chooses = variant === 'filter' || variant === 'answer';
  const textColor = getTextColor();
  const fontFamily = getFontFamily();

  // --- Icon sizing ---------------------------------------------------------

  const iconElement = renderIcon(icon, { size: config.iconSize, color: textColor });

  // --- Render --------------------------------------------------------------

  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      disabled={disabled}
      onPress={handlePress}
      onLongPress={onLongPress}
      onPressIn={(event) => {
        touch.onPressIn(event);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        touch.onPressOut();
        onPressOut?.(event);
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: variant === 'filter' || variant === 'answer' ? selected : undefined }}
      accessibilityLabel={label}
      style={[
        styles.base,
        {
          minHeight: config.height,
          paddingHorizontal: config.paddingHorizontal,
          paddingVertical: config.paddingVertical,
          ...variantStyles,
        },
        style,
      ]}
      {...rest}
    >
      {chooses ? (
        <Flood
          on={selected}
          color={variant === 'filter' ? colors.accent : selectedAccentSurface(colors.accent)}
          from={touchState}
          radius={variantStyles.borderRadius}
          atOnce={variant === 'filter'}
        />
      ) : null}
      {/* On a chosen answer the fill is the light: more behind a gold label would dull it. */}
      {variant === 'answer' && selected ? null : (
        <TouchLight state={touchState} on={variant === 'filter' && selected ? 'fill' : 'surface'} radius={variantStyles.borderRadius} />
      )}
      <View pointerEvents="none" style={styles.content}>
      {/* Color dot (folders) */}
      {colorDot && (
        <View
          style={[
            styles.colorDot,
            {
              width: config.colorDotSize,
              height: config.colorDotSize,
              borderRadius: config.colorDotSize / 2,
              backgroundColor: colorDot,
            },
          ]}
        />
      )}

      {/* Leading icon */}
      {iconElement && <View style={styles.iconLeft}>{iconElement}</View>}

      {/* Label */}
      <Text
        style={[
          styles.label,
          {
            fontFamily,
            fontSize: config.fontSize,
            color: textColor,
            letterSpacing: variant === 'reference' ? Tracking.wide : 0,
          },
        ]}
      >
        {label}
      </Text>

      {count !== undefined && (
        <Text style={[styles.count, { color: textColor }]}>{count}</Text>
      )}

      {/* Selection order badge */}
      {badge !== undefined && badge > 0 && (
        <View
          style={[
            styles.badge,
            {
              minWidth: config.badgeSize,
              minHeight: config.badgeSize,
              borderRadius: config.badgeSize / 2,
              backgroundColor: colors.accent,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              {
                fontSize: config.badgeFontSize,
                color: colors.background,
              },
            ]}
          >
            {badge}
          </Text>
        </View>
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
    alignSelf: 'flex-start',
  },
  content: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  label: {
    flexShrink: 1,
  },
  colorDot: {
    marginRight: Spacing['1.5'], // 6
  },
  iconLeft: {
    marginRight: Spacing['1'], // 4
  },
  badge: {
    marginLeft: Spacing['1'], // 4
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    marginLeft: Spacing['1.5'],
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
  },
  badgeText: {
    fontFamily: FontFamily.uiMedium,
  },
});
