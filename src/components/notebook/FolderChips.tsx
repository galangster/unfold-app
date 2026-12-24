/**
 * FolderChips — Horizontal scrollable folder filter pills with subfolder support.
 *
 * Shows breadcrumb navigation when inside a subfolder.
 * "All" chip shows top-level. Tapping a folder with children drills in.
 * Tapping a breadcrumb navigates back up.
 */

import { useCallback, useMemo } from 'react';
import { View, ScrollView, StyleSheet, type AccessibilityActionEvent } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { PlusIcon, CaretRightIcon, StarIcon } from '@/components/icons';
import { FontFamily } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke, Page, Reach } from '@/constants/spacing';
import type { NoteFolder } from '@/lib/store';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

export type FolderChipAction = 'rename' | 'addSubfolder' | 'delete';

interface FolderChipsProps {
  folders: NoteFolder[];
  activeFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  /** Called when user taps the "+" chip to create a new folder */
  onCreateFolder?: () => void;
  /** Called on long-press of a folder chip (for rename/delete menu) */
  onFolderLongPress?: (folder: NoteFolder) => void;
  /** VoiceOver / TalkBack actions dispatch the named operation, not the menu */
  onFolderAction?: (folder: NoteFolder, action: FolderChipAction) => void;
  /** Shows a chip for the starred notes, next to All. */
  starred?: { active: boolean; onPress: () => void };
  /** Remove left padding when used inline alongside other elements */
  compact?: boolean;
  /** Current parent folder for subfolder navigation (null = top-level) */
  currentParentId?: string | null;
  /** Called when user drills into a folder to see its subfolders */
  onDrillInto?: (folderId: string | null) => void;
}

