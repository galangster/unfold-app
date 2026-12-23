/**
 * CompanionDrawer
 * Left-edge overlay drawer for companion conversation history.
 * Supports edge-swipe to open, swipe-back or scrim-tap to close.
 * In a paired window the screen docks it as a static first pane instead.
 *
 * Exports:
 *   CompanionDrawer    — drawer + scrim component
 *   useDrawerGesture   — pan gesture hook for the parent screen
 *   DRAWER_WIDTH       — constant for parent layout use
 */

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Platform,
  StyleSheet,
  LayoutAnimation,
  Keyboard,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { companionDrawerWidth } from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import { UndoToast } from '@/components/UndoToast';
import { PressScale } from '@/components/ui/PressScale';
import { Sheet } from '@/components/ui/Sheet';
import { CompanionHelpSheet } from '@/components/companion/CompanionHelpSheet';
import { CompanionTalkSheet, useCompanionTalkTitle } from '@/components/companion/CompanionTalkSheet';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import Animated, {
  useAnimatedStyle,
  withSpring,
  interpolate,
  runOnJS,
  useSharedValue,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';
import { DotsThreeIcon, MagnifyingGlassIcon, PlusCircle, XIcon } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { alpha } from '@/components/ui';
import {
  useCompanionChatStore,
  type Conversation,
} from '@/lib/companion-chat-store';
import {
  searchHistory,
  type SearchExcerpt,
  drawerOpensOnRelease,
  formatRelativeDate,
  getFullConversationTitle,
  type DrawerListItem,
} from '@/lib/companion-drawer-model';
import { readCompanionDraft, writeCompanionDraft } from '@/lib/companion-drafts';
import { SpringConfig, Duration } from '@/constants/animations';
import { Fixed } from '@/constants/colors';
import { Shadow } from '@/constants/shadows';
import { useTabBarContentHeight } from '@/hooks/useSideRail';

// ── Constants ─────────────────────────────────────────────────────────────

export const DRAWER_WIDTH = 320;

const SPRING_CONFIG = SpringConfig.standard; // Critically damped — no bounce
const EDGE_WIDTH = 36;
const ACTIVE_OFFSET_X = 5;
const FAIL_OFFSET_Y = 15;
/** As long as the journal's undo. */
const UNDO_MS = 5000;

// ── Types ─────────────────────────────────────────────────────────────────

interface CompanionDrawerProps {
  translateX: SharedValue<number>;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onNewChat: () => void;
  /** Called before switching to another conversation — lets the screen stop
   * an in-flight stream in the conversation being left (P0-5). */
  onWillSwitchConversation?: () => void;
  /** Called after a search result opens, with the message that matched. */
  onOpenMessage?: (messageId: string) => void;
  /** Docked beside the conversation in a paired window. Renders statically:
   * no translate, scrim, modal flag, close control, or keyboard listener. */
  docked?: boolean;
  /** The search to start from. The screen keeps the latest one, so it
   * survives the swap between the docked list and the overlay on a fold. */
  initialSearchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  /** Docked only: leaves out the "Chats" heading when the screen's pane
   * switch already names the list. */
  hideHeading?: boolean;
}

type ListItem = DrawerListItem;

/** What an undo needs to put a deleted conversation back. */
interface DeletedConversation {
  conversation: Conversation;
  draft: string;
  /** It was the open one, so an undo opens it again. */
  wasActive: boolean;
}

type ActionMode = 'actions' | 'rename' | 'delete';

// ── useDrawerGesture hook ─────────────────────────────────────────────────

export function useDrawerGesture(
  translateX: SharedValue<number>,
  isOpen: boolean,
  onOpen: () => void,
  onClose: () => void,
  /** False while the history is docked: there is no drawer to swipe. */
  enabled = true,
) {
  const { width: windowWidth } = useWindowDimensions();
  const drawerWidth = companionDrawerWidth(windowWidth);
  const reducedMotion = useReducedMotion();
  const startX = useSharedValue(0);
  const isEdgeSwipe = useSharedValue(false);

  const panGesture = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-ACTIVE_OFFSET_X, ACTIVE_OFFSET_X])
    .failOffsetY([-FAIL_OFFSET_Y, FAIL_OFFSET_Y])
    .onStart((e) => {
      startX.value = translateX.value;
      // When closed, only activate for touches within EDGE_WIDTH of left edge
      // When open, activate from anywhere
      isEdgeSwipe.value = isOpen || e.absoluteX <= EDGE_WIDTH;
    })
    .onUpdate((e) => {
      if (!isEdgeSwipe.value) return;
      const newX = Math.max(-drawerWidth, Math.min(0, startX.value + e.translationX));
      translateX.value = newX;
    })
    .onEnd((e) => {
      if (!isEdgeSwipe.value) return;
      const opens = drawerOpensOnRelease(translateX.value, e.velocityX, drawerWidth);
      const rest = opens ? 0 : -drawerWidth;
      // The drawer leaves the finger at the finger's own speed.
      translateX.value = reducedMotion ? rest : withSpring(rest, { ...SPRING_CONFIG, velocity: e.velocityX });
      if (opens !== isOpen) runOnJS(opens ? onOpen : onClose)();
    });

  return panGesture;
}

