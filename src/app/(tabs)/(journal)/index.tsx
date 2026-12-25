import { Arrive } from '@/lib/arrive';
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  View,
  FlatList,
  ListRenderItemInfo,
  TextInput,
  StyleSheet,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  runOnJS,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  useReducedMotion,
} from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Gesture, GestureDetector, Directions } from 'react-native-gesture-handler';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  PencilSimpleIcon,
  BookOpenIcon,
  CalendarIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  NotepadIcon,
  CaretRightIcon,
  FolderSimplePlusIcon,
  TrashIcon,
} from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Page, Layer, Reach } from '@/constants/spacing';
import { elevated, Glow } from '@/constants/shadows';
import { PRESS_SCALE, Hold, Delay, Duration, Ease, Move } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { flushUnfoldStorePersist, useUnfoldStore, type BibleHighlight, type Note, type NoteFolder } from '@/lib/store';
import { formatScriptureReference } from '@/lib/bible-constants';
import { useUIState } from '@/lib/ui-state';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { SwipeableNoteCard } from '@/components/notebook/SwipeableNoteCard';
import { FolderChips, type FolderChipAction } from '@/components/notebook/FolderChips';
import { CreateFolderSheet } from '@/components/notebook/CreateFolderSheet';
import { MoveFolderSheet } from '@/components/notebook/MoveFolderSheet';
import { Toast } from '@/components/ui/Toast';
import { SavedSegment, useSavedUndo } from '@/components/saved/SavedSegment';
import { shareNote } from '@/lib/share-note';
import { hasMeaningfulNoteContent, noteText, plainNoteWords } from '@/lib/note-html';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { Sheet } from '@/components/ui';
import { ActionRow, useChoiceAfterClose } from '@/components/ui/ActionRow';
import { useCreationGate } from '@/hooks/useCreationGate';
import { prepareJournalFolderDelete } from '@/lib/journal-folder-delete';
import { undoJournalDeletions, type JournalUndoAction } from '@/lib/journal-undo';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { logger } from '@/lib/logger';
import {
  buildJournalMonthMarkers,
  sortJournalItemsByDateDescending,
  type JournalMonthMarker,
} from '@/lib/journal-month-groups';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EntryRow } from '@/components/journal/EntryRow';
import { LookBackCard } from '@/components/journal/LookBackCard';
import { OpenPage } from '@/components/journal/OpenPage';
import { WrittenWeek } from '@/components/journal/WrittenWeek';
import { WayBackRow } from '@/components/WayBackRow';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useHeldWhileAway } from '@/hooks/useHeldWhileAway';
import { isFromToday, lastSevenDays, partOfDay, pickLookBack, type WrittenDay } from '@/lib/journal-days';
import { pageHref, pageTitle } from '@/lib/journal-pages';
import { entryTexts, entryWords } from '@/lib/journal-words';
import { drainSyncOutbox } from '@/lib/sync-outbox';
import { SideRailAmbient } from '@/components/SideRail';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Touch } from '@/lib/haptics';

type Segment = 'reflections' | 'notebook' | 'saved';

const SEGMENTS: { id: Segment; label: string }[] = [
  { id: 'reflections', label: 'Reflections' },
  { id: 'notebook', label: 'Notebook' },
  { id: 'saved', label: 'Saved' },
];

function isSegment(value: unknown): value is Segment {
  return SEGMENTS.some((segment) => segment.id === value);
}

const JOURNAL_UNDO_MS = Hold.undo;
const JOURNAL_SWIPE_ACTIVE_OFFSET = 18;

// Stable empty list for the reflections segment — the notebook rows are the
// only virtualized data (WR-24).
const EMPTY_NOTES: Note[] = [];
const JOURNAL_SWIPE_FAIL_OFFSET_Y = 32;
const JOURNAL_SWIPE_THRESHOLD = 72;
const JOURNAL_SWIPE_VELOCITY = 520;
const JOURNAL_SWIPE_MAX_TRANSLATE = 24;
const JOURNAL_SWIPE_RESET_CONFIG = {
  duration: Duration.instant,
  easing: Ease.out,
};
const JOURNAL_SWIPE_DIRECTION_LIMIT = 100_000;

const ENTRIES_AT_ONCE = 24;
/** What the page asks when the day has no question of its own. */
const OPEN_PROMPT = 'What do you want to keep from today?';

function JournalMonthHeader({ marker }: { marker: JournalMonthMarker }) {
  const { colors } = useTheme();
  return (
    <View style={archiveStyles.monthHeader} accessibilityRole="header">
      <Text accessibilityRole="header" style={[archiveStyles.monthTitle, { color: colors.text }]}>{marker.label}</Text>
      <Text style={[archiveStyles.monthCount, { color: colors.textMuted }]}>
        {marker.countLabel}
      </Text>
    </View>
  );
}

function JournalNoResults({ message, onClear }: { message: string; onClear: () => void }) {
  return (
    <EmptyState icon={MagnifyingGlassIcon} title="No matches" message={message} style={mainStyles.empty}>
      <Button
        variant="secondary"
        label="Clear search"
        accessibilityLabel="Clear journal search"
        onPress={onClear}
        style={mainStyles.clearSearch}
      />
    </EmptyState>
  );
}

// ============================================================================
// Notebook Empty State
// ============================================================================

interface NotebookEmptyStateProps {
  onCreateNote: () => void;
}

function NotebookEmptyState({ onCreateNote }: NotebookEmptyStateProps) {
  const reducedMotion = useReducedMotion();

  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.page(Delay.xs)}
    >
      <OpenPage
        when="New note"
        prompt="What do you want to keep?"
        onAnswer={onCreateNote}
        answerLabel="Write a note"
        words=""
        alone
        onWrite={onCreateNote}
        writeLabel="Write a note"
      />
    </Animated.View>
  );
}

// ============================================================================
// Verse Note Search Result (read-only bridge row)
// ============================================================================

interface VerseNoteResultCardProps {
  highlight: BibleHighlight;
  onPress: (highlight: BibleHighlight) => void;
}

/**
 * Read-only search result for a Bible verse note (`bibleHighlights[].note`).
 * Verse notes live in the Bible reader, not the Notebook, so the row carries
 * a distinct affordance — book icon + verse reference — and tapping deep-links
 * to the chapter instead of opening a Notebook editor.
 */
