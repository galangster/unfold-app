import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  View,
  TouchableOpacity,
  FlatList,
  ListRenderItemInfo,
  TextInput,
  StyleSheet,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Share,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeOut,
  runOnJS,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Gesture, GestureDetector, Directions } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {
  PencilSimpleIcon,
  BookOpenIcon,
  MagnifyingGlassIcon,
  ArrowBendDownRightIcon,
  CheckIcon,
  XIcon,
  PlusIcon,
  NotepadIcon,
  CaretRightIcon,
  FolderSimplePlusIcon,
  TrashIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Shadow } from '@/constants/shadows';
import { Duration, Ease, Delay, beat } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore, type BibleHighlight, type Note, type NoteFolder } from '@/lib/store';
import { formatScriptureReference } from '@/lib/bible-constants';
import { useUIState } from '@/lib/ui-state';
import { NoteCard } from '@/components/notebook/NoteCard';
import { SwipeableNoteCard } from '@/components/notebook/SwipeableNoteCard';
import { FolderChips, type FolderChipAction } from '@/components/notebook/FolderChips';
// FolderChips — horizontal scrollable folder filter pills
import { CreateFolderSheet } from '@/components/notebook/CreateFolderSheet';
import { MoveFolderSheet } from '@/components/notebook/MoveFolderSheet';
import { UndoToast } from '@/components/UndoToast';
import { SavedSegment, useSavedUndo } from '@/components/saved/SavedSegment';
import { stripHtml, isHtmlContent } from '@/lib/note-html';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { alpha, Sheet } from '@/components/ui';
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
  formatJournalDay,
  sortJournalItemsByDateDescending,
  type JournalMonthMarker,
} from '@/lib/journal-month-groups';
import { Fixed } from '@/constants/colors';

type Segment = 'reflections' | 'notebook' | 'saved';

const SEGMENTS: { id: Segment; label: string }[] = [
  { id: 'reflections', label: 'Reflections' },
  { id: 'notebook', label: 'Notebook' },
  { id: 'saved', label: 'Saved' },
];

function isSegment(value: unknown): value is Segment {
  return SEGMENTS.some((segment) => segment.id === value);
}

const JOURNAL_UNDO_MS = 5000;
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
  easing: Easing.out(Easing.cubic),
};
const JOURNAL_SWIPE_DIRECTION_LIMIT = 100_000;

// ============================================================================
// Segmented Control Component
// ============================================================================

interface SegmentedControlProps {
  activeSegment: Segment;
  onSegmentChange: (segment: Segment) => void;
  fontScale: number;
}

