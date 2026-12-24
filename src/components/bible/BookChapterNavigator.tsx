import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Keyboard,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import {
  MagnifyingGlassIcon,
  BookBookmarkIcon,
  ArrowBendUpRightIcon,
  XIcon,
} from '@/components/icons';
import { FontFamily } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { Type, Typography } from '@/constants/typography';
import {
  BIBLE_BOOKS,
  BOOK_BY_ID,
  citationBookName,
  OT_BOOKS,
  NT_BOOKS,
  referenceToRoute,
  type BibleBookInfo,
} from '@/lib/bible-constants';
import { alpha } from '@/components/ui';
import { Corner } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Size, Stroke, Layer } from '@/constants/spacing';
import { labelReference } from '@/lib/bible-translations';
import { useBibleSearch } from '@/hooks/useBibleSearch';
import { getChapterVerseCount } from '@/lib/bible-db';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { chaptersReadByBook } from '@/lib/bible-progress';
import { useUnfoldStore } from '@/lib/store';
import { NumberGrid } from '@/components/bible/NumberGrid';
import type { BibleTranslation } from '@/lib/bible-db';
import {
  BOOK_PICKER_GRID_GAP,
  bookPickerChipWidth,
  bookPickerColumnCount,
} from './book-picker-layout';
import { Input } from '@/components/ui/Input';
import { selectedAccentSurface } from '@/constants/contrast';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Touch } from '@/lib/haptics';
import { Tint, Veil } from '@/constants/tint';

// ─── Types ──────────────────────────────────────────────────────────────────

type NavigatorMode = 'books' | 'chapters' | 'verses';

