import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { pageWords, type WrittenPage } from '@/lib/journal-days';
import { useTheme } from '@/lib/theme';

/** An entry or a note under a day's heading: the reader's words, then what they belong to. */
export function PageRow({ page, title, when, onPress }: {
  page: WrittenPage;
  /** The reading an entry answers, or the note's name. */
  title?: string;
  /** Said last, such as "2025". */
  when?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const words = pageWords(page);
  const kind = page.kind === 'entry' ? `Day ${page.entry.dayNumber}` : 'Note';
  const meta = [title !== kind ? title : null, kind, when].filter(Boolean);
  return (
    <PressFade
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[...meta, words].join('. ')}
      style={[styles.row, { borderBottomColor: colors.border }]}
    >
      <View style={styles.text}>
        <Text numberOfLines={3} style={[styles.words, { color: colors.text }]}>{words}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.textMuted }]}>{meta.join(' · ')}</Text>
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing['4'], borderBottomWidth: Stroke.hair },
  text: { gap: Spacing['1.5'] },
  words: { ...Type.block.title.lg },
  meta: { ...Type.read.text.xs },
});
