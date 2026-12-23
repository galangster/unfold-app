import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { HighlighterIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize } from '@/constants/spacing';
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
import { SwipeToDeleteRow } from '@/components/saved/SwipeToDeleteRow';
import { Button } from '@/components/ui/Button';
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
  const types = TYPE_CHIPS.filter(({ id }) => counts.byType[id] > 0 || type === id);
  const sources = SOURCE_CHIPS.filter(({ id }) => counts.bySource[id] > 0 || source === id);
  const chip = (key: string, label: string, count: number, selected: boolean, onPress: () => void) => (
    <Chip
      key={key}
      haptic={false}
      label={label}
      count={count}
      selected={selected}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${itemCount(count)}`}
      accessibilityState={{ selected }}
    />
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filters}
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
  );
}

function emptyCopy(source: SavedSourceFilter, type: SavedTypeFilter, searching: boolean): { title: string; body: string } {
  if (searching) return { title: 'No matches', body: 'Try a different word or clear the search.' };
  if (type === 'bookmarks') return { title: 'No bookmarks yet.', body: 'Tap the bookmark icon while reading to save a passage here.' };
  if (type === 'notes') return { title: 'No notes yet.', body: 'Add a note to a Bible verse to save it here.' };
  if (source === 'bible') return { title: 'Nothing saved from the Bible yet.', body: 'Tap a verse in the Bible reader to highlight it.' };
  if (source === 'devotional') return { title: 'Nothing saved from devotionals yet.', body: 'Select text while reading to highlight it.' };
  return { title: 'Nothing saved yet.', body: 'Highlights, notes and bookmarks from your reading all land here.' };
}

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
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const highlights = useUnfoldStore((s) => s.highlights);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const [source, setSource] = useState<SavedSourceFilter>('all');
  const [type, setType] = useState<SavedTypeFilter>('all');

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

  const changeFilter = useCallback((nextSource: SavedSourceFilter, nextType: SavedTypeFilter) => {
    Haptics.selectionAsync();
    setSource(nextSource);
    setType(nextType);
  }, []);

  const openSavedItem = useCallback(
    (item: SavedItem) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  const searching = searchQuery.trim().length > 0;
  const empty = emptyCopy(source, type, searching);

  return (
    <View style={styles.container}>
      {entries.length > 0 && (
        <SavedFilterRow source={source} type={type} total={total} counts={counts} onChange={changeFilter} />
      )}

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.inputBackground }]}>
            <HighlighterIcon size={IconSize['3xl']} color={colors.accent} weight="light" style={{ opacity: 0.5 }} />
          </View>
          <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.text }]}>{empty.title}</Text>
          <Text style={[styles.emptyBody, { color: colors.textMuted }]}>{empty.body}</Text>
          {entries.length === 0 && !searching ? (
            <Button label="Go to Today" onPress={() => router.navigate('/(tabs)/(today)')} style={styles.emptyAction} />
          ) : null}
        </View>
      ) : (
        visible.map((entry) =>
          entry.kind === 'bookmark' ? (
            <SwipeToDeleteRow
              key={savedEntryKey(entry)}
              accessibilityLabel={bookmarkAccessibilityLabel(entry)}
              cardGap={SAVED_CARD_GAP}
              cardRadius={SAVED_CARD_RADIUS}
              onPress={() => openBookmark(entry)}
              onDelete={() => onRemove(entry)}
            >
              <BookmarkRow item={entry} colors={colors} onPress={openBookmark} accessibilityElementsHidden />
            </SwipeToDeleteRow>
          ) : (
            <SwipeToDeleteRow
              key={savedEntryKey(entry)}
              accessibilityLabel={savedItemAccessibilityLabel(entry)}
              cardGap={SAVED_CARD_GAP}
              cardRadius={SAVED_CARD_RADIUS}
              onPress={() => openSavedItem(entry)}
              onDelete={() => onRemove(entry)}
            >
              <SavedRow item={entry} colors={colors} isDark={isDark} onPress={openSavedItem} accessibilityElementsHidden />
            </SwipeToDeleteRow>
          ),
        )
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: Spacing['6'] },
  // The row runs to both screen edges, so a cut-off chip shows there is more.
  filters: { marginHorizontal: -Spacing['6'], marginBottom: Spacing['4'] },
  chipRow: { gap: Spacing['2'], paddingHorizontal: Spacing['6'] },
  empty: { alignItems: 'center', paddingVertical: Spacing[12], paddingHorizontal: Spacing['6'] },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['5'],
  },
  emptyTitle: { fontFamily: FontFamily.display, fontSize: FontSize.xl, marginBottom: Spacing['2'], textAlign: 'center' },
  emptyAction: { marginTop: Spacing['6'] },
  emptyBody: { fontFamily: FontFamily.ui, fontSize: FontSize.subhead, lineHeight: Leading[22], textAlign: 'center' },
});
