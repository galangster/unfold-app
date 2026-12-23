import { StyleSheet, View } from 'react-native';
import { MinusIcon, PlusIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { FontFamily, FontSize as TypeSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { IconSize, PressOpacity, Spacing, IconWeight, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

interface TextSizeStepperProps {
  /** The sizes in points, smallest first. */
  sizes: readonly number[];
  value: number;
  onChange: (value: number) => void;
  /** Named in both labels, such as "Bible text size". */
  name?: string;
}

/** Smaller and larger buttons around the size in points. The devotional reader, the Bible and Settings share it. */
export function TextSizeStepper({ sizes, value, onChange, name = 'text size' }: TextSizeStepperProps) {
  const { colors } = useTheme();
  const smaller = [...sizes].reverse().find((size) => size < value);
  const larger = sizes.find((size) => size > value);

  const renderButton = (label: string, next: number | undefined, Icon: typeof MinusIcon) => (
    <PressScale
      style={[styles.button, { backgroundColor: next === undefined ? colors.fillSubtle : colors.fillSelected }]}
      onPress={() => next !== undefined && onChange(next)}
      disabled={next === undefined}
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name}`}
      accessibilityValue={{ text: `${value} points` }}
      accessibilityState={{ disabled: next === undefined }}
    >
      <Icon size={IconSize.md} color={next === undefined ? colors.textHint : colors.text} weight={IconWeight.small} />
    </PressScale>
  );

  return (
    <View style={styles.row}>
      {renderButton('Decrease', smaller, MinusIcon)}
      <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      {renderButton('Increase', larger, PlusIcon)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  button: {
    width: Size.touch,
    height: Size.touch,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: FontFamily.uiMedium,
    fontSize: TypeSize.base,
    fontVariant: ['tabular-nums'],
  },
});