interface BookChapterNavigatorProps {
  visible: boolean;
  currentBookId: number;
  currentChapter: number;
  translation: string;
  onSelect: (bookId: number, chapter: number, verse?: number) => void;
  onClose: () => void;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const STEP_TABS = [
  { id: 'book', label: 'Book' },
  { id: 'chapter', label: 'Chapter' },
  { id: 'verse', label: 'Verse' },
] as const;

// ─── Main Component ─────────────────────────────────────────────────────────

export function BookChapterNavigator({
  visible,
  currentBookId,
  currentChapter,
  translation,
  onSelect,
  onClose,
}: BookChapterNavigatorProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  // The tab bar lies over this layer, so the last row has to scroll clear of it.
  const scrollContentStyle = { paddingBottom: useTabBarContentHeight() + Spacing['4'] };

  const { entering, exiting } = useAccessibleAnimation();
  const chaptersRead = useUnfoldStore((state) => state.bibleChaptersRead);
  const read = useMemo(() => chaptersReadByBook(chaptersRead), [chaptersRead]);

  const [mode, setMode] = useState<NavigatorMode>('books');

  const [selectedBook, setSelectedBook] = useState<BibleBookInfo | null>(null);
  /** How many verses the open chapter has, once it is known. */
  const [verseCount, setVerseCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bookGridWidth, setBookGridWidth] = useState(0);
  const prevVisibleRef = useRef(false);

  // ── Reset to books mode when navigator closes, so next open is clean ────
  // Using a ref to detect close → avoids stale state on the first frame of next open
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      // Just opened — set selected book/chapter context (mode is already 'books' from close reset)
      const currentBook = BIBLE_BOOKS.find((b) => b.id === currentBookId) ?? null;
      setSelectedBook(currentBook);
    } else if (!visible && prevVisibleRef.current) {
      // Just closed — reset everything so next open starts clean (no stale frame)
      setMode('books');
      setSelectedBook(null);
      setSearchQuery('');
    }
    prevVisibleRef.current = visible;
  }, [visible, currentBookId]);

  // ── The verses of the open chapter ────────────────────────────────────
  useEffect(() => {
    if (!visible) return;
    let current = true;
    setVerseCount(0);
    getChapterVerseCount(currentBookId, currentChapter, translation as BibleTranslation)
      .then((count) => { if (current) setVerseCount(count); })
      .catch(() => {});
    return () => { current = false; };
  }, [visible, currentBookId, currentChapter, translation]);

  // ── Search: reference parsing ─────────────────────────────────────────
  const parsedRef = useMemo(() => {
    if (!searchQuery.trim()) return null;
    return referenceToRoute(searchQuery.trim());
  }, [searchQuery]);

  // ── Search: book name autocomplete ────────────────────────────────────
  const bookMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return BIBLE_BOOKS.filter(
      (b) =>
        b.name.toLowerCase().startsWith(q) ||
        b.abbreviation.toLowerCase().startsWith(q),
    ).slice(0, 5);
  }, [searchQuery]);

  // ── Search: FTS5 full-text search ─────────────────────────────────────
  const shouldSearch =
    searchQuery.trim().length >= 2 && !parsedRef && bookMatches.length === 0;
  const { results: searchResults, isSearching } = useBibleSearch(
    shouldSearch ? searchQuery : '',
    translation as BibleTranslation,
    20,
  );

  // ── Tab index ─────────────────────────────────────────────────────────
  const tabIndex = mode === 'books' ? 0 : mode === 'chapters' ? 1 : 2;

  // ── Book grid ─────────────────────────────────────────────────────────
  const estimatedBookGridWidth = Math.max(0, windowWidth - Spacing['4'] * 2);
  const resolvedBookGridWidth = bookGridWidth || estimatedBookGridWidth;
  const bookColumnCount = bookPickerColumnCount(resolvedBookGridWidth, fontScale);
  const bookChipWidth = bookPickerChipWidth(resolvedBookGridWidth, bookColumnCount);


  // ── Handlers ──────────────────────────────────────────────────────────

  const handleBookSelect = useCallback((book: BibleBookInfo) => {
    Touch.tap();
    Keyboard.dismiss();
    if (book.chapterCount === 1) {
      onSelect(book.id, 1);
      return;
    }
    setSelectedBook(book);
    setMode('chapters');
  }, [onSelect]);

  const handleChapterSelect = useCallback((chapter: number) => {
    if (!selectedBook) return;
    Touch.tap();
    Keyboard.dismiss();
    onSelect(selectedBook.id, chapter);
  }, [selectedBook, onSelect]);

  const handleVerseSelect = useCallback((verse: number) => {
    Touch.tap();
    Keyboard.dismiss();
    onSelect(currentBookId, currentChapter, verse);
  }, [currentBookId, currentChapter, onSelect]);

  const handleGoToRef = useCallback(() => {
    if (!parsedRef) return;
    Touch.tap();
    Keyboard.dismiss();
    onSelect(parsedRef.bookId, parsedRef.chapter, parsedRef.verse);
  }, [parsedRef, onSelect]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleBookGridLayout = useCallback((event: LayoutChangeEvent) => {
    const measuredWidth = event.nativeEvent.layout.width;
    setBookGridWidth((currentWidth) =>
      Math.abs(currentWidth - measuredWidth) < 0.5 ? currentWidth : measuredWidth,
    );
  }, []);

  const handleTabPress = useCallback((index: number) => {
    Touch.tap();
    setSearchQuery('');
    if (index === 0) setMode('books');
    else if (index === 1) setMode('chapters');
    else setMode('verses');
  }, []);

  // ── Early return ──────────────────────────────────────────────────────
  if (!visible) return null;

  // ── Derived values ────────────────────────────────────────────────────
  const isSearch = searchQuery.trim() !== '';
  const hasSuggestions = parsedRef !== null || bookMatches.length > 0;
  const hasSearchResults = shouldSearch && searchResults.length > 0;
  const showSearchLoading = shouldSearch && isSearching;

  const bookChipBg = alpha(colors.text, Tint.whisper);

  // ── Render: Search bar ────────────────────────────────────────────────

  const renderSearchBar = () => (
    <Input
      testID="bible-navigator-search"
      placeholder="Search"
      value={searchQuery}
      onChangeText={setSearchQuery}
      onSubmitEditing={handleGoToRef}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="go"
      accessibilityLabel="Search Bible books or verses"
      icon={<MagnifyingGlassIcon />}
      clearable
      clearLabel="Clear search"
      onClear={handleClearSearch}
      wrapperStyle={styles.searchBarContainer}
    />
  );

  // ── Render: Search suggestions ────────────────────────────────────────

  const renderSuggestions = () => {
    if (!hasSuggestions && !hasSearchResults && !showSearchLoading) return null;

    return (
      <View style={styles.suggestionsContainer}>
        {parsedRef && (
          <PressFade
            accessibilityRole="button"
            onPress={handleGoToRef}
            style={[styles.suggestionRow, { backgroundColor: colors.fillSubtle }]}
            testID="bible-navigator-goto"
            accessibilityLabel={`Go to ${BIBLE_BOOKS.find((b) => b.id === parsedRef.bookId)?.name} ${parsedRef.chapter}`}
          >
            <ArrowBendUpRightIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} style={styles.suggestionIcon} />
            <Text maxFontSizeMultiplier={0} style={[styles.suggestionText, { color: colors.text }]}>
              Go to {BIBLE_BOOKS.find((b) => b.id === parsedRef.bookId)?.name} {parsedRef.chapter}
              {parsedRef.verse ? `:${parsedRef.verse}` : ''}
            </Text>
          </PressFade>
        )}

        {!parsedRef &&
          bookMatches.map((book) => (
            <PressFade
              accessibilityRole="button"
              key={book.id}
              onPress={() => { handleBookSelect(book); setSearchQuery(''); }}
              style={[styles.suggestionRow, { backgroundColor: colors.fillSubtle }]}
              accessibilityLabel={`Navigate to ${book.name}`}
            >
              <BookBookmarkIcon size={IconSize.lg} color={colors.textSubtle} weight={IconWeight.base} style={styles.suggestionIcon} />
              <Text maxFontSizeMultiplier={0} style={[styles.suggestionText, { color: colors.text }]}>{book.name}</Text>
            </PressFade>
          ))}

        {hasSearchResults &&
          searchResults.map((result) => (
            <PressFade
              accessibilityRole="button"
              key={result.id}
              onPress={() => {
                Touch.tap();
                Keyboard.dismiss();
                onSelect(result.bookId, result.chapter, result.verse);
              }}
              style={[styles.searchResultRow, { borderBottomColor: colors.border }]}
              accessibilityLabel={`${labelReference(result.reference, result.translation)}: ${result.text}`}
            >
              <Text maxFontSizeMultiplier={0} style={[styles.searchRef, { color: colors.accent }]}>{labelReference(result.reference, result.translation)}</Text>
              <Text maxFontSizeMultiplier={0} style={[styles.searchSnippet, { color: colors.text }]}>
                {result.text}
              </Text>
            </PressFade>
          ))}

        {showSearchLoading && (
          <View style={styles.searchLoadingRow}>
            <Spinner accessible accessibilityLabel="Searching" color={colors.textSubtle} />
          </View>
        )}
      </View>
    );
  };

  // ── Render: Book grid ─────────────────────────────────────────────────

  const renderBookChips = (books: BibleBookInfo[], sectionLabel: string) => (
    <View style={styles.bookSection}>
      <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.sectionLabel, { color: colors.textMuted }]}>{sectionLabel}</Text>
      <View style={styles.chipGrid} onLayout={handleBookGridLayout}>
        {books.map((book) => {
          const isCurrentBook = book.id === currentBookId;
          // Single-accent / neutral coding — no per-book rainbow. The current
          // book reads as the one accent moment; everything else is neutral text.
          return (
            <PressFade
              key={book.id}
              onPress={() => handleBookSelect(book)}
              style={[
                styles.bookChip,
                {
                  width: bookChipWidth,
                  backgroundColor: isCurrentBook ? selectedAccentSurface(colors.accent) : bookChipBg,
                },
                isCurrentBook && { borderWidth: Stroke.strong, borderColor: colors.accent },
              ]}
              accessibilityLabel={`${book.name}${isCurrentBook ? ', current book' : ''}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isCurrentBook }}
            >
              <Text
                maxFontSizeMultiplier={0}
                style={[
                  styles.chipText,
                  { color: isCurrentBook ? colors.accent : colors.text },
                  isCurrentBook && { fontFamily: FontFamily.uiMedium },
                ]}
              >
                {book.name}
              </Text>
            </PressFade>
          );
        })}
      </View>
    </View>
  );

  // ── Render: Books mode ────────────────────────────────────────────────

  const renderBooksContent = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={scrollContentStyle}
    >
      {renderBookChips(OT_BOOKS, 'Old Testament')}
      {renderBookChips(NT_BOOKS, 'New Testament')}
    </ScrollView>
  );

  // ── Render: Chapters mode ─────────────────────────────────────────────

  const renderChaptersContent = () => {
    if (!selectedBook) return null;
    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={scrollContentStyle}>
        <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.gridTitle, { color: colors.text }]}>{selectedBook.name}</Text>
        <NumberGrid
          of="Chapter"
          count={selectedBook.chapterCount}
          current={selectedBook.id === currentBookId ? currentChapter : undefined}
          read={read[selectedBook.id]}
          onSelect={handleChapterSelect}
        />
      </ScrollView>
    );
  };

  // ── Render: Verses mode ───────────────────────────────────────────────

  const renderVersesContent = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={scrollContentStyle}>
      <Text maxFontSizeMultiplier={0} accessibilityRole="header" style={[styles.gridTitle, { color: colors.text }]}>
        {citationBookName(BOOK_BY_ID[currentBookId]?.name ?? '')} {currentChapter}
      </Text>
      <NumberGrid of="Verse" count={verseCount} onSelect={handleVerseSelect} />
    </ScrollView>
  );

  // ── Main render ───────────────────────────────────────────────────────

  return (
    <Animated.View
      entering={entering(Arrive.soft())}
      exiting={exiting(Leave.quick())}
      testID="bible-navigator"
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + Spacing['1'],
          paddingBottom: insets.bottom,
          // This layer covers the whole window, side strip included.
          paddingLeft: insets.left + Spacing['4'],
          paddingRight: insets.right + Spacing['4'],
        },
      ]}
    >
      <View style={styles.headerRow}>
        {renderSearchBar()}
        <PressScale accessibilityRole="button" onPress={onClose} accessibilityLabel="Close navigator" style={styles.closeButton}>
          <XIcon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.base} />
        </PressScale>
      </View>

      {/* The matches come from the whole Bible, so there is no step to be on. */}
      {isSearch ? null : (
        <SegmentTabs tabs={STEP_TABS} value={STEP_TABS[tabIndex].id} onChange={(id) => handleTabPress(STEP_TABS.findIndex((tab) => tab.id === id))} haptic={false} inset={false} style={styles.tabs} />
      )}

      <Animated.View key={isSearch ? 'search' : mode} entering={entering(Arrive.quick())} style={styles.contentArea}>
        {isSearch ? (
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={scrollContentStyle}>
            {renderSuggestions()}
          </ScrollView>
        ) : null}
        {!isSearch && mode === 'books' ? renderBooksContent() : null}
        {!isSearch && mode === 'chapters' ? renderChaptersContent() : null}
        {!isSearch && mode === 'verses' ? renderVersesContent() : null}
      </Animated.View>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: Layer.float,
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1'],
    marginBottom: Spacing['3'],
  },
  closeButton: { width: Size.touch, height: Size.touch, marginRight: -Spacing['2'], alignItems: 'center', justifyContent: 'center' },

  // Step tabs
  tabs: { marginBottom: Spacing['3'] },

  // Search bar
  searchBarContainer: { flex: 1 },

  // Suggestions
  suggestionsContainer: { marginBottom: Spacing['3'] },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['3'],
    borderRadius: Corner.row,
    marginBottom: Spacing[1],
  },
  suggestionIcon: { marginRight: Spacing['2.5'] },
  suggestionText: { ...Type.block.text.subhead, flex: 1 },

  // Search results
  searchResultRow: {
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing[1],
    borderBottomWidth: Stroke.hair,
  },
  searchRef: { ...Type.line.medium.footnote, marginBottom: Spacing[1] },
  searchSnippet: { ...Type.block.text.sm, opacity: Veil.strong },
  searchLoadingRow: { paddingVertical: Spacing['4'], alignItems: 'center' },

  // Content area
  contentArea: { flex: 1 },
  gridTitle: { ...Type.line.title['2xl'], marginTop: Spacing['2'], marginBottom: Spacing['4'] },

  // Book sections
  bookSection: { marginBottom: Spacing['4'] },
  sectionLabel: {
    ...Typography.sectionHeader,
    marginBottom: Spacing['2.5'],
    paddingHorizontal: Spacing[1],
  },

  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: BOOK_PICKER_GRID_GAP,
  },
  bookChip: {
    minHeight: Size.touch,
    paddingVertical: Spacing[3],
    paddingHorizontal: Spacing['2'],
    borderRadius: Corner.chipSmall,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    ...Type.block.text.footnote,
    textAlign: 'center',
  },

});
