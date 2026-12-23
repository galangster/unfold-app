/**
 * MoveFolderSheet — Modal bottom sheet for moving a note to a folder.
 *
 * Uses React Native Modal for reliable rendering across all screen contexts.
 * Lists all folders plus an "Unfiled" option. A check mark indicates
 * the currently assigned folder. Tapping a folder calls onSelect
 * and dismisses the sheet.
 *
 * When `onReorder` is provided, drag handles appear on each folder row.
 * Long-press the handle to start dragging, release to commit the new order.
 *
 * ANIMATION STORYBOARD
 *
 *    0ms   Modal mounts, sheet starts at translateY = OFFSCREEN
 *   16ms   Sheet springs up to rest position (spring: damping 22, stiffness 220)
 *  ~350ms  Sheet settled
 *
 *  DISMISS (swipe or tap):
 *    0ms   Sheet slides down (withTiming 180ms)
 *  180ms   onClose() fires, Modal unmounts
 *
 *  DRAG REORDER:
 *    0ms   Long-press on grip dots — row lifts (scale 1.02, shadow)
 *   ∞ms   Pan moves row, crossing ROW_HEIGHT threshold swaps positions
 *   end   Row settles, reorderFolders called
 */

import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureHandlerRootView, Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptiveSafeGutterStyle, adaptiveViewportMaxHeight } from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import {
  FolderSimpleIcon,
  FolderSimplePlusIcon,
  TrayIcon,
  CheckIcon,
  NoteIcon,
  DotsSixVerticalIcon,
  TrashIcon,
  CaretRightIcon,
  CaretLeftIcon,
  XIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { elevated, Glow } from '@/constants/shadows';
import { Ease, Duration } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { SheetScrim } from '@/components/ui/SheetScrim';
import type { NoteFolder } from '@/lib/store';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { PressScale } from '@/components/ui/PressScale';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

// ---------------------------------------------------------------------------
// Animation config
// ---------------------------------------------------------------------------

const ROW_HEIGHT = 46;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MoveFolderSheetProps {
  visible: boolean;
  onClose: () => void;
  folders: NoteFolder[];
  currentFolderId?: string;
  onSelect: (folderId: string | null) => void;
  /** Override sheet title (default: "Move to folder") */
  title?: string;
  /** Show "All Notes" option at top (for folder picker/filter mode) */
  showAllNotes?: boolean;
  /** Show "Create New Folder" button at bottom */
  onCreateFolder?: () => void;
  /** When provided, enables drag-to-reorder with grip dots */
  onReorder?: (orderedIds: string[]) => void;
  /** When provided, shows a trash icon on each folder row */
  onDeleteFolder?: (folderId: string) => void;
  /** Current parent folder being viewed — filters to show only siblings at this level */
  currentParentId?: string | null;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MoveFolderSheet({
  visible,
  onClose,
  folders,
  currentFolderId,
  onSelect,
  title = 'Move to folder',
  showAllNotes = false,
  onCreateFolder,
  onReorder,
  onDeleteFolder,
  currentParentId: initialParentId = null,
}: MoveFolderSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const sheetMaxHeight = adaptiveViewportMaxHeight(adaptiveLayout.height, 0.7);
  const { reducedMotion } = useAccessibleAnimation();
  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const { slideOut, sheetMotionStyle } = sheetMotion;
  const dismissing = useRef(false);

  // Local ordered copy of folders for drag-to-reorder
  const [orderedFolders, setOrderedFolders] = useState<NoteFolder[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Sheet-local navigation level for drilling into subfolders
  const [sheetParentId, setSheetParentId] = useState<string | null>(initialParentId ?? null);

  // Reset sheet parent when opening
  useEffect(() => {
    if (visible) {
      setSheetParentId(initialParentId ?? null);
    }
  }, [visible, initialParentId]);

  // Filter folders to only show siblings at the current sheet level
  const levelFolders = useMemo(() => {
    return [...folders]
      .filter((f) => (f.parentId ?? null) === sheetParentId)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [folders, sheetParentId]);

  // Check if a folder has children
  const hasChildren = useCallback(
    (folderId: string) => folders.some((f) => f.parentId === folderId),
    [folders],
  );

  // Build breadcrumb for current sheet level
  const sheetBreadcrumbs = useMemo(() => {
    if (!sheetParentId) return [];
    const crumbs: NoteFolder[] = [];
    let current = folders.find((f) => f.id === sheetParentId);
    while (current) {
      crumbs.unshift(current);
      current = current.parentId ? folders.find((f) => f.id === current!.parentId) : undefined;
    }
    return crumbs;
  }, [sheetParentId, folders]);

  // Sync local order when folders prop changes or sheet opens — use level-filtered folders
  useEffect(() => {
    if (visible) {
      setOrderedFolders(levelFolders);
    }
  }, [visible, levelFolders]);

  // Spring in when sheet opens, reset when it closes
  useEffect(() => {
    if (visible) {
      dismissing.current = false;
    }
  }, [visible]);

  const dismissSheet = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Commit any reorder on dismiss
    if (onReorder && orderedFolders.length > 0) {
      onReorder(orderedFolders.map((f) => f.id));
    }
    slideOut(onClose);
  }, [onClose, onReorder, orderedFolders, slideOut]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  const handleSelect = useCallback(
    (folderId: string | null) => {
      if (dismissing.current) return;
      dismissing.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSelect(folderId);
      // Commit any reorder on select
      if (onReorder && orderedFolders.length > 0) {
        onReorder(orderedFolders.map((f) => f.id));
      }
      slideOut(onClose);
    },
    [onSelect, onClose, onReorder, orderedFolders, slideOut],
  );

  const handleSwapFolders = useCallback(
    (fromId: string, direction: 'up' | 'down') => {
      setOrderedFolders((prev) => {
        const idx = prev.findIndex((f) => f.id === fromId);
        if (idx < 0) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const next = [...prev];
        [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
        return next;
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
    [],
  );

  const displayFolders = onReorder ? orderedFolders : levelFolders;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissSheet}
    >
      <GestureHandlerRootView style={styles.modalContainer}>
        <SheetScrim motion={sheetMotion} />
        {/* Transparent dismiss area (tap above sheet to close) */}
        <TouchableOpacity
          accessibilityLabel="Close without moving"
          accessibilityRole="button"
          style={styles.dismissArea}
          activeOpacity={PressOpacity.none}
          onPress={dismissSheet}
        />

        {/* Sheet — single unified surface, slides up from bottom */}
        <View
          pointerEvents="box-none"
          style={[adaptiveSafeGutterStyle(insets.left, insets.right), { width: '100%' }]}
        >
        <GestureDetector gesture={panGesture}>
          <Animated.View
            accessibilityViewIsModal
            onAccessibilityEscape={dismissSheet}
            onLayout={sheetMotion.onSheetLayout}
            style={[
              styles.sheet, elevated('sheet', isDark),
              sheetMotionStyle,
              sheetFrameStyle,
              {
                backgroundColor: colors.backgroundElevated,
                paddingBottom: insets.bottom + Spacing['4'],
                maxHeight: sheetMaxHeight,
              },
            ]}
          >
            <SheetHandle />

            <View style={styles.content}>
              {/* Header */}
              <View style={styles.headerRow}>
                <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                  {title}
                </Text>
                <PressScale
                  activeOpacity={PressOpacity.default}
                  onPress={dismissSheet}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={styles.closeButton}
                >
                  <XIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
                </PressScale>
              </View>

              {/* Breadcrumb navigation when drilled into a subfolder */}
              {sheetBreadcrumbs.length > 0 && (
                <View style={styles.breadcrumbRow}>
                  <TouchableOpacity
                    onPress={() => {
                      const parentFolder = sheetBreadcrumbs.length > 1
                        ? sheetBreadcrumbs[sheetBreadcrumbs.length - 2]
                        : null;
                      setSheetParentId(parentFolder?.id ?? null);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                    activeOpacity={PressOpacity.default}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    style={styles.backButton}
                    accessibilityRole="button"
                    accessibilityLabel="Go back to parent folder"
                  >
                    <CaretLeftIcon size={IconSize.sm} color={colors.accent} weight="bold" />
                    <Text style={[styles.breadcrumbText, { color: colors.accent }]}>
                      {sheetBreadcrumbs.length > 1
                        ? sheetBreadcrumbs[sheetBreadcrumbs.length - 2].name
                        : 'All folders'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={styles.list}
                contentContainerStyle={styles.listContent}
                scrollEnabled={!draggingId}
              >
                {/* "All Notes" option — only in filter/picker mode */}
                {showAllNotes && (
                  <TouchableOpacity
                    onPress={() => handleSelect(null)}
                    activeOpacity={PressOpacity.default}
                    accessibilityRole="button"
                    accessibilityLabel="Show all notes"
                    accessibilityState={{ selected: currentFolderId === undefined || currentFolderId === null }}
                    style={[
                      styles.folderRow,
                      {
                        backgroundColor: !currentFolderId ? alpha(colors.accent, 0.04) : 'transparent',
                      },
                    ]}
                  >
                    <NoteIcon
                      size={IconSize.lg}
                      color={!currentFolderId ? colors.accent : colors.textMuted}
                      weight="light"
                    />
                    <Text
                      style={[
                        styles.folderName,
                        {
                          color: !currentFolderId ? colors.accent : colors.text,
                          fontFamily: !currentFolderId ? FontFamily.uiMedium : FontFamily.ui,
                        },
                      ]}
                    >
                      All notes
                    </Text>
                    {!currentFolderId && (
                      <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
                    )}
                  </TouchableOpacity>
                )}

                {/* Unfiled option — only in move-note mode (not filter mode) */}
                {!showAllNotes && (
                  <TouchableOpacity
                    onPress={() => handleSelect(null)}
                    activeOpacity={PressOpacity.default}
                    accessibilityRole="button"
                    accessibilityLabel="Move to unfiled"
                    accessibilityState={{ selected: !currentFolderId }}
                    style={[
                      styles.folderRow,
                      {
                        backgroundColor: !currentFolderId ? alpha(colors.accent, 0.04) : 'transparent',
                      },
                    ]}
                  >
                    <TrayIcon
                      size={IconSize.lg}
                      color={!currentFolderId ? colors.accent : colors.textMuted}
                      weight="light"
                    />
                    <Text
                      style={[
                        styles.folderName,
                        {
                          color: !currentFolderId ? colors.accent : colors.text,
                          fontFamily: !currentFolderId ? FontFamily.uiMedium : FontFamily.ui,
                        },
                      ]}
                    >
                      Unfiled
                    </Text>
                    {!currentFolderId && (
                      <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
                    )}
                  </TouchableOpacity>
                )}

                {/* Divider */}
                {displayFolders.length > 0 && (
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                )}

                {/* Folder list */}
                {displayFolders.map((folder, folderIndex) => {
                  const isSelected = currentFolderId === folder.id;
                  const isDragging = draggingId === folder.id;
                  const folderHasChildren = hasChildren(folder.id);
                  return (
                    <DraggableFolderRow
                      key={folder.id}
                      folder={folder}
                      isSelected={isSelected}
                      isDragging={isDragging}
                      showDragHandle={!!onReorder}
                      showDeleteButton={!!onDeleteFolder}
                      showAllNotes={showAllNotes}
                      hasChildren={folderHasChildren}
                      colors={colors}
                      onSelect={() => handleSelect(folder.id)}
                      onDrillIn={folderHasChildren ? () => {
                        setSheetParentId(folder.id);
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      } : undefined}
                      onSwap={handleSwapFolders}
                      canMoveUp={!!onReorder && folderIndex > 0}
                      canMoveDown={!!onReorder && folderIndex < displayFolders.length - 1}
                      onDragStart={() => setDraggingId(folder.id)}
                      onDragEnd={() => setDraggingId(null)}
                      onDelete={onDeleteFolder ? () => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        // Optimistically remove from local list
                        setOrderedFolders((prev) => prev.filter((f) => f.id !== folder.id));
                        onDeleteFolder(folder.id);
                      } : undefined}
                    />
                  );
                })}

                {/* Create New Folder option */}
                {onCreateFolder && (
                  <>
                    {displayFolders.length > 0 && (
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    )}
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        onClose();
                        onCreateFolder();
                      }}
                      activeOpacity={PressOpacity.default}
                      accessibilityRole="button"
                      accessibilityLabel="Create new folder"
                      style={styles.folderRow}
                    >
                      <FolderSimplePlusIcon
                        size={IconSize.lg}
                        color={colors.textMuted}
                        weight="light"
                      />
                      <Text
                        style={[
                          styles.folderName,
                          {
                            color: colors.textMuted,
                            fontFamily: FontFamily.ui,
                          },
                        ]}
                      >
                        New folder
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                {displayFolders.length === 0 && !onCreateFolder && (
                  <View style={styles.emptyState}>
                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                      No folders yet.
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>
          </Animated.View>
        </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Draggable folder row
// ---------------------------------------------------------------------------

interface DraggableFolderRowProps {
  folder: NoteFolder;
  isSelected: boolean;
  isDragging: boolean;
  showDragHandle: boolean;
  showDeleteButton: boolean;
  showAllNotes: boolean;
  hasChildren?: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  onSelect: () => void;
  onDrillIn?: () => void;
  onSwap: (folderId: string, direction: 'up' | 'down') => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDelete?: () => void;
}

function DraggableFolderRow({
  folder,
  isSelected,
  isDragging,
  showDragHandle,
  showDeleteButton,
  showAllNotes,
  hasChildren,
  colors,
  onSelect,
  onDrillIn,
  onSwap,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragEnd,
  onDelete,
}: DraggableFolderRowProps) {
  const { isDark } = useTheme();
  const dragOffsetY = useSharedValue(0);
  const rowScale = useSharedValue(1);
  const cumulativeSwap = useRef(0);

  const dragGesture = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(200)
        .onStart(() => {
          cumulativeSwap.current = 0;
          rowScale.value = withTiming(1.02, { duration: Duration.instant, easing: Ease.out });
          runOnJS(onDragStart)();
          runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Medium);
        })
        .onUpdate((e) => {
          dragOffsetY.value = e.translationY;
          // Check if we've crossed a row threshold
          const swapCount = Math.round(e.translationY / ROW_HEIGHT);
          if (swapCount !== cumulativeSwap.current) {
            const direction = swapCount > cumulativeSwap.current ? 'down' : 'up';
            cumulativeSwap.current = swapCount;
            runOnJS(onSwap)(folder.id, direction);
          }
        })
        .onEnd(() => {
          dragOffsetY.value = withTiming(0, { duration: Duration.fast, easing: Ease.out });
          rowScale.value = withTiming(1, { duration: Duration.fast, easing: Ease.out });
          runOnJS(onDragEnd)();
        }),
    [folder.id, onSwap, onDragStart, onDragEnd, dragOffsetY, rowScale],
  );

  const animatedRowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: dragOffsetY.value },
      { scale: rowScale.value },
    ],
    zIndex: rowScale.value > 1 ? 10 : 0,
  }));

  return (
    <Animated.View style={animatedRowStyle}>
      <TouchableOpacity
        onPress={onSelect}
        activeOpacity={PressOpacity.default}
        accessibilityRole="button"
        accessibilityLabel={`${showAllNotes ? 'Filter by' : 'Move to'} ${folder.name}`}
        accessibilityState={{ selected: isSelected }}
        // VoiceOver reads the row as one element, so the buttons drawn inside it
        // can only be reached as actions of the row.
        accessibilityActions={[
          ...(showDragHandle && canMoveUp ? [{ name: 'moveUp', label: `Move ${folder.name} up` }] : []),
          ...(showDragHandle && canMoveDown ? [{ name: 'moveDown', label: `Move ${folder.name} down` }] : []),
          ...(hasChildren && onDrillIn ? [{ name: 'drillIn', label: `View subfolders of ${folder.name}` }] : []),
          ...(showDeleteButton && onDelete ? [{ name: 'delete', label: `Delete ${folder.name}` }] : []),
        ]}
        onAccessibilityAction={(event) => {
          switch (event.nativeEvent.actionName) {
            case 'moveUp':
              if (showDragHandle && canMoveUp) onSwap(folder.id, 'up');
              break;
            case 'moveDown':
              if (showDragHandle && canMoveDown) onSwap(folder.id, 'down');
              break;
            case 'drillIn':
              onDrillIn?.();
              break;
            case 'delete':
              onDelete?.();
              break;
          }
        }}
        style={[
          styles.folderRow,
          {
            backgroundColor: isDragging
              ? colors.backgroundElevated
              : isSelected
                ? alpha(colors.accent, 0.04)
                : 'transparent',
            ...(isDragging ? elevated('lg', isDark) : Glow.none),
          },
        ]}
      >
        {/* Drag handle — only shown when reorder is enabled */}
        {showDragHandle && (
          <GestureDetector gesture={dragGesture}>
            <Animated.View
              style={styles.dragHandle}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <DotsSixVerticalIcon
                size={IconSize.md}
                color={colors.textSubtle}
                weight="bold"
              />
            </Animated.View>
          </GestureDetector>
        )}

        {folder.color ? (
          <View style={[styles.folderColorDot, { backgroundColor: folder.color }]} />
        ) : (
          <FolderSimpleIcon
            size={IconSize.lg}
            color={isSelected ? colors.accent : colors.textMuted}
            weight="light"
          />
        )}
        <Text
          style={[
            styles.folderName,
            {
              color: isSelected ? colors.accent : colors.text,
              fontFamily: isSelected ? FontFamily.uiMedium : FontFamily.ui,
            },
          ]}
        >
          {folder.name}
        </Text>
        {/* Drill-in chevron for folders with subfolders. Independent of the
            delete affordance — the swipe-move sheet always shows delete, and
            gating the chevron on it made subfolders unreachable there (WR-08). */}
        {hasChildren && onDrillIn && (
          <PressScale
            onPress={onDrillIn}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel={`View subfolders of ${folder.name}`}
            style={styles.drillInButton}
          >
            <CaretRightIcon size={IconSize.sm} color={colors.textSubtle} weight="bold" />
          </PressScale>
        )}
        {isSelected && !showDeleteButton && (
          <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
        )}
        {showDeleteButton && onDelete && (
          <PressScale
            onPress={onDelete}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${folder.name}`}
            style={styles.deleteButton}
          >
            <TrashIcon size={IconSize.md} color={colors.error} weight="light" />
          </PressScale>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
  },
  content: {
    paddingTop: Spacing['2'],
  },
  title: {
    ...Typography.sheetTitle,
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['6'],
    marginBottom: Spacing['2'],
  },
  // The icon lines up with the edge of the content below it.
  closeButton: {
    width: Spacing[11],
    height: Spacing[11],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing['3'],
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    // With the row's own padding, a folder's name starts at the title's margin.
    paddingHorizontal: Spacing['2'],
    paddingBottom: Spacing['2'],
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3.5'],
    minHeight: 44,
    borderRadius: Radius.chip,
  },
  folderName: {
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    flex: 1,
    flexShrink: 1,
  },
  folderColorDot: {
    width: 12,
    height: 12,
    borderRadius: Radius.full,
  },
  dragHandle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: -Spacing[3],
    marginLeft: -Spacing[4],
    marginRight: -Spacing[3],
  },
  deleteButton: {
    padding: Spacing['1.5'],
    marginRight: -Spacing['1.5'],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing['4'],
    marginVertical: Spacing[1],
  },
  emptyState: {
    paddingVertical: Spacing['6'],
    paddingHorizontal: Spacing['4'],
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['6'],
    paddingBottom: Spacing['3'],
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: Spacing[1],
  },
  breadcrumbText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    flexShrink: 1,
  },
  drillInButton: {
    padding: Spacing['1.5'],
    marginRight: -Spacing['1.5'],
  },
});
