import { FlatList, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useStudyWords, type VerseWithWords } from '@/hooks/useBibleStudy';
import { bareWords, versePlace, type VerseId } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { StudyFailed } from './StudyFailed';

/** The chosen verses with the Hebrew or Greek word behind each word. A tap on a word, or on its row, opens it. */
export function StudyWords({ ids, bottom, onOpenWord }: {
  ids: VerseId[];
  bottom: number;
  onOpenWord: (strong: string) => void;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { data, isError, refetch } = useStudyWords(ids);
  if (isError) return <StudyFailed onRetry={() => { void refetch(); }} />;

  const verse = ({ id, pieces }: VerseWithWords) => (
    <View style={styles.verse}>
      <Text maxFontSizeMultiplier={0} style={[styles.words, { color: colors.textMuted, fontFamily: readingFont.body }]}>
        {ids.length > 1 ? <Text style={styles.number}>{`${versePlace(id).verse}  `}</Text> : null}
        {pieces.map(({ text, span }, index) => (
          <Text key={index}>
            {index > 0 ? ' ' : ''}
            {span ? <Text suppressHighlighting onPress={() => onOpenWord(span.strong)} style={{ color: colors.text }}>{text}</Text> : text}
          </Text>
        ))}
      </Text>
      <View>
        {pieces.map(({ text, span }) => {
          const entry = span ? data?.meanings.get(span.strong) : undefined;
          if (!span || !entry) return null;
          const said = bareWords(text.split(' '));
          return (
            <PressFade
              key={span.from}
              onPress={() => onOpenWord(span.strong)}
              style={[styles.row, { borderBottomColor: colors.border }]}
              testID={`bible-study-word-${span.strong}`}
              accessibilityRole="button"
              accessibilityLabel={`${said}. ${entry.sound}. ${entry.meaning}`}
            >
              <View style={styles.side}>
                <Text maxFontSizeMultiplier={0} style={[styles.said, { color: colors.text }]}>{said}</Text>
                <Text maxFontSizeMultiplier={0} numberOfLines={2} style={[styles.small, { color: colors.textMuted }]}>{entry.meaning}</Text>
              </View>
              <View style={styles.original}>
                <Text maxFontSizeMultiplier={0} style={[styles.said, { color: colors.accent }]}>{entry.word}</Text>
                <Text maxFontSizeMultiplier={0} style={[styles.small, { color: colors.textMuted }]}>{entry.sound}</Text>
              </View>
            </PressFade>
          );
        })}
      </View>
    </View>
  );

  return (
    <FlatList
      data={data?.verses}
      keyExtractor={({ id }) => String(id)}
      renderItem={({ item }) => verse(item)}
      // A whole chapter can be chosen, and each verse brings a row for every word.
      initialNumToRender={2}
      windowSize={5}
      contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
      testID="bible-study-words"
      ListEmptyComponent={data ? (
        <Text maxFontSizeMultiplier={0} style={[styles.none, { color: colors.textMuted }]}>The Berean Standard Bible leaves this verse out, and the words come from there.</Text>
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Page.gutter, paddingTop: Spacing['5'], gap: Spacing['8'] },
  verse: { gap: Spacing['4'] },
  words: { ...Type.read.text.lg },
  number: { ...Type.line.medium.footnote },
  row: { minHeight: Size.rowLarge, flexDirection: 'row', gap: Spacing['4'], paddingVertical: Spacing['3'], borderBottomWidth: Stroke.hair },
  side: { flex: 1, gap: Spacing['1'] },
  original: { maxWidth: '45%', alignItems: 'flex-end', gap: Spacing['1'] },
  said: { ...Type.block.text.body },
  small: { ...Type.block.text.footnote },
  none: { ...Type.read.text.base },
});
