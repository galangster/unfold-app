import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { SegmentButton } from '@/components/ui/SegmentButton';
import { Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { ReadingMargin } from '@/lib/reading-margins';
import { useTheme } from '@/lib/theme';

const OPTIONS: { label: string; value: ReadingMargin }[] = [
  { label: 'Narrow', value: 'narrow' },
  { label: 'Medium', value: 'medium' },
  { label: 'Wide', value: 'wide' },
];

/** How much space stands beside the words of a reading. */
export function MarginsControl({ value, onChange }: {
  value: ReadingMargin;
  onChange: (margin: ReadingMargin) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.text }]}>Margins</Text>
      <View style={styles.row}>
        {OPTIONS.map((option) => (
          <SegmentButton
            key={option.value}
            label={option.label}
            selected={option.value === value}
            onPress={() => onChange(option.value)}
            accessibilityLabel={`${option.label} margins`}
            style={styles.option}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing['2'] },
  label: { ...Type.line.medium.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] },
  option: { flexGrow: 1, flexBasis: '30%' },
});
