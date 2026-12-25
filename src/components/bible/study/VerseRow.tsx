import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Page, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { VersePiece } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';

const MOST_LINES = 5;

/** A passage to open: its reference, and its words below. */
export const VerseRow = memo(function VerseRow({ reference, text, pieces, onPress }: {
  reference: string;
  text?: string;
  /** The words in pieces instead. Those that stand for the word in question are lit. */
  pieces?: readonly VersePiece[];
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const words = text ?? pieces?.map((piece) => piece.text).join(' ') ?? '';
  return (
    <PressFade
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.border }]}
      accessibilityRole="button"
      accessibilityLabel={`${reference}. ${words}`}
      accessibilityHint="Opens it in the Bible"
    >
      <Text maxFontSizeMultiplier={0} style={[styles.reference, { color: colors.accent }]}>{reference}</Text>
      <Text maxFontSizeMultiplier={0} numberOfLines={MOST_LINES} style={[styles.words, { color: colors.text, fontFamily: readingFont.body }]}>
        {pieces
          ? pieces.map((piece, index) => (
            <Text key={index} style={piece.span ? { color: colors.accent } : undefined}>{`${index > 0 ? ' ' : ''}${piece.text}`}</Text>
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