function VerseNoteResultCard({ highlight, onPress }: VerseNoteResultCardProps) {
  const { colors, isDark } = useTheme();
  const reference = formatScriptureReference(
    highlight.bookName,
    highlight.chapter,
    highlight.verseStart,
    highlight.verseEnd,
  );

  const handlePress = useCallback(() => {
    Touch.tap();
    onPress(highlight);
  }, [highlight, onPress]);

  return (
    <PressFade
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Verse note on ${reference}: ${highlight.note ?? ''}`}
      accessibilityHint="Opens this chapter in the Bible reader"
    >
      <View
        style={[
          verseNoteStyles.card, elevated('sm', isDark),
          {
            backgroundColor: colors.backgroundElevated,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={verseNoteStyles.referenceRow}>
          <BookOpenIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.base} />
          <Text
            style={[verseNoteStyles.reference, { color: colors.accent }]}
            numberOfLines={1}
          >
            {reference}
          </Text>
        </View>
        <Text
          style={[verseNoteStyles.note, { color: colors.text }]}
          numberOfLines={2}
        >
          {highlight.note}
        </Text>
        {highlight.text ? (
          <Text
            style={[verseNoteStyles.verseText, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {highlight.text}
          </Text>
        ) : null}
      </View>
    </PressFade>
  );
}

const verseNoteStyles = StyleSheet.create({
  card: {
    borderRadius: Corner.card,
    padding: Spacing['4'],
    marginBottom: Spacing['2.5'],
    borderWidth: Stroke.line,
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    marginBottom: Spacing['1.5'],
  },
  reference: {
    flex: 1,
    ...Type.line.medium.xs,
  },
  note: {
    ...Type.read.text.footnote,
    marginBottom: Spacing['2'],
  },
  verseText: {
    ...Type.read.text.xs,
  },
});

// ============================================================================
// Floating Action Button
// ============================================================================

interface FABProps {
  onPress: () => void;
  visible: boolean;
  tabBarHeight: number;
}

function FloatingActionButton({ onPress, visible, tabBarHeight }: FABProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(visible ? 1 : 0);

  // Animate visibility. Keep shared-value writes out of render (same rule the
  // sibling SegmentedControl follows): a write from the render body is a side
  // effect React may run twice or discard, and Reanimated warns about it.
  const prevVisible = useRef(visible);
  useEffect(() => {
    if (prevVisible.current !== visible) {
      if (reducedMotion) {
        translateY.value = 0;
        opacity.value = visible ? 1 : 0;
      } else {
        translateY.value = withTiming(visible ? 0 : 12, Move.arrive);
        opacity.value = withTiming(visible ? 1 : 0, Move.arrive);
      }
      prevVisible.current = visible;
    }
  }, [opacity, reducedMotion, translateY, visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
  }));

  const handlePressIn = useCallback(() => {
    scale.value = withTiming(PRESS_SCALE, Move.answer);
  }, [scale]);

  const handlePressOut = useCallback(() => {
    scale.value = withTiming(1.0, Move.leave);
  }, [scale]);

  const handlePress = useCallback(() => {
    Touch.press();
    onPress();
  }, [onPress]);

  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.soft(Delay.md)}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        fabStyles.container,
        {
          bottom: tabBarHeight + 24,
          right: FAB_EDGE_OFFSET + insets.right,
          backgroundColor: colors.accent,
          shadowColor: colors.accent,
        },
        animatedStyle,
      ]}
    >
      <PressFade
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={PressOpacity.none}
        hitSlop={Spacing['0.5']}
        accessibilityRole="button"
        accessibilityLabel="Create new note"
        style={fabStyles.touchable}
      >
        <PlusIcon size={IconSize['2xl']} color={colors.background} weight={IconWeight.small} />
      </PressFade>
    </Animated.View>
  );
}

// Absolute children ignore the SafeAreaView padding, so the side inset is added here.
const FAB_EDGE_OFFSET = 24;

const fabStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    width: Size.field,
    height: Size.field,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    ...Glow.action,
    zIndex: Layer.float,
  },
  touchable: {
    width: Size.field,
    height: Size.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// ============================================================================
// Folder Actions Sheet (#12 — replaces the stock OS long-press Alert)
// ============================================================================

interface FolderActionsSheetProps {
  visible: boolean;
  folderName: string;
  startRenaming?: boolean;
  onClose: () => void;
  onRename: (newName: string) => void;
  onAddSubfolder: () => void;
  onDelete: () => void;
}

/**
 * Branded bottom sheet for folder long-press actions (rename / add subfolder /
 * delete). Replaces the stock OS long-press alert (whose inline rename prompt
 * was iOS-only) so the rename flow works on Android too. Reuses the shared
 * `Sheet` primitive — same anatomy as the New Folder sheet one surface away.
 */
function FolderActionsSheet({
  visible,
  folderName,
  startRenaming = false,
  onClose,
  onRename,
  onAddSubfolder,
  onDelete,
}: FolderActionsSheetProps) {
  const { colors } = useTheme();
  const { handleClosed, choose } = useChoiceAfterClose(onClose);
  const renameInputRef = useRef<TextInput>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(folderName);

  // Reset local state whenever the sheet opens for a (possibly different) folder.
  useEffect(() => {
    if (visible) {
      setIsRenaming(startRenaming);
      setDraftName(folderName);
    }
  }, [visible, folderName, startRenaming]);

  const isRenameEnabled = draftName.trim().length > 0;

  const handleStartRename = useCallback(() => {
    Touch.tap();
    setIsRenaming(true);
    setTimeout(() => renameInputRef.current?.focus(), 120);
  }, []);

  useEffect(() => {
    if (visible && startRenaming) {
      setTimeout(() => renameInputRef.current?.focus(), 120);
    }
  }, [visible, startRenaming]);

  const handleSubmitRename = useCallback(() => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    onRename(trimmed);
  }, [draftName, onRename]);

  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={24}>
      {(dismiss) => (<>
      {/* Header — folder name (branded, no platform chrome) */}
      <Text
        accessibilityRole="header"
        style={[folderSheetStyles.title, { color: colors.text }]}
        numberOfLines={1}
      >
        {folderName}
      </Text>

      {isRenaming ? (
        <View style={folderSheetStyles.renameRow}>
          <Input
            ref={renameInputRef}
            testID="folder-rename-input"
            value={draftName}
            onChangeText={setDraftName}
            placeholder="Folder name"
            autoCapitalize="sentences"
            autoCorrect={false}
            returnKeyType="done"
            maxLength={40}
            onSubmitEditing={handleSubmitRename}
            accessibilityLabel="Rename folder"
            accessibilityHint="Edit the folder name, then tap the save button"
            wrapperStyle={folderSheetStyles.renameInput}
          />
          <Button
            onPress={handleSubmitRename}
            disabled={!isRenameEnabled}
            label="Save"
            accessibilityLabel="Save folder name"
          />
        </View>
      ) : (
        <>
          <ActionRow Icon={PencilSimpleIcon} title="Rename" onPress={handleStartRename} />
          <ActionRow Icon={FolderSimplePlusIcon} title="Add subfolder" onPress={choose(dismiss, onAddSubfolder)} />
          <ActionRow Icon={TrashIcon} title="Delete folder" destructive onPress={choose(dismiss, onDelete)} />
        </>
      )}
      </>)}
    </Sheet>
  );
}

const folderSheetStyles = StyleSheet.create({
  title: {
    ...Typography.sheetTitle,
    marginBottom: Spacing['4'],
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  renameInput: { flex: 1 },
});

// ============================================================================
// Main Journal Hub Screen
// ============================================================================

export default function JournalHubScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const journalFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const ambientPlayerPadding = useAmbientPlayerScrollPadding(100);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const notes = useUnfoldStore((s) => s.notes);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const deletedNotesCount = useUnfoldStore((s) => s.deletedNotes.length);
  const deleteNote = useUnfoldStore((s) => s.deleteNote);

  const { policy, gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();

  const folders = useUnfoldStore((s) => s.folders);
  const addFolder = useUnfoldStore((s) => s.addFolder);
  const updateFolder = useUnfoldStore((s) => s.updateFolder);
  const storeDeleteFolder = useUnfoldStore((s) => s.deleteFolder);
  const moveNoteToFolder = useUnfoldStore((s) => s.moveNoteToFolder);
  const reorderFolders = useUnfoldStore((s) => s.reorderFolders);

  const getDescendantFolderIds = useUnfoldStore((s) => s.getDescendantFolderIds);
  // `at` is a nonce from the Today › Saved tile so a repeat tap re-selects
  // the segment even though the tab root stays mounted with the same params.
  const params = useLocalSearchParams<{ segment?: string; at?: string }>();
  const [activeSegment, setActiveSegment] = useState<Segment>(() =>
    isSegment(params.segment) ? params.segment : 'reflections',
  );
  useEffect(() => {
    if (isSegment(params.segment)) setActiveSegment(params.segment);
  }, [params.segment, params.at]);
  // Search is per segment: a Notebook query must not empty the Saved list.
  useEffect(() => {
    setSearchQuery('');
  }, [activeSegment]);
  const savedUndo = useSavedUndo();
  const savedCount = useUnfoldStore(
    (s) => s.highlights.length + s.bibleHighlights.length + s.bookmarks.length,
  );
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);
  // Kept apart from the folders, which a note is made in.
  const [favoritesChosen, setFavoritesChosen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [fabVisible, setFabVisible] = useState(true);

  // Generalized undo state — supports both note and folder deletion
  const [undoActions, setUndoActions] = useState<JournalUndoAction[]>([]);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Folder sheet state
  const [showCreateFolderSheet, setShowCreateFolderSheet] = useState(false);
  const [showMoveFolderSheet, setShowMoveFolderSheet] = useState(false);
  const [noteToMove, setNoteToMove] = useState<Note | null>(null);

  // Folder long-press actions sheet (#12 — branded replacement for the OS Alert)
  const [folderForActions, setFolderForActions] = useState<NoteFolder | null>(null);
  const [folderActionsStartRenaming, setFolderActionsStartRenaming] = useState(false);

  // Take the lamp away when any sheet is open so it doesn't show through the Modal
  const setTabBarHidden = useUIState((s) => s.setTabBarHidden);
  const anySheetOpen = showCreateFolderSheet || showMoveFolderSheet || folderForActions !== null;
  useEffect(() => {
    setTabBarHidden(anySheetOpen, 'instant');
    // Only a bar put away here: the Journal may leave from under another page.
    if (anySheetOpen) return () => setTabBarHidden(false, 'instant');
  }, [anySheetOpen, setTabBarHidden]);

  const lastScrollY = useRef(0);
  const tabBarHeight = useTabBarContentHeight() + insets.bottom;

  const currentDevotional = devotionals.find((d) => d.id === currentDevotionalId);

  const currentDayData = useMemo(() => {
    if (!currentDevotional) return null;
    // For reflections, show the most recently completed day (not the next day).
    // After completing Day 1, currentDay advances to 2 but the user should
    // reflect on Day 1, not Day 2.
    const lastCompletedDay = currentDevotional.days
      .filter((d) => d.isRead)
      .sort((a, b) => b.dayNumber - a.dayNumber)[0];
    return (
      lastCompletedDay ??
      currentDevotional.days.find(
        (d) => d.dayNumber === currentDevotional.currentDay,
      ) ?? null
    );
  }, [currentDevotional]);

  const reflectionQuestions = useMemo(() => {
    if (!currentDayData?.reflectionQuestions?.length) return [];
    return currentDayData.reflectionQuestions;
  }, [currentDayData]);

  // Use currentDayData.dayNumber (last completed day) NOT currentDevotional.currentDay
  // (which is the NEXT day after advancement). Questions come from currentDayData,
  // so answers must be looked up from the same day.
  const todayEntry = useMemo(() => {
    if (!currentDevotional || !currentDayData) return null;
    return (
      journalEntries.find(
        (e) =>
          e.devotionalId === currentDevotional.id &&
          e.dayNumber === currentDayData.dayNumber,
      ) ?? null
    );
  }, [currentDevotional, currentDayData, journalEntries]);

  // Count answered reflections — counts ALL non-empty question responses,
  // not just those matching the original reflectionQuestions strings
  // (Go Deeper may generate AI follow-up questions with different text)
  const answeredReflectionCount = useMemo(() => {
    if (!todayEntry?.questionResponses) return 0;
    return todayEntry.questionResponses.filter(
      (qr) => qr.response.trim().length > 0,
    ).length;
  }, [todayEntry]);

  // Same day as todayEntry and the questions above. currentDay has already
  // advanced to the next day, whose entry never exists yet.
  const todayWords = todayEntry ? entryWords(todayEntry) : '';

  const firstUnansweredQuestion = useMemo(() => {
    if (!reflectionQuestions.length) return null;
    // If the user has answered at least as many questions as there are
    // reflection questions, consider them all done
    if (answeredReflectionCount >= reflectionQuestions.length) return null;
    // Find the first original question that isn't yet answered by exact match
    // (for the preview text on the card)
    const answeredQuestionTexts = new Set(
      (todayEntry?.questionResponses ?? [])
        .filter((qr) => qr.response.trim().length > 0)
        .map((qr) => qr.question),
    );
    for (let i = 0; i < reflectionQuestions.length; i++) {
      if (!answeredQuestionTexts.has(reflectionQuestions[i])) {
        return { question: reflectionQuestions[i], index: i };
      }
    }
    return null;
  }, [reflectionQuestions, answeredReflectionCount, todayEntry]);

  // ---- Notebook data ----
  // Plain-text haystack per note, rebuilt only when the notes change. Note
  // content is stored as editor HTML, so searching it raw matched the markup
  // ("div", "h2", "br") on every note instead of what the user wrote.
  const noteSearchText = useMemo(() => {
    const byId = new Map<string, string>();
    for (const n of notes) {
      byId.set(
        n.id,
        [n.title, plainNoteWords(n.content), ...n.tags, ...n.scriptureRefs.map((r) => r.reference)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      );
    }
    return byId;
  }, [notes]);

  /** Before the first note, the empty page's own button is the one way to begin. */
  const notebookUntouched = notes.length === 0 && folders.length === 0;

  // Search looks through the whole notebook, whichever folder it was opened from.
  const openFolderId = showSearch ? null : activeFolderId;
  const hasFavorites = notes.some((note) => note.isFavorite);
  const favoritesOnly = favoritesChosen && !showSearch;
  // Without a star left, the list is whole again and stays so.
  if (favoritesChosen && !hasFavorites) setFavoritesChosen(false);
  const foldersById = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);

  const shownQuery = showSearch ? searchQuery.trim() : '';

  const filteredNotes = useMemo(() => {
    let filtered = [...notes];

    // Folder filter — direct children only (not descendant subfolders)
    if (openFolderId !== null) {
      filtered = filtered.filter((n) => n.folderId === openFolderId);
    } else if (favoritesOnly) {
      filtered = filtered.filter((n) => n.isFavorite);
    }

    // Search filter (applies to both segments when active)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((n) => noteSearchText.get(n.id)?.includes(query) ?? false);
    }

    // Sort by updatedAt descending
    return sortJournalItemsByDateDescending(filtered, (note) => note.updatedAt);
  }, [notes, openFolderId, favoritesOnly, searchQuery, noteSearchText]);

  // ---- Verse notes matching Notebook search (read-only bridge rows) ----
  // Bible verse notes live in `bibleHighlights[].note` — a separate system
  // from Notebook notes. Search surfaces them read-only; tapping deep-links
  // to the chapter in the Bible reader.
  const verseNoteMatches = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return [];
    return bibleHighlights
      .filter((h) => {
        const note = h.note?.trim();
        if (!note) return false;
        const reference = formatScriptureReference(
          h.bookName,
          h.chapter,
          h.verseStart,
          h.verseEnd,
        );
        return [note, h.text, reference]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt ?? b.createdAt).getTime() -
          new Date(a.updatedAt ?? a.createdAt).getTime(),
      );
  }, [bibleHighlights, searchQuery]);

  // ---- Reflections filtered entries ----
  const filteredEntries = useMemo(() => {
    const sorted = sortJournalItemsByDateDescending(journalEntries.filter((entry) => entryWords(entry)), (entry) => entry.createdAt);
    if (!searchQuery.trim()) return sorted;
    const query = searchQuery.toLowerCase().trim();
    return sorted.filter((entry) => {
      const devotional = devotionals.find((d) => d.id === entry.devotionalId);
      const day = devotional?.days.find(
        (d) => d.dayNumber === entry.dayNumber,
      );
      const searchableText = [
        ...entryTexts(entry),
        day?.title,
        devotional?.title,
        ...(entry.questionResponses?.map(({ question }) => question) ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchableText.includes(query);
    });
  }, [journalEntries, searchQuery, devotionals]);

  const noteMonthMarkers = useMemo(
    () => buildJournalMonthMarkers(filteredNotes, (note) => note.updatedAt, 'note'),
    [filteredNotes],
  );

  const reflectionMonthMarkers = useMemo(
    () => buildJournalMonthMarkers(filteredEntries, (entry) => entry.createdAt),
    [filteredEntries],
  );

  // A long journal draws its first pages at once and the older ones as the reader nears them.
  const [entriesShown, setEntriesShown] = useState(ENTRIES_AT_ONCE);
  const shownEntries = filteredEntries.slice(0, entriesShown);

  const focused = useIsFocused();
  const now = useCalendarNow();
  // What the open page is today. An entry written today shows its words. A day
  // that still asks something asks it. Otherwise the page is a new one: today's
  // note, or an empty page for one.
  const openPage = useMemo(() => {
    if (todayEntry && todayWords && isFromToday(todayEntry, now)) {
      const answered = reflectionQuestions.findIndex((question) => (
        todayEntry.questionResponses?.some((qr) => qr.question === question && qr.response.trim())
      ));
      // Words that answer a question open on that question.
      const question = answered >= 0 && !todayEntry.content.trim() ? answered : null;
      return { kind: 'entry' as const, words: todayWords, question };
    }
    if (currentDevotional && (firstUnansweredQuestion || !todayWords)) return { kind: 'day' as const, words: '' };
    const note = notes.find((written) => isFromToday({ createdAt: written.createdAt, updatedAt: written.createdAt }, now)
      && hasMeaningfulNoteContent({ title: written.title, html: written.content }));
    return { kind: 'note' as const, note, words: note ? noteText(note.content) || note.title : '' };
  }, [todayEntry, todayWords, now, reflectionQuestions, currentDevotional, firstUnansweredQuestion, notes]);
  // A page written on another screen lights up here once the reader is back to see it.
  const page = useHeldWhileAway(openPage, focused);
  const openQuestion = page.kind === 'day' ? firstUnansweredQuestion : null;
  const writtenDays = useHeldWhileAway(
    useMemo(() => lastSevenDays(journalEntries, notes, now), [journalEntries, notes, now]),
    focused,
  );
  const lookBack = useMemo(() => pickLookBack(journalEntries, notes, now), [journalEntries, notes, now]);

  // Writing that waited for a connection goes out, and what another phone wrote comes in.
  useEffect(() => {
    if (focused) void drainSyncOutbox();
  }, [focused]);

  // WR-07: search on the Reflections segment renders filteredEntries in
  // place of the browse sections (mirrors Notebook's search collapse).
  const isSearchingReflections = activeSegment === 'reflections' && searchQuery.trim().length > 0;

  // ---- Handlers ----
  const handleWriteToday = useCallback(() => {
    if (!currentDevotional) {
      logger.warn('[Journal] handleWriteToday with no current devotional');
      return;
    }
    Touch.press();
    // Navigate to the day being reflected on (last completed), not the next day
    const reflectionDay = currentDayData?.dayNumber ?? currentDevotional.currentDay;
    router.push({
      pathname: '/(tabs)/(journal)/entry',
      params: {
        devotionalId: currentDevotional.id,
        dayNumber: String(reflectionDay),
      },
    });
  }, [currentDevotional, currentDayData, router]);

  const handleQuestionTap = useCallback(
    (questionIndex: number) => {
      if (!currentDevotional) return;
      Touch.tap();
      // The index belongs to currentDayData's questions (the day being
      // reflected on), not to currentDay, which has already advanced.
      const reflectionDay = currentDayData?.dayNumber ?? currentDevotional.currentDay;
      router.push({
        pathname: '/(tabs)/(journal)/entry',
        params: {
          devotionalId: currentDevotional.id,
          dayNumber: String(reflectionDay),
          focusQuestion: String(questionIndex),
        },
      });
    },
    [currentDevotional, currentDayData, router],
  );

  const handleCreateNote = useCallback(() => {
    // While the subscription check has no answer, the page opens. Only a known "no" stops it.
    if (policy !== 'unknown' && !gate()) return;
    // The new note has no star, and the reader comes back to see it.
    setFavoritesChosen(false);
    router.push({
      pathname: '/(tabs)/(journal)/note-detail',
      params: {
        startEditing: 'true',
        ...(openFolderId ? { folderId: openFolderId } : {}),
      },
    });
  }, [router, openFolderId, gate, policy]);

  const handleOpenDay = useCallback(({ entryId, noteId }: WrittenDay) => {
    Touch.tap();
    if (entryId) router.push({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId } });
    else if (noteId) router.push({ pathname: '/(tabs)/(journal)/note-detail', params: { noteId } });
  }, [router]);

  const handleNotePress = useCallback(
    (note: Note) => {
      router.push({
        pathname: '/(tabs)/(journal)/note-detail',
        params: { noteId: note.id },
      });
    },
    [router],
  );

  const handleVerseNotePress = useCallback(
    (highlight: BibleHighlight) => {
      router.push({
        pathname: '/(tabs)/(bible)/reader',
        params: {
          bookId: String(highlight.bookId),
          chapter: String(highlight.chapter),
          verse: String(highlight.verseStart),
        },
      });
    },
    [router],
  );

  const handleNoteMove = useCallback((note: Note) => {
    setNoteToMove(note);
    setShowMoveFolderSheet(true);
  }, []);

  const handleMoveFolderSelect = useCallback(
    (folderId: string | null) => {
      if (!noteToMove) return;
      moveNoteToFolder(noteToMove.id, folderId);
      setNoteToMove(null);
      Touch.success();
    },
    [noteToMove, moveNoteToFolder],
  );

  // The note a new folder is being made for, when it is made while moving one.
  const noteForNewFolder = useRef<string | null>(null);

  const handleCreateFolderSubmit = useCallback(
    (name: string, color?: string, parentId?: string) => {
      if (!gate()) return;
      const folderId = addFolder(name, color, parentId);
      if (noteForNewFolder.current) moveNoteToFolder(noteForNewFolder.current, folderId);
      Touch.success();
    },
    [addFolder, gate, moveNoteToFolder],
  );

  // Track which parent folder we're creating a subfolder inside
  const [createFolderParent, setCreateFolderParent] = useState<{ id: string; name: string } | null>(null);

  // Open the branded folder-actions sheet (#12 — replaces the OS long-press Alert)
  const handleFolderLongPress = useCallback((folder: NoteFolder) => {
    Touch.tap();
    setFolderActionsStartRenaming(false);
    setFolderForActions(folder);
  }, []);

  const closeFolderActions = useCallback(() => {
    setFolderForActions(null);
    setFolderActionsStartRenaming(false);
  }, []);

  const handleFolderRename = useCallback(
    (newName: string) => {
      if (!folderForActions) return;
      if (!gate()) return;
      updateFolder(folderForActions.id, { name: newName });
      Touch.success();
      setFolderForActions(null);
      setFolderActionsStartRenaming(false);
    },
    [folderForActions, gate, updateFolder],
  );

  const handleFolderAddSubfolder = useCallback((folder: NoteFolder) => {
    if (!gate()) return;
    setCreateFolderParent({ id: folder.id, name: folder.name });
    setFolderForActions(null);
    setFolderActionsStartRenaming(false);
    setShowCreateFolderSheet(true);
  }, [gate]);

  const performFolderDelete = useCallback((folder: NoteFolder) => {
    setFolderForActions(null);
    setFolderActionsStartRenaming(false);

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);

    const plan = prepareJournalFolderDelete({
      folder,
      folders,
      notes,
      descendantFolderIds: getDescendantFolderIds(folder.id),
      activeFolderId,
      currentParentId,
    });

    setUndoActions((prev) => [...prev, plan.undoAction]);
    storeDeleteFolder(folder.id, false);
    Touch.press();

    if (plan.navigation.activeFolderId !== activeFolderId) {
      setActiveFolderId(plan.navigation.activeFolderId);
    }
    if (plan.navigation.currentParentId !== currentParentId) {
      setCurrentParentId(plan.navigation.currentParentId);
    }

    deleteTimerRef.current = setTimeout(() => {
      setUndoActions([]);
    }, JOURNAL_UNDO_MS);
  }, [storeDeleteFolder, activeFolderId, currentParentId, folders, notes, getDescendantFolderIds]);

  const handleFolderDelete = useCallback(() => {
    if (!folderForActions) return;
    performFolderDelete(folderForActions);
  }, [folderForActions, performFolderDelete]);

  const handleFolderAction = useCallback((folder: NoteFolder, action: FolderChipAction) => {
    Touch.tap();
    if (action === 'rename') {
      setFolderActionsStartRenaming(true);
      setFolderForActions(folder);
      return;
    }
    if (action === 'addSubfolder') {
      handleFolderAddSubfolder(folder);
      return;
    }
    performFolderDelete(folder);
  }, [handleFolderAddSubfolder, performFolderDelete]);

  const handleNoteDelete = useCallback(
    (note: Note) => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);

      setUndoActions((prev) => [...prev, { type: 'note', note }]);
      deleteNote(note.id);

      deleteTimerRef.current = setTimeout(() => {
        setUndoActions([]);
      }, JOURNAL_UNDO_MS);
    },
    [deleteNote],
  );

  const handleUndoAction = useCallback(() => {
    if (undoActions.length === 0) return;

    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);

    const clientUpdatedAt = new Date().toISOString();
    // Also clears the restored notes from Recently Deleted (deleteNote parks
    // a copy there), so a later Restore cannot duplicate them.
    useUnfoldStore.setState((state) => undoJournalDeletions(state, undoActions, clientUpdatedAt));
    flushUnfoldStorePersist();
    setUndoActions([]);
    Touch.success();
  }, [undoActions]);

  const handleUndoDismiss = useCallback(() => {
    setUndoActions([]);
  }, []);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const currentY = e.nativeEvent.contentOffset.y;
      if (currentY > lastScrollY.current + 10 && currentY > 50) {
        // Scrolling down
        setFabVisible(false);
      } else if (currentY < lastScrollY.current - 10 || currentY <= 10) {
        // Scrolling up or at top
        setFabVisible(true);
      }
      lastScrollY.current = currentY;

      if (activeSegment !== 'reflections' || entriesShown >= filteredEntries.length) return;
      const { contentSize, layoutMeasurement } = e.nativeEvent;
      const screensLeft = (contentSize.height - currentY) / layoutMeasurement.height - 1;
      if (screensLeft < 2) setEntriesShown(entriesShown + ENTRIES_AT_ONCE);
    },
    [activeSegment, entriesShown, filteredEntries.length],
  );

  const reflectionsSwipeX = useSharedValue(0);
  const notebookSwipeX = useSharedValue(0);

  const switchToNotebookFromSwipe = useCallback(() => {
    if (activeSegment === 'notebook') return;
    Touch.tap();
    setActiveSegment('notebook');
  }, [activeSegment]);

  const switchToReflectionsFromSwipe = useCallback(() => {
    if (activeSegment === 'reflections') return;
    Touch.tap();
    setActiveSegment('reflections');
  }, [activeSegment]);

  // Segmented-control flings step one segment at a time in either direction.
  const stepSegmentFromFling = useCallback(
    (delta: 1 | -1) => {
      const index = SEGMENTS.findIndex((segment) => segment.id === activeSegment);
      const next = SEGMENTS[index + delta];
      if (!next) return;
      Touch.tap();
      setActiveSegment(next.id);
    },
    [activeSegment],
  );
  const flingToNextSegment = useCallback(() => stepSegmentFromFling(1), [stepSegmentFromFling]);
  const flingToPreviousSegment = useCallback(() => stepSegmentFromFling(-1), [stepSegmentFromFling]);

  const savedSwipeX = useSharedValue(0);
  // Saved rows own left swipe (Remove), so the segment gesture is right-only,
  // like Notebook.
  const savedSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-JOURNAL_SWIPE_DIRECTION_LIMIT, JOURNAL_SWIPE_ACTIVE_OFFSET])
        .failOffsetY([-JOURNAL_SWIPE_FAIL_OFFSET_Y, JOURNAL_SWIPE_FAIL_OFFSET_Y])
        .onUpdate((e) => {
          if (reducedMotion) return;
          savedSwipeX.value = Math.max(0, Math.min(e.translationX, JOURNAL_SWIPE_MAX_TRANSLATE));
        })
        .onEnd((e) => {
          const shouldSwitch =
            e.translationX >= JOURNAL_SWIPE_THRESHOLD || e.velocityX >= JOURNAL_SWIPE_VELOCITY;
          savedSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
          if (shouldSwitch) runOnJS(switchToNotebookFromSwipe)();
        })
        .onFinalize(() => {
          savedSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
        }),
    [reducedMotion, savedSwipeX, switchToNotebookFromSwipe],
  );
  const savedSwipeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: savedSwipeX.value }],
  }));

  const reflectionsSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        // Left swipes only: right swipes stay inert and vertical scroll can win.
        .activeOffsetX([
          -JOURNAL_SWIPE_ACTIVE_OFFSET,
          JOURNAL_SWIPE_DIRECTION_LIMIT,
        ])
        .failOffsetY([
          -JOURNAL_SWIPE_FAIL_OFFSET_Y,
          JOURNAL_SWIPE_FAIL_OFFSET_Y,
        ])
        .onUpdate((e) => {
          if (reducedMotion) return;
          reflectionsSwipeX.value = Math.min(
            0,
            Math.max(e.translationX, -JOURNAL_SWIPE_MAX_TRANSLATE),
          );
        })
        .onEnd((e) => {
          const shouldSwitch =
            e.translationX <= -JOURNAL_SWIPE_THRESHOLD ||
            e.velocityX <= -JOURNAL_SWIPE_VELOCITY;

          reflectionsSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
          if (shouldSwitch) {
            runOnJS(switchToNotebookFromSwipe)();
          }
        })
        .onFinalize(() => {
          reflectionsSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
        }),
    [reducedMotion, reflectionsSwipeX, switchToNotebookFromSwipe],
  );

  const notebookSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        // Right swipes only so note-card left-swipe actions remain safe.
        .activeOffsetX([
          -JOURNAL_SWIPE_DIRECTION_LIMIT,
          JOURNAL_SWIPE_ACTIVE_OFFSET,
        ])
        .failOffsetY([
          -JOURNAL_SWIPE_FAIL_OFFSET_Y,
          JOURNAL_SWIPE_FAIL_OFFSET_Y,
        ])
        .onUpdate((e) => {
          if (reducedMotion) return;
          notebookSwipeX.value = Math.max(
            0,
            Math.min(e.translationX, JOURNAL_SWIPE_MAX_TRANSLATE),
          );
        })
        .onEnd((e) => {
          const shouldSwitch =
            e.translationX >= JOURNAL_SWIPE_THRESHOLD ||
            e.velocityX >= JOURNAL_SWIPE_VELOCITY;

          notebookSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
          if (shouldSwitch) {
            runOnJS(switchToReflectionsFromSwipe)();
          }
        })
        .onFinalize(() => {
          notebookSwipeX.value = withTiming(0, JOURNAL_SWIPE_RESET_CONFIG);
        }),
    [notebookSwipeX, reducedMotion, switchToReflectionsFromSwipe],
  );

  const segmentedSwipeGesture = useMemo(
    () =>
      Gesture.Exclusive(
        Gesture.Fling()
          .direction(Directions.LEFT)
          .onEnd(() => {
            runOnJS(flingToNextSegment)();
          }),
        Gesture.Fling()
          .direction(Directions.RIGHT)
          .onEnd(() => {
            runOnJS(flingToPreviousSegment)();
          }),
      ),
    [flingToNextSegment, flingToPreviousSegment],
  );

  const reflectionsSwipeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: reflectionsSwipeX.value }],
  }));

  const notebookSwipeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: notebookSwipeX.value }],
  }));

  // WR-24: note rows are virtualized FlatList items. Each row carries the
  // notebook swipe transform so rows track the segment-switch drag in
  // lockstep with the header content (same shared value, UI thread only).
  const renderNoteRow = useCallback(
    ({ item, index }: ListRenderItemInfo<Note>) => (
      <Animated.View style={[notebookSwipeStyle, mainStyles.notesListContainer, journalFrameStyle]}>
        {noteMonthMarkers[index] ? (
          <JournalMonthHeader marker={noteMonthMarkers[index]} />
        ) : null}
        <SwipeableNoteCard
          note={item}
          index={index}
          folder={openFolderId === null && item.folderId ? foldersById.get(item.folderId) : undefined}
          query={shownQuery}
          onPress={handleNotePress}
          onShare={shareNote}
          onMove={handleNoteMove}
          onDelete={handleNoteDelete}
        />
      </Animated.View>
    ),
    [
      notebookSwipeStyle,
      noteMonthMarkers,
      openFolderId,
      foldersById,
      shownQuery,
      handleNotePress,
      handleNoteMove,
      handleNoteDelete,
      journalFrameStyle,
    ],
  );

  const noteKeyExtractor = useCallback((note: Note) => note.id, []);

  // Determine if search toggle should show
  const hasContent =
    journalEntries.length > 0 || notes.length > 0 || savedCount > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        {/* WR-24: virtualized list — notebook notes are the rows, everything
            else renders as the list header. One segment-aware GestureDetector
            wraps the list so segment swipes work over rows and header alike
            (never wrap a FlatList in a Pressable — this is a plain detector). */}
        <GestureDetector
          gesture={
            activeSegment === 'notebook'
              ? notebookSwipeGesture
              : activeSegment === 'saved'
                ? savedSwipeGesture
                : reflectionsSwipeGesture
          }
        >
        <FlatList
          data={activeSegment === 'notebook' ? filteredNotes : EMPTY_NOTES}
          keyExtractor={noteKeyExtractor}
          renderItem={renderNoteRow}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={11}
          contentContainerStyle={{ paddingBottom: ambientPlayerPadding, alignItems: 'stretch' }}
          showsVerticalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          ListFooterComponent={
            activeSegment === 'notebook' &&
            searchQuery.trim().length > 0 &&
            verseNoteMatches.length > 0 ? (
              <Animated.View
                style={[notebookSwipeStyle, mainStyles.notesListContainer, journalFrameStyle, { paddingTop: Spacing['4'] }]}
              >
                {verseNoteMatches.map((h) => (
                  <VerseNoteResultCard
                    key={h.id}
                    highlight={h}
                    onPress={handleVerseNotePress}
                  />
                ))}
              </Animated.View>
            ) : null
          }
          ListHeaderComponent={
            <View style={journalFrameStyle}>
          {/* Header. Search closes from beside its own field, not from up here. */}
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={mainStyles.headerRow}
          >
            <Text
              accessibilityRole="header"
              key={adaptiveLayout.fontScale}
              style={[mainStyles.headerTitle, { color: colors.text }]}
            >
              Journal
            </Text>
            <View style={mainStyles.headerActions}>
              {isAmbientAudioEnabled() ? <AmbientMusicEntry /> : null}
              {!showSearch && (journalEntries.length > 0 || notes.length > 0) && (
                <PressScale
                  onPress={() => router.push('/(tabs)/(journal)/calendar')}
                  hitSlop={Reach.base}
                  activeOpacity={PressOpacity.default}
                  style={mainStyles.headerAction}
                  accessibilityRole="button"
                  accessibilityLabel="Journal calendar"
                >
                  <CalendarIcon size={IconSize.xl} color={colors.textMuted} weight={IconWeight.base} />
                </PressScale>
              )}
              {hasContent && !showSearch && (
                <PressScale
                  onPress={() => setShowSearch(true)}
                  hitSlop={Reach.base}
                  activeOpacity={PressOpacity.default}
                  style={mainStyles.headerAction}
                  accessibilityRole="button"
                  accessibilityLabel="Search journal"
                >
                  <MagnifyingGlassIcon
                    size={IconSize.xl}
                    color={colors.textMuted}
                    weight={IconWeight.base}
                  />
                </PressScale>
              )}
              <ProfileEntryButton from="journal" testID="journal-profile-button" />
            </View>
          </Animated.View>

          {/* Search Bar */}
          {showSearch && (
            <Animated.View
              entering={reducedMotion ? undefined : Arrive.soft()}
              style={mainStyles.searchContainer}
            >
              <Input
                accessibilityLabel={
                    activeSegment === 'saved' ? 'Search saved highlights, notes and bookmarks' : 'Search journal entries and notes'
                  }
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search"
                autoFocus
                icon={<MagnifyingGlassIcon />}
                wrapperStyle={mainStyles.searchField}
              />
              <Button
                variant="ghost"
                quiet
                label="Cancel"
                accessibilityLabel="Close journal search"
                onPress={() => {
                  setShowSearch(false);
                  setSearchQuery('');
                }}
              />
            </Animated.View>
          )}

          {/* Segmented Control */}
          <GestureDetector gesture={segmentedSwipeGesture}>
            <View style={mainStyles.segmentContainer}>
              <SegmentTabs tabs={SEGMENTS} value={activeSegment} onChange={setActiveSegment} inset={false} />
            </View>
          </GestureDetector>

          {/* ================================================================ */}
          {/* REFLECTIONS TAB (existing content — unchanged) */}
          {/* ================================================================ */}
          {activeSegment === 'reflections' && (
              <Animated.View
                entering={reducedMotion ? undefined : Arrive.soft()}
                style={reflectionsSwipeStyle}
              >
              {/* WR-07: reflections search results (non-virtualized — notebook
                  rows are the only FlatList-virtualized data by design) */}
              {isSearchingReflections && (
                // Results open with a month heading, which brings its own space.
                <View style={{ paddingHorizontal: Page.gutter, marginTop: filteredEntries.length === 0 ? Spacing['5'] : 0 }}>
                  {filteredEntries.length === 0 ? (
                    <JournalNoResults
                      message={`No reflections match “${searchQuery}”.`}
                      onClear={() => setSearchQuery('')}
                    />
                  ) : (
                    shownEntries.map((entry, index) => {
                      const entryDevotional = devotionals.find((d) => d.id === entry.devotionalId);
                      return (
                        <View key={entry.id}>
                          {reflectionMonthMarkers[index] ? <JournalMonthHeader marker={reflectionMonthMarkers[index]} /> : null}
                          <EntryRow
                            entry={entry}
                            dayTitle={entryDevotional?.days.find((d) => d.dayNumber === entry.dayNumber)?.title}
                            seriesTitle={entryDevotional?.title}
                            when={formatRelativeDate(entry.createdAt)}
                            onPress={() => router.push({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId: entry.id } })}
                          />
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* The open page comes first, then the week, then one older page. All
                  of it steps aside while search is open, so the entries to search lead. */}
              {!isSearchingReflections && !(showSearch && filteredEntries.length > 0) && (
                <Animated.View entering={reducedMotion ? undefined : Arrive.page(Delay.xs)}>
                  <OpenPage
                    when={partOfDay(now)}
                    prompt={openQuestion?.question ?? OPEN_PROMPT}
                    onAnswer={() => {
                      if (page.kind !== 'day') handleCreateNote();
                      else if (openQuestion) handleQuestionTap(openQuestion.index);
                      else handleWriteToday();
                    }}
                    answerLabel={openQuestion ? `Answer: ${openQuestion.question}` : `Write: ${OPEN_PROMPT}`}
                    words={page.words}
                    alone={filteredEntries.length === 0}
                    onWrite={() => {
                      if (page.kind === 'note' && page.note) handleNotePress(page.note);
                      else if (page.kind === 'entry' && page.question !== null) handleQuestionTap(page.question);
                      else handleWriteToday();
                    }}
                    writeLabel={page.kind === 'note' ? "Open today's note" : todayWords ? "Continue today's reflection" : "Start today's reflection"}
                    day={currentDevotional && page.kind !== 'note' ? [
                      `Day ${currentDayData?.dayNumber ?? currentDevotional.currentDay} of ${Math.max(currentDevotional.totalDays, currentDevotional.days.length)}`,
                      currentDayData?.scriptureReference,
                    ].filter(Boolean).join(' · ') : undefined}
                    next={page.kind === 'entry' && firstUnansweredQuestion ? {
                      question: firstUnansweredQuestion.question,
                      count: `${answeredReflectionCount} of ${reflectionQuestions.length} questions answered`,
                      onPress: () => handleQuestionTap(firstUnansweredQuestion.index),
                    } : null}
                  />
                  <WrittenWeek days={writtenDays} onOpen={handleOpenDay} />
                  <View style={mainStyles.underPage}>
                    <WayBackRow />
                    {lookBack ? (
                      <LookBackCard
                        page={lookBack}
                        title={pageTitle(lookBack, devotionals)}
                        onPress={() => router.push(pageHref(lookBack))}
                      />
                    ) : null}
                  </View>
                </Animated.View>
              )}

              {/* Quiet Archive — individual written reflections in date order. */}
              {!isSearchingReflections && filteredEntries.length > 0 && (
                <Animated.View
                  entering={reducedMotion ? undefined : Arrive.page(Delay.sm)}
                  // While searching nothing sits between the tabs and the list, so the month heading's own space is enough.
                  style={[archiveStyles.archiveSection, showSearch && archiveStyles.archiveUnderSearch]}
                >
                  {shownEntries.map((entry, index) => {
                    const entryDevotional = devotionals.find((d) => d.id === entry.devotionalId);
                    return (
                      <View key={entry.id}>
                        {reflectionMonthMarkers[index] ? <JournalMonthHeader marker={reflectionMonthMarkers[index]} /> : null}
                        <EntryRow
                          entry={entry}
                          dayTitle={entryDevotional?.days.find((d) => d.dayNumber === entry.dayNumber)?.title}
                          seriesTitle={entryDevotional?.title}
                          onPress={() => router.push({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId: entry.id } })}
                        />
                      </View>
                    );
                  })}
                  <View style={archiveStyles.libraryRow}>
                    <PressFade
                      onPress={() => router.push({ pathname: '/(tabs)/(you)/past-devotionals', params: { from: 'journal' } })}
                      accessibilityRole="link"
                      accessibilityLabel="Your library"
                      style={archiveStyles.viewAllAction}
                    >
                      <Text style={[archiveStyles.viewAllText, { color: colors.textMuted }]}>Your library</Text>
                      <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.small} />
                    </PressFade>
                  </View>
                </Animated.View>
              )}
              </Animated.View>
          )}

          {/* ================================================================ */}
          {/* NOTEBOOK TAB (new content) */}
          {/* ================================================================ */}
          {activeSegment === 'notebook' && (
              <Animated.View
                entering={reducedMotion ? undefined : Arrive.soft()}
                style={notebookSwipeStyle}
              >
                {/* Folder filter chips */}
                {!notebookUntouched && !showSearch && (
                <View style={mainStyles.filterRow}>
                <FolderChips
                  folders={folders}
                  activeFolderId={activeFolderId}
                  onSelectFolder={(folderId) => {
                    setFavoritesChosen(false);
                    setActiveFolderId(folderId);
                  }}
                  favorites={hasFavorites ? {
                    active: favoritesOnly,
                    onPress: () => {
                      setActiveFolderId(null);
                      setFavoritesChosen(true);
                    },
                  } : undefined}
                  onCreateFolder={() => {
                    if (!gate()) return;
                    setCreateFolderParent(currentParentId
                      ? { id: currentParentId, name: folders.find((f) => f.id === currentParentId)?.name ?? '' }
                      : null
                    );
                    setShowCreateFolderSheet(true);
                  }}
                  onFolderLongPress={handleFolderLongPress}
                  onFolderAction={handleFolderAction}
                  currentParentId={currentParentId}
                  onDrillInto={(folderId) => {
                    setFavoritesChosen(false);
                    setCurrentParentId(folderId);
                    if (folderId) setActiveFolderId(folderId);
                    else setActiveFolderId(null);
                  }}
                />
              </View>
                )}

              {/* WR-15: Recently Deleted entry point — only when there is
                  something to recover. */}
              {deletedNotesCount > 0 && !showSearch && (
                <PressFade
                  onPress={() => router.push('/(tabs)/(journal)/recently-deleted')}
                  accessibilityRole="button"
                  accessibilityLabel={`Recently deleted, ${deletedNotesCount} ${deletedNotesCount === 1 ? 'note' : 'notes'}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    alignSelf: 'flex-end',
                    gap: Spacing[1],
                    paddingHorizontal: Page.gutter,
                    marginTop: Spacing['2'],
                  }}
                >
                  <Text style={{ ...Type.line.medium.sm, color: colors.textMuted }}>
                    {`Recently deleted (${deletedNotesCount})`}
                  </Text>
                  <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.small} />
                </PressFade>
              )}

              {/* Empty states only — populated notes render as virtualized
                  FlatList rows below this header (WR-24). Suppressed while a
                  search still has verse-note matches (rendered in the list
                  footer) so "no notes match" never contradicts visible rows. */}
              {filteredNotes.length === 0 && !(searchQuery.trim() && verseNoteMatches.length > 0) && (
                    !searchQuery.trim() && openFolderId === null && (showSearch || currentParentId === null) ? (
                      <NotebookEmptyState onCreateNote={handleCreateNote} />
                    ) : searchQuery.trim() ? (
                      <JournalNoResults
                        message={`No notes match “${searchQuery}”.`}
                        onClear={() => setSearchQuery('')}
                      />
                    ) : (
                      <EmptyState
                        compact
                        icon={NotepadIcon}
                        title={activeFolderId !== null ? 'Empty folder' : 'No notes yet'}
                        message={activeFolderId !== null ? 'To add a folder inside it, touch and hold its name above.' : undefined}
                        actionLabel="New note"
                        onAction={handleCreateNote}
                        style={mainStyles.empty}
                      />
                    )
                  )}
              </Animated.View>
          )}

          {/* ================================================================ */}
          {/* SAVED TAB — highlights, Bible notes, bookmarks */}
          {/* ================================================================ */}
          {activeSegment === 'saved' && (
            <Animated.View
              entering={reducedMotion ? undefined : Arrive.soft()}
              style={savedSwipeStyle}
            >
              <SavedSegment searchQuery={searchQuery} onRemove={savedUndo.remove} />
            </Animated.View>
          )}
            </View>
          }
        />
        </GestureDetector>

        {/* FAB — only visible when Notebook segment is active */}
        {activeSegment === 'notebook' && !notebookUntouched && (
          <FloatingActionButton
            onPress={handleCreateNote}
            visible={fabVisible && !anySheetOpen}
            tabBarHeight={tabBarHeight}
          />
        )}

        {/* Notes and folders that were deleted come first; both can wait at once. */}
        {undoActions.length > 0 ? (
          <Toast
            message={
              undoActions.length > 1
                ? `${undoActions.length} items deleted`
                : undoActions[0].type === 'folder'
                ? `${(undoActions[0] as typeof undoActions[0] & { type: 'folder'; folder: { name: string } }).folder.name} deleted`
                : 'Note deleted'
            }
            action={{ label: 'Undo', onPress: handleUndoAction }}
            onHide={handleUndoDismiss}
            duration={JOURNAL_UNDO_MS}
          />
        ) : (
          <Toast
            message={savedUndo.visible ? savedUndo.message : null}
            action={{ label: 'Undo', onPress: savedUndo.undo }}
            onHide={savedUndo.dismiss}
            duration={savedUndo.duration}
          />
        )}

        {/* Folder long-press actions sheet (#12 — branded, replaces OS Alert) */}
        <FolderActionsSheet
          visible={folderForActions !== null}
          folderName={folderForActions?.name ?? ''}
          startRenaming={folderActionsStartRenaming}
          onClose={closeFolderActions}
          onRename={handleFolderRename}
          onAddSubfolder={() => {
            if (folderForActions) handleFolderAddSubfolder(folderForActions);
          }}
          onDelete={handleFolderDelete}
        />

        {/* Create Folder sheet */}
        <CreateFolderSheet
          visible={showCreateFolderSheet}
          onClose={() => {
            setShowCreateFolderSheet(false);
            setCreateFolderParent(null);
            noteForNewFolder.current = null;
          }}
          onSubmit={handleCreateFolderSubmit}
          parentFolderId={createFolderParent?.id}
          parentFolderName={createFolderParent?.name}
        />

        {/* Move to Folder sheet (from swipe action) */}
        <MoveFolderSheet
          visible={showMoveFolderSheet}
          onClose={() => {
            setShowMoveFolderSheet(false);
            setNoteToMove(null);
          }}
          folders={folders}
          currentFolderId={noteToMove?.folderId}
          currentParentId={currentParentId}
          onSelect={handleMoveFolderSelect}
          onReorder={reorderFolders}
          onCreateFolder={(parentId) => {
            if (!gate()) return;
            noteForNewFolder.current = noteToMove?.id ?? null;
            const parent = parentId ? foldersById.get(parentId) : undefined;
            setCreateFolderParent(parent ? { id: parent.id, name: parent.name } : null);
            setShowCreateFolderSheet(true);
          }}
        />

        <ExclusiveOfferSheet
          visible={showExclusiveOffer}
          onDismiss={dismissOffer}
          onPurchaseSuccess={handleOfferVerifiedExit}
          surface="churned_sheet"
          context="churned"
        />

      </SafeAreaView>
      <SideRailAmbient />
    </View>
  );
}

