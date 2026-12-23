/**
 * Unfold Design System — OptionCard
 * One choice in a single-select list: a title, a description, an optional
 * example, and a radio mark. Announced as a radio button.
 */

import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/ui/AppText';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { PressScale } from './PressScale';
import { PressOpacity, Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { alpha } from './utils';

interface OptionCardProps {
  label: string;
  description?: string;
  /** A sample of what this choice produces, shown in italics. */
  example?: string;
  selected: boolean;
  disabled?: boolean;
  /** `false` when `onPress` plays its own. */
  haptic?: boolean;
  onPress: () => void;
}

const MARK_SIZE = 20;
const DOT_SIZE = 7;

export function OptionCard({ label, description, example, selected, disabled = false, haptic = true, onPress }: OptionCardProps) {
  const { colors } = useTheme();

  const handlePress = useCallback(() => {
    if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }, [haptic, onPress]);

  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={description ? `${label}, ${description}` : label}
      accessibilityHint={example}
      style={[
        styles.card,
        {
          backgroundColor: selected ? alpha(colors.accent, 0.1) : colors.inputBackground,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      <View style={styles.copy}>
        <Text style={[styles.label, { color: selected ? colors.accent : colors.text }]}>{label}</Text>
        {description ? (
          <Text style={[styles.description, { color: colors.textMuted }]}>{description}</Text>
        ) : null}
        {example ? <Text style={[styles.example, { color: colors.textMuted }]}>{example}</Text> : null}
      </View>
      <View
        style={[
          styles.mark,
          {
            borderColor: selected ? colors.accent : colors.border,
            backgroundColor: selected ? colors.accent : 'transparent',
          },
        ]}
      >
        {selected && <View style={[styles.dot, { backgroundColor: colors.background }]} />}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing[4],
    paddingHorizontal: Spacing[5],
    borderRadius: Radius.card,
    borderWidth: 1.5,
  },
  copy: { flex: 1, marginRight: Spacing[3] },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, lineHeight: Leading[22] },
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18], marginTop: Spacing['0.5'] },
  example: { fontFamily: FontFamily.bodyItalic, fontSize: FontSize.xs, lineHeight: Leading[18], marginTop: Spacing['1.5'] },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: Radius.full,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
});
