import { StyleSheet, View } from 'react-native';
import { Sheet } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import type { BibleTranslation } from '@/lib/bible-db';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';

export interface ComparedPassage {
  bookId: number;
  chapter: number;
  verses: number[];
  reference: string;
}

const TRANSLATIONS: { key: BibleTranslation; name: string }[] = [
  { key: 'BSB', name: 'Berean Standard Bible' },
  { key: 'KJV', name: 'King James Version' },
];

function Edition({ passage, translation, name }: { passage: ComparedPassage; translation: BibleTranslation; name: string }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { verses, isLoading } = useBibleChapter({ bookId: passage.bookId, chapter: passage.chapter, translation, prefetch: false });
  const chosen = verses.filter((verse) => passage.verses.includes(verse.verse));
  return (
    <View style={styles.edition}>
      <Text maxFontSizeMultiplier={0} style={[styles.name, { color: colors.textMuted }]}>{name}</Text>
      <Text maxFontSizeMultiplier={0} style={[styles.words, { color: colors.text, fontFamily: readingFont.body }]}>
        {chosen.length > 0 || isLoading
          ? chosen.map((verse) => verse.text).join(' ')
          : verses.length === 0 ? 'This chapter didn’t open.' : 'This translation leaves this verse out.'}
      </Text>
    </View>
  );
}

/** The chosen verses in both translations, one above the other. */
export function CompareSheet({ passage, visible, onClose }: {
  passage: ComparedPassage | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} bottomPadding={Spacing['8']}>
      {passage ? (
        <View style={styles.sheet}>
          <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{passage.reference}</Text>
          {TRANSLATIONS.map(({ key, name }) => <Edition key={key} passage={passage} translation={key} name={name} />)}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: Spacing['6'] },
  title: { ...Typography.sheetTitle },
  edition: { gap: Spacing['2'] },
  name: { ...Type.line.medium.xs },
  words: { ...Type.read.text.lg },
});