// ── ConversationRow ───────────────────────────────────────────────────────

interface ConversationRowProps {
  conversation: Conversation;
  /** Where a search found its words, when the title does not show them. */
  excerpt?: SearchExcerpt;
  isCurrent: boolean;
  onSelect: (conv: Conversation, messageId?: string) => void;
  onOpenActions: (conv: Conversation) => void;
}

function ConversationRow({ conversation, excerpt, isCurrent, onSelect, onOpenActions }: ConversationRowProps) {
  const { colors } = useTheme();
  const title = getFullConversationTitle(conversation);
  const dateLabel = formatRelativeDate(conversation.lastMessageAt);

  const handleLongPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onOpenActions(conversation);
  }, [conversation, onOpenActions]);

  return (
    <View
      style={[
        styles.conversationRow,
        isCurrent && {
          backgroundColor: alpha(colors.backgroundElevated, 0.5),
          borderRadius: Radius.sm,
        },
      ]}
    >
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={() => onSelect(conversation, excerpt?.messageId)}
        onLongPress={handleLongPress}
        delayLongPress={400}
        style={styles.conversationMain}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${dateLabel}${isCurrent ? ', current conversation' : ''}${excerpt ? `, ${excerpt.before}${excerpt.match}${excerpt.after}` : ''}`}
        accessibilityHint="Opens this conversation. Long press is optional; use the options button to star, rename, or delete."
      >
        <Text
          style={[styles.convTitle, { color: colors.text }]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {excerpt && (
          <Text
            testID="companion-search-excerpt"
            style={[styles.convExcerpt, { color: colors.textMuted }]}
            numberOfLines={2}
          >
            {excerpt.before}
            <Text style={[styles.convExcerptMatch, { color: colors.text }]}>{excerpt.match}</Text>
            {excerpt.after}
          </Text>
        )}
        <Text style={[styles.convDate, { color: colors.textMuted }]}>{dateLabel}</Text>
      </PressScale>
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={() => onOpenActions(conversation)}
        style={styles.conversationOptions}
        accessibilityRole="button"
        accessibilityLabel={`Conversation options for ${title}`}
        accessibilityHint="Star, rename, or delete this conversation"
      >
        <DotsThreeIcon size={IconSize.xl} color={colors.textMuted} weight="bold" />
      </PressScale>
    </View>
  );
}

interface ConversationActionPanelProps {
  conversation: Conversation | null;
  mode: ActionMode;
  renameDraft: string;
  onRenameDraftChange: (value: string) => void;
  onClose: () => void;
  onPin: () => void;
  onStartRename: () => void;
  onConfirmRename: () => void;
  onStartDelete: () => void;
  onConfirmDelete: () => void;
}

function ConversationActionPanel({
  conversation,
  mode,
  renameDraft,
  onRenameDraftChange,
  onClose,
  onPin,
  onStartRename,
  onConfirmRename,
  onStartDelete,
  onConfirmDelete,
}: ConversationActionPanelProps) {
  const { colors } = useTheme();
  if (!conversation) return null;

  const title = getFullConversationTitle(conversation);
  const isPinned = conversation.pinned ?? false;
  const canSaveRename = renameDraft.trim().length > 0;
  const heading = mode === 'rename'
    ? 'Rename conversation'
    : mode === 'delete'
      ? 'Delete conversation'
      : 'Conversation options';

  return (
    <Sheet visible onClose={onClose} bottomPadding={Spacing['3']}>
      {(dismiss) => (
      <>
        <View style={styles.actionHeaderRow}>
          <View style={styles.actionHeaderCopy}>
            <Text style={[styles.actionHeading, { color: colors.text }]}>{heading}</Text>
            <Text style={[styles.actionConversationTitle, { color: colors.textMuted }]} numberOfLines={2}>
              {title}
            </Text>
          </View>
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={dismiss}
            style={styles.headerClose}
            accessibilityRole="button"
            accessibilityLabel="Close options"
          >
            <Text style={[styles.headerCloseLabel, { color: colors.textMuted }]}>Close</Text>
          </PressScale>
        </View>

        <View style={styles.actionScrollContent}>
          {mode === 'actions' && (
            <View style={styles.actionButtonGroup}>
              <PressScale
                activeOpacity={PressOpacity.default}
                onPress={onPin}
                style={[styles.actionButton, { borderColor: colors.border, backgroundColor: alpha(colors.accent, 0.08) }]}
                accessibilityRole="button"
                accessibilityLabel={isPinned ? 'Unstar conversation' : 'Star conversation'}
              >
                <Text style={[styles.actionButtonLabel, { color: colors.text }]}>
                  {isPinned ? 'Unstar' : 'Star'}
                </Text>
                <Text style={[styles.actionButtonMeta, { color: colors.textMuted }]}>
                  {isPinned ? 'Move this chat out of Starred' : 'Keep this chat easy to find'}
                </Text>
              </PressScale>

              <PressScale
                activeOpacity={PressOpacity.default}
                onPress={onStartRename}
                style={[styles.actionButton, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel="Rename conversation"
              >
                <Text style={[styles.actionButtonLabel, { color: colors.text }]}>Rename</Text>
                <Text style={[styles.actionButtonMeta, { color: colors.textMuted }]}>Give this chat a clearer title</Text>
              </PressScale>

              <PressScale
                activeOpacity={PressOpacity.default}
                onPress={onStartDelete}
                style={[styles.actionButton, { borderColor: alpha(colors.error, 0.35), backgroundColor: alpha(colors.error, 0.08) }]}
                accessibilityRole="button"
                accessibilityLabel="Delete conversation"
              >
                <Text style={[styles.actionButtonLabel, { color: colors.error }]}>Delete</Text>
                <Text style={[styles.actionButtonMeta, { color: colors.textMuted }]}>Remove this conversation permanently</Text>
              </PressScale>
            </View>
          )}

          {mode === 'rename' && (
            <View style={styles.actionButtonGroup}>
              <Input
                value={renameDraft}
                onChangeText={onRenameDraftChange}
                autoFocus
                selectTextOnFocus
                placeholder="Conversation title"
                accessibilityLabel="Conversation title"
                style={{ fontFamily: FontFamily.body }}
              />
              <View style={styles.actionFooterRow}>
                <Button
                  variant="secondary"
                  shape="pill"
                  label="Cancel"
                  onPress={dismiss}
                  style={styles.footerButton}
                  accessibilityLabel="Cancel rename"
                />
                <Button
                  shape="pill"
                  label="Save"
                  haptic={false}
                  disabled={!canSaveRename}
                  onPress={onConfirmRename}
                  style={styles.footerButton}
                  accessibilityLabel="Save conversation title"
                />
              </View>
            </View>
          )}

          {mode === 'delete' && (
            <View style={styles.actionButtonGroup}>
              <Text style={[styles.deleteCopy, { color: colors.textMuted }]}>This permanently removes the conversation from your history.</Text>
              <View style={styles.actionFooterRow}>
                <Button
                  variant="secondary"
                  shape="pill"
                  label="Cancel"
                  onPress={dismiss}
                  style={styles.footerButton}
                  accessibilityLabel="Cancel delete"
                />
                <Button
                  variant="destructive"
                  shape="pill"
                  label="Delete"
                  haptic={false}
                  onPress={onConfirmDelete}
                  style={styles.footerButton}
                  accessibilityLabel="Permanently delete conversation"
                />
              </View>
            </View>
          )}
        </View>
      </>
      )}
    </Sheet>
  );
}

// ── CompanionDrawer ───────────────────────────────────────────────────────

// Memoized: the companion screen re-renders on every streaming token flush —
// the drawer's props (shared value + stable callbacks + isOpen) only change
// when the drawer opens/closes, or once after a search edit.
export const CompanionDrawer = memo(function CompanionDrawer({
  translateX,
  isOpen,
  onOpen: _onOpen,
  onClose,
  onNewChat,
  onWillSwitchConversation,
  onOpenMessage,
  docked = false,
  initialSearchQuery = '',
  onSearchQueryChange,
  hideHeading = false,
}: CompanionDrawerProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarContentHeight = useTabBarContentHeight();
  const reducedMotion = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const drawerWidth = companionDrawerWidth(windowWidth);
  const [helpOpen, setHelpOpen] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);
  const talkTitle = useCompanionTalkTitle();
  const personality = useUnfoldStore((state) => {
    const value = resolveCompanionPersonality(state.user?.companionPersonality);
    return COMPANION_PERSONALITIES.find((option) => option.value === value)?.label;
  });
  const [keyboardInset, setKeyboardInset] = useState(() => Keyboard.metrics()?.height ?? 0);

  useEffect(() => {
    // Docked, the screen's keyboard avoidance owns the bottom edge.
    if (docked) return;
    const event = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow';
    const show = Keyboard.addListener(event, ({ endCoordinates }) => {
      setKeyboardInset(Math.max(0, windowHeight - endCoordinates.screenY));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [docked, windowHeight]);

  const activeId = useCompanionChatStore((s) => s.activeConversationId);
  // A streaming token flush replaces the active conversation object (content
  // + updatedAt only) ~30×/sec; subscribing to the conversation array itself
  // would rebuild and re-sort the whole drawer list per flush. Subscribe to a
  // fingerprint of the fields the drawer actually displays instead, and only
  // re-read the store when that changes.
  const conversationsFingerprint = useCompanionChatStore((s) =>
    (s.conversations ?? [])
      .filter(c => (c.messages ?? []).length > 0)
      .map(c => `${c.id}:${c.pinned ? 1 : 0}:${c.createdAt}:${c.lastMessageAt}:${c.title ?? ''}`)
      .join('|')
  );
  const deleteConversation = useCompanionChatStore((s) => s.deleteConversation);
  const restoreConversation = useCompanionChatStore((s) => s.restoreConversation);
  const setActiveConversation = useCompanionChatStore((s) => s.setActiveConversation);
  const updateConversation = useCompanionChatStore((s) => s.updateConversation);

  const allWithMessages = useMemo(() => {
    void conversationsFingerprint; // recompute key — display fields only
    return (useCompanionChatStore.getState().conversations ?? []).filter(
      c => (c.messages ?? []).length > 0
    );
  }, [conversationsFingerprint]);

  const [searchQuery, setSearchQueryState] = useState(initialSearchQuery);
  const setSearchQuery = useCallback((query: string) => {
    setSearchQueryState(query);
    onSearchQueryChange?.(query);
  }, [onSearchQueryChange]);
  const [groupingNow, setGroupingNow] = useState(() => Date.now());
  const [actionConversation, setActionConversation] = useState<Conversation | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>('actions');
  const [renameDraft, setRenameDraft] = useState('');
  const [deleted, setDeleted] = useState<DeletedConversation[]>([]);

  // Reset only on a real close. The overlay mounts closed when a paired
  // window folds shut, and a dismiss then would drop the composer keyboard.
  const wasOpenRef = useRef(isOpen);
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (isOpen) setGroupingNow(Date.now());
    else if (wasOpen) {
      Keyboard.dismiss();
      setActionConversation(null);
      setActionMode('actions');
      setRenameDraft('');
    }
  }, [isOpen]);

  // A docked list never opens or closes, so it regroups when the history changes.
  useEffect(() => {
    if (docked) setGroupingNow(Date.now());
  }, [docked, conversationsFingerprint]);

  const listItems = useMemo(
    () => searchHistory(allWithMessages, searchQuery, groupingNow),
    [allWithMessages, searchQuery, groupingNow],
  );

  const activeActionConversation = useMemo(() => {
    if (!actionConversation) return null;
    return allWithMessages.find(c => c.id === actionConversation.id) ?? actionConversation;
  }, [actionConversation, allWithMessages]);

  const closeActionPanel = useCallback(() => {
    Keyboard.dismiss();
    setActionConversation(null);
    setActionMode('actions');
    setRenameDraft('');
  }, []);

  const handleCloseHistory = useCallback(() => {
    closeActionPanel();
    onClose();
  }, [closeActionPanel, onClose]);

  const handleDrawerNewChat = useCallback(() => {
    closeActionPanel();
    onNewChat();
  }, [closeActionPanel, onNewChat]);

  const openActionPanel = useCallback((conv: Conversation) => {
    setActionConversation(conv);
    setActionMode('actions');
    setRenameDraft(getFullConversationTitle(conv));
  }, []);

  const handleSelectConversation = useCallback(
    (conv: Conversation, messageId?: string) => {
      Keyboard.dismiss();
      if (conv.id === activeId) {
        onClose();
      } else {
        onWillSwitchConversation?.();
        setActiveConversation(conv.id);
        onClose();
      }
      if (messageId) onOpenMessage?.(messageId);
      closeActionPanel();
    },
    [activeId, setActiveConversation, onClose, closeActionPanel, onWillSwitchConversation, onOpenMessage],
  );

  const handlePin = useCallback(
    (id: string) => {
      const conv = allWithMessages.find(c => c.id === id);
      const isPinned = conv?.pinned ?? false;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (!reducedMotion) {
        LayoutAnimation.configureNext({
          duration: Duration.normal,
          update: { type: LayoutAnimation.Types.easeOut },
          create: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
        });
      }
      updateConversation(id, { pinned: !isPinned });
    },
    [allWithMessages, updateConversation, reducedMotion],
  );

  const handleActionPin = useCallback(() => {
    if (!activeActionConversation) return;
    handlePin(activeActionConversation.id);
    closeActionPanel();
  }, [activeActionConversation, handlePin, closeActionPanel]);

  const handleStartRename = useCallback(() => {
    if (!activeActionConversation) return;
    setRenameDraft(getFullConversationTitle(activeActionConversation));
    setActionMode('rename');
  }, [activeActionConversation]);

  const handleConfirmRename = useCallback(() => {
    if (!activeActionConversation) return;
    const title = renameDraft.trim();
    if (!title) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateConversation(activeActionConversation.id, { title });
    closeActionPanel();
  }, [activeActionConversation, renameDraft, updateConversation, closeActionPanel]);

  const handleStartDelete = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setActionMode('delete');
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!activeActionConversation) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (!reducedMotion) {
      LayoutAnimation.configureNext({
        duration: Duration.normal,
        update: { type: LayoutAnimation.Types.easeOut },
        delete: { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity },
      });
    }
    if (activeActionConversation.id === activeId) {
      onWillSwitchConversation?.();
    }
    const { id } = activeActionConversation;
    // Read again: stopping a reply above may have just changed its last message.
    const conversation = useCompanionChatStore.getState().conversations.find((c) => c.id === id);
    if (conversation) {
      const draft = readCompanionDraft(id);
      setDeleted((earlier) => [...earlier, { conversation, draft, wasActive: id === activeId }]);
    }
    deleteConversation(id);
    closeActionPanel();
  }, [activeActionConversation, activeId, deleteConversation, closeActionPanel, reducedMotion, onWillSwitchConversation]);

  const forgetDeleted = useCallback(() => setDeleted([]), []);

  const handleUndoDelete = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    for (const { conversation, draft, wasActive } of deleted) {
      restoreConversation(conversation);
      if (draft) writeCompanionDraft(conversation.id, draft);
      // Not over a chat the reader has opened since.
      if (wasActive && !useCompanionChatStore.getState().activeConversationId) setActiveConversation(conversation.id);
    }
    setDeleted([]);
  }, [deleted, restoreConversation, setActiveConversation]);

  // Scrim animated style — opacity only. pointerEvents controlled by isOpen prop.
  // IMPORTANT: Do NOT set pointerEvents in animated style — it conflicts with
  // the prop and can leave the scrim touch-active when the drawer is closed
  // (spring animation doesn't settle to exact target value).
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-drawerWidth, 0], [0, 0.5]),
  }));

  // Drawer animated style — slides in from left
  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.type === 'header') {
        return (
          <Text
            accessibilityRole="header"
            style={[styles.sectionHeader, { color: colors.textMuted }]}
          >
            {item.label}
          </Text>
        );
      }

      return (
        <ConversationRow
          conversation={item.conversation}
          excerpt={item.excerpt}
          isCurrent={item.conversation.id === activeId}
          onSelect={handleSelectConversation}
          onOpenActions={openActionPanel}
        />
      );
    },
    [colors, activeId, handleSelectConversation, openActionPanel],
  );

  const keyExtractor = useCallback(
    (item: ListItem) =>
      item.type === 'header' ? `h-${item.label}` : `c-${item.conversation.id}`,
    [],
  );

  const historyPanel = (
    <>
      <View
        style={styles.historyContent}
        accessibilityElementsHidden={activeActionConversation != null}
        importantForAccessibility={activeActionConversation ? 'no-hide-descendants' : 'auto'}
      >
        {docked && hideHeading ? null : (
          <View style={styles.historyHeader}>
            <Text
              style={[styles.chatsHeading, { color: colors.text }]}
              accessibilityRole="header"
            >
              Chats
            </Text>
            {docked ? null : (
              <PressScale
                onPress={handleCloseHistory}
                activeOpacity={PressOpacity.default}
                style={styles.headerClose}
                accessibilityRole="button"
                accessibilityLabel="Close history"
              >
                <Text style={[styles.headerCloseLabel, { color: colors.textMuted }]}>Close</Text>
              </PressScale>
            )}
          </View>
        )}

        <PressScale
          onPress={handleDrawerNewChat}
          activeOpacity={PressOpacity.default}
          style={[styles.newChatButton, { borderBottomColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Start new conversation"
        >
          <PlusCircle size={20} color={colors.accent} weight="light" />
          <Text style={[styles.newChatLabel, { color: colors.accent }]}>
            New Chat
          </Text>
        </PressScale>

        <View style={[styles.searchRow, { borderBottomColor: colors.border, backgroundColor: colors.inputBackground }]}>
          <MagnifyingGlassIcon size={IconSize.md} color={colors.textMuted} weight="light" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search chats"
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            style={[styles.searchInput, { color: colors.text }]}
            accessibilityLabel="Search conversations"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <PressScale
              onPress={() => setSearchQuery('')}
              style={styles.searchClear}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <XIcon size={IconSize.md} color={colors.textMuted} weight="bold" />
            </PressScale>
          )}
        </View>

        {listItems.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {searchQuery.trim()
                ? 'No conversations match your search'
                : 'Your conversations will appear here'}
            </Text>
            {searchQuery.trim() ? (
              <Button variant="ghost" label="Clear search" onPress={() => setSearchQuery('')} style={styles.emptyAction} />
            ) : null}
          </View>
        ) : (
          <FlatList
            data={listItems}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          />
        )}

        {/* Out of the way of the search while the keyboard is up. */}
        {keyboardInset > 0 ? null : (
          <>
          <PressScale
            testID="companion-talk-row"
            onPress={() => setTalkOpen(true)}
            activeOpacity={PressOpacity.default}
            style={[styles.helpRow, styles.talkRow, { borderTopColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel={talkTitle}
            accessibilityValue={{ text: personality }}
          >
            <Text style={[styles.helpLabel, styles.talkLabel, { color: colors.textMuted }]}>{talkTitle}</Text>
            <Text style={[styles.helpLabel, { color: colors.text }]}>{personality}</Text>
          </PressScale>
          <PressScale
            testID="companion-help-row"
            onPress={() => setHelpOpen(true)}
            activeOpacity={PressOpacity.default}
            style={[styles.helpRow, { borderTopColor: colors.border }]}
            accessibilityRole="button"
          >
            <Text style={[styles.helpLabel, { color: colors.textMuted }]}>
              Crisis help and about your companion
            </Text>
          </PressScale>
          </>
        )}
      </View>

      <CompanionTalkSheet visible={talkOpen} onClose={() => setTalkOpen(false)} />
      <CompanionHelpSheet visible={helpOpen} onClose={() => setHelpOpen(false)} />

      <ConversationActionPanel
        conversation={activeActionConversation}
        mode={actionMode}
        renameDraft={renameDraft}
        onRenameDraftChange={setRenameDraft}
        onClose={closeActionPanel}
        onPin={handleActionPin}
        onStartRename={handleStartRename}
        onConfirmRename={handleConfirmRename}
        onStartDelete={handleStartDelete}
        onConfirmDelete={handleConfirmDelete}
      />
      <UndoToast
        // Each delete starts the time to undo again.
        key={`undo-${deleted.length}`}
        visible={deleted.length > 0}
        message={deleted.length > 1 ? `${deleted.length} conversations deleted` : 'Conversation deleted'}
        onUndo={handleUndoDelete}
        onDismiss={forgetDeleted}
        duration={UNDO_MS}
      />
    </>
  );

  if (docked) {
    return (
      <View testID="companion-history-docked" style={[styles.docked, { backgroundColor: colors.background }]}>
        {historyPanel}
      </View>
    );
  }

  return (
    <>
      {/* Scrim */}
      <Animated.View
        testID="companion-drawer-scrim"
        style={[styles.scrim, scrimStyle]}
        pointerEvents={isOpen ? 'auto' : 'none'}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          activeOpacity={PressOpacity.none}
          accessible={false}
        />
      </Animated.View>

      {/* Drawer panel */}
      <Animated.View
        style={[
          styles.drawer,
          {
            width: drawerWidth,
            backgroundColor: colors.background,
            paddingTop: insets.top,
            // The panel stops at the bottom tab bar. Beside the side rail it runs to the window's edge.
            bottom: Math.max(keyboardInset, tabBarContentHeight > 0 ? tabBarContentHeight + insets.bottom : 0),
            paddingBottom: tabBarContentHeight > 0 || keyboardInset > 0 ? 0 : insets.bottom,
          },
          drawerStyle,
        ]}
        pointerEvents={isOpen ? 'auto' : 'none'}
        accessibilityViewIsModal={isOpen}
        accessibilityElementsHidden={!isOpen}
        importantForAccessibility={isOpen ? 'yes' : 'no-hide-descendants'}
      >
        {historyPanel}
      </Animated.View>
    </>
  );
});

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Fixed.black,
    zIndex: 10,
  },
  drawer: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    zIndex: 11,
    ...Shadow.drawer,
  },
  docked: {
    flex: 1,
  },
  historyContent: {
    flex: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['4'],
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['1'],
  },
  chatsHeading: {
    flex: 1,
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading[26],
  },
  headerClose: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: Spacing['2'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCloseLabel: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.sm,
  },
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['4'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  newChatLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: FontSize.base,
  },
  listContent: {
    paddingBottom: Spacing['4'],
  },
  helpRow: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: Spacing['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  talkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['3'],
  },
  talkLabel: { flexShrink: 1 },
  helpLabel: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
  },
  sectionHeader: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.xs,
    letterSpacing: Tracking.wide,
    paddingHorizontal: Spacing['4'],
    paddingTop: Spacing['4'],
    paddingBottom: Spacing['2'],
  },
  conversationRow: {
    marginHorizontal: Spacing['3'],
    marginBottom: Spacing['1'],
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['3'],
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  conversationMain: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: 'center',
  },
  conversationOptions: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    marginHorizontal: Spacing['3'],
    marginTop: Spacing['3'],
    marginBottom: Spacing['1'],
    paddingHorizontal: Spacing['3'],
    minHeight: 44,
    borderRadius: Radius.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
  },
  searchClear: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convTitle: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    marginBottom: Spacing['0.5'],
  },
  convExcerpt: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.xs,
    marginBottom: Spacing['0.5'],
  },
  convExcerptMatch: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.xs,
  },
  convDate: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.xs,
  },
  actionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['2'],
  },
  actionHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  actionHeading: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.lg,
    lineHeight: Leading[24],
  },
  actionScrollContent: {
    paddingBottom: Spacing['1'],
  },
  actionConversationTitle: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    marginTop: Spacing['1'],
  },
  actionButtonGroup: {
    gap: Spacing['2'],
    marginTop: Spacing['4'],
  },
  actionButton: {
    minHeight: 58,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2.5'],
    justifyContent: 'center',
  },
  actionButtonLabel: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.sm,
    lineHeight: Leading[18],
  },
  actionButtonMeta: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
    marginTop: Spacing['0.5'],
  },
  actionFooterRow: {
    flexDirection: 'row',
    gap: Spacing['2'],
  },
  footerButton: {
    flex: 1,
  },
  deleteCopy: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing['8'],
  },
  emptyAction: { marginTop: Spacing['3'] },
  emptyText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
});
