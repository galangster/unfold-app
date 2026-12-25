import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { LitWords } from '@/components/ui/LitWords';
import { PressFade } from '@/components/ui/PressFade';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** A page in a list: the reader's words, then the quiet line that places them. */
export function WrittenRow({ day, words, meta, label, query = '', onPress }: {
  /** The day of the month, in a list that has no day above it. */
  day?: string;
  words: string;
  meta: string;
  /** What VoiceOver reads. */
  label: string;
  /** What was searched for, lit where it stands. */
  query?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressFade
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.border }]}
    >
      {day ? (
        <View style={styles.dayColumn}>
          <Text style={[styles.day, { color: colors.textMuted }]}>{day}</Text>
        </View>
      ) : null}
      <View style={styles.content}>
        <Text numberOfLines={3} style={[styles.words, { color: colors.text }]}><LitWords text={words} query={query} /></Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.textMuted }]}><LitWords text={meta} query={query} /></Text>
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'], paddingVertical: Spacing['4'], borderBottomWidth: Stroke.hair },
  dayColumn: { width: Spacing['9'], alignItems: 'center' },
  day: { ...Type.block.title['2xl'] },
  content: { flex: 1, minWidth: 0, gap: Spacing['1.5'] },
  words: { ...Type.block.title.lg },
  meta: { ...Type.read.text.xs },
});
