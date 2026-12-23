import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { HighlighterIcon, MagnifyingGlassIcon } from '@/components/icons';
import { Fixed } from '@/constants/colors';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore, type BibleHighlight, type Highlight } from '@/lib/store';
import type { SavedItem } from '@/lib/saved-highlights';
import {
  buildSavedEntries,
  countSavedEntries,
  filterSavedEntries,
  savedEntryKey,
  savedUndoMessage,
  undoSavedDeletions,
  type SavedBookmarkItem,
  type SavedCounts,
  type SavedEntry,
  type SavedSourceFilter,
  type SavedTypeFilter,
  type SavedUndoAction,
} from '@/lib/saved-items';
import {
  BookmarkRow,
  SAVED_CARD_GAP,
  SAVED_CARD_RADIUS,
  SavedRow,
  bookmarkAccessibilityLabel,
  savedItemAccessibilityLabel,
} from '@/components/saved/SavedRows';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { SwipeToDeleteRow } from '@/components/saved/SwipeToDeleteRow';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { Chip } from '@/components/ui/Chip';
import { Hold } from '@/constants/animations';

const UNDO_DURATION_MS = Hold.undo;

const SOURCE_CHIPS: { id: Exclude<SavedSourceFilter, 'all'>; label: string }[] = [
  { id: 'devotional', label: 'Devotional' },
  { id: 'bible', label: 'Bible' },
];
const TYPE_CHIPS: { id: Exclude<SavedTypeFilter, 'all'>; label: string }[] = [
  { id: 'highlights', label: 'Highlights' },
  { id: 'notes', label: 'Notes' },
  { id: 'bookmarks', label: 'Bookmarks' },
];

/**
 * Owns the delete → Undo queue for Journal › Saved. The hub renders the
 * toast (it must sit outside the scrolling list), so the hook is separate
 * from the list component.
 */
