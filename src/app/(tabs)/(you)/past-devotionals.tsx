import { forwardRef, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { showDialog } from '@/lib/dialog';
import { Keyboard, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Animated, { interpolate, runOnJS, runOnUI, scrollTo, useAnimatedRef, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Button } from '@/components/ui/Button';
import { ActionSheet, type SheetAction } from '@/components/ui/ActionSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpenIcon, BooksIcon, CaretLeftIcon, CaretRightIcon, DotsThreeIcon, FilePdfIcon, MagnifyingGlassIcon, SquaresFourIcon, TrashIcon, UploadSimpleIcon } from '@/components/icons';
import { SeriesBookCover } from '@/components/bookshelf/SeriesBookCover';
import { LightPass } from '@/components/light/LightPass';
import { SeriesBookShareSheet } from '@/components/bookshelf/SeriesBookShareSheet';
import { ADAPTIVE_GALLERY_MEASURE, adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { keptPagesLine } from '@/lib/kept-journal-pages';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useWayBack } from '@/hooks/useWayBack';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { firstReadingLabel, filterShelf, resolveShelfSelection, seriesReadingProgress, seriesReadShare, shelfProgressLabel, type ShelfFilter } from '@/lib/bookshelf';
import { projectBook } from '@/lib/series-book-geometry';
import { copyVariationFor } from '@/lib/copy-variation';
import { shelfLine, type ShelfLine } from '@/lib/shelf-line';
import { clearShelfOpening, useShelfOpening } from '@/lib/shelf-opening';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { exportDevotionalToPDF, isPDFExportSupported } from '@/lib/pdf-export';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { addAppBreadcrumb } from '@/lib/sentry';
import { PressOpacity, Spacing, IconSize, Size, Page, Measure, Stroke } from '@/constants/spacing';
import { LIBRARY_PALETTE } from '@/constants/library-palette';
import { Input } from '@/components/ui/Input';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useSideRail } from '@/hooks/useSideRail';
import { DISABLED_OPACITY } from '@/components/ui/utils';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

const HINT_KEY = 'unfold.bookshelf-discovered.v1';
const FILTERS = [{ id: 'all', label: 'All' }, { id: 'progress', label: 'In progress' }, { id: 'completed', label: 'Completed' }] as const;
type Rect = { x: number; y: number; width: number; height: number };

// Keep the native ref through the inner RN 0.86 function component. The outer
// Animated.ScrollView bypass alone does not bypass NativeWind at that boundary.
const NativeShelfScrollView = forwardRef<ScrollView, ScrollViewProps>((props, ref) =>
  <ScrollView {...props} cssInterop={false} ref={ref} />);
NativeShelfScrollView.displayName = 'NativeShelfScrollView';
const AnimatedShelfScrollView = Animated.createAnimatedComponent(NativeShelfScrollView);

const ShelfBook = memo(function ShelfBook({ book, index, scroll, stride, width, height, selected, reducedMotion, onSelect, onOpen, onOptions }: {
  book: Devotional; index: number; scroll: SharedValue<number>; stride: number; width: number; height: number;
  selected: boolean; reducedMotion: boolean; onSelect: (index: number) => void;
  onOpen: (book: Devotional, rect?: Rect) => void; onOptions: (book: Devotional) => void;
}) {
  const ref = useRef<View>(null);
  const progress = seriesReadingProgress(book);
  const board = projectBook(width, height);
  const openingThisBook = useShelfOpening(state => state.session?.book.id === book.id);
  const style = useAnimatedStyle(() => {
    const distance = (scroll.value - index * stride) / stride;
    return { opacity: openingThisBook ? 0 : interpolate(Math.abs(distance), [0, 1], [1, 0.75], 'clamp'),
      transform: reducedMotion ? [] : [{ perspective: 1200 },
        { rotateY: `${interpolate(distance, [-1, 0, 1], [-5, 0, 5], 'clamp')}deg` }] };
  });
  return <View style={{ width: stride, height: height + 28, justifyContent: 'flex-end', paddingBottom: Spacing['3.5'] }}>
    <Animated.View style={[{ width, transformOrigin: 'center bottom' }, style]}>
      <PressFade activeOpacity={PressOpacity.soft} onPress={() => {
        if (!selected) { onSelect(index); return; }
        if (!ref.current) { onOpen(book); return; }
        ref.current.measureInWindow((x, y, w, h) => onOpen(book, w > 0 && h > 0 ? { x, y, width: w, height: h } : undefined));
      }} onLongPress={() => onOptions(book)} accessibilityRole="button"
        accessibilityLabel={[book.title, firstReadingLabel(book), `book ${index + 1}, ${progress.read} of ${progress.total} readings completed`].filter(Boolean).join(', ')}
        accessibilityHint={selected ? 'Opens this book' : 'Centers this book on the shelf'}
        accessibilityActions={[{ name: 'options', label: 'Book options' }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'options') onOptions(book); }} accessibilityState={{ selected }} testID={`shelf-book-${index}`}>
        <View ref={ref} cssInterop={false} collapsable={false} style={{ width, height }}>
          <SeriesBookCover devotional={book} width={width} height={height} read={seriesReadShare(book)} />
          {/* A finished book catches the light when it comes to the front. */}
          {progress.complete && <View pointerEvents="none" style={[styles.board, { width: board.frontWidth, height: board.frontHeight }]}>
            <LightPass playKey={selected ? book.id : null} />
          </View>}
        </View>
      </PressFade>
    </Animated.View>
  </View>;
});

