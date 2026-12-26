import { Arrive } from '@/lib/arrive';
import { useEffect, useMemo, useState, useCallback, useRef, type ComponentProps } from 'react';
import {
  View,
  FlatList,
  ScrollView,
  Keyboard,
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
import { adaptiveFrameStyle, adaptivePanesFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { MonthHeader } from '@/components/journal/MonthHeader';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { PrayersCard } from '@/components/prayers/PrayersCard';
import { gatherPrayers } from '@/lib/prayers';
import {
  PencilSimpleIcon,
  CalendarIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  NotepadIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckIcon,
  FolderSimplePlusIcon,
  TrashIcon,
} from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import { Type, Typography } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Page, Layer, Reach } from '@/constants/spacing';
import { Glow } from '@/constants/shadows';
import { PRESS_SCALE, Hold, Delay, Duration, Ease, Move } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { flushUnfoldStorePersist, useUnfoldStore, type Note, type NoteFolder } from '@/lib/store';
import { useUIState } from '@/lib/ui-state';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { SwipeableNoteCard } from '@/components/notebook/SwipeableNoteCard';
import { FolderChips, type FolderChipAction } from '@/components/notebook/FolderChips';
import { CreateFolderSheet } from '@/components/notebook/CreateFolderSheet';
import { MoveFolderSheet } from '@/components/notebook/MoveFolderSheet';
import { Toast } from '@/components/ui/Toast';
import { SavedEntryRow, SavedMoreHint, SavedSegment, useSavedList, useSavedUndo } from '@/components/saved/SavedSegment';
import { shareNote } from '@/lib/share-note';
import { hasMeaningfulNoteContent, noteText } from '@/lib/note-html';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { Sheet } from '@/components/ui';
import { ActionRow, useChoiceAfterClose } from '@/components/ui/ActionRow';
import { useCreationGate } from '@/hooks/useCreationGate';
import { prepareJournalFolderDelete } from '@/lib/journal-folder-delete';
import { undoJournalDeletions, type JournalUndoAction } from '@/lib/journal-undo';
import { useIsCovered } from '@/lib/covered';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { NAMED_FROM, ProfileEntryButton } from '@/components/ProfileEntryButton';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { logger } from '@/lib/logger';
import {
  buildJournalMonthMarkers,
  sortJournalItemsByDateDescending,
} from '@/lib/journal-month-groups';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Menu } from '@/components/ui/Menu';
import { EntryRow } from '@/components/journal/EntryRow';
import { LookBackCard } from '@/components/journal/LookBackCard';
import { OpenPage } from '@/components/journal/OpenPage';
import { WrittenWeek } from '@/components/journal/WrittenWeek';
import { WayBackRow } from '@/components/WayBackRow';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useHeldWhileAway } from '@/hooks/useHeldWhileAway';
import { isFromToday, lastSevenDays, partOfDay, pickLookBack, type WrittenDay } from '@/lib/journal-days';
import { pageHref, pageTitle } from '@/lib/journal-pages';
import { searchJournal, writtenLatestFirst, type JournalMatch } from '@/lib/journal-search';
import { keepNoteOrder, NOTE_ORDERS, noteDate, notesIn, orderNotes, readNoteOrder } from '@/lib/note-order';
import { EVERYTHING_SAVED, savedLinkFrom } from '@/lib/saved-link';
import { savedEntryKey, type SavedEntry } from '@/lib/saved-items';
import { entryWords } from '@/lib/journal-words';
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

/** Filled, the check becomes a box. */
const Tick = (props: ComponentProps<typeof CheckIcon>) => <CheckIcon {...props} weight={IconWeight.small} />;

/** The tabs that draw themselves above the list. */
const NO_ROWS: JournalMatch[] = [];
const rowKey = (row: JournalMatch) => (row.kind === 'saved' ? savedEntryKey(row.saved) : `${row.kind}:${row.kind === 'note' ? row.note.id : row.entry.id}`);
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
// Floating Action Button
// ============================================================================

interface FABProps {
  onPress: () => void;
  visible: boolean;
}

