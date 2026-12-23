import { forwardRef, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, TouchableOpacity, View, type ScrollViewProps } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Animated, { interpolate, runOnJS, runOnUI, scrollTo, useAnimatedRef, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { SquaresFourIcon } from 'phosphor-react-native/src/icons/SquaresFour';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpenIcon, BooksIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, DotsThreeIcon, MagnifyingGlassIcon } from '@/components/icons';
import { SeriesBookCover } from '@/components/bookshelf/SeriesBookCover';
import { SeriesBookShareSheet } from '@/components/bookshelf/SeriesBookShareSheet';
import { ExportIcon } from 'phosphor-react-native/src/icons/Export';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { useCrossTabBack } from '@/hooks/useCrossTabBack';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { firstReadingLabel, filterShelf, resolveShelfSelection, seriesReadingProgress, shelfProgressLabel, type ShelfFilter } from '@/lib/bookshelf';
import { clearShelfOpening, useShelfOpening } from '@/lib/shelf-opening';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { exportDevotionalToPDF, isPDFExportSupported } from '@/lib/pdf-export';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { addAppBreadcrumb } from '@/lib/sentry';
import { PressOpacity, Spacing, IconSize } from '@/constants/spacing';
import { LIBRARY_PALETTE } from '@/constants/library-palette';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useSideRail } from '@/hooks/useSideRail';
import { DISABLED_OPACITY } from '@/components/ui/utils';

