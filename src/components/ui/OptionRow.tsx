/**
 * Unfold Design System — OptionRow
 * One choice in a single-select list inside a card or sheet, where a full
 * OptionCard would be too heavy. The chosen row has accent words and a check.
 */

import React from 'react';
import { StyleSheet, TouchableOpacity, View, type StyleProp, type TextStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { CheckIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { IconSize, PressOpacity, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

interface OptionRowProps {
  label: string;
  /** Under the label, such as a line set in the font. */
  description?: string;
  /** At the end of the row, such as a time. */
  detail?: string;
  selected: boolean;
  /** No line under the last row. */
  last?: boolean;
  /** `false` where the container already sets the side margins. */
  inset?: boolean;
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  onPress: () => void;
}

export function OptionRow({ label, description, detail, selected, last = false, inset = true, labelStyle, accessibilityLabel, onPress }: OptionRowProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel ?? [label, detail, description].filter(Boolean).join(', ')}
      style={[styles.row, inset && styles.inset, !last && { borderBottomWidth: Stroke.hair, borderBottomColor: colors.border }]}
    >
      <View style={styles.copy}>
        <Text style={[styles.label, { color: selected ? colors.accent : colors.text }, labelStyle]}>{label}</Text>
        {description ? <Text style={[styles.description, { color: colors.textMuted }]}>{description}</Text> : null}
      </View>
      {detail ? <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text> : null}
      {/* Always takes its room, so nothing moves when the choice does. */}
      <View style={styles.mark}>{selected ? <CheckIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.small} /> : null}</View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing[3], minHeight: Size.field, paddingVertical: Spacing[3] },
  inset: { paddingHorizontal: Spacing[4] },
  copy: { flex: 1 },
  label: { fontFamily: FontFamily.ui, fontSize: FontSize.base, lineHeight: Leading[22] },
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[16], marginTop: Spacing['0.5'] },
  detail: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18] },
  mark: { width: IconSize.lg, alignItems: 'center' },
});
