import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { PressScale } from './PressScale';

interface SegmentButtonProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** A small mark after the label, such as a lock. */
  icon?: ReactNode;
  /** How it shares the row, such as `{ flex: 1 }`. */
  style?: StyleProp<ViewStyle>;
}

/** One of a few settings side by side, such as light, dark and system. */
export function SegmentButton({ label, selected, onPress, accessibilityLabel, accessibilityHint, icon, style }: SegmentButtonProps) {
  const { colors } = useTheme();
  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={[
        styles.button,
        {
          backgroundColor: selected ? colors.fillSelected : 'transparent',
          borderColor: selected ? colors.borderStrong : colors.border,
        },
        style,
      ]}
    >
      {/* Choices share one row, so they stop growing before they touch. */}
      <Text maxFontSizeMultiplier={1.4} style={[styles.label, { color: selected ? colors.text : colors.textMuted }]}>{label}</Text>
      {icon}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: Size.touch,
    flexDirection: 'row',
    gap: Spacing['1'],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: Stroke.hair,
    borderRadius: Corner.card,
    paddingHorizontal: Spacing['3'],
  },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, textAlign: 'center' },
});