export function useSavedUndo() {
  const [actions, setActions] = useState<SavedUndoAction[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const removeHighlight = useUnfoldStore((s) => s.removeHighlight);
  const removeBibleHighlight = useUnfoldStore((s) => s.removeBibleHighlight);
  const removeBookmark = useUnfoldStore((s) => s.removeBookmark);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setActions([]);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const remove = useCallback(
    (entry: SavedEntry) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setActions((prev) => [...prev, { entry }]);
      if (entry.kind === 'bookmark') removeBookmark(entry.id);
      else if (entry.source === 'devotional') removeHighlight(entry.id);
      else removeBibleHighlight(entry.id);
      timerRef.current = setTimeout(() => setActions([]), UNDO_DURATION_MS);
    },
    [removeBookmark, removeHighlight, removeBibleHighlight],
  );

  const undo = useCallback(() => {
    if (actions.length === 0) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    useUnfoldStore.setState((state) => undoSavedDeletions(state, actions));
    setActions([]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [actions]);

  return {
    visible: actions.length > 0,
    message: savedUndoMessage(actions),
    duration: UNDO_DURATION_MS,
    remove,
    undo,
    dismiss,
  };
}

const itemCount = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

/**
 * One row that holds both filters. "All" clears them. A kind (Highlights) and
 * a source (Bible) can be on together, and tapping a chosen chip takes it off.
 * A choice that would lead to nothing is left out, and so is a source or kind
 * when everything saved shares it.
 */
function SavedFilterRow({
  source,
  type,
  total,
  counts,
  onChange,
}: {
  source: SavedSourceFilter;
  type: SavedTypeFilter;
  total: number;
  counts: SavedCounts;
  onChange: (source: SavedSourceFilter, type: SavedTypeFilter) => void;
}) {
  const unfiltered = source === 'all' && type === 'all';
  const selectedKey = source !== 'all' ? source : type;
  const rowRef = useRef<ScrollView>(null);
  const row = useRef({ x: 0, width: 0 });
  const chips = useRef<Record<string, { x: number; width: number }>>({});

  // A link can choose a filter that starts past the edge. Move only as far as
  // it takes to show the whole chip, so a tapped one stays under the finger.
  const reveal = useCallback((key: string) => {
    const target = chips.current[key];
    const { x, width } = row.current;
    if (!target || width === 0) return;
    const end = target.x + target.width + Spacing['6'];
    if (end > x + width) rowRef.current?.scrollTo({ x: end - width, animated: false });
    else if (target.x < x) rowRef.current?.scrollTo({ x: Math.max(0, target.x - Spacing['6']), animated: false });
  }, []);
  useEffect(() => reveal(selectedKey), [reveal, selectedKey]);

  const types = TYPE_CHIPS.filter(({ id }) => counts.byType[id] > 0 || type === id);
  const sources = SOURCE_CHIPS.filter(({ id }) => counts.bySource[id] > 0 || source === id);
  const chip = (key: string, label: string, count: number, selected: boolean, onPress: () => void) => (
    <View
      key={key}
      onLayout={({ nativeEvent: { layout } }) => {
        chips.current[key] = { x: layout.x, width: layout.width };
        if (key === selectedKey) reveal(key);
      }}
    >
      <Chip
        haptic={false}
        label={label}
        count={count}
        selected={selected}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${itemCount(count)}`}
        accessibilityState={{ selected }}
      />
    </View>
  );
  return (
    <MaskedView style={styles.filters} maskElement={FILTER_EDGE_FADE}>
      <ScrollView
        ref={rowRef}
        horizontal
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          row.current.x = nativeEvent.contentOffset.x;
        }}
        onLayout={({ nativeEvent }) => {
          row.current.width = nativeEvent.layout.width;
          reveal(selectedKey);
        }}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {chip('all', 'All', total, unfiltered, () => onChange('all', 'all'))}
        {types.length > 1 || type !== 'all'
          ? types.map(({ id, label }) =>
              chip(id, label, counts.byType[id], type === id, () => onChange(source, type === id ? 'all' : id)))
          : null}
        {sources.length > 1 || source !== 'all'
          ? sources.map(({ id, label }) =>
              chip(id, label, counts.bySource[id], source === id, () => onChange(source === id ? 'all' : id, type)))
          : null}
      </ScrollView>
    </MaskedView>
  );
}

// Only as wide as the gutter, so no chip is faded while the row is at rest.
const FILTER_EDGE_FADE = (
  <View style={{ flex: 1, flexDirection: 'row' }}>
    <LinearGradient style={{ width: Spacing['6'] }} colors={['transparent', Fixed.black]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} />
    <View style={{ flex: 1, backgroundColor: Fixed.black }} />
    <LinearGradient style={{ width: Spacing['6'] }} colors={[Fixed.black, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} />
  </View>
);

function emptyCopy(source: SavedSourceFilter, type: SavedTypeFilter, searching: boolean): { title: string; body: string } {
  if (searching) return { title: 'No matches', body: 'Try a different word or clear the search.' };
  if (type === 'bookmarks') return { title: 'No bookmarks yet.', body: 'Tap the bookmark icon while reading to save a passage here.' };
  if (type === 'notes') return { title: 'No notes yet.', body: 'Add a note to a Bible verse to save it here.' };
  if (source === 'bible') return { title: 'Nothing saved from the Bible yet.', body: 'Tap a verse in the Bible reader to highlight it.' };
  if (source === 'devotional') return { title: 'Nothing saved from devotionals yet.', body: 'Select text while reading to highlight it.' };
  return { title: 'Nothing saved yet.', body: 'Highlights, notes and bookmarks from your reading all land here.' };
}

/** What is saved, filtered: one source for Journal › Saved and the Saved page. */
export function useSavedList(searchQuery: string, initial?: { source?: SavedSourceFilter; type?: SavedTypeFilter }) {
  const highlights = useUnfoldStore((s) => s.highlights);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const [source, setSource] = useState<SavedSourceFilter>(initial?.source ?? 'all');
  const [type, setType] = useState<SavedTypeFilter>(initial?.type ?? 'all');

  const entries = useMemo(
    () => buildSavedEntries(highlights, bibleHighlights, bookmarks, devotionals),
    [highlights, bibleHighlights, bookmarks, devotionals],
  );
  const filter = useMemo(() => ({ source, type, query: searchQuery }), [source, type, searchQuery]);
  const visible = useMemo(() => filterSavedEntries(entries, filter), [entries, filter]);
  const counts = useMemo(() => countSavedEntries(entries, filter), [entries, filter]);
  const total = useMemo(
    () => filterSavedEntries(entries, { source: 'all', type: 'all', query: searchQuery }).length,
    [entries, searchQuery],
  );

  const setFilter = useCallback((nextSource: SavedSourceFilter, nextType: SavedTypeFilter) => {
    setSource(nextSource);
    setType(nextType);
  }, []);

  return { entries, visible, counts, total, source, type, setFilter };
}

type SavedList = ReturnType<typeof useSavedList>;

/** The filter row, left out while there is nothing to filter. */
export function SavedFilters({ list }: { list: SavedList }) {
  const { entries, source, type, total, counts, setFilter } = list;
  if (entries.length === 0) return null;
  return (
    <SavedFilterRow
      source={source}
      type={type}
      total={total}
      counts={counts}
      onChange={(nextSource, nextType) => {
        Haptics.selectionAsync();
        setFilter(nextSource, nextType);
      }}
    />
  );
}

export function SavedEmpty({ list, searching }: { list: SavedList; searching: boolean }) {
  const router = useRouter();
  const empty = emptyCopy(list.source, list.type, searching);
  const nothingSaved = list.entries.length === 0 && !searching;
  return (
    <EmptyState
      icon={searching ? MagnifyingGlassIcon : HighlighterIcon}
      title={empty.title}
      message={empty.body}
      actionLabel={nothingSaved ? 'Go to Today' : undefined}
      onAction={() => router.navigate('/(tabs)/(today)')}
      style={styles.empty}
    />
  );
}

/** A list this short leaves most of the page bare, so it says how to add more. */
const SHORT_LIST = 3;

/** How to save more, under a list with only a few things in it. */
export function SavedMoreHint({ list, searching }: { list: SavedList; searching: boolean }) {
  const { colors } = useTheme();
  const count = list.visible.length;
  if (searching || count === 0 || count > SHORT_LIST) return null;
  const hint = list.source === 'all' && list.type === 'all'
    ? 'Highlight a line or tap the bookmark while reading, and it lands here.'
    : emptyCopy(list.source, list.type, false).body;
  return <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>;
}

/** One saved thing: tap to go back to where it was saved, swipe to remove it. */
export const SavedEntryRow = memo(function SavedEntryRow({
  entry,
  onRemove,
  hostTab = '(today)',
}: {
  entry: SavedEntry;
  onRemove: (entry: SavedEntry) => void;
  /** The tab whose own reader opens, so Back returns to this list. */
  hostTab?: TabGroup;
}) {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const openSavedItem = useCallback(
    (item: SavedItem) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (item.source === 'devotional') {
        const h = item.raw as Highlight;
        router.push({
          pathname: resolveStackRoute(hostTab, 'reading'),
          params: { devotionalId: h.devotionalId, dayNumber: String(h.dayNumber), highlightId: h.id },
        });
        return;
      }
      const b = item.raw as BibleHighlight;
      router.push({
        pathname: '/(tabs)/(bible)/reader',
        params: {
          bookId: String(b.bookId),
          chapter: String(b.chapter),
          verse: String(b.verseStart),
          ...(item.kind === 'note' ? { openNote: 'true', noteId: b.id } : {}),
        },
      });
    },
    [hostTab, router],
  );

  const openBookmark = useCallback(
    (item: SavedBookmarkItem) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push({
        pathname: resolveStackRoute(hostTab, 'reading'),
        params: {
          devotionalId: item.raw.devotionalId,
          dayNumber: String(item.raw.dayNumber),
          bookmarkId: item.raw.id,
        },
      });
    },
    [hostTab, router],
  );

  const isBookmark = entry.kind === 'bookmark';
  return (
    <SwipeToDeleteRow
      accessibilityLabel={isBookmark ? bookmarkAccessibilityLabel(entry) : savedItemAccessibilityLabel(entry)}
      cardGap={SAVED_CARD_GAP}
      cardRadius={SAVED_CARD_RADIUS}
      onPress={() => (isBookmark ? openBookmark(entry) : openSavedItem(entry))}
      onDelete={() => onRemove(entry)}
    >
      {isBookmark ? (
        <BookmarkRow item={entry} colors={colors} onPress={openBookmark} accessibilityElementsHidden />
      ) : (
        <SavedRow item={entry} colors={colors} isDark={isDark} onPress={openSavedItem} accessibilityElementsHidden />
      )}
    </SwipeToDeleteRow>
  );
});

interface SavedSegmentProps {
  searchQuery: string;
  onRemove: (entry: SavedEntry) => void;
}

/**
 * Journal › Saved. Rendered inside the hub's list header (the hub's FlatList
 * is typed over notebook notes), so rows here are not virtualized; saved
 * collections are small and rows are memoised.
 */
export const SavedSegment = memo(function SavedSegment({ searchQuery, onRemove }: SavedSegmentProps) {
  const list = useSavedList(searchQuery);
  return (
    <View style={styles.container}>
      <SavedFilters list={list} />
      {list.visible.length === 0 ? (
        <SavedEmpty list={list} searching={searchQuery.trim().length > 0} />
      ) : (
        list.visible.map((entry) => <SavedEntryRow key={savedEntryKey(entry)} entry={entry} onRemove={onRemove} />)
      )}
      <SavedMoreHint list={list} searching={searchQuery.trim().length > 0} />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: Spacing['6'] },
  // The row runs to both screen edges, and a chip fades as it leaves.
  filters: { marginHorizontal: -Spacing['6'], marginBottom: Spacing['4'] },
  chipRow: { gap: Spacing['2'], paddingHorizontal: Spacing['6'] },
  hint: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    textAlign: 'center',
    paddingHorizontal: Spacing['6'],
    paddingVertical: Spacing['6'],
  },
  empty: { paddingVertical: Spacing[12] },
});
