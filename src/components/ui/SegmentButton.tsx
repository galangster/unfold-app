import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Corner } from '@/constants/radius';
import { PressOpacity, Spacing, Size, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { PressScale } from './PressScale';
import { TextCap, Type } from '@/constants/typography';

interface SegmentButtonProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  /** How it shares the row, such as `{ flex: 1 }`. */
  style?: StyleProp<ViewStyle>;
}

/** One of a few settings side by side, such as line height. */
export function SegmentButton({ label, selected, onPress, accessibilityLabel, style }: SegmentButtonProps) {
  const { colors } = useTheme();
  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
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
      <Text maxFontSizeMultiplier={TextCap.control} style={[styles.label, { color: selected ? colors.text : colors.textMuted }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: Stroke.hair,
    borderRadius: Corner.card,
    paddingHorizontal: Spacing['3'],
  },
  label: { ...Type.line.medium.sm, textAlign: 'center' },
});