export function FolderChips({
  folders,
  activeFolderId,
  onSelectFolder,
  onCreateFolder,
  onFolderLongPress,
  onFolderAction,
  starred,
  compact = false,
  currentParentId = null,
  onDrillInto,
}: FolderChipsProps) {
  const { colors } = useTheme();

  // Build breadcrumb trail from root to current parent
  const breadcrumbs = useMemo(() => {
    if (!currentParentId) return [];
    const crumbs: NoteFolder[] = [];
    let current = folders.find((f) => f.id === currentParentId);
    while (current) {
      crumbs.unshift(current);
      current = current.parentId ? folders.find((f) => f.id === current!.parentId) : undefined;
    }
    return crumbs;
  }, [currentParentId, folders]);

  // Show folders at the current level
  const visibleFolders = useMemo(() => {
    return [...folders]
      .filter((f) => (f.parentId ?? null) === currentParentId)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [folders, currentParentId]);

  // Check if a folder has children
  const hasChildren = useCallback(
    (folderId: string) => folders.some((f) => f.parentId === folderId),
    [folders],
  );

  const handleFolderPress = useCallback(
    (folderId: string | null) => {
      Touch.tap();
      onSelectFolder(folderId);
    },
    [onSelectFolder],
  );

  const handleDrillIn = useCallback(
    (folderId: string) => {
      Touch.tap();
      if (onDrillInto) {
        onDrillInto(folderId);
      }
    },
    [onDrillInto],
  );

  return (
    <View>
      {/* Breadcrumb trail when inside a subfolder */}
      {breadcrumbs.length > 0 && (
        <View style={[styles.breadcrumbRow, compact && { paddingHorizontal: 0 }]}>
          <PressFade
            accessibilityRole="button"
            onPress={() => {
              Touch.tap();
              onDrillInto?.(null);
              onSelectFolder(null);
            }}
            hitSlop={{ top: Reach.close, bottom: Reach.close, left: Spacing['1'], right: Spacing['1'] }}
          >
            <Text style={[styles.breadcrumbText, { color: colors.textMuted }]}>All</Text>
          </PressFade>
          {breadcrumbs.map((crumb, i) => {
            // Inside a folder, its own name leads back from one of its subfolders.
            const isHere = i === breadcrumbs.length - 1 && activeFolderId === crumb.id;
            return (
              <View key={crumb.id} style={styles.breadcrumbSegment}>
                <CaretRightIcon size={IconSize.xs} color={colors.textSubtle} weight={IconWeight.small} />
                <PressFade
                  accessibilityRole="button"
                  accessibilityState={{ selected: isHere }}
                  onPress={() => {
                    if (isHere) return;
                    Touch.tap();
                    onDrillInto?.(crumb.id);
                    onSelectFolder(crumb.id);
                  }}
                  activeOpacity={isHere ? PressOpacity.none : PressOpacity.default}
                  hitSlop={{ top: Reach.close, bottom: Reach.close, left: Spacing['1'], right: Spacing['1'] }}
                >
                  <Text
                    style={[
                      styles.breadcrumbText,
                      { color: isHere ? colors.text : colors.textMuted },
                      isHere && { fontFamily: FontFamily.uiMedium },
                    ]}
                  >
                    {crumb.name}
                  </Text>
                </PressFade>
              </View>
            );
          })}
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          compact && { paddingHorizontal: 0, paddingRight: Spacing[6] },
        ]}
        style={styles.scrollContainer}
      >
        {/* "All" chip — only at top level */}
        {!currentParentId && (
          <FolderChip
            folderId={null}
            label="All"
            color={null}
            isActive={activeFolderId === null && !starred?.active}
            onPress={handleFolderPress}
            colors={colors}
          />
        )}

        {!currentParentId && starred && (
          <PressFade
            onPress={() => {
              Touch.tap();
              starred.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel="Filter by starred"
            accessibilityState={{ selected: starred.active }}
            style={[
              styles.pill,
              {
                backgroundColor: starred.active ? alpha(colors.accent, Tint.soft) : colors.buttonBackground,
                borderColor: starred.active ? alpha(colors.accent, Tint.edge) : colors.border,
              },
            ]}
          >
            <StarIcon size={IconSize.sm} color={colors.accent} weight={starred.active ? IconWeight.on : IconWeight.base} />
            <Text style={[styles.pillText, { color: starred.active ? colors.accent : colors.textMuted }]}>Starred</Text>
          </PressFade>
        )}

        {/* Folders at this level */}
        {visibleFolders.map((folder) => (
          <FolderChip
            key={folder.id}
            folderId={folder.id}
            folder={folder}
            label={folder.name}
            color={folder.color ?? null}
            isActive={activeFolderId === folder.id}
            hasChildren={hasChildren(folder.id)}
            onPress={handleFolderPress}
            onDrillIn={onDrillInto ? handleDrillIn : undefined}
            onLongPress={onFolderLongPress}
            onAction={onFolderAction}
            colors={colors}
          />
        ))}

        {/* Add folder chip */}
        {onCreateFolder && (
          <PressScale
            onPress={() => {
              Touch.tap();
              onCreateFolder();
            }}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel="Create new folder"
            hitSlop={{ left: Spacing['1'], right: Spacing['1'] }}
          >
            <View
              style={[
                styles.pill,
                styles.addPill,
                {
                  borderColor: colors.borderStrong,
                  borderStyle: 'dashed',
                },
              ]}
            >
              <PlusIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.small} />
              {/* With no folders yet, a bare plus doesn't say what it adds. */}
              {folders.length === 0 && (
                <Text style={[styles.pillText, { color: colors.textMuted }]}>
                  New folder
                </Text>
              )}
            </View>
          </PressScale>
        )}
      </ScrollView>
    </View>
  );
}

interface FolderChipProps {
  folderId: string | null;
  folder?: NoteFolder;
  label: string;
  color: string | null;
  isActive: boolean;
  hasChildren?: boolean;
  onPress: (folderId: string | null) => void;
  onDrillIn?: (folderId: string) => void;
  onLongPress?: (folder: NoteFolder) => void;
  onAction?: (folder: NoteFolder, action: FolderChipAction) => void;
  colors: ReturnType<typeof useTheme>['colors'];
}

function FolderChip({ folderId, folder, label, color, isActive, hasChildren, onPress, onDrillIn, onLongPress, onAction, colors }: FolderChipProps) {
  const handlePress = useCallback(() => {
    Touch.tap();
    if (folderId) {
      onPress(folderId);
    } else {
      onPress(null);
    }
  }, [folderId, onPress]);

  const handleLongPress = useCallback(() => {
    if (folder && onLongPress) {
      Touch.press();
      onLongPress(folder);
    } else if (folder && hasChildren && onDrillIn) {
      // Long-press drills into subfolder
      onDrillIn(folder.id);
    }
  }, [folder, onLongPress, hasChildren, onDrillIn]);

  const pillBg = isActive
    ? alpha(colors.accent, Tint.soft)
    : colors.buttonBackground;

  const pillBorder = isActive
    ? alpha(colors.accent, Tint.edge)
    : colors.border;

  const pillTextColor = isActive ? colors.accent : colors.textMuted;
  const pillFontFamily = isActive ? FontFamily.uiMedium : FontFamily.ui;

  // The chevron is a sibling of the label touchable, not nested inside it —
  // a touchable nested inside another accessible touchable is unreachable
  // to VoiceOver, since the outer one absorbs the whole subtree as a single
  // accessibility element.
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: pillBg,
          borderColor: pillBorder,
        },
      ]}
    >
      <PressFade
        onPress={handlePress}
        onLongPress={folder ? handleLongPress : undefined}
        delayLongPress={400}
        accessibilityRole="button"
        accessibilityLabel={`Filter by ${label}`}
        accessibilityHint={
          folder && (onAction || onLongPress)
            ? 'Rename, add a subfolder, or delete this folder'
            : undefined
        }
        accessibilityState={{ selected: isActive }}
        accessibilityActions={
          folder && (onAction || onLongPress)
            ? [
                { name: 'rename', label: 'Rename' },
                { name: 'addSubfolder', label: 'Add subfolder' },
                { name: 'delete', label: 'Delete folder' },
              ]
            : undefined
        }
        onAccessibilityAction={
          folder && (onAction || onLongPress)
            ? (event: AccessibilityActionEvent) => {
                const action = event.nativeEvent.actionName;
                if (action !== 'rename' && action !== 'addSubfolder' && action !== 'delete') {
                  return;
                }
                if (onAction) {
                  onAction(folder, action);
                  return;
                }
                onLongPress?.(folder);
              }
            : undefined
        }
        style={styles.pillLabelTouchable}
      >
        {/* Color dot for folders with a color */}
        {color && (
          <View style={[styles.colorDot, { backgroundColor: color }]} />
        )}
        <Text
          style={[
            styles.pillText,
            {
              fontFamily: pillFontFamily,
              color: pillTextColor,
            },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </PressFade>
      {/* Chevron indicator for folders with subfolders — its own accessible
          element and hit target, sibling to the label touchable above. */}
      {hasChildren && folderId && onDrillIn && (
        <PressScale
          onPress={() => onDrillIn(folderId)}
          hitSlop={{ top: Spacing['3.5'], bottom: Spacing['3.5'], left: Reach.base, right: Spacing['3.5'] }}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel={`Open ${label} subfolders`}
        >
          <CaretRightIcon size={IconSize.xs} color={pillTextColor} weight={IconWeight.small} style={{ marginLeft: -Spacing['0.5'] }} />
        </PressScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: Page.gutter,
    gap: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'center',
  },
  pill: {
    minHeight: Size.touch,
    paddingHorizontal: Spacing['3.5'],
    borderRadius: Corner.chipPanel,
    borderWidth: Stroke.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
  },
  pillLabelTouchable: {
    // The pill's border makes up the rest of its 44 points.
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
  pillText: {
    ...Type.block.text.footnote,
  },
  addPill: {
    backgroundColor: 'transparent',
    minWidth: Size.touch,
    paddingHorizontal: Spacing['3'],
  },
  breadcrumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: Page.gutter,
    paddingBottom: Spacing['2'],
    gap: Spacing[1],
  },
  breadcrumbSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  breadcrumbText: {
    ...Type.line.text.xs,
    flexShrink: 1,
  },
});
