/**
 * Unfold Design System — OptionCard
 * One choice in a single-select list: a title, a description, an optional
 * example, icon and detail, and a radio mark. Announced as a radio button.
 */

import React, { useCallback } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { PressScale } from './PressScale';
import { Flood } from '@/components/light/Flood';
import { RadioMark } from '@/components/light/RadioMark';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { IconSize, PressOpacity, Spacing, IconWeight, Stroke, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { alpha } from './utils';
import { LockIcon } from '@/components/icons';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

interface OptionCardProps {
  label: string;
  description?: string;
  /** A sample of what this choice produces, shown in italics. */
  example?: string;
  selected: boolean;
  /** Before the title, such as a study type's icon. */
  icon?: React.ReactNode;
  /** After the title, such as a time or a chapter count. */
  detail?: string;
  /** Half-width, in a grid: no radio mark. */
  compact?: boolean;
  /** Premium only. A tap still answers, so the reader learns why. */
  locked?: boolean;
  accessibilityLabel?: string;
  disabled?: boolean;
  /** `false` when `onPress` plays its own. */
  haptic?: boolean;
  onPress: () => void;
}

export function OptionCard({ label, description, example, selected, icon, detail, compact = false, locked = false, accessibilityLabel, disabled = false, haptic = true, onPress }: OptionCardProps) {
  const { colors } = useTheme();
  const { state: touchState, touch } = useTouchLight();
  // A live text-size change has to measure the words again, not the card.
  const { fontScale } = useWindowDimensions();

  const handlePress = useCallback(() => {
    if (haptic) Touch.tap();
    onPress();
  }, [haptic, onPress]);

  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handlePress}
      {...touch}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? [label, detail, description].filter(Boolean).join(', ')}
      accessibilityHint={example}
      style={[
        styles.card,
        compact && styles.compact,
        {
          // The fill replaces the ground, so the gold label stays readable on it.
          backgroundColor: selected ? 'transparent' : colors.inputBackground,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      <Flood on={selected} color={alpha(colors.accent, Tint.fill)} from={touchState} radius={INNER_CORNER} />
      {/* Once chosen, the fill is the light: more behind a gold label would dull it. */}
      {selected ? null : <TouchLight state={touchState} radius={INNER_CORNER} />}
      {icon ? <View pointerEvents="none" style={[styles.icon, { backgroundColor: alpha(colors.accent, Tint.fill) }]}>{icon}</View> : null}
      <View pointerEvents="none" style={[styles.copy, compact && styles.compactCopy]}>
        <View style={styles.titleRow}>
          <Text key={`label-${fontScale}`} style={[styles.label, { color: selected ? colors.accent : locked ? colors.textMuted : colors.text }]}>{label}</Text>
          {detail ? <Text key={`detail-${fontScale}`} style={[styles.detail, { color: selected ? colors.accent : colors.textMuted }]}>{detail}</Text> : null}
        </View>
        {description ? (
          <Text key={`description-${fontScale}`} style={[styles.description, { color: colors.textMuted }]}>{description}</Text>
        ) : null}
        {example ? <Text key={`example-${fontScale}`} style={[styles.example, { color: colors.textMuted }]}>{example}</Text> : null}
      </View>
      {locked ? <View pointerEvents="none"><LockIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.base} /></View> : compact ? null : <RadioMark selected={selected} />}
    </PressScale>
  );
}

/** Inside the border, so the fill meets it. */
const INNER_CORNER = Corner.card - Stroke.strong;

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing[4],
    paddingHorizontal: Spacing[5],
    borderRadius: Corner.card,
    borderWidth: Stroke.strong,
  },
  compact: { width: '48%', minHeight: 72, alignItems: 'flex-start', paddingVertical: Spacing[3], paddingHorizontal: Spacing['3.5'] },
  icon: { width: Size.medium, height: Size.medium, borderRadius: Corner.wellSmall, alignItems: 'center', justifyContent: 'center', marginRight: Spacing[3] },
  copy: { flex: 1, marginRight: Spacing[3] },
  compactCopy: { marginRight: 0 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: Spacing[3] },
  detail: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[16] },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, lineHeight: Leading[22] },
  description: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18], marginTop: Spacing['0.5'] },
  example: { fontFamily: FontFamily.body, fontSize: FontSize.xs, lineHeight: Leading[18], marginTop: Spacing['1.5'] },
});
