import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { VerseRow } from '@/components/bible/VerseRow';
import { ArrowBendUpRightIcon, BookBookmarkIcon, MagnifyingGlassIcon, WarningCircleIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { BibleSearch, FoundVerse } from '@/hooks/useBibleSearch';
import { BOOK_BY_ID, citationBookName, type BibleBookInfo } from '@/lib/bible-constants';
import { keepSearch } from '@/lib/bible-recent-searches';
import { labelReference } from '@/lib/bible-translations';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { SearchFilters } from './SearchFilters';
import { SuggestedSearches } from './SearchPrompt';

interface SearchResultsProps {
  search: BibleSearch;
  onOpen: (bookId: number, chapter: number, verse?: number) => void;
  onOpenBook: (book: BibleBookInfo) => void;
  /** Room under the last verse. */
  bottom: number;
}

const HOLDS_NOTHING = { disabled: true };

function WayIn({ label, icon: Icon, onPress }: { label: string; icon: typeof BookBookmarkIcon; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressFade testID="bible-search-goto" accessibilityRole="button" accessibilityLabel={`Go to ${label}`} onPress={onPress} style={[styles.way, { backgroundColor: colors.fillSubtle }]}>
      <Icon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
      <Text maxFontSizeMultiplier={0} style={[styles.wayLabel, { color: colors.text }]}>{label}</Text>
    </PressFade>
  );
}

/** The keyboard's search key: keeps the words, and opens the place that they name. */
export function submitSearch({ query, reference }: BibleSearch, onOpen: SearchResultsProps['onOpen']) {
  if (query.trim().length < 2) return;
  keepSearch(query.trim());
  if (!reference) return;
  Touch.tap();
  onOpen(reference.bookId, reference.chapter, reference.verse);
}

/** What a search found: the place or book it names, then every verse with its words. */
export function SearchResults({ search, onOpen, onOpenBook, bottom }: SearchResultsProps) {
  const { query, reference, books, results, counts, isSearching, isError, isIncomplete } = search;
  const { colors } = useTheme();
  const words = query.trim();
  const list = useRef<FlashListRef<FoundVerse>>(null);
  // Other words have other verses, and the place they name stands over the first one.
  useEffect(() => list.current?.scrollToOffset({ offset: 0, animated: false }), [words]);

  const openVerse = useCallback((verse: FoundVerse) => {
    Touch.tap();
    keepSearch(words);
    onOpen(verse.bookId, verse.chapter, verse.verse);
  }, [onOpen, words]);

  const ways = reference || books.length > 0 ? (
    <View style={styles.ways}>
      {reference ? (
        <WayIn
          icon={ArrowBendUpRightIcon}
          label={`${citationBookName(BOOK_BY_ID[reference.bookId].name)} ${reference.chapter}${reference.verse === undefined ? '' : `:${reference.verse}`}`}
          onPress={() => submitSearch(search, onOpen)}
        />
      ) : books.map((book) => (
        <WayIn key={book.id} icon={BookBookmarkIcon} label={book.name} onPress={() => onOpenBook(book)} />
      ))}
    </View>
  ) : null;

  const nothing = () => {
    if (isSearching) return <Spinner accessible accessibilityLabel="Searching" style={styles.status} />;
    if (isError) return <EmptyState icon={WarningCircleIcon} title="Search didn’t work" actionLabel="Try again" onAction={search.retry} style={styles.status} />;
    // One letter is not looked for yet, and a book by itself is an answer.
    if (!search.isReady || words.length < 2 || ways) return null;
    return (
      <EmptyState icon={MagnifyingGlassIcon} title="No verses found" message={`Nothing for “${words}”. Try another word, or one of these.`} style={styles.status}>
        <SuggestedSearches onPick={search.setQuery} />
      </EmptyState>
    );
  };

  return (
    <View style={styles.page} accessibilityLabel="Bible search results">
      {counts.length > 0 ? <SearchFilters search={search} /> : null}
      {isIncomplete ? (
        <View style={styles.incomplete}>
          <Text maxFontSizeMultiplier={0} accessibilityLiveRegion="polite" style={[styles.incompleteLabel, { color: colors.textMuted }]}>Part of this search didn’t load</Text>
          <Button variant="ghost" quiet size="sm" label="Try again" onPress={search.retry} />
        </View>
      ) : null}
      <FlashList
        // Another place or order starts at its first verse.
        key={`${search.place}-${search.order}`}
        ref={list}
        testID="bible-search-results"
        // It would hold on to a verse that two searches share, wherever that one now stands.
        maintainVisibleContentPosition={HOLDS_NOTHING}
        data={results}
        keyExtractor={(verse) => String(verse.id)}
        renderItem={({ item }) => (
          <VerseRow reference={labelReference(item.reference, item.translation)} runs={item.runs} onPress={() => openVerse(item)} />
        )}
        ListHeaderComponent={ways}
        ListEmptyComponent={nothing()}
        onEndReached={search.readMore}
        onEndReachedThreshold={1.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: bottom }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  incomplete: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Page.gutter, paddingBottom: Spacing['2'] },
  incompleteLabel: { ...Type.line.text.sm },
  ways: { gap: Spacing['1.5'], paddingHorizontal: Page.gutter, paddingBottom: Spacing['2'] },
  way: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2.5'], minHeight: Size.touch, paddingHorizontal: Spacing['3'], borderRadius: Corner.row },
  wayLabel: { ...Type.block.text.subhead, flex: 1 },
  status: { marginTop: Spacing['8'] },
});
