import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CloseButton } from '@/components/ui/CloseButton';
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
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import {
  MagnifyingGlassIcon,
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
  type BibleBookInfo,
} from '@/lib/bible-constants';
import { alpha } from '@/components/ui';
import { Corner } from '@/constants/radius';
import { Spacing, Page, Size, Stroke, Layer } from '@/constants/spacing';
import { AlsoReading } from '@/components/bible/AlsoReading';
import { SearchResults, submitSearch } from '@/components/bible/search/SearchResults';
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
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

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
  // The lamp lies over this layer, so the last row has to scroll clear of it.
  const scrollContentStyle = { paddingBottom: useTabBarContentHeight() + Spacing['4'] };

  const { entering, exiting } = useAccessibleAnimation();
  const chaptersRead = useUnfoldStore((state) => state.bibleChaptersRead);
  const read = useMemo(() => chaptersReadByBook(chaptersRead), [chaptersRead]);

  const [mode, setMode] = useState<NavigatorMode>('books');

  const [selectedBook, setSelectedBook] = useState<BibleBookInfo | null>(null);
  /** How many verses the open chapter has, once it is known. */
  const [verseCount, setVerseCount] = useState(0);
  const search = useBibleSearch({ translation: translation as BibleTranslation });
  const { setQuery } = search;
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
      setQuery('');
    }
    prevVisibleRef.current = visible;
  }, [visible, currentBookId, setQuery]);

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

  const handleBookGridLayout = useCallback((event: LayoutChangeEvent) => {
    const measuredWidth = event.nativeEvent.layout.width;
    setBookGridWidth((currentWidth) =>
      Math.abs(currentWidth - measuredWidth) < 0.5 ? currentWidth : measuredWidth,
    );
  }, []);

  const handleTabPress = useCallback((index: number) => {
    Touch.tap();
    setQuery('');
    if (index === 0) setMode('books');
    else if (index === 1) setMode('chapters');
    else setMode('verses');
  }, [setQuery]);

  const handleFoundBook = useCallback((book: BibleBookInfo) => {
    handleBookSelect(book);
    setQuery('');
  }, [handleBookSelect, setQuery]);

  const handleFound = useCallback((bookId: number, chapter: number, verse?: number) => {
    Keyboard.dismiss();
    onSelect(bookId, chapter, verse);
  }, [onSelect]);

  // ── Early return ──────────────────────────────────────────────────────
  if (!visible) return null;

  // ── Derived values ────────────────────────────────────────────────────
  const isSearch = search.query.trim() !== '';

  const bookChipBg = alpha(colors.text, Tint.whisper);

  // ── Render: Search bar ────────────────────────────────────────────────

  const renderSearchBar = () => (
    <Input
      testID="bible-navigator-search"
      placeholder="Search"
      value={search.query}
      onChangeText={setQuery}
      onSubmitEditing={() => submitSearch(search, handleFound)}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="go"
      accessibilityLabel="Search Bible books or verses"
      icon={<MagnifyingGlassIcon />}
      clearable
      clearLabel="Clear search"
      wrapperStyle={styles.searchBarContainer}
    />
  );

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
      style={styles.toEdges}
      contentContainerStyle={[scrollContentStyle, styles.inPage]}
    >
      <AlsoReading openBookId={currentBookId} onOpen={onSelect} />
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
        <CloseButton onPress={onClose} accessibilityLabel="Close navigator" style={styles.closeButton} />
      </View>

      {/* The matches come from the whole Bible, so there is no step to be on. */}
      {isSearch ? null : (
        <SegmentTabs tabs={STEP_TABS} value={STEP_TABS[tabIndex].id} onChange={(id) => handleTabPress(STEP_TABS.findIndex((tab) => tab.id === id))} haptic={false} inset={false} style={styles.tabs} />
      )}

      <Animated.View key={isSearch ? 'search' : mode} entering={entering(Arrive.quick())} style={[styles.contentArea, isSearch && styles.results]}>
        {isSearch ? (
          <SearchResults search={search} onOpen={handleFound} onOpenBook={handleFoundBook} bottom={scrollContentStyle.paddingBottom} />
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
  closeButton: { marginRight: -Spacing['2'] },

  // Step tabs
  tabs: { marginBottom: Spacing['3'] },

  // Search bar
  searchBarContainer: { flex: 1 },

  // Content area
  contentArea: { flex: 1 },
  // The row of other books scrolls past the page margin.
  toEdges: { marginHorizontal: -Page.gutter },
  inPage: { paddingHorizontal: Page.gutter },
  // The results bring the page margin with them.
  results: { marginHorizontal: -Page.gutter },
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
