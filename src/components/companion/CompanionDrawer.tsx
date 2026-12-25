/**
 * CompanionDrawer
 * Every chat there has been, on one thread of light (`ChatThreadList`). It comes
 * up over the conversation in place, as light does, and goes the same way: with
 * the back button, or under a finger from the left edge and back.
 * In a paired window the screen docks it as a static first pane instead.
 *
 * Exports:
 *   CompanionDrawer    the page of chats
 *   useDrawerGesture   pan gesture hook for the parent screen
 */

import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  useWindowDimensions,
  Platform,
  StyleSheet,
  Keyboard,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PAGE_FRAME, adaptiveSafeGutterStyle, companionDrawerReach } from '@/lib/adaptive-layout';
import { ChatThreadList } from '@/components/companion/ChatThreadList';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { THREAD_WORDS, type ThreadItem, type ThreadRow } from '@/lib/chat-thread';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { Toast } from '@/components/ui/Toast';
import { PressScale } from '@/components/ui/PressScale';
import { Sheet } from '@/components/ui/Sheet';
import { CompanionHelpSheet } from '@/components/companion/CompanionHelpSheet';
import { CompanionTalkSheet, useCompanionTalkTitle } from '@/components/companion/CompanionTalkSheet';
import { useUnfoldStore } from '@/lib/store';
import { COMPANION_PERSONALITIES, resolveCompanionPersonality } from '@/lib/companion-personality';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  withTiming,
  runOnJS,
  useSharedValue,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';
import { DotsThreeIcon, MagnifyingGlassIcon } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';
import { FontFamily, Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { Spacing, PressOpacity, IconSize, IconWeight, Layer, Size, Stroke } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { LightMove } from '@/constants/light';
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
} from '@/lib/companion-drawer-model';
import { readCompanionDraft, writeCompanionDraft } from '@/lib/companion-drafts';
import { Hold, Move } from '@/constants/animations';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { easeLayout } from '@/lib/ease-layout';
import { Touch } from '@/lib/haptics';

// ── Constants ─────────────────────────────────────────────────────────────

const EDGE_WIDTH = 36;
const ACTIVE_OFFSET_X = 5;
const FAIL_OFFSET_Y = 15;
/** As long as the journal's undo. */
const UNDO_MS = Hold.undo;

// ── Types ─────────────────────────────────────────────────────────────────

