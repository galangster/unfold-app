import { FlatList, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Radius } from '@/constants/radius';
import { Page, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useOriginalWord } from '@/hooks/useBibleStudy';
import { passageReference, type OriginalWord, type VerseId } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { StudyFailed } from './StudyFailed';
import { VerseRow } from './VerseRow';

const times = (count: number) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count.toLocaleString('en-US')} times`);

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
            <View key={said} accessible accessibilityLabel={`${said}, ${times(count)}`} style={styles.rendering}>
              <View style={styles.renderingLine}>
                <Text maxFontSizeMultiplier={0} style={[styles.said, { color: colors.text }]}>{said}</Text>
                <Text maxFontSizeMultiplier={0} style={[styles.said, { color: colors.textMuted }]}>{count.toLocaleString('en-US')}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.border }]}>
                <View style={[styles.share, { backgroundColor: colors.accent, width: `${(count / most) * 100}%` }]} />
              </View>
            </View>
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
        <VerseRow reference={passageReference({ start: item.id, end: item.id })} pieces={item.pieces} onPress={() => onOpen(item.id)} />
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
  rendering: { gap: Spacing['1.5'] },
  renderingLine: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing['4'] },
  said: { ...Type.block.text.sm },
  track: { height: Stroke.ring, borderRadius: Radius.full, overflow: 'hidden' },
  share: { height: '100%', borderRadius: Radius.full },
});