const HINT_KEY = 'unfold.bookshelf-discovered.v1';
const FILTER_LABELS = { all: 'All series', progress: 'In progress', completed: 'Completed' };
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
  const openingThisBook = useShelfOpening(state => state.session?.book.id === book.id);
  const style = useAnimatedStyle(() => {
    const distance = (scroll.value - index * stride) / stride;
    return { opacity: openingThisBook ? 0 : interpolate(Math.abs(distance), [0, 1], [1, 0.75], 'clamp'),
      transform: reducedMotion ? [] : [{ perspective: 1200 },
        { rotateY: `${interpolate(distance, [-1, 0, 1], [-5, 0, 5], 'clamp')}deg` }] };
  });
  return <View style={{ width: stride, height: height + 28, justifyContent: 'flex-end', paddingBottom: Spacing['3.5'] }}>
    <Animated.View style={[{ width, transformOrigin: 'center bottom' }, style]}>
      <TouchableOpacity activeOpacity={PressOpacity.soft} onPress={() => {
        if (!selected) { onSelect(index); return; }
        if (!ref.current) { onOpen(book); return; }
        ref.current.measureInWindow((x, y, w, h) => onOpen(book, w > 0 && h > 0 ? { x, y, width: w, height: h } : undefined));
      }} onLongPress={() => onOptions(book)} accessibilityRole="button"
        accessibilityLabel={[book.title, firstReadingLabel(book), `book ${index + 1}, ${progress.read} of ${progress.total} readings completed`].filter(Boolean).join(', ')}
        accessibilityHint={selected ? 'Opens this book' : 'Centers this book on the shelf'}
        accessibilityActions={[{ name: 'options', label: 'Book options' }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'options') onOptions(book); }} accessibilityState={{ selected }} testID={`shelf-book-${index}`}>
        <View ref={ref} cssInterop={false} collapsable={false} style={{ width, height }}>
          <SeriesBookCover devotional={book} width={width} height={height} />
        </View>
      </TouchableOpacity>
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
  const books = useMemo(() => filterShelf(devotionals, filter, search), [devotionals, filter, search]);
  const index = resolveShelfSelection(books, selectedId, previousIndex.current);
  const selected = books[index];
  // Follow the viewport during a drag, before the selected book settles.
  const bookCount = books.length;
  const windowCenter = Math.min(viewportIndex, Math.max(0, bookCount - 1));
  const width = Math.min(windowWidth - insets.left - insets.right, 600);
  const coverMaxHeight = Math.max(240, areaHeight - 200 * Math.min(fontScale, 1.35));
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    } catch { Alert.alert('Could not export this book', 'Please try again.'); }
    finally { exporting.current = false; setExportingId(null); }
  }, [colors.accent, premiumPolicy, router]);
  const deleteBook = useCallback((book: Devotional) => {
    Alert.alert('Delete this series?', `${book.id === currentDevotionalId ? 'This is your current series on Today. ' : ''}Its readings, journal entries, check-ins, highlights, and bookmarks will be removed. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeDevotional(book.id) },
    ]);
  }, [currentDevotionalId, removeDevotional]);
  const options = useCallback((book: Devotional) => {
    Alert.alert(book.title, undefined, [
      { text: 'Share cover', onPress: () => setSharingBook(book) },
      ...(isPDFExportSupported() ? [{ text: exportingId === book.id ? 'Exporting…' : 'Export PDF', onPress: () => { void exportBook(book); } }] : []),
      { text: 'Delete series', style: 'destructive', onPress: () => deleteBook(book) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [deleteBook, exportBook, exportingId]);
  const filterMenu = () => Alert.alert('Show series', undefined, [
    ...(['all', 'progress', 'completed'] as const).map(value => ({ text: FILTER_LABELS[value], onPress: () => setFilter(value) })),
    { text: 'Cancel', style: 'cancel' },
  ]);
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
  const empty = devotionals.length === 0 ? 'Your collection begins here.' : query.trim() ? 'No books found.' : filter === 'completed' ? 'No completed series yet.' : 'No series in progress.';
  // A few books are all in view, so searching and filtering wait for a fuller shelf.
  const manyBooks = devotionals.length >= SHELF_TOOLS_FROM;
  const showFilter = manyBooks || filter !== 'all';
  // The options are for the book on the shelf. In the grid no book is chosen, so they
  // stay on each cover, behind a long press.
  const showOptions = !grid && !!selected;
  return <View style={{ flex: 1, backgroundColor: background }}>
    <SafeAreaView key={fontScale} edges={['top', 'left', 'right']} style={{ flex: 1, paddingBottom: Math.max(insets.bottom, Spacing[2]) + (sideRail ? 0 : Spacing['14']) }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <ScreenHeader
          title="Your library"
          onBack={handleBack}
          color={textColor}
          // Nothing to search, sort or lay out until there is a series.
          right={devotionals.length > 0 ? <>
            {(manyBooks || searchVisible) && <TouchableOpacity activeOpacity={PressOpacity.default} onPress={() => { setSearchVisible(v => !v); if (!searchVisible) setGrid(true); else { setQuery(''); Keyboard.dismiss(); } }} accessibilityRole="button" accessibilityLabel={searchVisible ? 'Close search' : 'Search series'} style={styles.icon}><MagnifyingGlassIcon size={IconSize['2xl']} color={quietColor} /></TouchableOpacity>}
            <TouchableOpacity activeOpacity={PressOpacity.default} onPress={() => setGrid(v => !v)} accessibilityRole="button" accessibilityLabel={grid ? 'Show bookshelf' : 'Show grid'} style={styles.icon}>{grid ? <BooksIcon size={IconSize['2xl']} color={quietColor} /> : <SquaresFourIcon size={IconSize['2xl']} color={quietColor} />}</TouchableOpacity>
          </> : undefined}
        />
        {devotionals.length > 0 && (showFilter || showOptions) && <View style={styles.filterRow}>
          {showFilter ? <TouchableOpacity activeOpacity={PressOpacity.default} onPress={filterMenu} style={styles.filter} accessibilityRole="button" accessibilityLabel={`Filter: ${FILTER_LABELS[filter]}`}>
            <Text style={[styles.meta, { color: quietColor }]}>{FILTER_LABELS[filter]}</Text><CaretDownIcon size={IconSize.sm} color={quietColor} />
          </TouchableOpacity> : <View />}
          {showOptions && <TouchableOpacity activeOpacity={PressOpacity.default} onPress={() => options(selected)} accessibilityRole="button" accessibilityLabel="Book options" style={styles.icon}><DotsThreeIcon size={IconSize['2xl']} color={quietColor} /></TouchableOpacity>}
        </View>}
        {searchVisible && <Input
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
        />}
        {books.length === 0 ? <View style={styles.empty}>
          <EmptyState
            icon={BookOpenIcon}
            title={empty}
            message={devotionals.length ? undefined : 'Every series you read is kept here as a book.'}
            actionLabel={devotionals.length ? 'Show all series' : 'Go to Today'}
            onAction={() => { if (!devotionals.length) router.navigate('/(tabs)/(today)'); else { searchInput.current?.clear(); setQuery(''); setFilter('all'); } }}
          />
        </View> : grid ? <FlashList key="grid" numColumns={2} data={books} keyExtractor={book => book.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: Spacing[5], paddingBottom: Spacing[6] }} renderItem={({ item, index: bookIndex }) => <TouchableOpacity activeOpacity={PressOpacity.soft} accessibilityRole="button" accessibilityLabel={[`View ${item.title} on shelf`, firstReadingLabel(item), shelfProgressLabel(item)].filter(Boolean).join(', ')} onPress={() => { Keyboard.dismiss(); selectIndex(bookIndex, false); setGrid(false); }} onLongPress={() => options(item)} accessibilityActions={[{ name: 'options', label: 'Book options' }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'options') options(item); }} style={{ padding: Spacing[2] }}>
          <SeriesBookCover devotional={item} width={(width - 68) / 2} height={(width - 68) / 2 * 1.4} compact />
          <Text style={[styles.meta, { color: quietColor, marginTop: Spacing[2] }]}>{[firstReadingLabel(item), shelfProgressLabel(item)].filter(Boolean).join(' · ')}</Text>
        </TouchableOpacity>} /> : <View style={{ flex: 1 }} onLayout={event => setAreaHeight(event.nativeEvent.layout.height)}>
          <View ref={selectedCover} cssInterop={false} collapsable={false} style={{ height: coverHeight + 28, marginTop: Spacing[2], marginHorizontal: -rowBleed }}>
            <AnimatedShelfScrollView ref={list} horizontal
              showsHorizontalScrollIndicator={false} snapToInterval={stride} decelerationRate="fast" disableIntervalMomentum
              contentContainerStyle={{ paddingLeft: shelfStart, paddingRight: Math.max(0, rowWidth - stride - shelfStart) }}
              onScroll={onScroll} scrollEventThrottle={16} onScrollBeginDrag={dismissHint}
              onMomentumScrollEnd={event => {
                if (opening.current) return;
                const next = Math.max(0, Math.min(books.length - 1, Math.round(Math.abs(event.nativeEvent.contentOffset.x) / stride)));
                if (next !== previousIndex.current) Haptics.selectionAsync();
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
            <View style={{ height: 1, backgroundColor: room.shelfEdge }} />
          </View>
          <View style={styles.caption}>
            {selected && firstReadingLabel(selected) ? <Text style={[styles.meta, { color: quietColor, marginBottom: Spacing[2] }]}>{firstReadingLabel(selected)}</Text> : null}
            <Text style={[styles.status, { color: quietColor }]}>{stateLabel}</Text>
            <View style={styles.actions}>
              <TouchableOpacity activeOpacity={PressOpacity.default} onPress={navigateSelected} accessibilityRole="button" accessibilityLabel="Open book" testID="shelf-open-book" style={styles.action}>
                <Text style={[styles.actionText, { color: colors.accent }]}>Open book</Text><CaretRightIcon size={IconSize.xl} color={colors.accent} weight="light" />
              </TouchableOpacity>
              <Pressable cssInterop={false} onPress={() => setSharingBook(selected)} accessibilityRole="button" accessibilityLabel="Share cover" accessibilityHint="Previews an image of this book" testID="shelf-share-cover" style={({ pressed }) => [styles.share, { opacity: pressed ? PressOpacity.default : 1 }]}>
                <ExportIcon size={IconSize.lg} color={quietColor} /><Text style={[styles.meta, { color: quietColor }]}>Share cover</Text>
              </Pressable>
            </View>
            {exportingId && <ActivityIndicator color={colors.accent} size="small" accessibilityLabel="Exporting book" />}
            {hint && <Text style={[styles.hint, { color: quietColor }]}>{books.length > 1 ? 'Swipe to browse. Tap to open.' : 'Tap the cover to open your book.'}</Text>}
            {books.length > 1 && <View style={styles.pagination}>
              <TouchableOpacity activeOpacity={PressOpacity.default} onPress={() => selectIndex(index - 1)} disabled={index === 0} accessibilityRole="button" accessibilityLabel="Previous book" style={[styles.icon, { opacity: index === 0 ? DISABLED_OPACITY : 1 }]}><CaretLeftIcon size={IconSize.md} color={quietColor} /></TouchableOpacity>
              <Text style={[styles.position, { color: quietColor }]} accessibilityLiveRegion="polite">{index + 1} of {books.length}</Text>
              <TouchableOpacity activeOpacity={PressOpacity.default} onPress={() => selectIndex(index + 1)} disabled={index === books.length - 1} accessibilityRole="button" accessibilityLabel="Next book" style={[styles.icon, { opacity: index === books.length - 1 ? DISABLED_OPACITY : 1 }]}><CaretRightIcon size={IconSize.md} color={quietColor} /></TouchableOpacity>
            </View>}
          </View>
        </View>}
      </View>
    </SafeAreaView>
    {sharingBook && <SeriesBookShareSheet book={sharingBook} onClose={() => setSharingBook(null)} />}
  </View>;
}
export default function PastDevotionalsScreen() { return <PastSeriesLibraryScreen />; }
/** Six books fill the grid's first screen. */
const SHELF_TOOLS_FROM = 7;

const styles = StyleSheet.create({
  icon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing[6], minHeight: 44 },
  filter: { flexDirection: 'row', gap: Spacing['2.5'], alignItems: 'center', minHeight: 44 },
  meta: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18] },
  search: { marginHorizontal: Spacing[6], marginBottom: Spacing[2] },
  caption: { alignItems: 'center', paddingHorizontal: Spacing[6], flex: 1, paddingTop: Spacing[2] },
  status: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, textAlign: 'center', lineHeight: Leading[18] },
  action: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['2.5'], paddingHorizontal: Spacing['3.5'] },
  actionText: { fontFamily: FontFamily.display, fontSize: FontSize.headline },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: Spacing[2] },
  share: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing[2], paddingHorizontal: Spacing[3] },
  hint: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, lineHeight: Leading[16], textAlign: 'center', marginTop: Spacing['0.5'] },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing[5], marginTop: 'auto' },
  position: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, fontVariant: ['tabular-nums'] },
  empty: { flex: 1, justifyContent: 'center' },
});