export function PastSeriesLibraryScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sideRail = useSideRail();
  const { handleBack, isFromHome } = useCrossTabBack();
  const { colors, isDark } = useTheme();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const devotionals = useUnfoldStore(s => s.devotionals);
  const currentDevotionalId = useUnfoldStore(s => s.currentDevotionalId);
  const removeDevotional = useUnfoldStore(s => s.removeDevotional);
  const premiumPolicy = usePremiumAccessPolicy();
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const [searchVisible, setSearchVisible] = useState(false);
  const [grid, setGrid] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewportIndex, setViewportIndex] = useState(0);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [sharingBook, setSharingBook] = useState<Devotional | null>(null);
  const [optionsFor, setOptionsFor] = useState<Devotional | null>(null);
  const exporting = useRef(false);
  const [hint, setHint] = useState(() => mmkvStorage.getItem(HINT_KEY) !== '1');
  const [areaHeight, setAreaHeight] = useState(windowHeight - 260);
  const previousIndex = useRef(0);
  const selection = useRef<string | null>(null);
  const list = useAnimatedRef<ScrollView>();
  const searchInput = useRef<TextInput>(null);
  const selectedCover = useRef<View>(null);
  const opening = useRef(false);
  const scroll = useSharedValue(0);
  const wayBack = useWayBack();
  const now = useCalendarNow();
  const highlights = useUnfoldStore(s => s.highlights);
  const books = useMemo(() => filterShelf(devotionals, filter, search), [devotionals, filter, search]);
  const index = resolveShelfSelection(books, selectedId, previousIndex.current);
  const selected = books[index];
  // Follow the viewport during a drag, before the selected book settles.
  const bookCount = books.length;
  const windowCenter = Math.min(viewportIndex, Math.max(0, bookCount - 1));
  const clearWidth = windowWidth - insets.left - insets.right;
  const width = Math.min(clearWidth, 600);
  // The grid gains covers with the window. A phone keeps two.
  const gridWidth = Math.min(clearWidth, ADAPTIVE_GALLERY_MEASURE);
  const gridColumns = Math.max(2, Math.floor(gridWidth / COVER_ROOM));
  const gridCover = (gridWidth - Spacing[5] * 2 - gridColumns * Spacing[4]) / gridColumns;
  // A tall enough page keeps room for a line under the book, whichever is in front,
  // so the covers never change size from one to the next.
  const roomForLine = areaHeight >= LINE_FROM * fontScale;
  const coverMaxHeight = Math.max(240, areaHeight - (roomForLine ? UNDER_BOOK_WITH_LINE : UNDER_BOOK) * Math.min(fontScale, 1.35));
  // A short window narrows the cover with it, so a book never turns squat or landscape.
  const fullCoverWidth = Math.round(width * 0.81);
  const coverWidth = Math.min(fullCoverWidth, Math.round(coverMaxHeight / 1.25));
  // The shelf runs to the window's edges behind a centered page.
  const shelfBleed = -(windowWidth - width + Math.abs(insets.right - insets.left)) / 2;
  // So does the row of books, inside the safe area: a neighbor leaves at the
  // edge of a wide window and not at the edge of the page.
  const rowBleed = Math.max(0, (windowWidth - insets.left - insets.right - width) / 2);
  const rowWidth = width + rowBleed * 2;
  const shelfStart = rowBleed + (coverWidth < fullCoverWidth ? Math.round((width - coverWidth) / 2) : Spacing[6]);
  const stride = coverWidth + 22;
  const neighbors = Math.max(2, Math.ceil(rowWidth / 2 / stride));
  const firstVisible = Math.max(0, windowCenter - neighbors);
  const lastVisible = Math.min(bookCount, windowCenter + neighbors + 1);
  const coverHeight = Math.round(Math.min(coverWidth * 1.4, coverMaxHeight));
  useAnimatedReaction(
    () => Math.max(0, Math.min(bookCount - 1, Math.round(scroll.value / stride))),
    (next, previous) => {
      if (next !== previous) runOnJS(setViewportIndex)(next);
    },
  );
  const room = isDark ? LIBRARY_PALETTE.dark : LIBRARY_PALETTE.light;
  const textColor = room.text;
  const quietColor = room.quiet;
  const background = room.ground;
  const moveShelf = useCallback((x: number, animated: boolean) => {
    if (!list.current) return;
    runOnUI((offset: number, shouldAnimate: boolean) => {
      'worklet';
      scrollTo(list, offset, 0, shouldAnimate);
    })(x, animated);
  }, [list]);
  const dismissHint = useCallback(() => { setHint(false); mmkvStorage.setItem(HINT_KEY, '1'); }, []);
  const selectIndex = useCallback((next: number, animated = true) => {
    const target = Math.max(0, Math.min(next, books.length - 1));
    if (!books[target]) return;
    previousIndex.current = target;
    selection.current = books[target].id;
    setSelectedId(books[target].id);
    requestAnimationFrame(() => moveShelf(target * stride, animated && !reducedMotion));
  }, [books, moveShelf, reducedMotion, stride]);
  useEffect(() => {
    const next = resolveShelfSelection(books, selection.current, previousIndex.current);
    previousIndex.current = next;
    selection.current = books[next]?.id ?? null;
    setSelectedId(selection.current);
    setViewportIndex(next);
    scroll.value = next * stride;
    const frame = requestAnimationFrame(() => moveShelf(next * stride, false));
    return () => cancelAnimationFrame(frame);
  }, [books, stride, grid, scroll, fontScale, moveShelf]);
  useEffect(() => useShelfOpening.subscribe(state => { if (!state.session) opening.current = false; }), []);
  useFocusEffect(useCallback(() => {
    opening.current = false;
    scroll.value = previousIndex.current * stride;
    const frame = requestAnimationFrame(() => moveShelf(previousIndex.current * stride, false));
    return () => {
      cancelAnimationFrame(frame);
      const session = useShelfOpening.getState().session;
      if (session && !session.committed) clearShelfOpening(session.id);
    };
  }, [moveShelf, scroll, stride]));
  const onScroll = useAnimatedScrollHandler({
    onScroll: event => {
      'worklet';
      scroll.value = Math.abs(event.contentOffset.x);
    },
  });
  const openBook = useCallback((book: Devotional, rect?: Rect) => {
    if (opening.current || useShelfOpening.getState().session) return;
    opening.current = true;
    dismissHint(); Keyboard.dismiss();
    Touch.tap();
    const navigate = (shelfOpening?: string) => {
      addAppBreadcrumb('history', 'opened-series');
      router.push({
        pathname: hostTab ? resolveStackRoute(hostTab, 'series-detail') : isFromHome ? '/(tabs)/(today)/series-detail' : '/(tabs)/(you)/series-detail',
        params: { id: book.id, ...(shelfOpening ? { shelfOpening } : {}) },
      });
    };
    if (!rect || reducedMotion) { navigate(); return; }
    useShelfOpening.setState({ session: {
      id: `shelf-${Date.now()}`, book, rect, background, ready: false, committed: false, navigate,
      paperColor: room.paper, inkColor: room.ink,
    } });
  }, [background, dismissHint, hostTab, isDark, isFromHome, reducedMotion, router]);
  const exportBook = useCallback(async (book: Devotional) => {
    if (exporting.current) return;
    if (premiumPolicy !== 'granted') { router.push('/paywall'); return; }
    if (!isPDFExportSupported()) return;
    exporting.current = true; setExportingId(book.id);
    try {
      const state = useUnfoldStore.getState();
      await exportDevotionalToPDF(book, {
        accentColor: colors.accent,
        translation: state.bibleReaderSettings.translation,
        journalEntries: state.journalEntries.filter(j => j.devotionalId === book.id).map(j => ({ dayNumber: j.dayNumber, content: j.content, questionResponses: j.questionResponses })),
        checkIns: state.checkIns.filter(c => c.devotionalId === book.id).map(c => ({ dayNumber: c.dayNumber, mood: c.mood, moodLabel: c.moodLabel })),
      });
    } catch { showDialog('That didn’t export', 'Try again.'); }
    finally { exporting.current = false; setExportingId(null); }
  }, [colors.accent, premiumPolicy, router]);
  const deleteBook = useCallback((book: Devotional) => {
    const message = [
      book.id === currentDevotionalId ? 'This is your current series on Today.' : null,
      'Its readings, check-ins, highlights, and bookmarks will be removed. This cannot be undone.',
      keptPagesLine(useUnfoldStore.getState().journalEntries, book.id),
    ].filter(Boolean).join(' ');
    showDialog('Delete this series?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeDevotional(book.id) },
    ]);
  }, [currentDevotionalId, removeDevotional]);
  const options = useCallback((book: Devotional) => { Touch.tap(); setOptionsFor(book); }, []);
  const actions: SheetAction[] = optionsFor ? [
    { id: 'share', Icon: UploadSimpleIcon, title: 'Share cover', detail: 'A picture of the book', onPress: () => setSharingBook(optionsFor) },
    ...(isPDFExportSupported() ? [{ id: 'export', Icon: FilePdfIcon, title: exportingId === optionsFor.id ? 'Exporting…' : 'Export PDF', detail: 'Its readings, with what you wrote', onPress: () => { void exportBook(optionsFor); } }] : []),
    { id: 'delete', Icon: TrashIcon, title: 'Delete series', destructive: true, onPress: () => deleteBook(optionsFor) },
  ] : [];
  const progress = selected ? seriesReadingProgress(selected) : null;
  const stateLabel = progress ? [
    selected.id === currentDevotionalId ? 'Current series' : progress.complete ? 'Completed' : 'Paused',
    `${progress.read} of ${progress.total} readings`,
  ].join(' · ') : '';
  const navigateSelected = () => {
    if (!selected) return;
    if (!selectedCover.current) { openBook(selected); return; }
    selectedCover.current.measureInWindow((x, y) => openBook(selected, { x: x + shelfStart, y: y + 14, width: coverWidth, height: coverHeight }));
  };
  // The book being read leads on to the day that waits; the cover still opens it.
  const nextDay = wayBack?.kind === 'ready' && selected?.id === currentDevotionalId ? selected.currentDay : null;
  const hintShown = hint && (books.length === 1 || nextDay !== null);
  const line = selected && roomForLine && !hintShown ? shelfLine(selected, highlights, copyVariationFor(now)) : null;
  // The reading opens in this tab, where it can, so Back returns to the shelf.
  const readNext = () => {
    if (!wayBack) return;
    router.navigate(typeof wayBack.href === 'object' && wayBack.href.pathname !== '/reveal'
      ? { pathname: resolveStackRoute(hostTab, 'reading'), params: wayBack.href.params }
      : wayBack.href);
  };
  const openLine = ({ dayNumber, highlightId }: ShelfLine) => {
    Touch.tap();
    addAppBreadcrumb('history', 'opened-shelf-line');
    router.push({
      pathname: resolveStackRoute(hostTab, 'reading'),
      params: { devotionalId: selected.id, dayNumber: String(dayNumber), readOnly: '1', ...(highlightId ? { highlightId } : {}) },
    });
  };
  const empty = devotionals.length === 0 ? 'Your collection begins here.' : query.trim() ? 'No books found.' : filter === 'completed' ? 'No completed series yet.' : 'No series yet';
  // A few books are all in view, so searching and filtering wait for a fuller shelf.
  const manyBooks = devotionals.length >= SHELF_TOOLS_FROM;
  const showFilter = manyBooks || filter !== 'all';
  // The options are for the book on the shelf. In the grid no book is chosen, so they
  // stay on each cover, behind a long press.
  const showOptions = !grid && !!selected;
  const optionsButton = showOptions ? <PressFade onPress={() => options(selected)} accessibilityRole="button" accessibilityLabel="Book options" style={styles.icon}><DotsThreeIcon size={IconSize['2xl']} color={quietColor} /></PressFade> : null;
  return <View style={{ flex: 1, backgroundColor: background }}>
    <SafeAreaView key={fontScale} edges={['top', 'left', 'right']} style={{ flex: 1, paddingBottom: Math.max(insets.bottom, Spacing[2]) + (sideRail ? 0 : Spacing['14']) }}>
      <View style={{ flex: 1, width: '100%', maxWidth: grid ? ADAPTIVE_GALLERY_MEASURE : Measure.page, alignSelf: 'center' }}>
        <ScreenHeader
          spansPages
          title="Your library"
          onBack={handleBack}
          color={textColor}
          // Nothing to search, sort or lay out until there is a series.
          right={devotionals.length > 0 ? <>
            {(manyBooks || searchVisible) && <PressFade onPress={() => { setSearchVisible(v => !v); if (!searchVisible) setGrid(true); else { setQuery(''); Keyboard.dismiss(); } }} accessibilityRole="button" accessibilityLabel={searchVisible ? 'Close search' : 'Search series'} style={styles.icon}><MagnifyingGlassIcon size={IconSize['2xl']} color={quietColor} /></PressFade>}
            <PressFade onPress={() => setGrid(v => !v)} accessibilityRole="button" accessibilityLabel={grid ? 'Show bookshelf' : 'Show grid'} style={styles.icon}>{grid ? <BooksIcon size={IconSize['2xl']} color={quietColor} /> : <SquaresFourIcon size={IconSize['2xl']} color={quietColor} />}</PressFade>
            {optionsButton}
          </> : undefined}
        />
        {devotionals.length > 0 && showFilter && <SegmentTabs tabs={FILTERS} value={filter} onChange={setFilter} testID="shelf-filter" style={styles.filter} />}
        {searchVisible && <View style={styles.searchPage}><Input
          ref={searchInput}
          autoFocus
          value={query}
          onChangeText={setQuery}
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
          placeholder="Title, reading, or scripture"
          accessibilityLabel="Search series"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={Keyboard.dismiss}
          wrapperStyle={styles.search}
        /></View>}
        {books.length === 0 ? <View style={styles.empty}>
          <EmptyState
            icon={BookOpenIcon}
            title={empty}
            message={devotionals.length ? undefined : 'Every series you read is kept here as a book.'}
            actionLabel={devotionals.length ? 'Show all series' : 'Go to Today'}
            onAction={() => { if (!devotionals.length) router.navigate('/(tabs)/(today)'); else { searchInput.current?.clear(); setQuery(''); setFilter('all'); } }}
          />
        </View> : grid ? <FlashList key="grid" numColumns={gridColumns} data={books} keyExtractor={book => book.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: Spacing[5], paddingBottom: Spacing[6] }} renderItem={({ item, index: bookIndex }) => <PressFade activeOpacity={PressOpacity.soft} accessibilityRole="button" accessibilityLabel={[`View ${item.title} on shelf`, firstReadingLabel(item), shelfProgressLabel(item)].filter(Boolean).join(', ')} onPress={() => { Keyboard.dismiss(); selectIndex(bookIndex, false); setGrid(false); }} onLongPress={() => options(item)} accessibilityActions={[{ name: 'options', label: 'Book options' }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'options') options(item); }} style={{ padding: Spacing[2] }}>
          <SeriesBookCover devotional={item} width={gridCover} height={gridCover * 1.4} compact read={seriesReadShare(item)} />
          <Text style={[styles.meta, { color: quietColor, marginTop: Spacing[2] }]}>{[firstReadingLabel(item), shelfProgressLabel(item)].filter(Boolean).join(' · ')}</Text>
        </PressFade>} /> : <View style={{ flex: 1 }} onLayout={event => setAreaHeight(event.nativeEvent.layout.height)}>
          <View ref={selectedCover} cssInterop={false} collapsable={false} style={{ height: coverHeight + 28, marginTop: Spacing[2], marginHorizontal: -rowBleed }}>
            <AnimatedShelfScrollView ref={list} horizontal
              showsHorizontalScrollIndicator={false} snapToInterval={stride} decelerationRate="fast" disableIntervalMomentum
              contentContainerStyle={{ paddingLeft: shelfStart, paddingRight: Math.max(0, rowWidth - stride - shelfStart) }}
              onScroll={onScroll} scrollEventThrottle={16} onScrollBeginDrag={dismissHint}
              onMomentumScrollEnd={event => {
                if (opening.current) return;
                const next = Math.max(0, Math.min(books.length - 1, Math.round(Math.abs(event.nativeEvent.contentOffset.x) / stride)));
                if (next !== previousIndex.current) Touch.select();
                previousIndex.current = next; selection.current = books[next]?.id ?? null; setSelectedId(selection.current);
              }}
            >
              <View style={{ width: firstVisible * stride }} />
              {books.slice(firstVisible, lastVisible).map((book, offset) => <ShelfBook key={book.id} book={book} index={firstVisible + offset} scroll={scroll} stride={stride} width={coverWidth} height={coverHeight}
                selected={book.id === selected?.id} reducedMotion={reducedMotion} onSelect={selectIndex} onOpen={openBook} onOptions={options} />)}
              <View style={{ width: (books.length - lastVisible) * stride }} />
            </AnimatedShelfScrollView>
          </View>
          <View pointerEvents="none" style={{ height: 24, marginTop: -Spacing['3.5'], marginHorizontal: shelfBleed }}>
            <LinearGradient colors={room.shelfGlow} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} />
            <View style={{ height: Stroke.line, backgroundColor: room.shelfEdge }} />
          </View>
          <View style={styles.caption}>
            {selected && firstReadingLabel(selected) ? <Text style={[styles.meta, { color: quietColor }]}>{firstReadingLabel(selected)}</Text> : null}
            <View style={styles.pagination}>
              {books.length > 1 && <PressFade onPress={() => selectIndex(index - 1)} disabled={index === 0} accessibilityRole="button" accessibilityLabel="Previous book" style={[styles.icon, { opacity: index === 0 ? DISABLED_OPACITY : 1 }]}><CaretLeftIcon size={IconSize.md} color={quietColor} /></PressFade>}
              <Text style={[styles.status, { color: quietColor }]} accessibilityLabel={books.length > 1 ? `${stateLabel}. Book ${index + 1} of ${books.length}` : stateLabel} accessibilityLiveRegion="polite">{stateLabel}</Text>
              {books.length > 1 && <PressFade onPress={() => selectIndex(index + 1)} disabled={index === books.length - 1} accessibilityRole="button" accessibilityLabel="Next book" style={[styles.icon, { opacity: index === books.length - 1 ? DISABLED_OPACITY : 1 }]}><CaretRightIcon size={IconSize.md} color={quietColor} /></PressFade>}
            </View>
            {nextDay !== null
              ? <Button size="lg" fullWidth label={`Read Day ${nextDay}`} accessibilityHint={wayBack?.title} onPress={readNext} testID="shelf-read-next" style={styles.open} />
              : <Button size="lg" fullWidth haptic={false} label="Open book" onPress={navigateSelected} testID="shelf-open-book" style={styles.open} />}
            {exportingId && <Spinner accessibilityLabel="Exporting book" />}
            {hintShown && <Text style={[styles.hint, { color: quietColor }]}>Tap the cover to open your book.</Text>}
            {line && <PressFade key={selected.id} onPress={() => openLine(line)} testID="shelf-line" accessibilityRole="button"
              accessibilityLabel={`${line.highlightId ? 'You marked this on' : 'From'} Day ${line.dayNumber}, ${line.dayTitle}. ${line.text}`} accessibilityHint="Opens that reading" style={styles.line}>
              <Text numberOfLines={3} style={[styles.lineWords, { color: textColor }]}>{line.text}</Text>
              <Text numberOfLines={1} style={[styles.meta, { color: quietColor }]}>{line.highlightId ? `You marked this on Day ${line.dayNumber}` : `Day ${line.dayNumber} · ${line.dayTitle}`}</Text>
            </PressFade>}
          </View>
        </View>}
      </View>
    </SafeAreaView>
    <ActionSheet visible={optionsFor !== null} title={optionsFor?.title ?? ''} actions={actions} onClose={() => setOptionsFor(null)} />
    {sharingBook && <SeriesBookShareSheet book={sharingBook} read={seriesReadShare(sharingBook)} onClose={() => setSharingBook(null)} />}
  </View>;
}
export default function PastDevotionalsScreen() { return <PastSeriesLibraryScreen />; }
/** Six books fill the grid's first screen. */
const SHELF_TOOLS_FROM = 7;
/** The shortest shelf area, at the usual text size, with room for a line under a full book. */
const LINE_FROM = 580;
/** Under the cover: its shelf, the status, the button and a hint. */
const UNDER_BOOK = 200;
/** The same, with three lines of words, the day they are from, and the label of a first reading. */
const UNDER_BOOK_WITH_LINE = 300;

/** The least room for a cover in the grid, with the space around it. */
const COVER_ROOM = 236;

const styles = StyleSheet.create({
  icon: { minWidth: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  filter: { ...adaptiveFrameStyle(Measure.page), marginBottom: Spacing[3] },
  meta: { ...Type.block.text.footnote },
  searchPage: adaptiveFrameStyle(Measure.page),
  search: { marginHorizontal: Page.gutter, marginBottom: Spacing[2] },
  caption: { alignItems: 'center', paddingHorizontal: Page.gutter, flex: 1, paddingTop: Spacing[2] },
  board: { position: 'absolute', left: 0, top: 0 },
  status: { flexShrink: 1, ...Type.read.text.xs, textAlign: 'center' },
  open: { marginTop: Spacing[3] },
  hint: { ...Type.block.text.xs, textAlign: 'center', marginTop: Spacing['0.5'] },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing[2], minHeight: Size.touch },
  line: { alignItems: 'center', gap: Spacing['1.5'], marginTop: Spacing[5], paddingHorizontal: Spacing[2] },
  lineWords: { ...Type.block.title.lg, textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center' },
});
