/**
 * CompanionScreen — the main "Ask" tab.
 * The reader's turns sit in bubbles; replies are open text on the page.
 * Phase 2: rich text with verse pills, blockquotes, scripture tap sheet.
 */
import React, { useCallback, useEffect, useRef, useMemo, useState } from 'react';
import {
  FlatList,
  ListRenderItemInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  View,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  useWindowDimensions,
  AccessibilityInfo,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import {
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
  companionDrawerClosedTranslate,
  companionDrawerWidth,
  resolveAdaptivePanes,
} from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { useFocusEffect, useIsFocused } from 'expo-router';
import {
  CrownIcon,
  List,
  NotePencil,
  SidebarSimpleIcon,
} from '@/components/icons';
import * as Haptics from 'expo-haptics';
import {
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import { FontFamily, FontSize } from '@/constants/fonts';
import { CompanionOrb } from '@/components/CompanionOrb';
import { resolveCompanionPersonality } from '@/lib/companion-personality';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { COMPANION_MESSAGE_MAX_CHARS, useCompanionChat, type SendOutcome } from '@/lib/use-companion-chat';
import { conversationCrisis, namesCrisis } from '@/lib/crisis-words';
import { useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';
import {
  CompanionDrawer,
  useDrawerGesture,
} from '@/components/companion/CompanionDrawer';
import { CompanionReadingPage } from '@/components/companion/CompanionReadingPage';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { CompanionEmptyState } from '@/components/companion/CompanionEmptyState';
import { StepAside } from '@/components/companion/StepAside';
import { CompanionPassageStart } from '@/components/companion/CompanionPassageStart';
import { CompanionInput } from '@/components/companion/CompanionInput';
import { UserMessageBubble } from '@/components/companion/UserMessageBubble';
import { useHoldPlace } from '@/components/companion/useHoldPlace';
import { CompanionMessageContent } from '@/components/companion/CompanionMessageContent';
import { CompanionActions } from '@/components/companion/CompanionActions';
import { MessageListTopFade } from '@/components/companion/MessageListTopFade';
import { ScrollToLatestButton } from '@/components/companion/ScrollToLatestButton';
import { SuggestionChips } from '@/components/companion/SuggestionChips';
import { CompanionTalkSheet, useCompanionLabel, useCompanionTalkTitle } from '@/components/companion/CompanionTalkSheet';
import { ScriptureTapSheet } from '@/components/ScriptureTapSheet';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import {
  canSendCompanionMessage,
  incrementCompanionDailyCount,
  getCompanionDailyUsage,
  FREE_COMPANION_DAILY_LIMIT,
} from '@/lib/premium-gating';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import type { EarlierChat } from '@/lib/companion-earlier-chats';
import { usePassageAskedAbout } from '@/lib/ask-companion';
import { companionDayLabel } from '@/lib/companion-day-label';
import { computeCompanionStatusSlotHeight } from '@/lib/companion-status-slot';
import { SpringConfig } from '@/constants/animations';
import { useSideRail, useTabBarContentHeight } from '@/hooks/useSideRail';

// ── Message item ───────────────────────────────────────────────────────────

const MessageItem = React.memo(function MessageItem({
  item,
  isFirstInGroup,
  isLastMessage,
  isStreaming,
  isLookingUp,
  dayLabel,
  actionsOpen,
  onToggleActions,
  fontScale,
  motionActive,
  reducedMotion,
  onVersePress,
  onRetry,
  onOpenEarlierChat,
  retryDisabled,
}: {
  item: CompanionMessage;
  isFirstInGroup: boolean;
  isLastMessage: boolean;
  isStreaming: boolean;
  isLookingUp: boolean;
  dayLabel: string | null;
  /** A message the reader pressed and held shows its actions too. */
  actionsOpen: boolean;
  onToggleActions: (messageId: string) => void;
  fontScale: number;
  motionActive: boolean;
  reducedMotion: boolean;
  onVersePress: (reference: string) => void;
  onRetry?: () => void;
  onOpenEarlierChat: (chat: EarlierChat) => void;
  retryDisabled: boolean;
}) {
  const { colors } = useTheme();
  const gapStyle = isFirstInGroup ? { marginTop: Spacing[5] } : { marginTop: Spacing['1.5'] };
  const divider = dayLabel ? (
    <Text
      key={`day-font-${fontScale}`}
      accessibilityRole="header"
      style={{
        ...Typography.cardMeta,
        color: colors.textMuted,
        textAlign: 'center',
        marginTop: Spacing['6'],
      }}
    >
      {dayLabel}
    </Text>
  ) : null;

  // The newest reply always shows its actions. Holding any other message shows
  // them there, so a prayer or an answer from last week can still be copied.
  const isReader = item.role === 'user';
  const canToggleActions = isReader || (item.status === 'complete' && !isLastMessage);
  const showActions = isReader ? actionsOpen : item.status === 'complete' && (isLastMessage || actionsOpen);
  const toggleActions = () => {
    Haptics.selectionAsync();
    onToggleActions(item.id);
  };

  // One child per row: an inverted list lays out a row's own children in
  // reverse on some platforms, which would put the actions above the reply.
  if (isReader) {
    return (
      <View>
        {divider}
        <Pressable accessible={false} onLongPress={canToggleActions ? toggleActions : undefined} style={gapStyle}>
          <UserMessageBubble message={item} fontScale={fontScale} onSendAgain={onRetry} />
        </Pressable>
        {showActions && (
          <CompanionActions
            content={item.content}
            own
            motionActive={motionActive}
            reducedMotion={reducedMotion}
          />
        )}
      </View>
    );
  }

  return (
    <View>
      {divider}
      <Pressable
        // Holding is an extra: the text and references inside stay separate
        // elements, and with a screen reader on, every reply shows its actions.
        accessible={false}
        onLongPress={canToggleActions ? toggleActions : undefined}
        style={gapStyle}
      >
        <CompanionMessageContent
          message={item}
          isStreaming={isStreaming}
          isLookingUp={isLookingUp}
          fontScale={fontScale}
          motionActive={motionActive}
          reduceMotion={reducedMotion}
          onVersePress={onVersePress}
          onRetry={onRetry}
          onOpenEarlierChat={onOpenEarlierChat}
          retryDisabled={retryDisabled}
        />
      </Pressable>
      {showActions && (
        <CompanionActions
          content={item.content}
          motionActive={motionActive}
          reducedMotion={reducedMotion}
        />
      )}
    </View>
  );
}, (prev, next) =>
  prev.item.id === next.item.id &&
  prev.item.content === next.item.content &&
  prev.item.status === next.item.status &&
  prev.item.interrupted === next.item.interrupted &&
  prev.item.errorCopy === next.item.errorCopy &&
  prev.item.earlierChats === next.item.earlierChats &&
  prev.isStreaming === next.isStreaming &&
  prev.isLookingUp === next.isLookingUp &&
  prev.dayLabel === next.dayLabel &&
  prev.actionsOpen === next.actionsOpen &&
  prev.onToggleActions === next.onToggleActions &&
  prev.fontScale === next.fontScale &&
  prev.motionActive === next.motionActive &&
  prev.reducedMotion === next.reducedMotion &&
  prev.isFirstInGroup === next.isFirstInGroup &&
  prev.isLastMessage === next.isLastMessage &&
  prev.onRetry === next.onRetry &&
  prev.onOpenEarlierChat === next.onOpenEarlierChat &&
  prev.retryDisabled === next.retryDisabled
);

// Memoized mounts: the screen re-renders on every streaming token flush —
// these subtrees' props are stable between stream boundaries (5a).
const MemoScriptureTapSheet = React.memo(ScriptureTapSheet);
const MemoPremiumFeatureSheet = React.memo(PremiumFeatureSheet);

/** How far up a reader scrolls before the way back to the newest turn shows. */
const SCROLL_TO_LATEST_DISTANCE = 320;
/** Tries at a searched-for row, and the wait for rows to lay out between them. */
const SEEK_TRIES = 12;
const SEEK_RETRY_MS = 100;
const INITIAL_ROWS = 15;

const LIMIT_REACHED = `Today's ${FREE_COMPANION_DAILY_LIMIT} messages are used. More tomorrow, or upgrade.`;
const HEADER_COMPANION_SIZE = 64;
const TOOLBAR_SIDE_SLOT_WIDTH = 88;

// ── Screen ─────────────────────────────────────────────────────────────────

// The docked first pane shows the history or the day's reading.
type FirstPane = 'chats' | 'reading';
const FIRST_PANE_TABS = [
  { id: 'chats', label: 'Chats' },
  { id: 'reading', label: "Today's reading" },
] as const satisfies readonly { id: FirstPane; label: string }[];

export default function CompanionScreen() {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  const askFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  const drawerWidth = companionDrawerWidth(windowWidth);
  // A paired window docks the history as the first pane. The compact drawer
  // returns when the window narrows again.
  const dockedPanes = resolveAdaptivePanes(adaptiveLayout);
  const docked = dockedPanes != null;
  // Docked history can collapse. The conversation then spans the window as
  // it does unpaired, and the overlay drawer stays away.
  const [dockedHistoryHidden, setDockedHistoryHidden] = useState(false);
  // What the docked first pane shows: the history or the day's reading.
  // With no chats yet, the reading fills the pane until the reader picks a tab.
  const [chosenPane, setFirstPane] = useState<FirstPane | null>(null);
  const hasChats = useCompanionChatStore((s) => (s.conversations ?? []).some((c) => (c.messages ?? []).length > 0));
  const [startedWithoutChats] = useState(!hasChats);
  const firstPane: FirstPane = chosenPane ?? (startedWithoutChats ? 'reading' : 'chats');
  // History search outlives one list: the docked list and the overlay drawer
  // are separate instances, and a fold swaps one for the other. A ref keeps
  // each keystroke from re-rendering this screen.
  const historySearchRef = useRef('');
  const rememberHistorySearch = useCallback((query: string) => {
    historySearchRef.current = query;
  }, []);
  const visiblePanes = dockedHistoryHidden ? null : dockedPanes;
  const historyToggleLabel = !docked
    ? 'Open chat history'
    : dockedHistoryHidden
      ? 'Show chat history'
      : 'Hide chat history';
  const listRef = useRef<any>(null);

  // Full tab bar height including safe area (home indicator)
  const tabBarHeight = useTabBarContentHeight() + insets.bottom;
  const sideRail = useSideRail();

  // Keep a fixed suggestion band so its appearance does not shift the list.
  const statusSlotHeight = computeCompanionStatusSlotHeight(fontScale);

  // Premium gating
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const [showPremiumSheet, setShowPremiumSheet] = useState(false);
  const handlePremiumSheetClose = useCallback(() => setShowPremiumSheet(false), []);
  const [dailyRemaining, setDailyRemaining] = useState(() => getCompanionDailyUsage().remaining);

  const {
    messages,
    activeConversationId,
    isStreaming,
    activeRequestCompanionId,
    isSearching,
    suggestions,
    sendMessage,
    answerLastMessage,
    regenerateReply,
    stopGeneration,
    startNewConversation,
  } = useCompanionChat();

  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const companionPersonality = useUnfoldStore((s) => resolveCompanionPersonality(s.user?.companionPersonality));
  const talkTitle = useCompanionTalkTitle();
  const companionLabel = useCompanionLabel();
  const [talkOpen, setTalkOpen] = useState(false);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotional = useMemo(
    () => getCurrentDevotional(devotionals, currentDevotionalId),
    [devotionals, currentDevotionalId]
  );
  // The day the reading page shows beside the conversation, when one is ready:
  // the day the reader opens today. Finishing today's reading already moves
  // currentDay to tomorrow, so it is not that day.
  const calendarNow = useCalendarNow();
  const readingDay = useMemo(() => {
    if (!currentDevotional) return undefined;
    const todayDayNumber = getTodayReaderDayNumber(currentDevotional, calendarNow);
    const renderable = selectRenderableDevotionalDay(currentDevotional, todayDayNumber);
    return renderable.status === 'ready' ? renderable.day : undefined;
  }, [currentDevotional, calendarNow]);

  // Named in the first starter. Only a day the reader can open today counts.
  const todayTheme = readingDay?.title;

  React.useEffect(() => {
    if (isStreaming && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(`${companionLabel} is replying`);
    }
  }, [isStreaming, companionLabel]);

  // P1: the free-quota counter resets at midnight and can be spent from other
  // surfaces — re-read it whenever the screen regains focus.
  useFocusEffect(
    useCallback(() => {
      setDailyRemaining(getCompanionDailyUsage().remaining);
    }, [])
  );
  // A screen left open overnight gets the new day's messages too.
  useEffect(() => {
    setDailyRemaining(getCompanionDailyUsage().remaining);
  }, [calendarNow]);

  // Hidden tabs stay mounted: pause the conversation orb's Skia loops while
  // another tab is focused so they don't keep the UI thread busy off screen.
  const isFocused = useIsFocused();

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerTranslateX = useSharedValue(companionDrawerClosedTranslate(drawerWidth));

  // Docking replaces the overlay, so an open drawer closes. It stays closed
  // when the window narrows again.
  if (docked && drawerOpen) setDrawerOpen(false);

  useEffect(() => {
    if (!drawerOpen) {
      drawerTranslateX.value = companionDrawerClosedTranslate(drawerWidth);
    }
  }, [drawerOpen, drawerWidth, drawerTranslateX]);

  const handleDrawerOpen = useCallback(() => {
    Keyboard.dismiss();
    setDrawerOpen(true);
    drawerTranslateX.value = reducedMotion
      ? 0
      : withSpring(0, SpringConfig.standard);
  }, [drawerTranslateX, reducedMotion]);

  const handleDrawerClose = useCallback(() => {
    setDrawerOpen(false);
    drawerTranslateX.value = reducedMotion
      ? companionDrawerClosedTranslate(drawerWidth)
      : withSpring(companionDrawerClosedTranslate(drawerWidth), SpringConfig.standard);
  }, [drawerTranslateX, drawerWidth, reducedMotion]);

  // P0-5: leaving the current conversation (new chat or drawer switch) stops
  // its in-flight stream — a reply to a conversation the user abandoned
  // shouldn't keep billing tokens in the background.
  const handleNewChat = useCallback(() => {
    stopGeneration();
    startNewConversation();
    handleDrawerClose();
  }, [stopGeneration, startNewConversation, handleDrawerClose]);

  // Edge-swipe to open/close, alongside the hamburger button + scrim tap.
  // activeOffsetX/failOffsetY inside useDrawerGesture keep this from
  // stealing the transcript's vertical scroll — it only claims a touch once
  // it reads as a deliberate horizontal drag.
  const drawerPanGesture = useDrawerGesture(drawerTranslateX, drawerOpen, handleDrawerOpen, handleDrawerClose, !docked);

  // Scripture tap sheet state
  const [verseSheetRef, setVerseSheetRef] = useState<string | null>(null);

  const handleVersePress = useCallback((reference: string) => {
    setVerseSheetRef(reference);
  }, []);

  const handleVerseClose = useCallback(() => {
    setVerseSheetRef(null);
  }, []);

  // Every model call (send, regenerate) runs through the free daily quota.
  // The guard runs synchronously: paywall on exhaustion, NOT the creation
  // gate — that gate paywalls every non-premium user, which contradicted the
  // remaining-count promise after a send. Creation actions (devotional
  // generation) keep the creation gate. Quota is charged ONLY on a successful
  // response (NET-2): a free message is consumed iff a reply was received.
  // The in-flight guard inside the hook prevents concurrent over-spend.
  // A conversation where the reader named suicide, self-harm or abuse skips
  // the quota: help must not wait behind the paywall, so it is never gated
  // and never charged. Its reply carries the crisis lines, or the crisis
  // reply when none arrives.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runWithQuota = useCallback(
    (turn: () => Promise<SendOutcome>, text = ''): boolean => {
      const conversation = [...messagesRef.current, { role: 'user' as const, content: text }];
      if (namesCrisis(conversationCrisis(conversation))) {
        void turn();
        return true;
      }
      if (!isPremium && !canSendCompanionMessage()) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setShowPremiumSheet(true);
        return false;
      }
      void (async () => {
        const outcome = await turn();
        if (!isPremium && outcome === 'sent') {
          incrementCompanionDailyCount();
          setDailyRemaining(getCompanionDailyUsage().remaining);
        }
      })();
      return true;
    },
    [isPremium]
  );

  // One older reply at a time shows its copy and share row.
  const [actionsMessageId, setActionsMessageId] = useState<string | null>(null);
  const handleToggleActions = useCallback((messageId: string) => {
    setActionsMessageId((current) => (current === messageId ? null : messageId));
  }, []);

  const screenReaderOn = useScreenReaderEnabled();

  // The list is inverted, so its offset is the distance from the newest turn.
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const { maintainVisibleContentPosition, onScrollBeginDrag, onOffset, follow } = useHoldPlace();
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setAwayFromLatest(event.nativeEvent.contentOffset.y > SCROLL_TO_LATEST_DISTANCE);
    onOffset(event.nativeEvent.contentOffset.y);
  }, [onOffset]);
  const scrollToLatest = useCallback(() => {
    follow();
    listRef.current?.scrollToOffset({ offset: 0, animated: !reducedMotion });
  }, [follow, reducedMotion]);
  // Another conversation opens at its own newest turn.
  useEffect(() => {
    setAwayFromLatest(false);
    setActionsMessageId(null);
    follow();
  }, [activeConversationId, follow]);

  const handleSend = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length > COMPANION_MESSAGE_MAX_CHARS) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return false;
      }

      // Concurrent send would 'noop' inside sendMessage — return false so the
      // input keeps the user's text instead of clearing it into the void.
      if (isStreaming) {
        return false;
      }

      if (!runWithQuota(() => sendMessage(trimmed), trimmed)) return false;

      setTimeout(() => {
        scrollToLatest();
      }, 100);

      return true;
    },
    [sendMessage, runWithQuota, isStreaming, scrollToLatest]
  );

  // The hook returns 'noop' while a stream is in flight, so no guard here.
  const handleRetry = useCallback(
    (companionId: string) => {
      runWithQuota(() => regenerateReply({ companionId }));
    },
    [regenerateReply, runWithQuota]
  );
  const handleSendAgain = useCallback(() => {
    runWithQuota(() => answerLastMessage());
  }, [answerLastMessage, runWithQuota]);
  const handleRetryRef = useRef(handleRetry);
  handleRetryRef.current = handleRetry;
  const retryHandlersRef = useRef(new Map<string, () => void>());

  const handleChipSelect = useCallback(
    (text: string) => {
      handleSend(text);
    },
    [handleSend]
  );

  // Reversed messages for inverted list (newest first)
  const invertedMessages = useMemo(
    () => [...messages].reverse(),
    [messages]
  );

  // A search result opens at the message that matched. Rows have no fixed
  // height, so a row that is not laid out yet is approached by estimate and
  // then asked for again, a few times at most.
  const [soughtMessageId, setSoughtMessageId] = useState<string | null>(null);
  // A list that opens on a match lays out its first rows down to that match,
  // so it arrives in one step. Fixed for as long as the list is mounted.
  const [listStart, setListStart] = useState({ conversationId: activeConversationId, rows: INITIAL_ROWS });
  if (listStart.conversationId !== activeConversationId) {
    const index = messages.length - 1 - messages.findIndex((message) => message.id === soughtMessageId);
    setListStart({
      conversationId: activeConversationId,
      rows: index < messages.length ? Math.max(INITIAL_ROWS, index + 5) : INITIAL_ROWS,
    });
  }
  const initialRows = listStart.rows;
  const seekRef = useRef<{ index: number; triesLeft: number; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const seek = useCallback(() => {
    const sought = seekRef.current;
    if (sought) listRef.current?.scrollToIndex({ index: sought.index, viewPosition: 0.5, animated: false });
  }, []);
  const handleSeekFailed = useCallback(({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
    const sought = seekRef.current;
    if (!sought || sought.triesLeft === 0) return;
    sought.triesLeft -= 1;
    listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
    clearTimeout(sought.timer);
    sought.timer = setTimeout(seek, SEEK_RETRY_MS);
  }, [seek]);
  useEffect(() => {
    if (!soughtMessageId) return;
    setSoughtMessageId(null);
    const index = invertedMessagesRef.current.findIndex((message) => message.id === soughtMessageId);
    if (index === -1) return;
    clearTimeout(seekRef.current?.timer);
    seekRef.current = { index, triesLeft: SEEK_TRIES };
    seekRef.current.timer = setTimeout(seek, 0);
  }, [soughtMessageId, seek]);
  useEffect(() => () => clearTimeout(seekRef.current?.timer), []);

  // Stable ref so renderItem doesn't depend on invertedMessages identity
  const invertedMessagesRef = useRef(invertedMessages);
  invertedMessagesRef.current = invertedMessages;

  // Show suggestion chips only when not streaming and there are suggestions
  const showSuggestions = !isStreaming && suggestions.length > 0 && messages.length > 0;

  const handleOpenEarlierChat = useCallback((chat: EarlierChat) => {
    const store = useCompanionChatStore.getState();
    const target = store.conversations.find((conversation) => conversation.id === chat.conversationId);
    if (!target) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    stopGeneration();
    store.setActiveConversation(target.id);
    // The message it saw, so the reader lands on the words themselves.
    const seen = target.messages.find((message) => message.timestamp === chat.at);
    if (seen) setSoughtMessageId(seen.id);
  }, [stopGeneration]);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<CompanionMessage>) => {
      const msgs = invertedMessagesRef.current;
      const prevMsg = index < msgs.length - 1 ? msgs[index + 1] : null;
      const isFirstInGroup = !prevMsg || prevMsg.role !== item.role;
      const isLastMessage = index === 0;
      const isThisStreaming =
        isStreaming && item.id === activeRequestCompanionId && item.status === 'streaming';

      // Retry an error row in place through regenerateReply. The hook pairs
      // the preceding user turn and drops later exchanges from the request.
      // A reply the reader stopped offers it only while it is the last one:
      // further up it was a choice, not a failure to fix.
      let onRetry: (() => void) | undefined;
      const stoppedByReader = Boolean(item.interrupted) && !item.errorCopy;
      if (item.role === 'companion' && item.status === 'error' && (isLastMessage || !stoppedByReader)) {
        const retryKey = item.id;
        onRetry = retryHandlersRef.current.get(retryKey);
        if (!onRetry) {
          onRetry = () => handleRetryRef.current(item.id);
          retryHandlersRef.current.set(retryKey, onRetry);
        }
      }

      // Stopped before any text arrived: the reply row is gone, so the way to
      // ask again sits under the reader's own message.
      if (item.role === 'user' && isLastMessage && !isStreaming) onRetry = handleSendAgain;

      return (
        <MessageItem
          item={item}
          isFirstInGroup={isFirstInGroup}
          isLastMessage={isLastMessage}
          isStreaming={isThisStreaming}
          isLookingUp={isThisStreaming && isSearching}
          dayLabel={companionDayLabel(item.timestamp, prevMsg?.timestamp ?? null, calendarNow.getTime())}
          actionsOpen={screenReaderOn || item.id === actionsMessageId}
          onToggleActions={handleToggleActions}
          fontScale={fontScale}
          motionActive={isFocused && !drawerOpen}
          reducedMotion={reducedMotion}
          onVersePress={handleVersePress}
          onRetry={onRetry}
          onOpenEarlierChat={handleOpenEarlierChat}
          retryDisabled={onRetry !== undefined && isStreaming}
        />
      );
    },
    [activeRequestCompanionId, isStreaming, isSearching, calendarNow, screenReaderOn, actionsMessageId, handleToggleActions, fontScale, isFocused, drawerOpen, reducedMotion, handleVersePress, handleSendAgain, handleOpenEarlierChat]
  );

  const keyExtractor = useCallback((item: CompanionMessage) => item.id, []);

  const isEmpty = messages.length === 0;
  const [writing, setWriting] = useState(false);
  const passageAskedAbout = usePassageAskedAbout(activeConversationId);
  const openingPassage = isEmpty ? passageAskedAbout : null;
  const showDailyLimit = !isPremium && dailyRemaining < FREE_COMPANION_DAILY_LIMIT;
  const dailyLimitExhausted = dailyRemaining === 0;
  const dailyLimitAccessibilityLabel = dailyLimitExhausted
    ? `${LIMIT_REACHED} Opens Premium.`
    : `${dailyRemaining} of ${FREE_COMPANION_DAILY_LIMIT} left`;
  const dailyLimitStyle = {
    flexDirection: 'row' as const,
    flexShrink: 0,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    minHeight: 44,
    paddingVertical: Spacing['1.5'],
    paddingHorizontal: Spacing['4'],
    gap: Spacing['1.5'],
  };
  const dailyLimitContent = !showDailyLimit
    ? null
    : dailyLimitExhausted ? (
    <>
      <CrownIcon size={IconSize.sm} color={colors.accent} weight="fill" />
      <Text
        key={`quota-font-${fontScale}`}
        style={{
          fontFamily: FontFamily.uiMedium,
          fontSize: FontSize.xs,
          color: colors.textMuted,
        }}
      >
        {LIMIT_REACHED}
      </Text>
    </>
  ) : (
    <Text
      key={`quota-font-${fontScale}`}
      style={{
        fontFamily: FontFamily.ui,
        fontSize: FontSize.xs,
        color: colors.textMuted,
        fontVariant: ['tabular-nums'],
      }}
    >
      {dailyRemaining} of {FREE_COMPANION_DAILY_LIMIT} left
    </Text>
  );

  const conversationColumn = (
    <View style={{ flex: 1 }}>
      {/* Header — one fixed Companion presence between equal control slots. */}
      <View
        style={{
          paddingTop: Spacing[1],
          paddingBottom: Spacing[2],
          paddingLeft: Spacing['4'],
          paddingRight: Spacing['4'],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ width: TOOLBAR_SIDE_SLOT_WIDTH, alignItems: 'flex-start' }}>
          {/* Docked, the toggle hides and shows the history pane. Otherwise
              it opens the overlay drawer. */}
          <PressScale
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (docked) setDockedHistoryHidden((hidden) => !hidden);
              else handleDrawerOpen();
            }}
            activeOpacity={PressOpacity.default}
            accessibilityLabel={historyToggleLabel}
            accessibilityRole="button"
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            {/* A paired window shows the pane it toggles, filled while the
                history is in view. */}
            {docked ? (
              <SidebarSimpleIcon size={IconSize['2xl']} color={colors.textMuted} weight={dockedHistoryHidden ? 'light' : 'fill'} />
            ) : (
              <List size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            )}
          </PressScale>
        </View>

        {/* The companion opens how it talks. Its face follows the choice. */}
        <PressScale
          testID="companion-talk-button"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setTalkOpen(true);
          }}
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel={isStreaming ? `${companionLabel} is replying` : talkTitle}
          accessibilityHint="Opens the ways your companion can talk"
          // Only while replying, or every finished reply would read out the
          // button's own name.
          accessibilityLiveRegion={isStreaming ? 'polite' : 'none'}
          style={{ width: HEADER_COMPANION_SIZE, height: HEADER_COMPANION_SIZE }}
        >
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <CompanionOrb
              accentColor={colors.accent}
              size={HEADER_COMPANION_SIZE}
              expression={companionPersonality}
              thinking={isStreaming}
              active={isFocused && !drawerOpen}
            />
          </View>
        </PressScale>

        <View
          style={{
            width: TOOLBAR_SIDE_SLOT_WIDTH,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <PressScale
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              handleNewChat();
            }}
            activeOpacity={PressOpacity.default}
            accessibilityLabel="New chat"
            accessibilityRole="button"
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <NotePencil size={IconSize['2xl']} color={colors.textMuted} weight="light" />
          </PressScale>
          <ProfileEntryButton testID="companion-profile-button" size={32} />
        </View>
      </View>

      {/* Each scroll container owns keyboard dismissal and touch handling. */}
      {isEmpty ? (
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <View style={[{ flex: 1 }, askFrameStyle]}>
          {openingPassage ? (
            <CompanionPassageStart passage={openingPassage} onSend={handleSend} />
          ) : (
            <StepAside away={writing}>
              <CompanionEmptyState onSelectStarter={handleSend} todayTheme={todayTheme} />
            </StepAside>
          )}
          </View>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
            // Each conversation gets its own list, so one never opens at the
            // place another was scrolled to.
            key={activeConversationId}
            ref={listRef}
            data={invertedMessages}
            onScrollToIndexFailed={handleSeekFailed}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            inverted
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="always"
            initialNumToRender={initialRows}
            maxToRenderPerBatch={10}
            windowSize={11}
            removeClippedSubviews
            onScroll={handleScroll}
            onScrollBeginDrag={onScrollBeginDrag}
            maintainVisibleContentPosition={maintainVisibleContentPosition}
            scrollEventThrottle={100}
            contentContainerStyle={{
              // Inverted: this is the top, where text fades under the header.
              paddingBottom: Spacing['6'],
              paddingTop: Spacing['2'],
              ...askFrameStyle,
            }}
          />
          <MessageListTopFade />
          {awayFromLatest && (
            <ScrollToLatestButton onPress={scrollToLatest} reducedMotion={reducedMotion} />
          )}
        </View>
      )}

      {/* Status slot — reserved band above the input hosting suggestion chips
          (WR-17). Kept outside the FlatList
          so horizontal chip drags don't interact with the list's pan gesture
          recognizer (keyboardDismissMode="interactive" conflict). The height
          never changes while a conversation is open, so the message list
          doesn't lurch when either child appears or disappears. */}
      {!isEmpty && (
        <View style={{ height: statusSlotHeight, justifyContent: 'center' }}>
        <View style={askFrameStyle}>
          {showSuggestions ? (
            <SuggestionChips
              suggestions={suggestions}
              onSelect={handleChipSelect}
              visible
            />
          ) : null}
        </View>
        </View>
      )}

      {/* Daily limit — after a send, or the exhausted upgrade row. Idle
          full quota stays mute. */}
      {showDailyLimit && (dailyLimitExhausted ? (
        <PressScale
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          onPress={() => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            setShowPremiumSheet(true);
          }}
          style={dailyLimitStyle}
          accessibilityLabel={dailyLimitAccessibilityLabel}
        >
          {dailyLimitContent}
        </PressScale>
      ) : (
        <View
          accessible
          accessibilityLabel={dailyLimitAccessibilityLabel}
          style={dailyLimitStyle}
        >
          {dailyLimitContent}
        </View>
      ))}

      {/* Input bar */}
      <View>
      <View style={askFrameStyle}>
      <CompanionInput
        onSend={handleSend}
        onStop={stopGeneration}
        isStreaming={isStreaming}
        fontScale={fontScale}
        conversationId={activeConversationId}
        passageReference={openingPassage?.reference}
        onWritingChange={setWriting}
        besideRail={sideRail != null}
      />
      </View>
      </View>
    </View>
  );

  return (
    <GestureDetector gesture={drawerPanGesture}>
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? -tabBarHeight : 0}
      testID="companion-screen"
    >
      {/* The wrapper owns the safe areas in every layout. The conversation
          stays in the second pane, so docking or collapsing the history never
          remounts it. */}
      <View style={[{ flex: 1, paddingTop: insets.top }, adaptiveSafeGutterStyle(insets.left, insets.right)]}>
        <FacingPanes
          panes={visiblePanes}
          unpaired="stack"
          testID="companion-docked-panes"
          first={visiblePanes ? (
            // The day's reading can take the history's place. Without a
            // current day there is nothing to pin, so the pane stays Chats.
            <View style={{ flex: 1 }}>
              {readingDay ? (
                <SegmentTabs tabs={FIRST_PANE_TABS} value={firstPane} onChange={setFirstPane} testID="companion-pane-switch" />
              ) : null}
              {readingDay && firstPane === 'reading' ? (
                <CompanionReadingPage day={readingDay} />
              ) : (
                <CompanionDrawer
                  docked
                  translateX={drawerTranslateX}
                  isOpen={false}
                  onOpen={handleDrawerOpen}
                  onClose={handleDrawerClose}
                  onNewChat={handleNewChat}
                  onWillSwitchConversation={stopGeneration}
                  onOpenMessage={setSoughtMessageId}
                  initialSearchQuery={historySearchRef.current}
                  onSearchQueryChange={rememberHistorySearch}
                  hideHeading={readingDay !== undefined}
                />
              )}
            </View>
          ) : null}
          second={conversationColumn}
        />
      </View>

      {/* Bottom spacer: clears the absolutely-positioned custom tab bar.
          keyboardVerticalOffset negates this when the keyboard opens,
          so the input sits flush at the keyboard top. */}
      <View style={{ height: tabBarHeight }} />

      {/* Scripture tap sheet */}
      <MemoScriptureTapSheet
        visible={verseSheetRef !== null}
        onClose={handleVerseClose}
        reference={verseSheetRef ?? ''}
      />

      {/* Companion Drawer — compact windows only; paired windows dock it */}
      {dockedPanes ? null : (
        <CompanionDrawer
          translateX={drawerTranslateX}
          isOpen={drawerOpen}
          onOpen={handleDrawerOpen}
          onClose={handleDrawerClose}
          onNewChat={handleNewChat}
          onWillSwitchConversation={stopGeneration}
          onOpenMessage={setSoughtMessageId}
          initialSearchQuery={historySearchRef.current}
          onSearchQueryChange={rememberHistorySearch}
        />
      )}

      <CompanionTalkSheet visible={talkOpen} onClose={() => setTalkOpen(false)} />

      {/* Premium upsell sheet for companion daily limit */}
      <MemoPremiumFeatureSheet
        visible={showPremiumSheet}
        onClose={handlePremiumSheetClose}
        feature="companion"
      />

      {/* Removed: floating FAB approach failed due to FlatList gesture conflicts */}
    </KeyboardAvoidingView>
    </GestureDetector>
  );
}