function FloatingActionButton({ onPress, visible }: FABProps) {
  const { colors } = useTheme();
  const { bottom } = useFloatingPlace();
  const { insetRight, availableWidth, clusterMaxWidth } = useAdaptiveLayout();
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
          bottom: bottom + Spacing['4'],
          // At the edge of the list, which a wide window leaves room beside.
          right: FAB_EDGE_OFFSET + insetRight + (availableWidth - clusterMaxWidth) / 2,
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
            haptic={false}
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
  const adaptiveLayout = useAdaptiveLayout();
  // The clock of a running timer stands in the top row too.
  const timed = useAmbientAudioState((state) => state.timerStatus === 'running');
  const journalFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  // Two pages keep the title and the tabs above both, so they stay in place from tab to tab.
  const panes = resolveAdaptivePanes(adaptiveLayout);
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
  // `at` is a nonce from `savedHref` so a repeat tap re-selects
  // the segment even though the tab root stays mounted with the same params.
  const params = useLocalSearchParams<{ segment?: string; at?: string; source?: string; type?: string; fromTab?: string; fromSeries?: string; fromDay?: string }>();
  const [activeSegment, setActiveSegment] = useState<Segment>(() =>
    isSegment(params.segment) ? params.segment : 'reflections',
  );
  const now = useCalendarNow();
  const today = now.toDateString();
  const listRef = useRef<FlatList<JournalMatch>>(null);
  // What the link to Saved asked for. It ends once the reader leaves that tab.
  const [savedLink, setSavedLink] = useState(() => savedLinkFrom(params));
  // The reading it came from, kept apart so that going back leaves the filter as the reader has it.
  const [readingLeft, setReadingLeft] = useState(savedLink.from);
  const forgetReading = useCallback(() => setReadingLeft(undefined), []);
  // Yesterday's reading is not one to go back to. A link that arrives with the new day is read after this.
  useEffect(forgetReading, [today, forgetReading]);
  useEffect(() => {
    if (activeSegment === 'saved') return;
    setSavedLink(EVERYTHING_SAVED);
    forgetReading();
  }, [activeSegment, forgetReading]);
  useEffect(() => {
    if (!isSegment(params.segment)) return;
    setActiveSegment(params.segment);
    const link = savedLinkFrom({
      source: params.source, type: params.type,
      fromTab: params.fromTab, fromSeries: params.fromSeries, fromDay: params.fromDay,
    });
    setSavedLink(link);
    setReadingLeft(link.from);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    setShowSearch(false);
    setSearchQuery('');
  }, [params.segment, params.at, params.source, params.type, params.fromTab, params.fromSeries, params.fromDay]);
  const savedUndo = useSavedUndo();
  const { remove } = savedUndo;
  // Undo shows at the foot of the page, where the keyboard of a search would cover it.
  const removeSaved = useCallback((entry: SavedEntry) => {
    Keyboard.dismiss();
    remove(entry);
  }, [remove]);
  const highlights = useUnfoldStore((s) => s.highlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const savedCount = highlights.length + bibleHighlights.length + bookmarks.length;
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
  const covered = useIsCovered();
  const anySheetOpen = !covered && (showCreateFolderSheet || showMoveFolderSheet || folderForActions !== null);
  useEffect(() => {
    setTabBarHidden(anySheetOpen, 'instant');
    // Only a bar put away here: the Journal may leave from under another page.
    if (anySheetOpen) return () => setTabBarHidden(false, 'instant');
  }, [anySheetOpen, setTabBarHidden]);

  const lastScrollY = useRef(0);
  // Tabs and search that stay above the list can be pressed from anywhere in it, so what they open starts at its top.
  const topStays = panes !== null;
  const lastShown = useRef({ topStays, activeSegment, showSearch, searchQuery });
  useEffect(() => {
    const last = lastShown.current;
    lastShown.current = { topStays, activeSegment, showSearch, searchQuery };
    if (!topStays) return;
    // Turning the window is not opening something else, so the reader keeps their place in the list. The open
    // page starts at its top: the older pages it was scrolled down to leave this list for the facing one.
    const sameList = last.activeSegment === activeSegment && last.showSearch === showSearch && last.searchQuery === searchQuery;
    const olderPagesLeft = !last.topStays && activeSegment === 'reflections' && !showSearch;
    if (sameList && !olderPagesLeft) return;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    lastScrollY.current = 0;
    setFabVisible(true);
  }, [topStays, activeSegment, showSearch, searchQuery]);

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
  /** Before the first note, the empty page's own button is the one way to begin. */
  const notebookUntouched = notes.length === 0 && folders.length === 0;

  const hasFavorites = notes.some((note) => note.isFavorite);
  // Without a star left, the list is whole again and stays so.
  if (favoritesChosen && !hasFavorites) setFavoritesChosen(false);
  const foldersById = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);

  const [noteOrder, setNoteOrder] = useState(readNoteOrder);
  const orderName = NOTE_ORDERS.find(({ id }) => id === noteOrder)!.label;
  // The orders open under the button that names the one in use.
  const pageRef = useRef<View>(null);
  const orderRef = useRef<View>(null);
  const [ordersAt, setOrdersAt] = useState<{ top: number; left: number } | null>(null);
  const openOrders = () => {
    Touch.tap();
    // Against the window: measureLayout leaves out how far the list has scrolled.
    pageRef.current?.measureInWindow((pageX, pageY) => {
      orderRef.current?.measureInWindow((x, y, _width, height) => setOrdersAt({ left: x - pageX, top: y - pageY + height }));
    });
  };
  const shownNotes = useMemo(() => {
    return orderNotes(notesIn(notes, { folderId: activeFolderId, favorites: favoritesChosen }), noteOrder);
  }, [notes, activeFolderId, favoritesChosen, noteOrder]);

  // Search looks through everything written and saved, whichever tab it was opened from.
  // Saved stays open behind it, so it keeps its filter.
  const savedList = useSavedList(savedLink, showSearch || activeSegment === 'saved');
  const { entries: saved, visible: shownSaved } = savedList;
  const pages = useMemo(() => (showSearch ? writtenLatestFirst(journalEntries, notes) : []), [showSearch, journalEntries, notes]);
  const rows = useMemo((): readonly JournalMatch[] => {
    if (showSearch) return searchJournal({ pages, saved, devotionals }, searchQuery);
    if (activeSegment === 'notebook') return shownNotes.map((note) => ({ kind: 'note', note }));
    return activeSegment === 'saved' ? shownSaved.map((entry) => ({ kind: 'saved', saved: entry })) : NO_ROWS;
  }, [showSearch, pages, saved, devotionals, searchQuery, activeSegment, shownNotes, shownSaved]);
  const firstSaved = showSearch ? rows.findIndex(({ kind }) => kind === 'saved') : -1;

  const writtenEntries = useMemo(
    () => sortJournalItemsByDateDescending(journalEntries.filter(entryWords), (entry) => entry.createdAt),
    [journalEntries],
  );

  const noteMonthMarkers = useMemo(
    () => (noteOrder === 'title' ? [] : buildJournalMonthMarkers(shownNotes, (note) => noteDate(note, noteOrder), 'note')),
    [shownNotes, noteOrder],
  );

  const reflectionMonthMarkers = useMemo(
    () => buildJournalMonthMarkers(writtenEntries, (entry) => entry.createdAt),
    [writtenEntries],
  );

  // A long journal draws its first pages at once and the older ones as the reader nears them.
  const [entriesShown, setEntriesShown] = useState(ENTRIES_AT_ONCE);
  const shownEntries = writtenEntries.slice(0, entriesShown);

  const focused = useIsFocused();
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
  const prayers = useMemo(() => gatherPrayers(journalEntries), [journalEntries]);
  const lookBack = useMemo(() => pickLookBack(journalEntries, notes, now), [journalEntries, notes, now]);

  // Writing that waited for a connection goes out, and what another phone wrote comes in.
  useEffect(() => {
    if (focused) void drainSyncOutbox();
  }, [focused]);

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
        ...(activeFolderId ? { folderId: activeFolderId } : {}),
      },
    });
  }, [router, activeFolderId, gate, policy]);

  const handleOpenDay = useCallback(({ entryId, noteId }: WrittenDay) => {
    Touch.tap();
    if (entryId) router.push({ pathname: '/(tabs)/(journal)/journal-detail', params: { entryId } });
    else if (noteId) router.push({ pathname: '/(tabs)/(journal)/note-detail', params: { noteId } });
  }, [router]);

  const handleNotePress = useCallback(
    (note: Note) => {
      // The list this came from stands beside the note on two pages. A search and the open page have none.
      const fromNotebook = activeSegment === 'notebook' && !showSearch;
      router.push({
        pathname: '/(tabs)/(journal)/note-detail',
        params: {
          noteId: note.id,
          ...(fromNotebook && activeFolderId ? { folderId: activeFolderId } : {}),
          ...(fromNotebook && favoritesChosen ? { favorites: 'true' } : {}),
        },
      });
    },
    [router, activeSegment, showSearch, activeFolderId, favoritesChosen],
  );

  const handleNoteMove = useCallback((note: Note) => {
    Keyboard.dismiss();
    setNoteToMove(note);
    setShowMoveFolderSheet(true);
  }, []);

  const handleMoveFolderSelect = useCallback(
    (folderId: string | null) => {
      if (!noteToMove) return;
      moveNoteToFolder(noteToMove.id, folderId);
      setNoteToMove(null);
      Touch.kept();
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
      Touch.kept();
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
      Touch.kept();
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
    Touch.gone();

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
      Keyboard.dismiss();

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
    Touch.kept();
  }, [undoActions]);

  const handleUndoDismiss = useCallback(() => {
    setUndoActions([]);
  }, []);

  const showOlderEntries = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (entriesShown >= writtenEntries.length) return;
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const screensLeft = (contentSize.height - contentOffset.y) / layoutMeasurement.height - 1;
    if (screensLeft < 2) setEntriesShown(entriesShown + ENTRIES_AT_ONCE);
  }, [entriesShown, writtenEntries.length]);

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

      if (!panes && !showSearch && activeSegment === 'reflections') showOlderEntries(e);
    },
    [activeSegment, panes, showOlderEntries, showSearch],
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

  /** A search has no tabs to swipe between. */
  const stillGesture = useMemo(() => Gesture.Pan().enabled(false), []);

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

  // Rows are virtualized. Each carries its tab's swipe, so it moves with the
  // header while a drag changes the tab.
  const rowSwipeStyle = activeSegment === 'saved' ? savedSwipeStyle : notebookSwipeStyle;
  const renderRow = useCallback(
    ({ item, index }: ListRenderItemInfo<JournalMatch>) => {
      const query = showSearch ? searchQuery : '';
      const month = showSearch || item.kind !== 'note' ? null : noteMonthMarkers[index];
      return (
        <Animated.View style={[rowSwipeStyle, mainStyles.notesListContainer, journalFrameStyle]}>
          {month ? <MonthHeader marker={month} /> : null}
          {index === firstSaved ? (
            <Text accessibilityRole="header" style={[mainStyles.savedHeading, { color: colors.text }]}>Saved</Text>
          ) : null}
          {item.kind === 'note' ? (
            <SwipeableNoteCard
              note={item.note}
              index={index}
              folder={(showSearch || activeFolderId === null) && item.note.folderId ? foldersById.get(item.note.folderId) : undefined}
              query={query}
              dated={noteDate(item.note, showSearch ? 'edited' : noteOrder)}
              onPress={handleNotePress}
              onShare={shareNote}
              onMove={handleNoteMove}
              onDelete={handleNoteDelete}
            />
          ) : item.kind === 'entry' ? (
            <EntryRow
              entry={item.entry}
              dayTitle={pageTitle(item, devotionals)}
              seriesTitle={devotionals.find(({ id }) => id === item.entry.devotionalId)?.title}
              when={formatRelativeDate(item.entry.createdAt)}
              query={query}
              onPress={() => router.push(pageHref(item))}
            />
          ) : (
            <SavedEntryRow entry={item.saved} query={query} onRemove={removeSaved} />
          )}
        </Animated.View>
      );
    },
    [
      showSearch,
      searchQuery,
      noteMonthMarkers,
      rowSwipeStyle,
      journalFrameStyle,
      firstSaved,
      colors.text,
      activeFolderId,
      foldersById,
      noteOrder,
      handleNotePress,
      handleNoteMove,
      handleNoteDelete,
      devotionals,
      router,
      removeSaved,
    ],
  );

  const openSegment = showSearch ? null : activeSegment;

  // Determine if search toggle should show
  const hasContent =
    journalEntries.length > 0 || notes.length > 0 || savedCount > 0;

  /** The title and the tabs, or the search field in place of the tabs. */
  const top = (
    <>
      {/* Header. Search closes from beside its own field, not from up here. */}
      <Animated.View
        entering={reducedMotion ? undefined : Arrive.soft()}
        style={[mainStyles.headerRow, (timed || adaptiveLayout.width / adaptiveLayout.fontScale < NAMED_FROM) && mainStyles.headerWraps]}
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
          style={[mainStyles.searchContainer, panes && journalFrameStyle]}
        >
          <Input
            accessibilityLabel="Search entries, notes and saved things"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search"
            // Turning the iPad moves this field. With words in it, the keyboard is not raised again.
            autoFocus={!searchQuery}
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

      {/* Segmented Control. A search looks through all three. */}
      {showSearch ? null : (
      <GestureDetector gesture={segmentedSwipeGesture}>
        <View style={[mainStyles.segmentContainer, panes && journalFrameStyle]}>
          <SegmentTabs tabs={SEGMENTS} value={activeSegment} onChange={setActiveSegment} inset={false} />
        </View>
      </GestureDetector>
      )}
    </>
  );

  // Quiet Archive: individual written reflections in date order.
  const archive = writtenEntries.length > 0 ? (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.page(Delay.sm)}
      style={[archiveStyles.archiveSection, panes && archiveStyles.archivePage]}
    >
      {shownEntries.map((entry, index) => {
        const entryDevotional = devotionals.find((d) => d.id === entry.devotionalId);
        return (
          <View key={entry.id}>
            {reflectionMonthMarkers[index] ? <MonthHeader marker={reflectionMonthMarkers[index]} /> : null}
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
  ) : null;

  // WR-24: virtualized list. Notes, saved things, or what a search finds, are the rows, and
  // everything else renders as the list header. One segment-aware GestureDetector
  // wraps the list so segment swipes work over rows and header alike
  // (never wrap a FlatList in a Pressable; this is a plain detector).
  const list = (
    <GestureDetector
      gesture={
        showSearch
          ? stillGesture
          : activeSegment === 'notebook'
          ? notebookSwipeGesture
          : activeSegment === 'saved'
            ? savedSwipeGesture
            : reflectionsSwipeGesture
      }
    >
    <FlatList
      ref={listRef}
      data={rows}
      keyExtractor={rowKey}
      renderItem={renderRow}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      windowSize={11}
      contentContainerStyle={{ paddingBottom: ambientPlayerPadding, alignItems: 'stretch' }}
      showsVerticalScrollIndicator={false}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={
        <View style={journalFrameStyle}>
      {panes ? null : top}

      {searchQuery.trim() && rows.length === 0 ? (
        <JournalNoResults
          message={`Nothing in your journal matches “${searchQuery.trim()}”.`}
          onClear={() => setSearchQuery('')}
        />
      ) : null}

      {/* ================================================================ */}
      {/* REFLECTIONS TAB (existing content — unchanged) */}
      {/* ================================================================ */}
      {openSegment === 'reflections' && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={reflectionsSwipeStyle}
          >
          {/* The open page comes first, then the week, then one older page. */}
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
                alone={writtenEntries.length === 0}
                contained={panes !== null}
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
                <PrayersCard prayers={prayers} onPress={() => { Touch.tap(); router.push('/(tabs)/(journal)/prayers'); }} />
                {lookBack ? (
                  <LookBackCard
                    page={lookBack}
                    title={pageTitle(lookBack, devotionals)}
                    onPress={() => router.push(pageHref(lookBack))}
                  />
                ) : null}
              </View>
            </Animated.View>

          {panes ? null : archive}
          </Animated.View>
      )}

      {/* ================================================================ */}
      {/* NOTEBOOK TAB (new content) */}
      {/* ================================================================ */}
      {openSegment === 'notebook' && (
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={notebookSwipeStyle}
          >
            {/* Folder filter chips */}
            {!notebookUntouched && (
            <View style={mainStyles.filterRow}>
            <FolderChips
              folders={folders}
              activeFolderId={activeFolderId}
              onSelectFolder={(folderId) => {
                setFavoritesChosen(false);
                setActiveFolderId(folderId);
              }}
              favorites={hasFavorites ? {
                active: favoritesChosen,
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

          {/* How the notes are ordered, and the way to deleted ones when there are any. */}
          {(shownNotes.length > 1 || deletedNotesCount > 0) && (
            <View style={mainStyles.listTools}>
              {shownNotes.length > 1 ? (
                <PressFade
                  ref={orderRef}
                  onPress={openOrders}
                  accessibilityRole="button"
                  accessibilityLabel={`Sort notes by ${orderName.toLowerCase()}`}
                  style={mainStyles.listTool}
                >
                  <Text style={[mainStyles.listToolText, { color: colors.textMuted }]}>{orderName}</Text>
                  <CaretDownIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.small} />
                </PressFade>
              ) : null}
              {deletedNotesCount > 0 ? (
                <PressFade
                  onPress={() => router.push('/(tabs)/(journal)/recently-deleted')}
                  accessibilityRole="button"
                  accessibilityLabel={`Recently deleted, ${deletedNotesCount} ${deletedNotesCount === 1 ? 'note' : 'notes'}`}
                  style={[mainStyles.listTool, mainStyles.listToolLast]}
                >
                  <Text style={[mainStyles.listToolText, { color: colors.textMuted }]}>{`Recently deleted (${deletedNotesCount})`}</Text>
                  <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.small} />
                </PressFade>
              ) : null}
            </View>
          )}

          {/* The notes themselves are the list's rows, below this header. */}
          {shownNotes.length === 0 && (
                activeFolderId === null && currentParentId === null ? (
                  <NotebookEmptyState onCreateNote={handleCreateNote} />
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
      {openSegment === 'saved' && (
        <Animated.View
          entering={reducedMotion ? undefined : Arrive.soft()}
          style={savedSwipeStyle}
        >
          <SavedSegment list={savedList} from={readingLeft} onWentBack={forgetReading} />
        </Animated.View>
      )}
        </View>
      }
      ListFooterComponent={openSegment === 'saved' ? (
        <Animated.View style={[savedSwipeStyle, mainStyles.notesListContainer, journalFrameStyle]}>
          <SavedMoreHint list={savedList} />
        </Animated.View>
      ) : null}
    />
    </GestureDetector>
  );

  return (
    <View ref={pageRef} style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        {panes ? (
          <View style={adaptivePanesFrameStyle(panes)}>{top}</View>
        ) : null}
        <FacingPanes
          panes={panes}
          second={panes && openSegment === 'reflections' && archive ? (
            <ScrollView
              testID="journal-archive"
              contentContainerStyle={{ paddingBottom: ambientPlayerPadding }}
              showsVerticalScrollIndicator={false}
              onScroll={showOlderEntries}
              scrollEventThrottle={16}
            >
              {archive}
            </ScrollView>
          ) : null}
          first={list}
        />

        {/* FAB — only visible when Notebook segment is active */}
        {openSegment === 'notebook' && !notebookUntouched && (
          <FloatingActionButton
            onPress={handleCreateNote}
            visible={fabVisible && !anySheetOpen}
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
      {ordersAt ? (
        <Menu
          place={ordersAt}
          onClose={() => setOrdersAt(null)}
          closeLabel="Close sorting"
          items={NOTE_ORDERS.map(({ id, label }) => ({
            key: id,
            label,
            selected: id === noteOrder,
            icon: id === noteOrder ? <Tick /> : <View style={mainStyles.noCheck} />,
            onPress: () => {
              Touch.select();
              setOrdersAt(null);
              setNoteOrder(id);
              keepNoteOrder(id);
            },
          }))}
        />
      ) : null}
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
    gap: Spacing['3'],
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Where the tools and the name don't fit beside the title, they go under it.
  headerWraps: { flexWrap: 'wrap' },
  headerTitle: {
    ...Type.block.title.hero,
    letterSpacing: Tracking.tight,
    flexShrink: 0,
    minWidth: 0,
  },
  // On one line a long first name gives way, not the title or the tools.
  headerActions: {
    flexDirection: 'row',
    flexShrink: 1,
    minWidth: 0,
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
  savedHeading: { ...Type.block.title.xl, marginTop: Spacing['8'], marginBottom: Spacing['4'] },
  listTools: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing['4'], paddingHorizontal: Page.gutter },
  listTool: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1'], minHeight: Size.touch },
  listToolLast: { marginLeft: 'auto' },
  listToolText: { ...Type.line.medium.sm },
  noCheck: { width: IconSize.md },
});

const archiveStyles = StyleSheet.create({
  archiveSection: {
    paddingHorizontal: Page.gutter,
    marginTop: Spacing['7'],
  },
  // Its first month stands level with the open page beside it.
  archivePage: { marginTop: 0 },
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
});
