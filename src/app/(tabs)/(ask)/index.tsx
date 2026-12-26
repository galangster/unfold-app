/**
 * CompanionScreen — the main "Ask" tab.
 * The reader's turns sit in bubbles; replies are open text on the page.
 * Phase 2: rich text with verse pills, blockquotes, scripture tap sheet.
 */
import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useMemo, useState } from 'react';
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
import { useLowPowerMode } from '@/hooks/useLowPowerMode';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import {
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import { CompanionOrb } from '@/components/CompanionOrb';
import { resolveCompanionPersonality } from '@/lib/companion-personality';
import { ProfileEntryButton } from '@/components/ProfileEntryButton';
import { COMPANION_MESSAGE_MAX_CHARS, useCompanionChat, type SendOutcome } from '@/lib/use-companion-chat';
import { conversationCrisis, namesCrisis } from '@/lib/crisis-words';
import { selectActiveMessages, useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';
import {
  CompanionDrawer,
  useDrawerGesture,
} from '@/components/companion/CompanionDrawer';
import { CompanionReadingPage } from '@/components/companion/CompanionReadingPage';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { CompanionEmptyState } from '@/components/companion/CompanionEmptyState';
import { ThinksInPlace, ThoughtProvider } from '@/components/companion/ThinksInPlace';
import { CompanionPresence } from '@/components/companion/CompanionPresence';
import { StepAside } from '@/components/companion/StepAside';
import { CompanionPassageStart } from '@/components/companion/CompanionPassageStart';
import { CompanionInput } from '@/components/companion/CompanionInput';
import { UserMessageBubble } from '@/components/companion/UserMessageBubble';
import { useTurnRoom } from '@/components/companion/useTurnRoom';
import { CHAT_FOOT } from '@/lib/companion-turn-room';
import { CHAT_GUTTER } from '@/lib/companion-layout';
import { useHoldPlace } from '@/components/companion/useHoldPlace';
import { CompanionMessageContent } from '@/components/companion/CompanionMessageContent';
import { CompanionActions } from '@/components/companion/CompanionActions';
import { MessageListFade } from '@/components/companion/MessageListFade';
import { ScrollToLatestButton } from '@/components/companion/ScrollToLatestButton';
import { SuggestionChips } from '@/components/companion/SuggestionChips';
import { CompanionActionsSheet } from '@/components/companion/CompanionActionsSheet';
import type { ActionCardHandlers } from '@/components/companion/CompanionActionCard';
import { plainReply } from '@/components/companion/RichMessageText';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { ASKABLE_ACTION_IDS, useCompanionActions } from '@/lib/companion-actions/use-companion-actions';
import type { CompanionMood } from '@/lib/companion-life';
import { signalCompanion } from '@/lib/companion-signal';
import { CompanionTalkSheet, useCompanionLabel, useCompanionTalkTitle } from '@/components/companion/CompanionTalkSheet';
import { ScriptureTapSheet } from '@/components/ScriptureTapSheet';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { useFloatingFloor } from '@/lib/floating-floor';
import { Spacing, IconSize, PressOpacity, IconWeight, Size, Layer } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import {
  canSendCompanionMessage,
  incrementCompanionDailyCount,
  getCompanionDailyUsage,
  FREE_COMPANION_DAILY_LIMIT,
} from '@/lib/premium-gating';
import type { EarlierChat } from '@/lib/companion-earlier-chats';
import { usePassageAskedAbout } from '@/lib/ask-companion';
import { companionDayLabel } from '@/lib/companion-day-label';
import { computeCompanionStatusSlotHeight } from '@/lib/companion-status-slot';
import { Move } from '@/constants/animations';
import { useTabBarContentHeight } from '@/hooks/useSideRail';
import { Touch } from '@/lib/haptics';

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
  actionHandlers,
  actionWorking,
  onKeepReply,
  onTryAgain,
  onEdit,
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
  actionHandlers: ActionCardHandlers;
  /** Its action is being carried out. */
  actionWorking: boolean;
  onKeepReply?: (content: string) => void;
  onTryAgain?: () => void;
  onEdit: (content: string) => void;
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
  // What the companion did is on its card, with its own buttons.
  const showActions = isReader ? actionsOpen : item.status === 'complete' && (actionsOpen || (isLastMessage && (!item.action || item.action.follows)));
  const toggleActions = () => {
    Touch.select();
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
            onEdit={() => onEdit(item.content)}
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
          actionHandlers={actionHandlers}
          actionWorking={actionWorking}
          retryDisabled={retryDisabled}
        />
      </Pressable>
      {showActions && (
        <CompanionActions
          content={item.content}
          onKeep={onKeepReply && (() => onKeepReply(item.content))}
          onTryAgain={onTryAgain}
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
  prev.item.remembered === next.item.remembered &&
  prev.item.action === next.item.action &&
  prev.actionHandlers === next.actionHandlers &&
  prev.actionWorking === next.actionWorking &&
  prev.onKeepReply === next.onKeepReply &&
  prev.onTryAgain === next.onTryAgain &&
  prev.onEdit === next.onEdit &&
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
const SCROLL_TO_LATEST_DISTANCE = 160;
/** Taller than a hardware keyboard's shortcut bar, which stays when a message goes out. */
const ON_SCREEN_KEYBOARD = 120;
/** Tries at a searched-for row, and the wait for rows to lay out between them. */
const SEEK_TRIES = 12;
const SEEK_RETRY_MS = 100;
/** After a reply is complete: its last words and its actions have their place by then. */
const SETTLE_MS = 600;
const INITIAL_ROWS = 15;

const LIMIT_REACHED = `Today's ${FREE_COMPANION_DAILY_LIMIT} messages are used. More tomorrow, or upgrade.`;
const HEADER_COMPANION_SIZE = 64;
/** On the open page, before a conversation. */
const PAGE_COMPANION_SIZE = 128;
const TOOLBAR_PADDING_TOP = Spacing[1];
const OPEN_TALK = [{ name: 'activate', label: 'Change how it looks and talks' }];
const LOOKING_AT_THE_FIELD = { x: 0, y: 0.9 };
const isLateAt = (now: Date) => now.getHours() >= 22 || now.getHours() < 5;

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
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  const askFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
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

  // Room for the lamp, including safe area (home indicator), and for a reading that is being heard.
  const heard = useFloatingFloor((floor) => floor.voice > 0);
  const { bottom: overReading } = useFloatingPlace();
  const lampHeight = useTabBarContentHeight() + insets.bottom;
  const tabBarHeight = heard ? overReading : lampHeight;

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
    takeAsked,
    stopGeneration,
    startNewConversation,
  } = useCompanionChat({ canDo: ASKABLE_ACTION_IDS, isPremium: premiumPolicy === 'unknown' ? undefined : isPremium });

  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const companionPersonality = useUnfoldStore((s) => resolveCompanionPersonality(s.user?.companionPersonality));
  const talkTitle = useCompanionTalkTitle();
  const companionLabel = useCompanionLabel();
  const [talkOpen, setTalkOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [putBack, setPutBack] = useState<{ text: string; at: number } | null>(null);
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
  /** How much of the history shows: 0 to 1. A finger from the edge moves it too. */
  const drawerShown = useSharedValue(0);

  // Docking replaces the overlay, so an open drawer closes. It stays closed
  // when the window narrows again.
  if (docked && drawerOpen) setDrawerOpen(false);

  useEffect(() => {
    if (docked) drawerShown.value = 0;
  }, [docked, drawerShown]);

  const handleDrawerOpen = useCallback(() => {
    Keyboard.dismiss();
    setDrawerOpen(true);
    drawerShown.value = reducedMotion ? 1 : withTiming(1, Move.settle);
  }, [drawerShown, reducedMotion]);

  const handleDrawerClose = useCallback(() => {
    setDrawerOpen(false);
    drawerShown.value = reducedMotion ? 0 : withTiming(0, Move.arrive);
  }, [drawerShown, reducedMotion]);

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
  const drawerPanGesture = useDrawerGesture(drawerShown, drawerOpen, handleDrawerOpen, handleDrawerClose, !docked);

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
        Touch.warning();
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
  const isSavingPower = useLowPowerMode() === true;

  // The list is inverted, so its offset is the distance from the newest turn.
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const { positionFor, onScrollBeginDrag, onOffset, hold, settle, follow, leave, isFollowing, isMoved, offset } = useHoldPlace();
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
    onOffset(0);
  }, [activeConversationId, follow, onOffset]);

  // What the companion can do itself it hears and does on the phone, with no reply to wait for.
  const companionActions = useCompanionActions({
    newChat: handleNewChat,
    stopReply: stopGeneration,
    openChatHistory: docked ? () => setDockedHistoryHidden(false) : handleDrawerOpen,
    reducedMotion,
    screenReaderOn,
    isFocused,
    isReplying: isStreaming,
  });
  const { take: takeAction, follow: followWithAction, start: startAction, choose, keep, undo, open, keepReply } = companionActions;
  const actionHandlers = useMemo<ActionCardHandlers>(
    () => ({
      onChoose: (messageId, index) => {
        const isBelow = messagesRef.current.find(({ id }) => id === messageId)?.action?.follows;
        choose(messageId, index);
        if (isBelow) setTimeout(scrollToLatest, 100);
      },
      onKeep: keep,
      onUndo: undo,
      onOpen: open,
    }),
    [choose, keep, undo, open, scrollToLatest],
  );

  const [writing, setWriting] = useState(false);
  const { markSaid, sentId, room, overflow, isLaidOut, onPageLayout, onRowHeight } = useTurnRoom({
    messages, conversationId: activeConversationId, foot: tabBarHeight, writing,
  });
  // What the newest row gains from here on moves the rows above it.
  const isPast = room === 0 || overflow > 0;

  // A message goes to the top of the page. What was said before gives way to
  // it in one soft step, and never rushes past.
  const pageOpacity = useSharedValue(1);
  const pageStyle = useAnimatedStyle(() => ({ opacity: pageOpacity.value }));
  const newestId = messages.at(-1)?.id;
  const newestRowRef = useRef<View>(null);
  const shownRef = useRef({ sentId, newestId, room, overflow });
  useLayoutEffect(() => {
    const shown = shownRef.current;
    shownRef.current = { sentId, newestId, room, overflow };
    const here = offset();
    // Nobody has moved the page, and it is where the app left it. A screen reader moves it without a finger.
    const isAtLatest = !isMoved() && here <= SCROLL_TO_LATEST_DISTANCE;
    const scrollTo = (at: number, animated = false) => listRef.current?.scrollToOffset({ offset: at, animated });
    // Android carries this out before the new rows are there, so it hears it again after.
    const isEarly = Platform.OS === 'android';
    const stand = (at: number) => {
      scrollTo(at);
      if (isEarly) requestAnimationFrame(() => scrollTo(at));
    };
    if (sentId && shown.sentId !== sentId) {
      follow();
      // The rows can report their heights before the list says where it is.
      onOffset(0);
      stand(0);
      if (reducedMotion) return;
      pageOpacity.value = 0;
      pageOpacity.value = withTiming(1, Move.settle);
    } else if (shown.newestId !== newestId) {
      // What the companion adds by itself, such as a card, takes over the room
      // that was left. The words above stand where they stood, but the list
      // holds the end of the row that gave the room away, and has to be put back.
      // What finds no room there glides into view for a reader who is at the end.
      if (room > 0 && here <= shown.room + CHAT_FOOT) {
        const over = Math.max(0, (newestRowRef.current?.offsetHeight ?? 0) - room);
        stand(isAtLatest ? over : here);
        if (over === 0 || !isAtLatest) return;
        const glide = () => scrollTo(0, !reducedMotion);
        if (isEarly) requestAnimationFrame(glide);
        else glide();
      } else if (isFollowing() && here <= SCROLL_TO_LATEST_DISTANCE) scrollToLatest();
    } else if (shown.room !== room && !isPast) {
      // The keyboard, or a field that empties, changes the room and the page by
      // the same height, so the words stay where they are at the same offset.
      // A reply that finds room again shows whole.
      if (!isMoved() && here <= shown.overflow + SCROLL_TO_LATEST_DISTANCE) stand(0);
      else if (isStreaming) stand(here);
    }
  }, [sentId, newestId, room, overflow, isPast, isStreaming, follow, onOffset, isFollowing, isMoved, offset, scrollToLatest, pageOpacity, reducedMotion]);

  // Past its room a reply goes on below, and the words being read stay still.
  // The list holds them from the first words on, since much can arrive in one
  // step, and until its last words and its actions have their place.
  const canOutgrow = isLaidOut && room > 0;
  useEffect(() => {
    if (isStreaming) {
      if (canOutgrow) hold();
      return;
    }
    const timer = setTimeout(settle, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isStreaming, canOutgrow, hold, settle]);

  const handleSend = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length > COMPANION_MESSAGE_MAX_CHARS) {
        Touch.warning();
        return false;
      }

      // Concurrent send would 'noop' inside sendMessage — return false so the
      // input keeps the user's text instead of clearing it into the void.
      if (isStreaming) {
        return false;
      }

      const answer = async () => {
        const outcome = await sendMessage(trimmed);
        if (outcome === 'sent') followWithAction(trimmed, takeAsked());
        return outcome;
      };
      const at = Date.now();
      if (!takeAction(trimmed) && !runWithQuota(answer, trimmed)) return false;
      markSaid(at);

      // The reply gets the whole page. A hardware keyboard keeps its place in the field.
      if ((Keyboard.metrics()?.height ?? 0) > ON_SCREEN_KEYBOARD) Keyboard.dismiss();

      return true;
    },
    [sendMessage, runWithQuota, isStreaming, markSaid, takeAction, followWithAction, takeAsked]
  );
  const handleOpenActions = useCallback(() => {
    Keyboard.dismiss();
    setActionsOpen(true);
  }, []);
  const handleStartAction = useCallback((id: string) => {
    if (isStreaming) return;
    markSaid(Date.now());
    startAction(id);
  }, [isStreaming, startAction, markSaid]);
  const handleKeepReply = useCallback((content: string) => {
    if (isStreaming) return;
    markSaid(Date.now());
    keepReply(plainReply(content));
  }, [isStreaming, keepReply, markSaid]);
  const handleEdit = useCallback((text: string) => {
    setActionsMessageId(null);
    setPutBack({ text, at: Date.now() });
  }, []);

  // A reply that needed a second try still does what it was asked to do.
  const thenFollow = useCallback(async (answered: Promise<SendOutcome>) => {
    const outcome = await answered;
    // Also when they have opened an empty chat since: what was asked for then waits under its reply.
    const words = selectActiveMessages(useCompanionChatStore.getState()).filter(({ role }) => role === 'user').at(-1)?.content ?? '';
    if (outcome === 'sent') followWithAction(words, takeAsked());
    return outcome;
  }, [followWithAction, takeAsked]);

  // The hook returns 'noop' while a stream is in flight, so no guard here.
  const handleRetry = useCallback(
    (companionId: string) => {
      if (runWithQuota(() => thenFollow(regenerateReply({ companionId }))) && messagesRef.current.at(-1)?.id === companionId) scrollToLatest();
    },
    [regenerateReply, runWithQuota, thenFollow, scrollToLatest]
  );
  const handleSendAgain = useCallback(() => {
    runWithQuota(() => thenFollow(answerLastMessage()));
  }, [answerLastMessage, runWithQuota, thenFollow]);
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
    if (!sought) return;
    leave();
    listRef.current?.scrollToIndex({ index: sought.index, viewPosition: 0.5, animated: false });
  }, [leave]);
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
    Touch.tap();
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

      let onTryAgain: (() => void) | undefined;
      if (item.role === 'companion' && item.status === 'complete' && isLastMessage && (!item.action || item.action.follows)) {
        onTryAgain = retryHandlersRef.current.get(item.id);
        if (!onTryAgain) {
          onTryAgain = () => handleRetryRef.current(item.id);
          retryHandlersRef.current.set(item.id, onTryAgain);
        }
      }

      // Stopped before any text arrived: the reply row is gone, so the way to
      // ask again sits under the reader's own message.
      if (item.role === 'user' && isLastMessage && !isStreaming && !companionActions.isAnswering) onRetry = handleSendAgain;

      // Only what was just said moves, or what the reader can press. Other messages come up still.
      const moves = index < 2 || isThisStreaming || item.id === actionsMessageId || Boolean(item.action);
      return (
        <View style={isLastMessage && room > 0 ? { minHeight: room } : undefined}>
        <View ref={isLastMessage ? newestRowRef : undefined} onLayout={({ nativeEvent: { layout } }) => onRowHeight(item.id, layout.height)}>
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
          motionActive={moves && isFocused && !drawerOpen}
          reducedMotion={reducedMotion}
          onVersePress={handleVersePress}
          onRetry={onRetry}
          onOpenEarlierChat={handleOpenEarlierChat}
          actionHandlers={actionHandlers}
          actionWorking={companionActions.workingId === item.id}
          onKeepReply={isStreaming ? undefined : handleKeepReply}
          onTryAgain={onTryAgain}
          onEdit={handleEdit}
          retryDisabled={onRetry !== undefined && isStreaming}
        />
        </View>
        </View>
      );
    },
    [room, onRowHeight, activeRequestCompanionId, isStreaming, isSearching, calendarNow, screenReaderOn, actionsMessageId, handleToggleActions, fontScale, isFocused, drawerOpen, reducedMotion, handleVersePress, handleSendAgain, handleOpenEarlierChat, actionHandlers, companionActions.workingId, companionActions.isAnswering, handleKeepReply, handleEdit]
  );

  const keyExtractor = useCallback((item: CompanionMessage) => item.id, []);

  const isEmpty = messages.length === 0;
  const passageAskedAbout = usePassageAskedAbout(activeConversationId);
  const openingPassage = isEmpty ? passageAskedAbout : null;
  // Before a conversation the companion comes down to its greeting, where
  // there is room. Writing the first message sends it back up.
  const [toolbarHeight, setToolbarHeight] = useState(0);
  const [faceMiddle, setFaceMiddle] = useState<number | null>(null);
  const companionDrop = isEmpty && !openingPassage && !writing && faceMiddle !== null && toolbarHeight > 0
    ? toolbarHeight + faceMiddle - TOOLBAR_PADDING_TOP - HEADER_COMPANION_SIZE / 2
    : null;
  const last = messages[messages.length - 1];
  // It thinks through the first reply where the words will be. From then on it stays in the toolbar.
  const placeOfThought = useSharedValue<{ x: number; y: number } | null>(null);
  const thinksInPlace = messages.length <= 2 && isStreaming && isFocused && !reducedMotion && !isSavingPower;
  const isSpeaking = last?.role === 'companion' && last.content.length > 0;
  // Read again only when the reader says something, not at every word of a reply.
  // Only the companion's face waits for it, so the chat is drawn first.
  const readerWords = useDeferredValue(
    JSON.stringify(messages.filter(({ role }) => role === 'user').map(({ content }) => content)),
    '[]',
  );
  const inCrisis = useMemo(
    () => namesCrisis(conversationCrisis((JSON.parse(readerWords) as string[]).map((content) => ({ role: 'user' as const, content })))),
    [readerWords],
  );
  // How it stands there: near and quiet in hard times, asleep late at night,
  // all ears while the reader writes, and otherwise itself.
  const presence = useMemo((): { mood?: CompanionMood } => {
    if (inCrisis) return { mood: 'tender' };
    if (writing || last?.action?.state === 'asking') return { mood: 'listening' };
    if (isEmpty && isLateAt(calendarNow)) return { mood: 'sleepy' };
    return {};
  }, [inCrisis, writing, last?.action?.state, isEmpty, calendarNow]);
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
    minHeight: Size.touch,
    paddingVertical: Spacing['1.5'],
    paddingHorizontal: Spacing['4'],
    gap: Spacing['1.5'],
  };
  const dailyLimitContent = !showDailyLimit
    ? null
    : dailyLimitExhausted ? (
    <>
      <CrownIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.on} />
      <Text
        key={`quota-font-${fontScale}`}
        style={{
          ...Type.line.medium.xs,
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
        ...Type.line.text.xs,
        color: colors.textMuted,
        fontVariant: ['tabular-nums'],
      }}
    >
      {dailyRemaining} of {FREE_COMPANION_DAILY_LIMIT} left
    </Text>
  );

  const conversationColumn = (
    <View style={{ flex: 1 }}>
      {/* Header — one Companion presence between equal control slots. */}
      <View
        onLayout={({ nativeEvent: { layout } }) => setToolbarHeight(layout.height)}
        style={{
          // The companion stands over the page below, so the toolbar is in front.
          zIndex: Layer.above,
          paddingTop: TOOLBAR_PADDING_TOP,
          paddingBottom: Spacing[2],
          paddingHorizontal: CHAT_GUTTER,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          {/* Docked, the toggle hides and shows the history pane. Otherwise
              it opens the overlay drawer. */}
          <PressScale
            onPress={() => {
              Touch.tap();
              if (docked) setDockedHistoryHidden((hidden) => !hidden);
              else handleDrawerOpen();
            }}
            activeOpacity={PressOpacity.default}
            accessibilityLabel={historyToggleLabel}
            accessibilityRole="button"
            style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
          >
            {/* A paired window shows the pane it toggles, filled while the
                history is in view. */}
            {docked ? (
              <SidebarSimpleIcon size={IconSize['2xl']} color={colors.textMuted} weight={dockedHistoryHidden ? IconWeight.base : IconWeight.on} />
            ) : (
              <List size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
            )}
          </PressScale>
        </View>

        {/* The companion opens how it talks. Its face follows the choice. The
            button goes where the face goes, for a finger and for VoiceOver. */}
        <View style={{ width: HEADER_COMPANION_SIZE, height: HEADER_COMPANION_SIZE }}>
          <ThinksInPlace place={placeOfThought} size={HEADER_COMPANION_SIZE}>
            <CompanionPresence
              toolbarSize={HEADER_COMPANION_SIZE}
              pageSize={PAGE_COMPANION_SIZE}
              drop={companionDrop}
              reducedMotion={reducedMotion}
            >
              <PressScale
                testID="companion-talk-button"
                onPress={(event) => {
                  // Up close it answers the finger. In the toolbar, where it is
                  // small, it opens what makes it the reader's own.
                  if (companionDrop !== null && !screenReaderOn && !reducedMotion && !isSavingPower) {
                    Touch.soft();
                    signalCompanion({ reaction: 'poke', fromX: event.nativeEvent.locationX / PAGE_COMPANION_SIZE * 2 - 1 });
                    return;
                  }
                  Touch.tap();
                  setTalkOpen(true);
                }}
                onLongPress={() => {
                  Touch.press();
                  setTalkOpen(true);
                }}
                // Up close a tap only answers the finger, so the way in is an action of its own too.
                accessibilityActions={OPEN_TALK}
                onAccessibilityAction={() => {
                  Touch.tap();
                  setTalkOpen(true);
                }}
                activeOpacity={PressOpacity.none}
                accessibilityRole="button"
                accessibilityLabel={isStreaming ? `${companionLabel} is replying` : talkTitle}
                accessibilityHint="Opens how your companion looks and talks"
                // Only while replying, or every finished reply would read out the
                // button's own name.
                accessibilityLiveRegion={isStreaming ? 'polite' : 'none'}
              >
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <CompanionOrb
                    accentColor={colors.accent}
                    size={PAGE_COMPANION_SIZE}
                    expression={companionPersonality}
                    mood={presence.mood}
                    thinking={isStreaming && !isSpeaking}
                    talking={isStreaming && isSpeaking}
                    gaze={writing ? LOOKING_AT_THE_FIELD : null}
                    responds
                    greets
                    active={isFocused && !drawerOpen && !talkOpen && !actionsOpen}
                  />
                </View>
              </PressScale>
            </CompanionPresence>
          </ThinksInPlace>
        </View>

        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <PressScale
            onPress={() => {
              Touch.tap();
              handleNewChat();
            }}
            activeOpacity={PressOpacity.default}
            accessibilityLabel="New chat"
            accessibilityRole="button"
            style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
          >
            <NotePencil size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
          </PressScale>
          <ProfileEntryButton from="companion" testID="companion-profile-button" />
        </View>
      </View>

      {/* Each scroll container owns keyboard dismissal and touch handling. */}
      <View style={{ flex: 1 }} onLayout={onPageLayout}>
      {isEmpty ? (
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <View style={[{ flex: 1 }, askFrameStyle]}>
          {openingPassage ? (
            <CompanionPassageStart passage={openingPassage} onSend={handleSend} />
          ) : (
            <StepAside away={writing}>
              <CompanionEmptyState onSelectStarter={handleSend} todayTheme={todayTheme} faceSize={PAGE_COMPANION_SIZE} onFacePlace={setFaceMiddle} />
            </StepAside>
          )}
          </View>
          <MessageListFade edge="bottom" />
        </View>
      ) : (
        <Animated.View style={[{ flex: 1 }, pageStyle]}>
          <ThoughtProvider place={placeOfThought} isOn={thinksInPlace}>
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
              // iOS finds the row to hold among the views on screen, in order. Clipping takes rows out and puts them back last.
              removeClippedSubviews={false}
              onScroll={handleScroll}
              onScrollBeginDrag={onScrollBeginDrag}
              maintainVisibleContentPosition={positionFor(isPast || isStreaming)}
              // Every frame: Android drops what comes sooner, also the last word on where the list came to stand.
              scrollEventThrottle={16}
              contentContainerStyle={{
                // Inverted: this is the top, where text fades under the header.
                paddingBottom: Spacing['6'],
                paddingTop: CHAT_FOOT,
                ...askFrameStyle,
              }}
            />
          </ThoughtProvider>
          <MessageListFade edge="top" />
          <MessageListFade edge="bottom" />
          {awayFromLatest && (
            <ScrollToLatestButton onPress={scrollToLatest} reducedMotion={reducedMotion} />
          )}
        </Animated.View>
      )}
      </View>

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
            Touch.warning();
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
        onOpenActions={handleOpenActions}
        prompt={last?.action?.state === 'asking' ? last.action.title : undefined}
        putBack={putBack}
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
                  shown={drawerShown}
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

      {/* Bottom spacer: clears the lamp, which lies over the page.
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
          shown={drawerShown}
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

      <CompanionActionsSheet visible={actionsOpen} onClose={() => setActionsOpen(false)} onChoose={handleStartAction} />
      <ExclusiveOfferSheet
        visible={companionActions.offer.visible}
        onDismiss={companionActions.offer.dismissOffer}
        onPurchaseSuccess={companionActions.offer.handleOfferVerifiedExit}
        surface="churned_sheet"
        context="churned"
      />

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
