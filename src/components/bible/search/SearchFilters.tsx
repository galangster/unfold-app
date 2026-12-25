import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CountLine } from '@/components/bible/CountLine';
import { AppText as Text } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { PressFade } from '@/components/ui/PressFade';
import { Sheet } from '@/components/ui';
import { Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { BibleSearch } from '@/hooks/useBibleSearch';
import { BOOK_BY_ID } from '@/lib/bible-constants';
import { countIn, type SearchPlace } from '@/lib/bible-search';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

const TESTAMENTS = [['old', 'Old Testament'], ['new', 'New Testament']] as const;
const verses = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'verse' : 'verses'}`;

/** How many verses have the words, and which of them to see. */
export function SearchFilters({ search }: { search: BibleSearch }) {
  const { colors } = useTheme();
  const { counts, total, place, setPlace, order, setOrder } = search;
  const [isChoosing, setIsChoosing] = useState(false);
  const book = typeof place === 'number' ? BOOK_BY_ID[place] : null;
  const most = Math.max(...counts.map(({ count }) => count));

  const chip = (value: SearchPlace, label: string) => {
    const count = countIn(counts, value);
    if (count === 0) return null;
    return (
      <Chip
        key={value}
        size="touch"
        label={label}
        count={count}
        selected={place === value}
        accessibilityLabel={`${label}, ${verses(count)}`}
        onPress={() => setPlace(value)}
      />
    );
  };

  return (
    <View style={styles.box}>
      <View style={styles.line}>
        <Text maxFontSizeMultiplier={0} accessibilityLiveRegion="polite" style={[styles.total, { color: colors.textMuted }]}>{verses(total)}</Text>
        <Chip
          size="touch"
          label="In Bible order"
          selected={order === 'bible'}
          onPress={() => setOrder(order === 'bible' ? 'best' : 'bible')}
        />
      </View>
      {counts.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          {chip('all', 'All')}
          {TESTAMENTS.map(([value, label]) => chip(value, label))}
          <Chip
            size="touch"
            label={book?.name ?? 'Books'}
            count={book ? total : counts.length}
            selected={book !== null}
            accessibilityLabel={book ? `${book.name}, ${verses(total)}` : 'Choose a book'}
            onPress={() => setIsChoosing(true)}
          />
        </ScrollView>
      ) : null}

      <Sheet visible={isChoosing} onClose={() => setIsChoosing(false)} bottomPadding={Spacing['6']}>
        {(dismiss) => (
          <>
            <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{`“${search.searched}” by book`}</Text>
            {counts.map(({ bookId, count }) => (
              <PressFade
                key={bookId}
                accessibilityRole="button"
                accessibilityState={{ selected: place === bookId }}
                accessibilityLabel={`${BOOK_BY_ID[bookId].name}, ${verses(count)}`}
                style={styles.book}
                onPress={() => {
                  Touch.select();
                  setPlace(bookId);
                  dismiss();
                }}
              >
                <CountLine label={BOOK_BY_ID[bookId].name} count={count} most={most} isOn={place === bookId} />
              </PressFade>
            ))}
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing['2'], paddingBottom: Spacing['2'] },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['2'], paddingHorizontal: Page.gutter },
  total: { ...Type.line.text.sm },
  chips: { gap: Spacing['2'], paddingHorizontal: Page.gutter },
  title: { ...Type.block.title['2xl'], marginBottom: Spacing['3'] },
  book: { minHeight: Size.touch, justifyContent: 'center', paddingVertical: Spacing['2'] },
});
