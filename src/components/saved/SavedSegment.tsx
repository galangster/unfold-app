import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { HighlighterIcon } from '@/components/icons';
import { Fixed } from '@/constants/colors';
import { Spacing, Page } from '@/constants/spacing';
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
import { WayBackRow } from '@/components/WayBackRow';
import { EVERYTHING_SAVED, type SavedFrom, type SavedLink } from '@/lib/saved-link';
import { wayBackTo } from '@/lib/way-back';
import { SwipeToDeleteRow } from '@/components/saved/SwipeToDeleteRow';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { Chip } from '@/components/ui/Chip';
import { Hold } from '@/constants/animations';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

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
    Touch.success();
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

function emptyCopy(source: SavedSourceFilter, type: SavedTypeFilter): { title: string; body: string } {
  if (type === 'bookmarks') return { title: 'No bookmarks yet.', body: 'Tap the bookmark while reading.' };
  if (type === 'notes') return { title: 'No notes yet.', body: 'Tap a verse in the Bible to add one.' };
  if (source === 'bible') return { title: 'Nothing saved yet', body: 'Tap a verse to highlight it.' };
  if (source === 'devotional') return { title: 'Nothing saved yet', body: 'Hold a line to highlight it.' };
  return { title: 'Nothing saved yet', body: 'Hold a line while reading to save it.' };
}

/** What is saved, filtered: starting from what a link asked for. */
function useSavedList(link: Pick<SavedLink, 'source' | 'type'>) {
  const highlights = useUnfoldStore((s) => s.highlights);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const [source, setSource] = useState(link.source);
  const [type, setType] = useState(link.type);

  const entries = useMemo(
    () => buildSavedEntries(highlights, bibleHighlights, bookmarks, devotionals),
    [highlights, bibleHighlights, bookmarks, devotionals],
  );
  const filter = useMemo(() => ({ source, type }), [source, type]);
  const visible = useMemo(() => filterSavedEntries(entries, filter), [entries, filter]);
  const counts = useMemo(() => countSavedEntries(entries, filter), [entries, filter]);

  const setFilter = useCallback((nextSource: SavedSourceFilter, nextType: SavedTypeFilter) => {
    setSource(nextSource);
    setType(nextType);
  }, []);

  // A second link while the list is open.
  useEffect(() => setFilter(link.source, link.type), [link, setFilter]);

  return { entries, visible, counts, source, type, setFilter };
}

type SavedList = ReturnType<typeof useSavedList>;

/** The filter row, left out while there is nothing to filter. */
function SavedFilters({ list }: { list: SavedList }) {
  const { entries, source, type, counts, setFilter } = list;
  if (entries.length === 0) return null;
  return (
    <SavedFilterRow
      source={source}
      type={type}
      total={entries.length}
      counts={counts}
      onChange={(nextSource, nextType) => {
        Touch.select();
        setFilter(nextSource, nextType);
      }}
    />
  );
}

function SavedEmpty({ list }: { list: SavedList }) {
  const router = useRouter();
  const empty = emptyCopy(list.source, list.type);
  const nothingSaved = list.entries.length === 0;
  return (
    <EmptyState
      icon={HighlighterIcon}
      title={empty.title}
      message={empty.body}
      actionLabel={nothingSaved ? 'Open today’s reading' : undefined}
      onAction={() => router.navigate('/(tabs)/(today)')}
      style={styles.empty}
    />
  );
}

/** A list this short leaves most of the page bare, so it says how to add more. */
const SHORT_LIST = 3;

/** How to save more, under a list with only a few things in it. */
function SavedMoreHint({ list }: { list: SavedList }) {
  const { colors } = useTheme();
  const count = list.visible.length;
  if (count === 0 || count > SHORT_LIST) return null;
  const hint = list.source === 'all' && list.type === 'all'
    ? 'Highlight a line or tap the bookmark while reading, and it lands here.'
    : emptyCopy(list.source, list.type).body;
  return <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>;
}

/** One saved thing: tap to go back to where it was saved, swipe to remove it. */
export const SavedEntryRow = memo(function SavedEntryRow({
  entry,
  onRemove,
  query,
}: {
  entry: SavedEntry;
  onRemove: (entry: SavedEntry) => void;
  /** What was searched for, lit where it stands. */
  query?: string;
}) {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const openSavedItem = useCallback(
    (item: SavedItem) => {
      Touch.tap();
      if (item.source === 'devotional') {
        const h = item.raw as Highlight;
        router.push({
          pathname: '/(tabs)/(today)/reading',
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
    [router],
  );

  const openBookmark = useCallback(
    (item: SavedBookmarkItem) => {
      Touch.tap();
      router.push({
        pathname: '/(tabs)/(today)/reading',
        params: {
          devotionalId: item.raw.devotionalId,
          dayNumber: String(item.raw.dayNumber),
          bookmarkId: item.raw.id,
        },
      });
    },
    [router],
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
        <BookmarkRow item={entry} colors={colors} query={query} onPress={openBookmark} accessibilityElementsHidden />
      ) : (
        <SavedRow item={entry} colors={colors} isDark={isDark} query={query} onPress={openSavedItem} accessibilityElementsHidden />
      )}
    </SwipeToDeleteRow>
  );
});

/** The reading a link here came from, one tap away, since the Journal has no back of its own. */
function BackToReading({ from, onUsed }: { from: SavedFrom; onUsed?: () => void }) {
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const to = useMemo(() => wayBackTo(from, devotionals), [from, devotionals]);
  return to ? <WayBackRow to={to} onUsed={onUsed} style={styles.wayBack} /> : null;
}

interface SavedSegmentProps {
  /** The filter a link asked for. */
  link?: Pick<SavedLink, 'source' | 'type'>;
  /** The reading the reader left for Saved, which a row leads back to. */
  from?: SavedFrom;
  /** The reader took that way back. */
  onWentBack?: () => void;
  onRemove: (entry: SavedEntry) => void;
}

/**
 * Journal › Saved. Rendered inside the hub's list header (the hub's FlatList
 * holds notes and search results), so rows here are not virtualized; saved
 * collections are small and rows are memoised.
 */
export const SavedSegment = memo(function SavedSegment({ link = EVERYTHING_SAVED, from, onWentBack, onRemove }: SavedSegmentProps) {
  const list = useSavedList(link);
  return (
    <View style={styles.container}>
      {from ? <BackToReading from={from} onUsed={onWentBack} /> : null}
      <SavedFilters list={list} />
      {list.visible.length === 0 ? (
        <SavedEmpty list={list} />
      ) : (
        list.visible.map((entry) => <SavedEntryRow key={savedEntryKey(entry)} entry={entry} onRemove={onRemove} />)
      )}
      <SavedMoreHint list={list} />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: Page.gutter },
  // The row runs to both screen edges, and a chip fades as it leaves.
  filters: { marginHorizontal: -Spacing['6'], marginBottom: Spacing['4'] },
  chipRow: { gap: Spacing['2'], paddingHorizontal: Page.gutter },
  wayBack: { marginBottom: Spacing['4'] },
  hint: {
    ...Type.read.text.sm,
    textAlign: 'center',
    paddingHorizontal: Page.gutter,
    paddingVertical: Spacing['6'],
  },
  empty: { paddingVertical: Spacing[12] },
});
