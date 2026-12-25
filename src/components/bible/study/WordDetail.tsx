import { FlatList, StyleSheet, View } from 'react-native';
import { CountLine } from '@/components/bible/CountLine';
import { VerseRow } from '@/components/bible/VerseRow';
import { AppText as Text } from '@/components/ui/AppText';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useOriginalWord } from '@/hooks/useBibleStudy';
import type { TextRun } from '@/lib/bible-search';
import { passageReference, type OriginalWord, type VerseId, type VersePiece } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { StudyFailed } from './StudyFailed';

const times = (count: number) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count.toLocaleString('en-US')} times`);

/** The pieces of a verse as one text, with those that stand for the word lit. */
const litPieces = (pieces: readonly VersePiece[]): TextRun[] =>
  pieces.map((piece, index) => ({ text: `${index > 0 ? ' ' : ''}${piece.text}`, isLit: piece.span !== null }));

function About({ word }: { word: OriginalWord }) {
  const { colors } = useTheme();
  const isGreek = word.strong.startsWith('G');
  const most = word.renderings[0]?.times ?? 1;
  return (
    <View style={styles.about}>
      <View style={styles.name}>
        <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.word, { color: colors.accent }]}>{word.word}</Text>
        <Text maxFontSizeMultiplier={0} selectable style={[styles.sound, { color: colors.textMuted }]}>{word.sound}</Text>
      </View>
      <Text maxFontSizeMultiplier={0} selectable style={[styles.meaning, { color: colors.text }]}>{word.meaning}</Text>
      {word.renderings.length > 0 ? (
        <View style={styles.group}>
          <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>In English</Text>
          {word.renderings.map(({ said, times: count }) => (
            <CountLine key={said} label={said} count={count} most={most} accessible accessibilityLabel={`${said}, ${times(count)}`} />
          ))}
        </View>
      ) : null}
      <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
        {`${times(word.count).replace(/^./, (first) => first.toUpperCase())} in the Berean ${isGreek ? 'New' : 'Old'} Testament`}
      </Text>
    </View>
  );
}

/** One Hebrew or Greek word: what it means, how it is put into English, and every verse that has it. */
export function WordDetail({ strong, bottom, onOpen }: { strong: string; bottom: number; onOpen: (id: VerseId) => void }) {
  const { word, isError, verses, readMore, isCut, retry } = useOriginalWord(strong);
  if (isError) return <StudyFailed onRetry={retry} />;
  if (!word) return null;
  return (
    <FlatList
      data={verses}
      keyExtractor={(verse) => String(verse.id)}
      ListHeaderComponent={<About word={word} />}
      ListFooterComponent={isCut ? <StudyFailed onRetry={readMore} /> : null}
      contentContainerStyle={{ paddingBottom: bottom }}
      onEndReached={readMore}
      onEndReachedThreshold={1.5}
      testID="bible-study-word"
      renderItem={({ item }) => (
        <VerseRow reference={passageReference({ start: item.id, end: item.id })} runs={litPieces(item.pieces)} onPress={() => onOpen(item.id)} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  about: { paddingHorizontal: Page.gutter, paddingTop: Spacing['4'], gap: Spacing['5'] },
  name: { gap: Spacing['1'] },
  // Hebrew starts on the left too, over its sound and meaning.
  word: { ...Type.block.text.hero, textAlign: 'left' },
  sound: { ...Type.line.text.base },
  meaning: { ...Type.read.text.body },
  group: { gap: Spacing['3'] },
  heading: { ...Type.line.strong.base, marginTop: Spacing['2'] },
});
