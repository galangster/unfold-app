/**
 * Unfold Design System — WritingField
 * A field with no box of its own, for writing that is the page: the journal, a
 * note, an answer under a question, a message. The screen draws what is around
 * it. `Input` is the boxed field, for a name, a search or a form.
 *
 * It owns what every field shares: ink, placeholder, caret, and a keyboard that
 * matches the theme.
 */

import React, { type Ref } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { TextCap } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

export function WritingField({ multiline, style, maxFontSizeMultiplier, ...rest }: TextInputProps & { ref?: Ref<TextInput> }) {
  const { colors, isDark } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.accent}
      cursorColor={colors.accent}
      keyboardAppearance={isDark ? 'dark' : 'light'}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? TextCap.app}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : undefined}
      {...rest}
      style={[{ color: colors.text }, style]}
    />
  );
}
