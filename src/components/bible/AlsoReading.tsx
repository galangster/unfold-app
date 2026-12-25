import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { citationBookName } from '@/lib/bible-constants';
import { placesInOtherBooks } from '@/lib/bible-recent-places';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** The other books that are being read, each opening where it was left. */
export function AlsoReading({ openBookId, onOpen, row = false }: {
  /** The book that the page already leads to. */
  openBookId: number;
  onOpen: (bookId: number, chapter: number, verse?: number) => void;
  /** Only the places, on one row, where the page has no room to name them. */
  row?: boolean;
}) {
  const { colors } = useTheme();
  const history = useUnfoldStore((state) => state.bibleReadingHistory);
  const places = useMemo(() => placesInOtherBooks(history, openBookId), [history, openBookId]);
  if (places.length === 0) return null;
  return (
    <View style={row ? null : styles.box}>
      {row ? null : <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>Also reading</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
        {places.map(({ bookId, bookName, chapter, verse }) => {
          const label = `${citationBookName(bookName)} ${chapter}`;
          return (
            <Chip
              key={bookId}
              variant="suggestion"
              size="touch"
              label={label}
              accessibilityLabel={`Continue reading ${label}`}
              onPress={() => onOpen(bookId, chapter, verse)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // The row runs to the edges of the page it stands on.
  box: { gap: Spacing['2'], marginBottom: Spacing['7'], marginHorizontal: -Page.gutter },
  heading: { ...Type.line.text.sm, paddingHorizontal: Page.gutter },
  chips: { gap: Spacing['2'], paddingHorizontal: Page.gutter },
});
