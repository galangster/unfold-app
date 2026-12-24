/**
 * Unfold Design System — Input
 * Standardized text input with consistent styling across the app.
 * Uses design tokens internally. Theme-aware (dark/light/accent).
 *
 * Features:
 *   - Optional label above input
 *   - Leading/trailing icon slots
 *   - Focus state border highlight
 *   - Error state with message
 *   - Multiline support with auto-grow
 *   - Character counter
 */

import React, { useState, useRef, useCallback, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  TextInput,
  TextInputProps,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { XCircleIcon } from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { alpha, renderIcon } from './utils';
import { PressScale } from './PressScale';
import { FocusLight } from '@/components/light/FocusLight';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, IconSize, IconWeight, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { TextCap, Typography } from '@/constants/typography';
import { Tint } from '@/constants/tint';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface InputProps extends Omit<TextInputProps, 'style'> {
  /** Label displayed above the input */
  label?: string;
  /** Leading icon (rendered inside the input, left side) */
  icon?: React.ReactNode;
  /** Show a clear button when input has text */
  clearable?: boolean;
  /** Spoken label for the clear button */
  clearLabel?: string;
  /** Runs instead of emptying the value when the clear button is pressed */
  onClear?: () => void;
  /** Error message displayed below the input */
  error?: string;
  /** Draw the error border when the message is shown elsewhere */
  invalid?: boolean;
  /** Show character count when maxLength is set */
  showCount?: boolean;
  /** Override input container style */
  style?: TextInputProps['style'];
  /** Override the bordered field, e.g. a taller multiline box */
  containerStyle?: View['props']['style'];
  /** Override outer wrapper style */
  wrapperStyle?: View['props']['style'];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const Input = forwardRef<TextInput, InputProps>(function Input(
  {
    label,
    icon,
    clearable = false,
    clearLabel = 'Clear text',
    onClear,
    error,
    invalid = false,
    showCount = false,
    value,
    onChangeText,
    placeholder,
    multiline = false,
    maxLength,
    style,
    containerStyle,
    wrapperStyle,
    onFocus,
    onBlur,
    maxFontSizeMultiplier,
    ...rest
  },
  ref,
) {
  const { colors, isDark } = useTheme();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);

  useImperativeHandle(ref, () => inputRef.current as TextInput);

  const handleFocus = useCallback(
    (e: any) => {
      setFocused(true);
      onFocus?.(e);
    },
    [onFocus],
  );

  const handleBlur = useCallback(
    (e: any) => {
      setFocused(false);
      onBlur?.(e);
    },
    [onBlur],
  );

  const handleClear = useCallback(() => {
    if (onClear) onClear();
    else onChangeText?.('');
    inputRef.current?.focus();
  }, [onChangeText, onClear]);

  // --- Border color logic --------------------------------------------------

  const getBorderColor = () => {
    if (error || invalid) return colors.error;
    if (focused) return alpha(colors.accent, Tint.edge);
    return colors.border;
  };

  // --- Icon sizing ---------------------------------------------------------

  const iconElement = renderIcon(icon, {
    size: IconSize.lg,
    color: focused ? colors.accent : colors.textMuted,
    weight: IconWeight.base,
  });

  const showClear = clearable && value && value.length > 0;
  const charCount = value?.length ?? 0;

  const given = StyleSheet.flatten(containerStyle)?.borderRadius;
  const corner = typeof given === 'number' ? given : Corner.field;

  return (
    <View style={wrapperStyle}>
      {/* Label */}
      {label && (
        <Text
          style={[
            Typography.cardMeta,
            { color: error ? colors.error : colors.textMuted, marginBottom: Spacing[2] },
          ]}
        >
          {label}
        </Text>
      )}

      {/* Input container */}
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.inputBackground,
            borderColor: getBorderColor(),
            minHeight: multiline ? 80 : 48,
          },
          multiline && styles.multilineContainer,
          containerStyle,
        ]}
      >
        <FocusLight focused={focused && !error && !invalid} radius={corner} />

        {/* Leading icon */}
        {iconElement && <View style={styles.iconLeft}>{iconElement}</View>}

        {/* TextInput */}
        <TextInput
          ref={inputRef}
          maxFontSizeMultiplier={maxFontSizeMultiplier ?? TextCap.app}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: multiline ? FontFamily.body : FontFamily.ui,
            },
            multiline && styles.multilineInput,
            style,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          multiline={multiline}
          maxLength={maxLength}
          onFocus={handleFocus}
          onBlur={handleBlur}
          textAlignVertical={multiline ? 'top' : 'center'}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          {...rest}
        />

        {/* Clear button */}
        {showClear && (
          <PressScale
            onPress={handleClear}
            style={styles.clearButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
          >
            <XCircleIcon size={IconSize.lg} weight={IconWeight.on} color={colors.textMuted} />
          </PressScale>
        )}
      </View>

      {/* Footer row: error message + character count */}
      {(error || (showCount && maxLength)) && (
        <View style={styles.footer}>
          {error ? (
            <Text style={[Typography.caption, styles.footerText, { color: colors.error }]}>{error}</Text>
          ) : (
            <View />
          )}
          {showCount && maxLength && (
            <Text
              style={[
                Typography.caption,
                { color: charCount >= maxLength ? colors.error : colors.textMuted },
              ]}
            >
              {charCount}/{maxLength}
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: Stroke.line,
    borderRadius: Corner.field, // 12
    paddingHorizontal: Spacing[4], // 16
    paddingVertical: Spacing['3.5'], // 14
  },
  multilineContainer: {
    alignItems: 'flex-start',
  },
  input: {
    flex: 1,
    fontSize: FontSize.base,
    padding: 0,
  },
  multilineInput: {
    lineHeight: Leading[24],
  },
  iconLeft: {
    marginRight: Spacing[2], // 8
  },
  clearButton: {
    marginLeft: Spacing[2], // 8
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: Spacing['1'], // 4
    paddingHorizontal: Spacing['0.5'], // 2
    gap: Spacing['2'],
  },
  footerText: {
    flex: 1,
    flexShrink: 1,
  },
});
