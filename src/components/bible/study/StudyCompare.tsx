import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { useVerseStudy } from '@/hooks/useBibleStudy';
import type { BibleTranslation } from '@/lib/bible-db';
import type { VerseId } from '@/lib/bible-study';
import { versePlace } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { StudyFailed } from './StudyFailed';
import type { StudiedPassage } from './StudySheet';

const TRANSLATIONS: { key: BibleTranslation; name: string }[] = [
  { key: 'BSB', name: 'Berean Standard Bible' },
  { key: 'KJV', name: 'King James Version' },
];

function Edition({ passage, translation, name }: { passage: StudiedPassage; translation: BibleTranslation; name: string }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { verses, isLoading, refetch } = useBibleChapter({ bookId: passage.bookId, chapter: passage.chapter, translation, prefetch: false });
  const chosen = verses.filter((verse) => passage.verses.includes(verse.verse));
  return (
    <View style={styles.edition}>
      <Text maxFontSizeMultiplier={0} style={[styles.name, { color: colors.textMuted }]}>{name}</Text>
      <Text maxFontSizeMultiplier={0} style={[styles.words, { color: colors.text, fontFamily: readingFont.body }]}>
        {chosen.length > 0 || isLoading
          ? chosen.map((verse) => verse.text).join(' ')
          : verses.length === 0 ? 'This chapter didn’t open.' : 'This translation leaves this verse out.'}
      </Text>
      {verses.length === 0 && !isLoading ? <Button variant="soft" size="md" label="Try again" onPress={() => { void refetch(); }} style={styles.again} /> : null}
    </View>
  );
}

/** The chosen verses in both translations, one above the other, and what the Berean's translators noted. */
export function StudyCompare({ passage, ids, bottom }: { passage: StudiedPassage; ids: VerseId[]; bottom: number }) {
  const { colors } = useTheme();
  const { data, isError, refetch } = useVerseStudy(ids);
  const noted = (data ?? []).filter((verse) => verse.notes.length > 0);
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom }]}>
      {TRANSLATIONS.map(({ key, name }) => <Edition key={key} passage={passage} translation={key} name={name} />)}
      {noted.length > 0 ? (
        <View style={styles.edition} testID="bible-study-notes">
          <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.name, { color: colors.textMuted }]}>Notes from the Berean translators</Text>
          {noted.flatMap(({ id, notes }) => notes.map((note) => (
            <Text key={`${id}${note}`} maxFontSizeMultiplier={0} selectable style={[styles.note, { color: colors.text }]}>
              {ids.length > 1 ? <Text style={{ color: colors.textMuted }}>{`${versePlace(id).verse}  `}</Text> : null}
              {note}
            </Text>
          )))}
        </View>
      ) : null}
      {isError ? <StudyFailed onRetry={() => { void refetch(); }} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing['6'], paddingHorizontal: Page.gutter, paddingTop: Spacing['5'] },
  edition: { gap: Spacing['2'] },
  name: { ...Type.line.medium.xs },
  words: { ...Type.read.text.lg },
  note: { ...Type.read.text.subhead },
  again: { alignSelf: 'flex-start' },
});