const mainStyles = StyleSheet.create({
  headerRow: {
    paddingHorizontal: Page.gutter,
    paddingTop: Spacing['4'],
    paddingBottom: Spacing['2'],
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['3'],
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    ...Type.block.title.hero,
    letterSpacing: Tracking.tight,
    flexShrink: 0,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 0,
    marginLeft: 'auto',
    maxWidth: '100%',
    alignItems: 'center',
  },
  headerAction: {
    minWidth: Size.touch,
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchField: { flex: 1 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing['6'],
    // Cancel's own padding brings its word in line with the page.
    paddingRight: Spacing['2'],
    marginTop: Spacing['1'],
  },
  segmentContainer: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['4'],
    marginBottom: Spacing['4'],
  },
  filterRow: {
    marginBottom: Spacing['4'],
  },
  empty: { paddingVertical: Spacing['8'] },
  underPage: { paddingHorizontal: Page.gutter, paddingTop: Spacing['6'], gap: Spacing['4'] },
  clearSearch: { marginTop: Spacing['5'] },
  notesListContainer: {
    paddingHorizontal: Page.gutter,
  },
});

const archiveStyles = StyleSheet.create({
  archiveSection: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['7'],
  },
  archiveUnderSearch: { marginTop: 0 },
  libraryRow: { alignItems: 'flex-start', marginTop: Spacing['2'] },
  viewAllAction: {
    minHeight: Size.touch,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  viewAllText: {
    ...Type.line.text.sm,
  },
  monthHeader: {
    minHeight: Size.large,
    paddingTop: Spacing['5'],
    paddingBottom: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  monthTitle: {
    flex: 1,
    ...Type.block.title.xl,
  },
  monthCount: {
    ...Typography.cardMeta,
  },
});
