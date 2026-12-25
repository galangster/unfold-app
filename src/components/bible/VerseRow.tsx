import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Page, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { TextRun } from '@/lib/bible-search';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';

/** A long passage stops here. A verse with lit words is shown whole, or they could be past the cut. */
const MOST_LINES = 5;

/** A passage to open: its reference, and its words below. */
export const VerseRow = memo(function VerseRow({ reference, text, runs, onPress }: {
  reference: string;
  text?: string;
  /** The words in stretches instead. Those in question are lit. */
  runs?: readonly TextRun[];
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const words = text ?? runs?.map((run) => run.text).join('') ?? '';
  return (
    <PressFade
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.border }]}
      accessibilityRole="button"
      accessibilityLabel={`${reference}. ${words}`}
      accessibilityHint="Opens it in the Bible"
    >
      <Text maxFontSizeMultiplier={0} style={[styles.reference, { color: colors.accent }]}>{reference}</Text>
      <Text maxFontSizeMultiplier={0} numberOfLines={runs ? undefined : MOST_LINES} style={[styles.words, { color: colors.text, fontFamily: readingFont.body }]}>
        {runs
          ? runs.map((run, index) => (
            <Text key={index} style={run.isLit ? { color: colors.accent } : undefined}>{run.text}</Text>
          ))
          : words}
      </Text>
    </PressFade>
  );
});

const styles = StyleSheet.create({
  row: { marginHorizontal: Page.gutter, paddingVertical: Spacing['4'], gap: Spacing['1'], borderBottomWidth: Stroke.hair },
  reference: { ...Type.line.medium.footnote },
  words: { ...Type.read.text.base },
});
