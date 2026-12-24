import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { formatJournalDay } from '@/lib/journal-month-groups';
import { entryWords } from '@/lib/journal-words';
import type { JournalEntry } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** One written page in the list: its date, the reader's own words, and the day they answer. */
export function EntryRow({ entry, dayTitle, seriesTitle, when, onPress }: {
  entry: JournalEntry;
  dayTitle?: string;
  seriesTitle?: string;
  /** Said after the day, such as "2 weeks ago". */
  when?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const day = `Day ${entry.dayNumber}`;
  const title = dayTitle ?? seriesTitle;
  const words = entryWords(entry);
  const written = new Date(entry.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return (
    <PressFade
      accessibilityRole="button"
      accessibilityLabel={[`Reflection, day ${entry.dayNumber}${seriesTitle ? `, ${seriesTitle}` : ''}`, written, words].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.border }]}
    >
      <View style={styles.dateColumn}>
        <Text style={[styles.date, { color: colors.textMuted }]}>{formatJournalDay(entry.createdAt)}</Text>
      </View>
      <View style={styles.content}>
        <Text numberOfLines={3} style={[styles.words, { color: colors.text }]}>{words || title || day}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.textMuted }]}>
          {[title && title !== day ? title : null, day, when].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'], paddingVertical: Spacing['4'], borderBottomWidth: Stroke.hair },
  dateColumn: { width: Spacing['9'], alignItems: 'center' },
  date: { ...Type.block.title['2xl'] },
  content: { flex: 1, minWidth: 0, gap: Spacing['1.5'] },
  words: { ...Type.block.title.lg },
  meta: { ...Type.read.text.xs },
});
