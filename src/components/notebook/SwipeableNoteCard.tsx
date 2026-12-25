import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  runOnJS,
  clamp,
} from 'react-native-reanimated';
import {
  ArrowUpRightIcon,
  FolderSimpleIcon,
  TrashIcon,
} from '@/components/icons';
import { Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { NoteCard, noteLabel } from './NoteCard';
import { noteHeading } from '@/lib/note-html';
import type { Note, NoteFolder } from '@/lib/store';
import { IconSize, Spacing, IconWeight, Size } from '@/constants/spacing';
import { Corner, Radius } from '@/constants/radius';
import { Fixed } from '@/constants/colors';
import { actionsRestOpen } from '@/components/ui/swipe-motion';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';

const ACTION_WIDTH = 56;

const EASE_OUT = Ease.out;
const TIMING_CONFIG = { duration: Duration.normal, easing: EASE_OUT };

/** Closes the card whose actions are showing. Only one card shows them at a time. */
let closeOpenCard: (() => void) | null = null;

interface SwipeableNoteCardProps {
  note: Note;
  index: number;
  folder?: NoteFolder;
  query?: string;
  /** The date it goes by, when that is not its last edit. */
  dated?: string;
  onPress: (note: Note) => void;
  onShare: (note: Note) => void;
  onMove: (note: Note) => void;
  onDelete: (note: Note) => void;
}

// Memoized (WR-24): the notebook screen re-renders on scroll-direction
// changes (FAB visibility) and while typing in search, where only the words
// around the match change — without memo every card re-rendered and rebuilt its pan gesture each time.
export const SwipeableNoteCard = memo(function SwipeableNoteCard({
  note,
  index,
  folder,
  query,
  dated,
  onPress,
  onShare,
  onMove,
  onDelete,
}: SwipeableNoteCardProps) {
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(0);
  // The words in each action stop growing at the app limit, so the action does too.
  const scale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  const preferredActionWidth = Math.round(ACTION_WIDTH * Math.max(1, Math.min(scale, TextCap.app)));
  const actionWidth = rowWidth > 0 ? Math.min(preferredActionWidth, rowWidth / 3) : preferredActionWidth;
  const totalActionsWidth = actionWidth * 3;
  const snapThreshold = totalActionsWidth * 0.35;
  const { title } = useMemo(() => noteHeading(note), [note]);
  const label = useMemo(() => noteLabel(note, folder, query, dated), [note, folder, query, dated]);
  const translateX = useSharedValue(0);
  const contextX = useSharedValue(0);
  const isOpen = useRef(false);

  useEffect(() => {
    // An open tray must not retain the offset from the previous text or window size.
    translateX.value = 0;
    contextX.value = 0;
    isOpen.current = false;
  }, [totalActionsWidth, translateX, contextX]);

  const close = useCallback(() => {
    isOpen.current = false;
    if (closeOpenCard === close) closeOpenCard = null;
    translateX.value = withTiming(0, TIMING_CONFIG);
  }, [translateX]);
  const settle = useCallback((open: boolean) => {
    isOpen.current = open;
    if (open) closeOpenCard = close;
    else if (closeOpenCard === close) closeOpenCard = null;
  }, [close]);
  /** A new swipe puts the last card's actions away. */
  const closeOther = useCallback(() => {
    if (closeOpenCard !== close) closeOpenCard?.();
  }, [close]);
  useEffect(() => () => { if (closeOpenCard === close) closeOpenCard = null; }, [close]);

  const handleShare = useCallback(() => {
    Touch.tap();
    close();
    onShare(note);
  }, [note, onShare, close]);

  const handleMove = useCallback(() => {
    Touch.tap();
    close();
    onMove(note);
  }, [note, onMove, close]);

  const handleDelete = useCallback(() => {
    Touch.press();
    close();
    onDelete(note);
  }, [note, onDelete, close]);

  const handlePress = useCallback(
    (pressedNote: Note) => {
      // With its actions showing, a tap on the card puts them away.
      if (isOpen.current) close();
      else onPress(pressedNote);
    },
    [close, onPress],
  );

  const onAccessibilityAction = useCallback(
    (event: { nativeEvent: { actionName: string } }) => {
      switch (event.nativeEvent.actionName) {
        case 'activate':
          onPress(note);
          break;
        case 'share':
          handleShare();
          break;
        case 'move':
          handleMove();
          break;
        case 'delete':
          handleDelete();
          break;
      }
    },
    [onPress, note, handleShare, handleMove, handleDelete],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-10, 10])
        .failOffsetY([-5, 5])
        .onStart(() => {
          contextX.value = translateX.value;
          runOnJS(closeOther)();
        })
        .onUpdate((e) => {
          const raw = contextX.value + e.translationX;
          translateX.value = clamp(raw, -totalActionsWidth, 0);
        })
        .onEnd((e) => {
          const open = actionsRestOpen(translateX.value, e.velocityX, snapThreshold);
          translateX.value = withTiming(open ? -totalActionsWidth : 0, TIMING_CONFIG);
          runOnJS(settle)(open);
        }),
    [closeOther, contextX, settle, translateX, snapThreshold, totalActionsWidth],
  );

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const actionsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      Math.abs(translateX.value),
      [0, totalActionsWidth * 0.4, totalActionsWidth],
      [0, 0.7, 1],
    ),
  }));

  return (
    <View style={styles.outerContainer} onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
      {/* Action buttons — positioned inside the card area only */}
      <View
        style={styles.cardArea}
        // VoiceOver reaches these as actions of the card.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.actionsContainer, { width: totalActionsWidth }, actionsStyle]}>
          <PressFade
            onPress={handleShare}
            style={[styles.actionButton, { width: actionWidth }]}
            accessibilityRole="button"
            accessibilityLabel={`Share note ${title}`}
          >
            <View style={[styles.actionCircle, { backgroundColor: colors.accent }]}>
              <ArrowUpRightIcon size={IconSize.lg} color={isDark ? Fixed.white : colors.backgroundPure} weight={IconWeight.firm} />
            </View>
            <Text style={[styles.actionLabel, { color: colors.textMuted }]}>Share</Text>
          </PressFade>

          <PressFade
            onPress={handleMove}
            style={[styles.actionButton, { width: actionWidth }]}
            accessibilityRole="button"
            accessibilityLabel={`Move note ${title} to folder`}
          >
            <View style={[styles.actionCircle, { backgroundColor: alpha(colors.text, Tint.line) }]}>
              <FolderSimpleIcon size={IconSize.lg} color={colors.text} weight={IconWeight.firm} />
            </View>
            <Text style={[styles.actionLabel, { color: colors.textMuted }]}>Move</Text>
          </PressFade>

          <PressFade
            onPress={handleDelete}
            style={[styles.actionButton, { width: actionWidth }]}
            accessibilityRole="button"
            accessibilityLabel={`Delete note ${title}`}
          >
            <View style={[styles.actionCircle, { backgroundColor: colors.error }]}>
              <TrashIcon size={IconSize.lg} color={isDark ? Fixed.white : colors.backgroundPure} weight={IconWeight.firm} />
            </View>
            <Text style={[styles.actionLabel, { color: colors.textMuted }]}>Delete</Text>
          </PressFade>
        </Animated.View>
      </View>

      {/* Sliding card content */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={contentStyle}
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityActions={[
            { name: 'activate', label: 'Open note' },
            { name: 'share', label: 'Share note' },
            { name: 'move', label: 'Move note to folder' },
            { name: 'delete', label: 'Delete note' },
          ]}
          onAccessibilityAction={onAccessibilityAction}
        >
          <NoteCard note={note} onPress={handlePress} index={index} folder={folder} query={query} dated={dated} label={label} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    position: 'relative',
  },
  cardArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderTopRightRadius: Corner.card,
    borderBottomRightRadius: Corner.card,
  },
  actionsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
    paddingVertical: Spacing[1],
  },
  actionCircle: {
    width: Size.compact,
    height: Size.compact,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    ...Type.block.text.xs,
    textAlign: 'center',
    flexShrink: 1,
  },
});