function SegmentedControl({ activeSegment, onSegmentChange, fontScale }: SegmentedControlProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const [containerWidth, setContainerWidth] = useState(0);

  const activeIndex = Math.max(0, SEGMENTS.findIndex((segment) => segment.id === activeSegment));
  const segmentWidth = containerWidth > 0 ? containerWidth / SEGMENTS.length : 0;
  const minimumLabelWidth = Math.ceil(14 * Math.min(fontScale, 1.8) * 0.62 * 11) + 16;
  const stacked = segmentWidth > 0 && segmentWidth < minimumLabelWidth;

  const indicatorTranslateX = useSharedValue(activeIndex * segmentWidth);

  // Update animation when segment changes — fast ease-out, no bounce.
  // Keep shared-value writes out of render to avoid Reanimated runtime warnings.
  const prevIndex = useRef(activeIndex);
  useEffect(() => {
    if (prevIndex.current !== activeIndex && segmentWidth > 0) {
      indicatorTranslateX.value = reducedMotion
        ? activeIndex * segmentWidth
        : withTiming(activeIndex * segmentWidth, {
            duration: Duration.normal,
            easing: Easing.out(Easing.cubic),
          });
      prevIndex.current = activeIndex;
    }
  }, [activeIndex, indicatorTranslateX, reducedMotion, segmentWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorTranslateX.value }],
    width: segmentWidth,
  }));

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setContainerWidth(width);
  }, []);

  // When containerWidth changes and we know the index, set position without animation.
  const containerWidthRef = useRef(0);
  useEffect(() => {
    if (containerWidth > 0 && containerWidthRef.current !== containerWidth) {
      containerWidthRef.current = containerWidth;
      indicatorTranslateX.value = activeIndex * (containerWidth / SEGMENTS.length);
    }
  }, [activeIndex, containerWidth, indicatorTranslateX]);

  const handlePress = useCallback(
    (segment: Segment) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSegmentChange(segment);
    },
    [onSegmentChange],
  );

  return (
    <View
      onLayout={handleLayout}
      style={[
        segStyles.container,
        stacked && segStyles.containerStacked,
        {
          backgroundColor: 'transparent',
          borderColor: colors.border,
        },
      ]}
    >
      {/* Sliding indicator */}
      {segmentWidth > 0 && !stacked && (
        <Animated.View
          style={[
            segStyles.indicator,
            {
              backgroundColor: colors.accent,
            },
            indicatorStyle,
          ]}
        />
      )}

      {SEGMENTS.map((segment, index) => {
        const isActive = activeSegment === segment.id;
        return (
          <TouchableOpacity
            key={segment.id}
            onPress={() => handlePress(segment.id)}
            style={[
              segStyles.segment,
              stacked && segStyles.segmentStacked,
              stacked && { borderBottomColor: isActive ? colors.accent : 'transparent' },
            ]}
            activeOpacity={PressOpacity.default}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={`${segment.label} tab, ${index + 1} of ${SEGMENTS.length}`}
          >
            <Text
              key={fontScale}
              numberOfLines={1}
              style={[
                segStyles.segmentText,
                {
                  fontFamily: FontFamily.uiMedium,
                  color: isActive ? colors.text : colors.textMuted,
                },
              ]}
            >
              {segment.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const segStyles = StyleSheet.create({
  containerStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  container: {
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 2,
    borderRadius: Radius.full,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    zIndex: 1,
  },
  segmentText: {
    fontSize: FontSize.sm,
    letterSpacing: Tracking.wide,
  },
  segmentStacked: {
    flex: 0,
    alignItems: 'flex-start',
    paddingVertical: Spacing[2],
    borderBottomWidth: 2,
  },
});

function JournalMonthHeader({ marker }: { marker: JournalMonthMarker }) {
  const { colors } = useTheme();
  return (
    <View style={archiveStyles.monthHeader} accessibilityRole="header">
      <Text style={[archiveStyles.monthTitle, { color: colors.text }]}>{marker.label}</Text>
      <Text style={[archiveStyles.monthCount, { color: colors.textMuted }]}>
        {marker.countLabel}
      </Text>
    </View>
  );
}

function JournalNoResults({ message, onClear }: { message: string; onClear: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={mainStyles.noResultsContainer}>
      <MagnifyingGlassIcon size={IconSize['2xl']} color={colors.textSubtle} weight="light" />
      <Text style={[archiveStyles.emptyTitle, { color: colors.text }]}>No matches</Text>
      <Text style={[mainStyles.noResultsText, { color: colors.textMuted }]}>{message}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Clear journal search"
        activeOpacity={PressOpacity.default}
        onPress={onClear}
        style={[archiveStyles.clearSearchAction, { borderColor: colors.border }]}
      >
        <Text style={[archiveStyles.clearSearchText, { color: colors.accent }]}>Clear search</Text>
      </TouchableOpacity>
    </View>
  );
}

// ============================================================================
// Notebook Empty State
// ============================================================================

interface NotebookEmptyStateProps {
  onCreateNote: () => void;
}

function NotebookEmptyState({ onCreateNote }: NotebookEmptyStateProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.xs).easing(Ease.out)}
      style={emptyStyles.container}
    >
      <NotepadIcon
        size={IconSize['5xl']}
        color={colors.accent}
        weight="light"
        style={{ opacity: 0.5 }}
      />

      <Text style={[emptyStyles.headline, { color: colors.text }]}>
        Your notebook awaits.
      </Text>

      <Text style={[emptyStyles.description, { color: colors.textMuted }]}>
        Sermon notes, study reflections, quiet time thoughts — capture it all in one place.
      </Text>

      {/* Ghost skeleton card */}
      <View
        style={[
          emptyStyles.ghostCard,
          {
            backgroundColor: colors.backgroundElevated,
            borderColor: colors.border,
            shadowColor: Fixed.black,
          },
        ]}
      >
        <View
          style={[
            emptyStyles.ghostLine,
            { backgroundColor: colors.border, width: '70%' },
          ]}
        />
        <View
          style={[
            emptyStyles.ghostLine,
            { backgroundColor: colors.border, width: '90%' },
          ]}
        />
        <View
          style={[
            emptyStyles.ghostLine,
            { backgroundColor: colors.border, width: '50%' },
          ]}
        />
      </View>

      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onCreateNote();
        }}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel="Write your first note"
        style={[
          emptyStyles.ctaButton,
          {
            backgroundColor: colors.accent,
            shadowColor: colors.accent,
          },
        ]}
      >
        <Text style={[emptyStyles.ctaText, { color: colors.background }]}>Write your first note</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const emptyStyles = StyleSheet.create({
  container: {
    borderRadius: Radius.lg,
    padding: Spacing['8'],
    alignItems: 'center',
  },
  headline: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.title,
    textAlign: 'center',
    marginTop: Spacing['4'],
    marginBottom: Spacing['2'],
  },
  description: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    textAlign: 'center',
    lineHeight: Leading[22],
    marginBottom: Spacing['6'],
  },
  ghostCard: {
    width: '100%',
    borderRadius: Radius.card,
    padding: Spacing[5],
    opacity: 0.4,
    borderWidth: 1,
    ...Shadow.sm,
  },
  ghostLine: {
    height: 10,
    borderRadius: Radius.full,
    marginBottom: Spacing['2.5'],
  },
  ctaButton: {
    borderRadius: Radius.md,
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing['6'],
    alignSelf: 'center',
    marginTop: Spacing['6'],
    // Tier's offsets/opacity; shadowColor: colors.accent overrides inline at the usage site.
    ...Shadow.lg,
  },
  ctaText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
  },
});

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
  const { colors } = useTheme();
  const reference = formatScriptureReference(
    highlight.bookName,
    highlight.chapter,
    highlight.verseStart,
    highlight.verseEnd,
  );

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress(highlight);
  }, [highlight, onPress]);

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel={`Verse note on ${reference}: ${highlight.note ?? ''}`}
      accessibilityHint="Opens this chapter in the Bible reader"
    >
      <View
        style={[
          verseNoteStyles.card,
          {
            backgroundColor: colors.backgroundElevated,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={verseNoteStyles.referenceRow}>
          <BookOpenIcon size={IconSize.sm} color={colors.accent} weight="light" />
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
    </TouchableOpacity>
  );
}

const verseNoteStyles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    padding: Spacing['4'],
    marginBottom: Spacing['2.5'],
    borderWidth: 1,
    ...Shadow.sm,
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    marginBottom: Spacing['1.5'],
  },
  reference: {
    flex: 1,
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
  },
  note: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
    marginBottom: Spacing['2'],
  },
  verseText: {
    fontFamily: FontFamily.bodyItalic,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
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
        translateY.value = withTiming(visible ? 0 : 12, { duration: Duration.normal });
        opacity.value = withTiming(visible ? 1 : 0, { duration: Duration.normal });
      }
      prevVisible.current = visible;
    }
  }, [opacity, reducedMotion, translateY, visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
  }));

  const handlePressIn = useCallback(() => {
    scale.value = withTiming(0.96, { duration: Duration.instant });
  }, [scale]);

  const handlePressOut = useCallback(() => {
    scale.value = withTiming(1.0, { duration: Duration.fast });
  }, [scale]);

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPress();
  }, [onPress]);

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(beat(2)).easing(Ease.out)}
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
      <TouchableOpacity
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={PressOpacity.none}
        hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel="Create new note"
        style={fabStyles.touchable}
      >
        <PlusIcon size={IconSize['2xl']} color={colors.background} weight="bold" />
      </TouchableOpacity>
    </Animated.View>
  );
}