interface CompanionDrawerProps {
  /** How much of it shows: 0 to 1. */
  shown: SharedValue<number>;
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
   * no fade, modal flag, close control, or keyboard listener. */
  docked?: boolean;
  /** The search to start from. The screen keeps the latest one, so it
   * survives the swap between the docked list and the overlay on a fold. */
  initialSearchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  /** Docked only: leaves out the "Chats" heading when the screen's pane
   * switch already names the list. */
  hideHeading?: boolean;
}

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
  shown: SharedValue<number>,
  isOpen: boolean,
  onOpen: () => void,
  onClose: () => void,
  /** False while the history is docked: there is no drawer to swipe. */
  enabled = true,
) {
  const { width: windowWidth } = useWindowDimensions();
  const reach = companionDrawerReach(windowWidth);
  const reducedMotion = useReducedMotion();
  const startedAt = useSharedValue(0);
  const isEdgeSwipe = useSharedValue(false);

  const panGesture = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-ACTIVE_OFFSET_X, ACTIVE_OFFSET_X])
    .failOffsetY([-FAIL_OFFSET_Y, FAIL_OFFSET_Y])
    .onStart((e) => {
      startedAt.value = shown.value;
      // When closed, only activate for touches within EDGE_WIDTH of left edge
      // When open, activate from anywhere
      isEdgeSwipe.value = isOpen || e.absoluteX <= EDGE_WIDTH;
    })
    .onUpdate((e) => {
      if (!isEdgeSwipe.value) return;
      shown.value = Math.max(0, Math.min(1, startedAt.value + e.translationX / reach));
    })
    .onEnd((e) => {
      if (!isEdgeSwipe.value) return;
      const opens = drawerOpensOnRelease(shown.value, e.velocityX, reach);
      const rest = opens ? 1 : 0;
      shown.value = reducedMotion ? rest : withTiming(rest, Move.settle);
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
  /** As tall as the thread beside it says. */
  height: number;
  onSelect: (conv: Conversation, messageId?: string) => void;
  onOpenActions: (conv: Conversation) => void;
  onPressIn: () => void;
  onPressOut: () => void;
}

function ConversationRow({ conversation, excerpt, isCurrent, height, onSelect, onOpenActions, onPressIn, onPressOut }: ConversationRowProps) {
  const { colors } = useTheme();
  const title = getFullConversationTitle(conversation);
  const dateLabel = formatRelativeDate(conversation.lastMessageAt);

  const handleLongPress = useCallback(() => {
    Touch.press();
    onOpenActions(conversation);
  }, [conversation, onOpenActions]);

  return (
    <View style={[styles.conversationRow, { height }]}>
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={() => onSelect(conversation, excerpt?.messageId)}
        onLongPress={handleLongPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        delayLongPress={400}
        style={styles.conversationMain}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${dateLabel}${isCurrent ? ', current chat' : ''}${excerpt ? `, ${excerpt.before}${excerpt.match}${excerpt.after}` : ''}`}
        accessibilityHint="Opens this chat. Long press is optional; use the options button to star, rename, or delete."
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
        <Text numberOfLines={1} style={[styles.convDate, { color: colors.textMuted }]}>{dateLabel}</Text>
      </PressScale>
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={() => onOpenActions(conversation)}
        style={styles.conversationOptions}
        accessibilityRole="button"
        accessibilityLabel={`Chat options for ${title}`}
        accessibilityHint="Star, rename, or delete this chat"
      >
        <DotsThreeIcon size={IconSize.xl} color={colors.textMuted} weight={IconWeight.small} />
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
    ? 'Rename chat'
    : mode === 'delete'
      ? 'Delete chat'
      : 'Chat options';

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
          {/* Rename and delete have their own Cancel. */}
          {mode === 'actions' && (
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={() => { Touch.tap(); dismiss(); }}
              style={styles.headerClose}
              accessibilityRole="button"
              accessibilityLabel="Close options"
            >
              <Text style={[styles.headerCloseLabel, { color: colors.textMuted }]}>Close</Text>
            </PressScale>
          )}
        </View>

        <View style={styles.actionScrollContent}>
          {mode === 'actions' && (
            <View style={styles.actionButtonGroup}>
              <PressScale
                activeOpacity={PressOpacity.default}
                onPress={onPin}
                style={[styles.actionButton, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={isPinned ? 'Unstar chat' : 'Star chat'}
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
                accessibilityLabel="Rename chat"
              >
                <Text style={[styles.actionButtonLabel, { color: colors.text }]}>Rename</Text>
              </PressScale>

              <PressScale
                activeOpacity={PressOpacity.default}
                onPress={onStartDelete}
                style={[styles.actionButton, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel="Delete chat"
              >
                <Text style={[styles.actionButtonLabel, { color: colors.error }]}>Delete</Text>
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
                placeholder="Chat title"
                accessibilityLabel="Chat title"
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
                  accessibilityLabel="Save chat title"
                />
              </View>
            </View>
          )}

          {mode === 'delete' && (
            <View style={styles.actionButtonGroup}>
              <Text style={[styles.deleteCopy, { color: colors.textMuted }]}>This removes the chat from your history. You can undo it for a few seconds.</Text>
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
                  accessibilityLabel="Confirm delete chat"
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
  shown,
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
  const { height: windowHeight } = useWindowDimensions();
  const [helpOpen, setHelpOpen] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);
  const talkTitle = useCompanionTalkTitle();
  const name = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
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

  // The chat behind the drawer comes first. The rows of every chat follow when it is on screen.
  const listReady = useDeferredValue(true, docked);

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

  const found = useMemo(
    () => searchHistory(allWithMessages, searchQuery, groupingNow),
    [allWithMessages, searchQuery, groupingNow],
  );
  const searching = searchQuery.trim().length > 0;
  const items = useMemo((): ThreadItem[] => (searching ? found : [{ type: 'new' }, ...found]), [found, searching]);

  // The thread is drawn while any of the page shows, also under a finger that is still bringing it in.
  const [showing, setShowing] = useState(isOpen);
  useAnimatedReaction(
    () => shown.value > 0,
    (now, before) => { if (now !== before) runOnJS(setShowing)(now); },
  );
  const lit = docked || isOpen || showing;
  // Counts the times rows glide to new places. The thread's light goes out and comes back once they rest.
  const [glides, setGlides] = useState(0);
  const glideRows = useCallback(() => {
    easeLayout(reducedMotion);
    if (!reducedMotion) setGlides((count) => count + 1);
  }, [reducedMotion]);

  const pressY = useSharedValue(0);
  const held = useSharedValue(0);
  const touch = useMemo(() => ({ y: pressY, held }), [held, pressY]);
  const press = useCallback((place: ThreadRow) => {
    pressY.value = place.top + place.height / 2;
    held.value = withTiming(1, LightMove.gather);
  }, [held, pressY]);
  const letGo = useCallback(() => { held.value = withTiming(0, LightMove.release); }, [held]);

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
      Touch.tap();
      glideRows();
      updateConversation(id, { pinned: !isPinned });
    },
    [allWithMessages, updateConversation, glideRows],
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
    Touch.tap();
    updateConversation(activeActionConversation.id, { title });
    closeActionPanel();
  }, [activeActionConversation, renameDraft, updateConversation, closeActionPanel]);

  const handleStartDelete = useCallback(() => {
    Touch.warning();
    setActionMode('delete');
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!activeActionConversation) return;
    Touch.gone();
    glideRows();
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
  }, [activeActionConversation, activeId, deleteConversation, closeActionPanel, glideRows, onWillSwitchConversation]);

  const forgetDeleted = useCallback(() => setDeleted([]), []);

  const handleUndoDelete = useCallback(() => {
    Touch.tap();
    for (const { conversation, draft, wasActive } of deleted) {
      restoreConversation(conversation);
      if (draft) writeCompanionDraft(conversation.id, draft);
      // Not over a chat the reader has opened since.
      if (wasActive && !useCompanionChatStore.getState().activeConversationId) setActiveConversation(conversation.id);
    }
    setDeleted([]);
  }, [deleted, restoreConversation, setActiveConversation]);

  // The chat goes first and the list comes after it, so the words of one never lie over the other's.
  const pageStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.value * 2) }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, shown.value * 2 - 1) }));

  const renderRow = useCallback(
    (item: ThreadItem, place: ThreadRow) => {
      if (item.type === 'new') {
        return (
          <PressScale
            onPress={handleDrawerNewChat}
            onPressIn={() => press(place)}
            onPressOut={letGo}
            activeOpacity={PressOpacity.default}
            style={[styles.newChat, { height: place.height }]}
            accessibilityRole="button"
            accessibilityLabel="Start new chat"
          >
            <Text style={[styles.newChatLabel, { color: colors.accent }]}>New chat</Text>
          </PressScale>
        );
      }
      if (item.type === 'header') {
        return (
          <View style={[styles.section, { height: place.height }]}>
            <Text accessibilityRole="header" numberOfLines={1} style={[styles.sectionHeader, { color: colors.textMuted }]}>
              {item.label}
            </Text>
          </View>
        );
      }
      return (
        <ConversationRow
          conversation={item.conversation}
          excerpt={item.excerpt}
          isCurrent={item.conversation.id === activeId}
          height={place.height}
          onSelect={handleSelectConversation}
          onOpenActions={openActionPanel}
          onPressIn={() => press(place)}
          onPressOut={letGo}
        />
      );
    },
    [colors, activeId, handleDrawerNewChat, handleSelectConversation, letGo, openActionPanel, press],
  );

  // Ends the list rather than sitting over it, so more chats fit on screen.
  // Tapping the companion opens the same sheet.
  const talkRow = (
    <PressScale
      testID="companion-talk-row"
      onPress={() => setTalkOpen(true)}
      activeOpacity={PressOpacity.default}
      style={[styles.helpRow, styles.talkRow]}
      accessibilityRole="button"
      accessibilityLabel={talkTitle}
      accessibilityValue={{ text: personality }}
    >
      <Text style={[styles.helpLabel, styles.talkLabel, { color: colors.textMuted }]}>{talkTitle}</Text>
      <Text style={[styles.helpLabel, { color: colors.text }]}>{personality}</Text>
    </PressScale>
  );

  const historyPanel = (
    <>
      <View
        style={styles.historyContent}
        accessibilityElementsHidden={activeActionConversation != null}
        importantForAccessibility={activeActionConversation ? 'no-hide-descendants' : 'auto'}
      >
        {!docked ? (
          <ScreenHeader
            title={name ? `Chats with ${name}` : 'Chats'}
            onBack={handleCloseHistory}
            backLabel="Close history"
          />
        ) : hideHeading ? null : (
          <Text style={[styles.chatsHeading, { color: colors.text }]} accessibilityRole="header">
            Chats
          </Text>
        )}

        <Input
          value={searchQuery}
          onChangeText={setSearchQuery}
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
          placeholder="Search"
          accessibilityLabel="Search chats"
          autoCorrect={false}
          autoCapitalize="none"
          wrapperStyle={styles.searchRow}
        />

        {listReady ? (
          <ChatThreadList
            items={items}
            currentId={activeId}
            lit={lit}
            glides={glides}
            touch={touch}
            renderRow={renderRow}
            // Only a search can find nothing: without one there is always a new chat.
            empty={
              <View style={styles.emptyState}>
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>No matches</Text>
                <Button variant="ghost" label="Clear search" onPress={() => setSearchQuery('')} style={styles.emptyAction} />
              </View>
            }
            // The undo bar takes this row's place while it shows.
            footer={searching || deleted.length > 0 ? null : talkRow}
          />
        ) : (
          <View style={styles.historyContent} />
        )}

        {/* Between the list and the row below it, so it covers neither. */}
        <Toast
          // Each delete starts the time to undo again.
          offer={deleted.length}
          message={deleted.length === 0 ? null : deleted.length > 1 ? `${deleted.length} chats deleted` : 'Chat deleted'}
          action={{ label: 'Undo', onPress: handleUndoDelete }}
          onHide={forgetDeleted}
          duration={UNDO_MS}
          inline
        />

        {/* Out of the way of the search while the keyboard is up. */}
        {keyboardInset > 0 ? null : (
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
    </>
  );

  if (docked) {
    return (
      <View testID="companion-history-docked" style={[styles.fill, { backgroundColor: colors.background }]}>
        {historyPanel}
      </View>
    );
  }

  return (
    <Animated.View
      testID="companion-history-page"
      style={[
        styles.page,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          // The words stop above the lamp. Beside the side rail they run to the window's edge.
          paddingBottom: Math.max(keyboardInset, tabBarContentHeight + insets.bottom),
        },
        adaptiveSafeGutterStyle(insets.left, insets.right),
        pageStyle,
      ]}
      pointerEvents={isOpen ? 'auto' : 'none'}
      accessibilityViewIsModal={isOpen}
      onAccessibilityEscape={handleCloseHistory}
      accessibilityElementsHidden={!isOpen}
      importantForAccessibility={isOpen ? 'yes' : 'no-hide-descendants'}
    >
      <Animated.View style={[styles.fill, PAGE_FRAME, wordsStyle]}>{historyPanel}</Animated.View>
    </Animated.View>
  );
});

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  page: {
    ...StyleSheet.absoluteFill,
    zIndex: Layer.onBar,
  },
  fill: {
    flex: 1,
  },
  historyContent: {
    flex: 1,
  },
  chatsHeading: {
    ...Type.block.title.xl,
    paddingHorizontal: Spacing['4'],
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['1'],
  },
  headerClose: {
    minWidth: Size.touch,
    minHeight: Size.touch,
    paddingHorizontal: Spacing['2'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCloseLabel: {
    ...Type.line.strong.sm,
  },
  newChat: {
    justifyContent: 'center',
    paddingLeft: THREAD_WORDS,
  },
  newChatLabel: {
    ...Type.block.title.xl,
  },
  helpRow: {
    minHeight: Size.large,
    justifyContent: 'center',
    paddingHorizontal: Spacing['4'],
    // Large text wraps to two lines.
    paddingVertical: Spacing['2'],
    borderTopWidth: Stroke.hair,
  },
  talkRow: {
    paddingLeft: THREAD_WORDS,
    borderTopWidth: 0,
    marginTop: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['3'],
  },
  talkLabel: { flexShrink: 1 },
  helpLabel: {
    ...Type.line.text.sm,
  },
  section: {
    justifyContent: 'flex-end',
    paddingLeft: THREAD_WORDS,
    paddingBottom: Spacing['2'],
  },
  sectionHeader: {
    ...Type.block.strong.xs,
    letterSpacing: Tracking.wide,
  },
  conversationRow: {
    paddingLeft: THREAD_WORDS,
    paddingRight: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'center',
  },
  conversationMain: {
    flex: 1,
    minWidth: 0,
    minHeight: Size.touch,
    justifyContent: 'center',
  },
  conversationOptions: {
    width: Size.touch,
    height: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    marginHorizontal: Spacing['3'],
    marginTop: Spacing['3'],
    marginBottom: Spacing['1'],
  },
  convTitle: {
    ...Type.block.title.lg,
    marginBottom: Spacing['0.5'],
  },
  convExcerpt: {
    ...Type.block.text.xs,
    marginBottom: Spacing['0.5'],
  },
  convExcerptMatch: {
    ...Type.block.strong.xs,
  },
  convDate: {
    ...Type.block.text.xs,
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
    ...Type.block.title.lg,
  },
  actionScrollContent: {
    paddingBottom: Spacing['1'],
  },
  actionConversationTitle: {
    ...Type.block.text.sm,
    marginTop: Spacing['1'],
  },
  actionButtonGroup: {
    gap: Spacing['2'],
    marginTop: Spacing['4'],
  },
  actionButton: {
    minHeight: Size.row,
    borderWidth: Stroke.hair,
    borderRadius: Corner.iconButton,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['2.5'],
    justifyContent: 'center',
  },
  actionButtonLabel: {
    ...Type.block.strong.sm,
  },
  actionButtonMeta: {
    ...Type.read.text.xs,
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
    ...Type.read.text.sm,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing['8'],
  },
  emptyAction: { marginTop: Spacing['3'] },
  emptyText: {
    ...Type.block.text.sm,
    textAlign: 'center',
  },
});
