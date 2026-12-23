import React, { useCallback, useRef } from 'react';
import { View, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { CaretLeftIcon, MagnifyingGlassIcon, BookOpenTextIcon } from '@/components/icons';
import { EmptyState } from '@/components/ui/EmptyState';
import { Radius } from '@/constants/radius';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Duration, Ease, Delay } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { useBibleSearch, type BibleSearchResultWithMeta } from '@/hooks/useBibleSearch';
import type { BibleTranslation } from '@/lib/bible-db';
import { Input } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Chip';
import { PressScale } from '@/components/ui/PressScale';

/** Example searches offered as a next action in the Bible search empty state. */
const SUGGESTED_SEARCHES = ['love', 'peace', 'forgiveness', 'hope', 'strength'];

/** A search that failed is not a search that found nothing. */
function SearchFailedState({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.emptyContainer}>
      <Text accessibilityRole="alert" style={[styles.emptyHeadline, { color: colors.text }]}>
        Search didn’t work just now.
      </Text>
      <Button variant="soft" label="Try again" onPress={onRetry} />
    </View>
  );
}

interface SearchEmptyStateProps {
  mode: 'prompt' | 'noResults';
  query?: string;
  onSuggest: (term: string) => void;
}

/**
 * Designed empty / no-results state for Bible search.
 * Matches the Companion greeting + Notebook ghost-note quality bar:
 * a soft accent icon, a serif display headline, warm body copy, and a clear next action.
 */
function SearchEmptyState({ mode, query, onSuggest }: SearchEmptyStateProps) {
  const reducedMotion = useReducedMotion();

  const isNoResults = mode === 'noResults';
  const headline = isNoResults ? 'Nothing turned up' : 'Search the Scriptures';
  const description = isNoResults
    ? `We couldn’t find a verse matching “${query}”. Try a different word, or start with one of these.`
    : 'Look for a word, phrase, or theme and we’ll find every verse it appears in.';

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.xs).easing(Ease.out)}
      style={styles.emptyContainer}
    >
      <EmptyState icon={isNoResults ? MagnifyingGlassIcon : BookOpenTextIcon} title={headline} message={description}>
        <View style={styles.suggestionRow} accessibilityRole="menu">
          {SUGGESTED_SEARCHES.map((term) => (
            <Chip
              key={term}
              variant="suggestion"
              size="touch"
              label={term}
              onPress={() => onSuggest(term)}
              accessibilityLabel={`Search for ${term}`}
            />
          ))}
        </View>
      </EmptyState>
    </Animated.View>
  );
}

export default function BibleSearchScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const inputRef = useRef<TextInput>(null);
  const bibleReaderSettings = useUnfoldStore((s) => s.bibleReaderSettings);

  const { query, setQuery, results, isSearching, error, retry } = useBibleSearch({
    translation: bibleReaderSettings.translation as BibleTranslation,
  });

  const handleResultPress = useCallback((result: BibleSearchResultWithMeta) => {
    router.push(`/(tabs)/(bible)/reader?bookId=${result.bookId}&chapter=${result.chapter}&verse=${result.verse}`);
  }, [router]);

  const handleSuggest = useCallback((term: string) => {
    setQuery(term);
    inputRef.current?.focus();
  }, [setQuery]);

  const renderResult = useCallback(({ item }: { item: BibleSearchResultWithMeta }) => (
    <TouchableOpacity
      onPress={() => handleResultPress(item)}
      style={[styles.resultItem, { borderBottomColor: colors.border }]}
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel={`${item.reference}. ${item.text}`}
    >
      <Text style={[styles.resultRef, { color: colors.accent }]}>
        {item.reference}
      </Text>
      <Text style={[styles.resultText, { color: colors.text }]} numberOfLines={2}>
        {item.text}
      </Text>
    </TouchableOpacity>
  ), [handleResultPress, colors, isDark]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Search Header */}
      <View style={[PAGE_FRAME, styles.header]}>
        <PressScale
          onPress={guardedBack}
          style={styles.backButton}
          accessibilityLabel="Go back"
          accessibilityRole="button"
        >
          <CaretLeftIcon size={IconSize.xl} color={colors.text} weight="light" />
        </PressScale>

        <Input
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          placeholder="Search the Bible..."
          autoFocus
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search the Bible"
          accessibilityRole="search"
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
          wrapperStyle={styles.searchInput}
        />
      </View>

      {/* Results */}
      {isSearching && query.length > 0 ? (
        <View style={styles.centerContent}>
          <ActivityIndicator accessible accessibilityLabel="Searching" color={colors.accent} />
        </View>
      ) : query.length === 0 ? (
        <SearchEmptyState mode="prompt" onSuggest={handleSuggest} />
      ) : error ? (
        <SearchFailedState onRetry={retry} />
      ) : results.length === 0 ? (
        <SearchEmptyState mode="noResults" query={query} onSuggest={handleSuggest} />
      ) : (
        <View style={[PAGE_FRAME, styles.results]}>
        <FlashList
          data={results}
          renderItem={renderResult}
          keyExtractor={(item) => `${item.bookId}-${item.chapter}-${item.verse}`}
          contentContainerStyle={{ paddingBottom: Spacing[24] }}
        />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  results: { flex: 1 },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['2'],
    gap: Spacing['2'],
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: { flex: 1 },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing[24],
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['8'],
    paddingBottom: Spacing[24],
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radius['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['4'],
  },
  emptyHeadline: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    textAlign: 'center',
    marginBottom: Spacing['2'],
  },
  emptyDescription: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: Spacing['6'],
  },
  suggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing[2],
  },
  resultItem: {
    paddingHorizontal: Spacing['5'],
    paddingVertical: Spacing['3.5'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultRef: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    marginBottom: Spacing[1],
  },
  resultText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
  },
});