// Absolute children ignore the SafeAreaView padding, so the side inset is added here.
const FAB_EDGE_OFFSET = 24;

const fabStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    // Tier's offsets/opacity; shadowColor: colors.accent overrides inline at the usage site.
    ...Shadow.lg,
    zIndex: 100,
  },
  touchable: {
    width: 52,
    height: 52,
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    <Sheet visible={visible} onClose={onClose} bottomPadding={24}>
      {/* Header — folder name (branded, no platform chrome) */}
      <Text
        style={[folderSheetStyles.title, { color: colors.text }]}
        numberOfLines={1}
      >
        {folderName}
      </Text>

      {isRenaming ? (
        <View style={folderSheetStyles.renameRow}>
          <TextInput
            ref={renameInputRef}
            testID="folder-rename-input"
            style={[
              folderSheetStyles.renameInput,
              {
                color: colors.text,
                backgroundColor: colors.background,
                borderColor: isRenameEnabled
                  ? alpha(colors.accent, 0.25)
                  : colors.border,
              },
            ]}
            value={draftName}
            onChangeText={setDraftName}
            placeholder="Folder name"
            placeholderTextColor={colors.textHint}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            autoCapitalize="sentences"
            autoCorrect={false}
            returnKeyType="done"
            maxLength={40}
            onSubmitEditing={handleSubmitRename}
            accessibilityLabel="Rename folder"
            accessibilityHint="Edit the folder name, then tap the save button"
          />
          <TouchableOpacity
            onPress={handleSubmitRename}
            disabled={!isRenameEnabled}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel="Save folder name"
            accessibilityState={{ disabled: !isRenameEnabled }}
            style={[
              folderSheetStyles.saveButton,
              {
                backgroundColor: colors.accent,
                opacity: isRenameEnabled ? 1 : 0.4,
              },
            ]}
          >
            <CheckIcon size={IconSize.xl} color={colors.background} weight="bold" />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={folderSheetStyles.actions}>
          <FolderActionRow
            icon={<PencilSimpleIcon size={IconSize.xl} color={colors.text} weight="light" />}
            label="Rename"
            onPress={handleStartRename}
          />
          <FolderActionRow
            icon={<FolderSimplePlusIcon size={IconSize.xl} color={colors.text} weight="light" />}
            label="Add subfolder"
            onPress={onAddSubfolder}
          />
          <FolderActionRow
            icon={<TrashIcon size={IconSize.xl} color={colors.error} weight="light" />}
            label="Delete folder"
            destructive
            onPress={onDelete}
          />
        </View>
      )}
    </Sheet>
  );
}

