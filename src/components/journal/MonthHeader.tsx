import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import type { JournalMonthMarker } from '@/lib/journal-month-groups';
import { useTheme } from '@/lib/theme';

/** The month over the pages written in it, and how many there are. */
export function MonthHeader({ marker }: { marker: JournalMonthMarker }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="header">
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{marker.label}</Text>
      <Text style={[styles.count, { color: colors.textMuted }]}>
        {marker.countLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Size.large,
    paddingTop: Spacing['5'],
    paddingBottom: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
    ...Type.block.title.xl,
  },
  count: {
    ...Typography.cardMeta,
  },
});