interface FolderActionRowProps {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

function FolderActionRow({ icon, label, onPress, destructive }: FolderActionRowProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={PressOpacity.default}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={folderSheetStyles.actionRow}
    >
      <View style={folderSheetStyles.actionIcon}>{icon}</View>
      <Text
        style={[
          folderSheetStyles.actionLabel,
          { color: destructive ? colors.error : colors.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const folderSheetStyles = StyleSheet.create({
  title: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.lg,
    marginBottom: Spacing['4'],
  },
  actions: {
    gap: Spacing['1'],
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3.5'],
    paddingVertical: Spacing['3.5'],
  },
  actionIcon: {
    width: 24,
    alignItems: 'center',
  },
  actionLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.base,
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  renameInput: {
    flex: 1,
    fontFamily: FontFamily.ui,
    fontSize: FontSize.base,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  saveButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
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

  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();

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

  // Hide tab bar when any sheet is open so it doesn't show through the Modal
  const setTabBarHidden = useUIState((s) => s.setTabBarHidden);
  const anySheetOpen = showCreateFolderSheet || showMoveFolderSheet || folderForActions !== null;
  useEffect(() => {
    setTabBarHidden(anySheetOpen, 'instant');
    return () => setTabBarHidden(false, 'instant');
  }, [anySheetOpen, setTabBarHidden]);

  const lastScrollY = useRef(0);
  const tabBarHeight = 56 + insets.bottom;

  const currentDevotional = devotionals.find((d) => d.id === currentDevotionalId);

  // ---- Reflections data (existing logic, unchanged) ----
  const entriesByDevotional = useMemo(() => {
    const grouped = new Map<string, typeof journalEntries>();
    for (const entry of journalEntries) {
      const existing = grouped.get(entry.devotionalId) ?? [];
      existing.push(entry);
      grouped.set(entry.devotionalId, existing);
    }
    return grouped;
  }, [journalEntries]);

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

  const todayQuestion = useMemo(() => {
    if (!currentDayData) return null;
    if (!currentDayData.reflectionQuestions?.length) return null;
    return {
      question: currentDayData.reflectionQuestions[0],
      dayNumber: currentDayData.dayNumber,
      dayTitle: currentDayData.title,
    };
  }, [currentDayData]);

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

  const remainingReflections = useMemo(() => {
    if (!reflectionQuestions.length) return 0;
    return Math.max(0, reflectionQuestions.length - answeredReflectionCount);
  }, [reflectionQuestions, answeredReflectionCount]);
  // The card above the Go Deeper row already shows the first unanswered question.
  const moreReflections = Math.max(0, remainingReflections - 1);

  const isAllReflectionsDone = useMemo(() => {
    if (!reflectionQuestions.length) return false;
    return answeredReflectionCount >= reflectionQuestions.length;
  }, [reflectionQuestions, answeredReflectionCount]);

  // Same day as todayEntry and the questions above: the card meta describes
  // the entry for the day being reflected on. currentDay has already advanced
  // to the next day, whose entry never exists yet, so Completed/Continue
  // could never show.
  const hasExistingEntry = useMemo(() => {
    if (!currentDevotional) return false;
    const reflectionDay = currentDayData?.dayNumber ?? currentDevotional.currentDay;
    return journalEntries.some(
      (e) =>
        e.devotionalId === currentDevotional.id &&
        e.dayNumber === reflectionDay,
    );
  }, [currentDevotional, currentDayData, journalEntries]);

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
      const plainContent = isHtmlContent(n.content) ? stripHtml(n.content) : n.content;
      byId.set(
        n.id,
        [n.title, plainContent, ...n.tags, ...n.scriptureRefs.map((r) => r.reference)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      );
    }
    return byId;
  }, [notes]);

  const filteredNotes = useMemo(() => {
    let filtered = [...notes];

    // Folder filter — direct children only (not descendant subfolders)
    if (activeFolderId !== null) {
      filtered = filtered.filter((n) => n.folderId === activeFolderId);
    }

    // Search filter (applies to both segments when active)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((n) => noteSearchText.get(n.id)?.includes(query) ?? false);
    }

    // Sort by updatedAt descending
    return sortJournalItemsByDateDescending(filtered, (note) => note.updatedAt);
  }, [notes, activeFolderId, searchQuery, noteSearchText]);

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
    const sorted = sortJournalItemsByDateDescending(journalEntries, (entry) => entry.updatedAt);
    if (!searchQuery.trim()) return sorted;
    const query = searchQuery.toLowerCase().trim();
    return sorted.filter((entry) => {
      const devotional = devotionals.find((d) => d.id === entry.devotionalId);
      const day = devotional?.days.find(
        (d) => d.dayNumber === entry.dayNumber,
      );
      const searchableText = [
        entry.content,
        day?.title,
        devotional?.title,
        ...(entry.questionResponses?.map(
          (qr) => `${qr.question} ${qr.response}`,
        ) ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return searchableText.includes(query);
    });
  }, [journalEntries, searchQuery, devotionals]);

  const noteMonthMarkers = useMemo(
    () => buildJournalMonthMarkers(filteredNotes, (note) => note.updatedAt),
    [filteredNotes],
  );

  const reflectionMonthMarkers = useMemo(
    () => buildJournalMonthMarkers(filteredEntries, (entry) => entry.updatedAt),
    [filteredEntries],
  );

  // WR-07: search on the Reflections segment renders filteredEntries in
  // place of the browse sections (mirrors Notebook's search collapse).
  const isSearchingReflections = activeSegment === 'reflections' && searchQuery.trim().length > 0;

  // ---- Handlers ----
  const handleWriteToday = useCallback(() => {
    if (!currentDevotional) {
      logger.warn('[Journal] handleWriteToday with no current devotional');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    if (!gate()) return;
    router.push({
      pathname: '/(tabs)/(journal)/note-detail',
      params: {
        startEditing: 'true',
        ...(activeFolderId ? { folderId: activeFolderId } : {}),
      },
    });
  }, [router, activeFolderId, gate]);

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

  const handleNoteShare = useCallback(async (note: Note) => {
    const plainContent = isHtmlContent(note.content)
      ? stripHtml(note.content)
      : note.content;
    const shareTitle = note.title.trim() || 'Note';
    const shareMessage = note.title.trim()
      ? `${note.title}\n\n${plainContent}`
      : plainContent;

    try {
      await Share.share({ title: shareTitle, message: shareMessage });
    } catch {
      // User cancelled or share failed — no action needed
    }
  }, []);

  const handleNoteMove = useCallback((note: Note) => {
    setNoteToMove(note);
    setShowMoveFolderSheet(true);
  }, []);

  const handleMoveFolderSelect = useCallback(
    (folderId: string | null) => {
      if (!noteToMove) return;
      moveNoteToFolder(noteToMove.id, folderId);
      setNoteToMove(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    [noteToMove, moveNoteToFolder],
  );

  const handleCreateFolderSubmit = useCallback(
    (name: string, color?: string, parentId?: string) => {
      if (!gate()) return;
      addFolder(name, color, parentId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    [addFolder, gate],
  );

  // Track which parent folder we're creating a subfolder inside
  const [createFolderParent, setCreateFolderParent] = useState<{ id: string; name: string } | null>(null);

  // Open the branded folder-actions sheet (#12 — replaces the OS long-press Alert)
  const handleFolderLongPress = useCallback((folder: NoteFolder) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    setUndoActions([]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
    },
    [],
  );

  const reflectionsSwipeX = useSharedValue(0);
  const notebookSwipeX = useSharedValue(0);

  const switchToNotebookFromSwipe = useCallback(() => {
    if (activeSegment === 'notebook') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveSegment('notebook');
  }, [activeSegment]);

  const switchToReflectionsFromSwipe = useCallback(() => {
    if (activeSegment === 'reflections') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveSegment('reflections');
  }, [activeSegment]);

  // Segmented-control flings step one segment at a time in either direction.
  const stepSegmentFromFling = useCallback(
    (delta: 1 | -1) => {
      const index = SEGMENTS.findIndex((segment) => segment.id === activeSegment);
      const next = SEGMENTS[index + delta];
      if (!next) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
          onPress={handleNotePress}
          onShare={handleNoteShare}
          onMove={handleNoteMove}
          onDelete={handleNoteDelete}
        />
      </Animated.View>
    ),
    [
      notebookSwipeStyle,
      noteMonthMarkers,
      handleNotePress,
      handleNoteShare,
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
          {/* Header with search toggle */}
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
            style={mainStyles.headerRow}
          >
            <Text
              key={adaptiveLayout.fontScale}
              style={[mainStyles.headerTitle, { color: colors.text }]}
            >
              Journal
            </Text>
            <View style={mainStyles.headerActions}>
              {isAmbientAudioEnabled() ? <AmbientMusicEntry /> : null}
              {hasContent && (
                <TouchableOpacity
                  onPress={() => {
                    setShowSearch(!showSearch);
                    if (showSearch) setSearchQuery('');
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={PressOpacity.default}
                  style={mainStyles.headerAction}
                  accessibilityRole="button"
                  accessibilityLabel={showSearch ? 'Close journal search' : 'Search journal'}
                >
                  {showSearch ? (
                    <XIcon
                      size={IconSize.xl}
                      color={colors.textMuted}
                      weight="light"
                    />
                  ) : (
                    <MagnifyingGlassIcon
                      size={IconSize.xl}
                      color={colors.textMuted}
                      weight="light"
                    />
                  )}
                </TouchableOpacity>
              )}
              <ProfileEntryButton testID="journal-profile-button" />
            </View>
          </Animated.View>

          {/* Search Bar */}
          {showSearch && (
            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
              style={mainStyles.searchContainer}
            >
              <View
                style={[
                  mainStyles.searchBar,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                    shadowColor: Fixed.black,
                  },
                ]}
              >
                <MagnifyingGlassIcon
                  size={IconSize.md}
                  color={colors.textSubtle}
                  weight="light"
                />
                <TextInput
                  accessibilityLabel={
                    activeSegment === 'saved' ? 'Search saved highlights, notes and bookmarks' : 'Search journal entries and notes'
                  }
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={activeSegment === 'saved' ? 'Search saved...' : 'Search entries...'}
                  placeholderTextColor={colors.textHint}
                  selectionColor={colors.accent}
                  cursorColor={colors.accent}
                  autoFocus
                  style={[mainStyles.searchInput, { color: colors.text }]}
                />
              </View>
            </Animated.View>
          )}

          {/* Segmented Control */}
          <GestureDetector gesture={segmentedSwipeGesture}>
            <View style={mainStyles.segmentContainer}>
              <SegmentedControl
                activeSegment={activeSegment}
                onSegmentChange={setActiveSegment}
                fontScale={adaptiveLayout.fontScale}
              />
            </View>
          </GestureDetector>

          {/* ================================================================ */}
          {/* REFLECTIONS TAB (existing content — unchanged) */}
          {/* ================================================================ */}
          {activeSegment === 'reflections' && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={reflectionsSwipeStyle}
              >
              {/* WR-07: reflections search results (non-virtualized — notebook
                  rows are the only FlatList-virtualized data by design) */}
              {isSearchingReflections && (
                <View style={{ paddingHorizontal: Spacing['6'], marginTop: Spacing['5'] }}>
                  {filteredEntries.length === 0 ? (
                    <JournalNoResults
                      message={`No reflections match “${searchQuery}”.`}
                      onClear={() => setSearchQuery('')}
                    />
                  ) : (
                    filteredEntries.map((entry, index) => {
                      const entryDevotional = devotionals.find((d) => d.id === entry.devotionalId);
                      const entryDay = entryDevotional?.days.find((d) => d.dayNumber === entry.dayNumber);
                      const preview = (entry.content || entry.questionResponses?.[0]?.response || '').replace(/<[^>]+>/g, '').trim();
                      return (
                        <View key={entry.id}>
                        {reflectionMonthMarkers[index] ? (
                          <JournalMonthHeader marker={reflectionMonthMarkers[index]} />
                        ) : null}
                        <TouchableOpacity
                          activeOpacity={PressOpacity.default}
                          accessibilityRole="button"
                          accessibilityLabel={`Reflection, day ${entry.dayNumber}${entryDevotional ? `, ${entryDevotional.title}` : ''}`}
                          onPress={() => router.push({ pathname: '/(tabs)/(today)/journal-detail', params: { entryId: entry.id } })}
                        >
                          <View
                            style={[archiveStyles.entryRow, { borderBottomColor: colors.border }]}
                          >
                            <View style={archiveStyles.dateColumn}>
                              <Text style={[archiveStyles.day, { color: colors.text }]}>
                                {formatJournalDay(entry.updatedAt)}
                              </Text>
                            </View>
                            <View style={archiveStyles.entryContent}>
                              <Text
                                numberOfLines={2}
                                style={[archiveStyles.entryTitle, { color: colors.text }]}
                              >
                                {entryDay?.title ?? entryDevotional?.title ?? `Day ${entry.dayNumber}`}
                              </Text>
                            {preview ? (
                              <Text numberOfLines={2} style={[archiveStyles.entryPreview, { color: colors.textMuted }]}>
                                {preview}
                              </Text>
                            ) : null}
                              <Text style={[archiveStyles.entryMeta, { color: colors.textMuted }]}>
                                {`Day ${entry.dayNumber} · ${formatRelativeDate(entry.updatedAt)}`}
                              </Text>
                            </View>
                            <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                          </View>
                        </TouchableOpacity>
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* Today's Reflection Card */}
              {!isSearchingReflections && currentDevotional && (
                <Animated.View
                  entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.xs).easing(Ease.out)}
                  style={{ paddingHorizontal: Spacing['6'], marginTop: Spacing['5'] }}
                >
                  <TouchableOpacity
                    onPress={handleWriteToday}
                    activeOpacity={PressOpacity.default}
                    accessibilityRole="button"
                    accessibilityLabel={
                      hasExistingEntry
                        ? "Continue today's reflection"
                        : "Start today's reflection"
                    }
                    accessibilityHint="Opens journal editor for today"
                  >
                    <View
                      style={{
                        backgroundColor: alpha(colors.accent, 0.035),
                        borderRadius: Radius.md,
                        padding: Spacing['4'],
                        borderWidth: 1,
                        borderColor: alpha(colors.accent, 0.14),
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: FontFamily.display,
                          fontSize: FontSize.lg,
                          lineHeight: Leading[24],
                          color: colors.text,
                          marginBottom: Spacing['1'],
                        }}
                        numberOfLines={2}
                      >
                        {currentDayData?.title
                          ? currentDayData.title
                          : `Day ${currentDevotional.currentDay}`}
                      </Text>
                      <Text
                        style={{
                          ...Typography.cardMeta,
                          color: colors.textMuted,
                          marginBottom: currentDayData?.scriptureReference || firstUnansweredQuestion
                            ? Spacing['1.5']
                            : 0,
                        }}
                      >
                        {`Day ${currentDayData?.dayNumber ?? currentDevotional.currentDay} of ${Math.max(currentDevotional.totalDays, currentDevotional.days.length)}`}
                      </Text>

                      {currentDayData?.scriptureReference && (
                        <Text
                          style={{
                            fontFamily: FontFamily.bodyItalic,
                            fontSize: FontSize.footnote,
                            color: colors.textMuted,
                            marginBottom: firstUnansweredQuestion ? Spacing['3.5'] : 0,
                          }}
                        >
                          {currentDayData.scriptureReference}
                        </Text>
                      )}

                      {firstUnansweredQuestion && (
                        <Text
                          style={{
                            fontFamily: FontFamily.bodyItalic,
                            fontSize: FontSize.sm,
                            color: colors.text,
                            lineHeight: Leading[22],
                            opacity: 0.7,
                          }}
                          numberOfLines={2}
                        >
                          {`“${firstUnansweredQuestion.question}”`}
                        </Text>
                      )}

                    </View>
                  </TouchableOpacity>
                </Animated.View>
              )}

              {/* Go Deeper: opens the day's questions, focused on the first
                  unanswered one. The card above opens free write, so this row
                  stays for the last question too. */}
              {!isSearchingReflections && currentDevotional &&
                firstUnansweredQuestion &&
                reflectionQuestions.length > 1 && (
                  <Animated.View
                    entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.xs).easing(Ease.out)}
                    style={{ paddingHorizontal: Spacing['6'], marginTop: Spacing['4'] }}
                  >
                    <TouchableOpacity
                      onPress={() =>
                        handleQuestionTap(firstUnansweredQuestion.index)
                      }
                      activeOpacity={PressOpacity.default}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: Spacing['2.5'],
                          paddingVertical: Spacing['3'],
                          paddingHorizontal: Spacing['4'],
                          backgroundColor: colors.inputBackground,
                          borderRadius: Radius.md,
                          ...Shadow.sm,
                        }}
                      >
                        <ArrowBendDownRightIcon
                          size={IconSize.sm}
                          color={colors.accent}
                          weight="light"
                        />
                        <Text
                          style={{
                            flex: 1,
                            fontFamily: FontFamily.ui,
                            fontSize: FontSize.footnote,
                            color: colors.textMuted,
                          }}
                        >
                          {moreReflections > 0
                            ? `${moreReflections} more reflection${moreReflections !== 1 ? 's' : ''} to explore`
                            : 'Answer the last reflection'}
                        </Text>
                        {answeredReflectionCount > 0 && (
                          <Text
                            style={{
                              fontFamily: FontFamily.ui,
                              fontSize: FontSize.xs,
                              color: colors.accent,
                            }}
                          >
                            {answeredReflectionCount}/{reflectionQuestions.length}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  </Animated.View>
                )}

              {/* Quiet Archive — individual written reflections in date order. */}
              {!isSearchingReflections && filteredEntries.length > 0 && (
                <Animated.View
                  entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).delay(Delay.sm).easing(Ease.out)}
                  style={archiveStyles.archiveSection}
                >
                  <View style={archiveStyles.archiveHeadingRow}>
                    <TouchableOpacity
                      activeOpacity={PressOpacity.default}
                      onPress={() => router.push('/(tabs)/(you)/past-devotionals')}
                      accessibilityRole="link"
                      accessibilityLabel="See all studies"
                      style={archiveStyles.viewAllAction}
                    >
                      <Text style={[archiveStyles.viewAllText, { color: colors.textMuted }]}>See all</Text>
                      <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight="bold" />
                    </TouchableOpacity>
                  </View>
                  {filteredEntries.map((entry, index) => {
                    const entryDevotional = devotionals.find((d) => d.id === entry.devotionalId);
                    const entryDay = entryDevotional?.days.find((d) => d.dayNumber === entry.dayNumber);
                    const preview = (entry.content || entry.questionResponses?.[0]?.response || '')
                      .replace(/<[^>]+>/g, '')
                      .trim();
                    const marker = reflectionMonthMarkers[index];
                    return (
                      <View key={entry.id}>
                        {marker ? <JournalMonthHeader marker={marker} /> : null}
                        <TouchableOpacity
                          activeOpacity={PressOpacity.default}
                          accessibilityRole="button"
                          accessibilityLabel={`Reflection, day ${entry.dayNumber}${entryDevotional ? `, ${entryDevotional.title}` : ''}`}
                          onPress={() => router.push({ pathname: '/(tabs)/(today)/journal-detail', params: { entryId: entry.id } })}
                        >
                          <View style={[archiveStyles.entryRow, { borderBottomColor: colors.border }]}>
                            <View style={archiveStyles.dateColumn}>
                              <Text style={[archiveStyles.day, { color: colors.text }]}>{formatJournalDay(entry.updatedAt)}</Text>
                            </View>
                            <View style={archiveStyles.entryContent}>
                              <Text numberOfLines={2} style={[archiveStyles.entryTitle, { color: colors.text }]}>
                                {entryDay?.title ?? entryDevotional?.title ?? `Day ${entry.dayNumber}`}
                              </Text>
                              {preview ? (
                                <Text numberOfLines={2} style={[archiveStyles.entryPreview, { color: colors.textMuted }]}>
                                  {preview}
                                </Text>
                              ) : null}
                              <Text style={[archiveStyles.entryMeta, { color: colors.textMuted }]}>
                                {`Day ${entry.dayNumber} · ${entryDevotional?.title ?? 'Reflection'}`}
                              </Text>
                            </View>
                            <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                          </View>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </Animated.View>
              )}
              {!isSearchingReflections && filteredEntries.length === 0 && !currentDevotional && (
                <View style={mainStyles.noResultsContainer}>
                  <Text style={[archiveStyles.emptyTitle, { color: colors.text }]}>No written reflections yet</Text>
                  <Text style={[mainStyles.noResultsText, { color: colors.textMuted }]}>They gather here by month.</Text>
                </View>
              )}
              </Animated.View>
          )}

          {/* ================================================================ */}
          {/* NOTEBOOK TAB (new content) */}
          {/* ================================================================ */}
          {activeSegment === 'notebook' && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={notebookSwipeStyle}
              >
                {/* Folder filter chips */}
                <View style={mainStyles.filterRow}>
                <FolderChips
                  folders={folders}
                  activeFolderId={activeFolderId}
                  onSelectFolder={setActiveFolderId}
                  onCreateFolder={() => {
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
                    setCurrentParentId(folderId);
                    if (folderId) setActiveFolderId(folderId);
                    else setActiveFolderId(null);
                  }}
                />
              </View>

              {/* WR-15: Recently Deleted entry point — only when there is
                  something to recover. */}
              {deletedNotesCount > 0 && !searchQuery.trim() && (
                <TouchableOpacity
                  activeOpacity={PressOpacity.default}
                  onPress={() => router.push('/(tabs)/(journal)/recently-deleted')}
                  accessibilityRole="button"
                  accessibilityLabel={`Recently deleted, ${deletedNotesCount} ${deletedNotesCount === 1 ? 'note' : 'notes'}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    alignSelf: 'flex-end',
                    gap: Spacing[1],
                    paddingHorizontal: Spacing['6'],
                    marginTop: Spacing['2'],
                  }}
                >
                  <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.textMuted }}>
                    {`Recently deleted (${deletedNotesCount})`}
                  </Text>
                  <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight="bold" />
                </TouchableOpacity>
              )}

              {/* Empty states only — populated notes render as virtualized
                  FlatList rows below this header (WR-24). Suppressed while a
                  search still has verse-note matches (rendered in the list
                  footer) so "no notes match" never contradicts visible rows. */}
              {filteredNotes.length === 0 && !(searchQuery.trim() && verseNoteMatches.length > 0) && (
                    !searchQuery.trim() && activeFolderId === null && currentParentId === null ? (
                      <View style={{ paddingHorizontal: Spacing['6'] }}>
                        <NotebookEmptyState onCreateNote={handleCreateNote} />
                      </View>
                    ) : searchQuery.trim() ? (
                      <JournalNoResults
                        message={`No notes match “${searchQuery}”.`}
                        onClear={() => setSearchQuery('')}
                      />
                    ) : (
                      <View style={mainStyles.noResultsContainer}>
                        <Text style={[mainStyles.noResultsText, { color: colors.textMuted }]}>
                          {activeFolderId !== null
                            ? 'No notes in this folder yet.\nLong-press a folder to add subfolders.'
                            : 'No notes here yet.'}
                        </Text>
                      </View>
                    )
                  )}
              </Animated.View>
          )}

          {/* ================================================================ */}
          {/* SAVED TAB — highlights, Bible notes, bookmarks */}
          {/* ================================================================ */}
          {activeSegment === 'saved' && (
            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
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
        {activeSegment === 'notebook' && (
          <FloatingActionButton
            onPress={handleCreateNote}
            visible={fabVisible && !anySheetOpen}
            tabBarHeight={tabBarHeight}
          />
        )}

        {/* Undo toast for note/folder deletion */}
        <UndoToast
          visible={undoActions.length > 0}
          message={
            undoActions.length > 1
              ? `${undoActions.length} items deleted`
              : undoActions[0]?.type === 'folder'
              ? `${(undoActions[0] as typeof undoActions[0] & { type: 'folder'; folder: { name: string } }).folder.name} deleted`
              : 'Note deleted'
          }
          onUndo={handleUndoAction}
          onDismiss={handleUndoDismiss}
          duration={JOURNAL_UNDO_MS}
        />

        {/* Undo toast for Saved removals (highlights, Bible notes, bookmarks) */}
        <UndoToast
          visible={savedUndo.visible && undoActions.length === 0}
          message={savedUndo.message}
          onUndo={savedUndo.undo}
          onDismiss={savedUndo.dismiss}
          duration={savedUndo.duration}
        />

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
          onCreateFolder={() => setShowCreateFolderSheet(true)}
          onDeleteFolder={(folderId) => {
            if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);

            const folder = folders.find((f) => f.id === folderId);
            if (!folder) return;

            const plan = prepareJournalFolderDelete({
              folder,
              folders,
              notes,
              descendantFolderIds: getDescendantFolderIds(folderId),
              activeFolderId,
              currentParentId,
            });

            setUndoActions((prev) => [...prev, plan.undoAction]);
            storeDeleteFolder(folderId, false);

            if (plan.navigation.activeFolderId !== activeFolderId) {
              setActiveFolderId(plan.navigation.activeFolderId);
            }
            if (plan.navigation.currentParentId !== currentParentId) {
              setCurrentParentId(plan.navigation.currentParentId);
            }

            if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
            deleteTimerRef.current = setTimeout(() => {
              setUndoActions([]);
            }, JOURNAL_UNDO_MS);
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
    </View>
  );
}

const mainStyles = StyleSheet.create({
  headerRow: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['4'],
    paddingBottom: Spacing['2'],
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['3'],
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.hero,
    lineHeight: Leading[40],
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
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    paddingHorizontal: Spacing['6'],
    marginTop: Spacing['1'],
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing['3.5'],
    paddingVertical: Spacing['2.5'],
    gap: Spacing['2.5'],
    borderWidth: 1,
    ...Shadow.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    padding: Spacing['0'],
    paddingVertical: Spacing['1'],
  },
  segmentContainer: {
    paddingHorizontal: Spacing['6'],
    marginTop: Spacing['4'],
    marginBottom: Spacing['4'],
  },
  filterRow: {
    marginBottom: Spacing['4'],
  },
  notesListContainer: {
    paddingHorizontal: Spacing['6'],
  },
  noResultsContainer: {
    borderRadius: Radius.lg,
    padding: Spacing['6'],
    alignItems: 'center',
    marginHorizontal: Spacing['6'],
    gap: Spacing['2'],
  },
  noResultsText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    textAlign: 'center',
  },
});

const archiveStyles = StyleSheet.create({
  archiveSection: {
    paddingHorizontal: Spacing['6'],
    marginTop: Spacing['7'],
  },
  archiveHeadingRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  viewAllAction: {
    minHeight: 44,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing[1],
  },
  viewAllText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
  },
  monthHeader: {
    minHeight: 48,
    paddingTop: Spacing['5'],
    paddingBottom: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  monthTitle: {
    flex: 1,
    fontFamily: FontFamily.display,
    fontSize: FontSize.title,
    lineHeight: Leading[28],
  },
  monthCount: {
    ...Typography.cardMeta,
  },
  entryRow: {
    minHeight: 112,
    paddingVertical: Spacing['4'],
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['3'],
  },
  dateColumn: {
    width: 34,
    alignItems: 'center',
  },
  day: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[28],
  },
  entryContent: {
    flex: 1,
    minWidth: 0,
  },
  entryTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.lg,
    lineHeight: Leading[24],
    marginBottom: Spacing['1'],
  },
  entryPreview: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    marginBottom: Spacing['1.5'],
  },
  entryMeta: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
  },
  emptyTitle: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.title,
    lineHeight: Leading[28],
    marginBottom: Spacing['2'],
  },
  clearSearchAction: {
    minHeight: 44,
    minWidth: 116,
    marginTop: Spacing['3'],
    paddingHorizontal: Spacing['4'],
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSearchText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
});
