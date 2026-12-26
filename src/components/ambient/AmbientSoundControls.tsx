/** @jsxImportSource react */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { showDialog } from '@/lib/dialog';
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Slider } from '@/components/ui/Slider';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  CaretLeftIcon,
  CaretRightIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  ShuffleIcon,
  SpeakerHighIcon,
} from '@/components/icons';
import { AmbientText } from './AmbientText';
import { useSheetPlacement } from '@/hooks/useSheetPlacement';
import { useTheme } from '@/lib/theme';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { TapAway } from '@/components/ui/TapAway';
import { PressFade } from '@/components/ui/PressFade';
import { Spinner } from '@/components/ui/Spinner';
import { SHEET_CLEARANCE, SHEET_RETURN, SHEET_RUBBER_BAND, SHEET_SLIDE_IN, sheetLeave, shouldDismissSheet } from '@/components/ui/sheet-motion';
import {
  AMBIENT_TRACKS,
  formatTrackDuration,
  type AmbientTrackId,
} from '@/lib/ambient-audio-catalog';
import {
  formatAmbientRemaining,
  useAmbientAudioState,
} from '@/lib/ambient-audio-state';
import {
  pauseAmbientSound,
  playAmbientSound,
  previewAmbientVolume,
  setAmbientShuffle,
  setAmbientTimer,
  setAmbientVolume,
  stopAmbientSound,
} from '@/lib/ambient-audio';
import { canStartAmbientPlayback } from '@/lib/ambient-audio-coordination';
import { AmbientPlaybackControls } from './AmbientPlaybackControls';
import { AmbientMusicEntry } from './AmbientMusicEntry';
import { SoundBars } from '@/components/light/SoundBars';
import { TimeRing } from '@/components/light/TimeRing';
import { IconSize, Spacing, Size, Stroke, Page } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Fixed } from '@/constants/colors';
import { Type, Typography } from '@/constants/typography';
import { Button } from '@/components/ui/Button';
import { elevated } from '@/constants/shadows';
import { OptionRow } from '@/components/ui/OptionRow';
import { Touch } from '@/lib/haptics';

export { AmbientMusicEntry };

const TIMER_CHOICES = [5, 15, 30] as const;
const TIMER_RING = 168;
/** How tall the sheet is for each of its pages. */
const SHEET = { songs: 640, timer: 420, timerRunning: 620 } as const;

export function useAmbientSoundActions() {
  return useCallback(
    (id?: AmbientTrackId) => {
      if (!canStartAmbientPlayback()) {
        showDialog(
          'Recording in progress',
          'Finish your recording before playing a sound.',
        );
        return;
      }
      const state = useAmbientAudioState.getState();
      if (state.status === 'playing' && (!id || state.selectedTrackId === id)) {
        pauseAmbientSound();
      } else if (state.status === 'loading' && (!id || state.selectedTrackId === id)) {
        pauseAmbientSound();
      } else {
        void playAmbientSound(id);
      }
      void Touch.select();
    },
    [],
  );
}

export function ambientStatusText(
  state: Pick<
    ReturnType<typeof useAmbientAudioState.getState>,
    'status' | 'pauseReason' | 'volume'
  >,
): string {
  if (state.status === 'loading') return 'Starting…';
  if (state.status === 'error') return 'Didn’t play. Try again';
  if (state.status === 'paused') return state.pauseReason || 'Paused';
  if (state.status !== 'playing') return 'Off';
  if (state.volume === 0) return 'Muted';
  return 'Playing softly';
}

function SheetMotionLayer({
  translateY,
  height,
  backdrop = false,
  style,
  children,
  onEscape,
}: {
  translateY: SharedValue<number>;
  height: number;
  backdrop?: boolean;
  style: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  onEscape?: () => void;
}) {
  const motionStyle = useAnimatedStyle(() => {
    const offset = translateY.value;
    if (backdrop) {
      return { opacity: Math.max(0, Math.min(1, height === 0 ? 0 : 1 - offset / height)) };
    }
    return { transform: [{ translateY: offset }] };
  }, [height]);

  return (
    <Animated.View
      pointerEvents={backdrop ? 'none' : 'auto'}
      accessibilityViewIsModal={!backdrop}
      onAccessibilityEscape={onEscape}
      collapsable={false}
      style={[style, motionStyle]}
    >
      {children}
    </Animated.View>
  );
}

function AmbientVolumeControl() {
  const { colors } = useTheme();
  const persistedVolume = useAmbientAudioState((state) => state.volume);
  const [draft, setDraft] = useState(persistedVolume);
  const dragging = useRef(false);

  useEffect(() => {
    if (!dragging.current) setDraft(persistedVolume);
  }, [persistedVolume]);

  useEffect(() => () => {
    if (dragging.current) previewAmbientVolume(useAmbientAudioState.getState().volume);
  }, []);

  const percent = Math.round(draft * 100);

  return (
    <>
      <View style={styles.volumeLabel}>
        <AmbientText style={[styles.actionText, { color: colors.textMuted }]}>
          Volume
        </AmbientText>
        <View style={styles.volumePercentSlot}>
          {draft === 0 ? (
            <AmbientText
              testID="ambient-volume-percent"
              style={[styles.actionText, { color: colors.textMuted }]}
            >
              Muted
            </AmbientText>
          ) : (
            <>
              <AmbientText
                style={[styles.actionText, styles.tabular, styles.volumePercentReserve]}
                importantForAccessibility="no"
                accessibilityElementsHidden
              >
                100%
              </AmbientText>
              <AmbientText
                testID="ambient-volume-percent"
                style={[styles.actionText, styles.tabular, styles.volumePercentValue, { color: colors.textMuted }]}
              >
                {`${percent}%`}
              </AmbientText>
            </>
          )}
        </View>
      </View>
      <View style={styles.volumeRow}>
        <SpeakerHighIcon size={IconSize.lg} color={colors.textMuted} />
        <Slider
          testID="ambient-volume-slider"
          accessibilityLabel="Background sound volume"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: percent,
            text: `${percent} percent`,
          }}
          value={draft}
          minimumValue={0}
          maximumValue={1}
          step={0.01}
          onValueChange={(next) => {
            dragging.current = true;
            setDraft(next);
            previewAmbientVolume(next);
          }}
          onSlidingComplete={(next) => {
            dragging.current = false;
            setDraft(next);
            setAmbientVolume(next);
          }}
          style={styles.slider}
        />
      </View>
    </>
  );
}

function SheetEndedNote() {
  const { colors } = useTheme();
  const ended = useAmbientAudioState((state) => state.timerStatus === 'ended');
  if (!ended) return null;
  return (
    <AmbientText accessibilityRole="text" style={[styles.note, { color: colors.text }]}>
      Your time is up.
    </AmbientText>
  );
}

function SheetSoundsList({
  choose,
}: {
  choose: ReturnType<typeof useAmbientSoundActions>;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const songNumberWidth = Math.ceil(22 * Math.min(fontScale, 2));
  const selectedTrackId = useAmbientAudioState((state) => state.selectedTrackId);
  const status = useAmbientAudioState((state) => state.status);
  const hasUsed = useAmbientAudioState((state) => state.hasUsed);
  const error = useAmbientAudioState((state) => state.error);

  return (
    <>
      {AMBIENT_TRACKS.map((track, index) => {
        const current = selectedTrackId === track.id;
        const loading = current && status === 'loading';
        const playing = current && status === 'playing';
        const chosen = current && (hasUsed || loading);
        return (
          <PressFade
            key={track.id}
            onPress={() => choose(track.id)}
            accessibilityRole="button"
            accessibilityLabel={`${playing ? 'Pause ' : loading ? 'Cancel ' : 'Play '}${track.title}`}
            accessibilityState={{ busy: loading }}
            style={[styles.songRow, chosen && { borderColor: colors.accent }]}
          >
            {current && (playing || status === 'paused') ? (
              <View style={{ width: songNumberWidth }}>
                <SoundBars playing={playing} color={colors.accent} />
              </View>
            ) : (
              <AmbientText
                numberOfLines={1}
                style={[
                  styles.songNumber,
                  styles.tabular,
                  { color: colors.textMuted, width: songNumberWidth },
                ]}
              >
                {String(index + 1).padStart(2, '0')}
              </AmbientText>
            )}
            <AmbientText style={[styles.optionTitle, styles.flex, { color: colors.text }]}>
              {track.title}
            </AmbientText>
            <AmbientText
              numberOfLines={1}
              style={[styles.subtitle, styles.duration, { color: colors.textMuted }]}
            >
              {loading ? 'Starting…' : formatTrackDuration(track.duration)}
            </AmbientText>
            {loading ? (
              <Spinner />
            ) : playing ? (
              <PauseIcon size={IconSize.lg} color={colors.accent} />
            ) : (
              <PlayIcon size={IconSize.lg} color={colors.accent} />
            )}
          </PressFade>
        );
      })}
      {status === 'error' ? (
        <AmbientText
          accessibilityRole="alert"
          style={[styles.note, { color: colors.accent }]}
        >
          {error || 'This sound could not play. Try again or choose another.'}
        </AmbientText>
      ) : null}
    </>
  );
}

function SheetShuffleRow() {
  const { colors } = useTheme();
  const shuffle = useAmbientAudioState((state) => state.shuffle);

  return (
    <>
      <AmbientText style={[styles.note, { color: colors.textMuted }]}>
        {shuffle ? 'The next piece is mixed in.' : 'The next piece follows softly.'}
      </AmbientText>
      <PressFade
        onPress={() => {
          setAmbientShuffle(!shuffle);
          void Touch.select();
        }}
        accessibilityRole="switch"
        accessibilityState={{ checked: shuffle }}
        accessibilityLabel="Shuffle"
        style={[styles.timerRow, { borderColor: colors.borderFocused }]}
      >
        <ShuffleIcon size={IconSize.lg} color={shuffle ? colors.accent : colors.textMuted} />
        <AmbientText style={[styles.actionText, styles.flex, { color: colors.text }]}>
          Shuffle
        </AmbientText>
        <AmbientText style={[styles.actionText, { color: colors.textMuted }]}>
          {shuffle ? 'On' : 'Off'}
        </AmbientText>
      </PressFade>
    </>
  );
}

function SheetTimerStatusRow({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const timerStatus = useAmbientAudioState((state) => state.timerStatus);
  const remainingSeconds = useAmbientAudioState((state) =>
    state.timerStatus === 'running' ? state.remainingSeconds : 0,
  );
  const detail =
    timerStatus === 'running'
      ? `${formatAmbientRemaining(remainingSeconds)} left`
      : timerStatus === 'ended'
        ? 'Finished'
        : 'Off';

  return (
    <PressFade
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Timer. ${detail}`}
      style={[styles.timerRow, styles.timerAboveSongs, { borderColor: colors.borderFocused }]}
    >
      <ClockIcon size={IconSize.lg} color={colors.textMuted} />
      <AmbientText style={[styles.actionText, styles.flex, { color: colors.text }]}>
        Timer
      </AmbientText>
      <AmbientText style={[styles.actionText, styles.tabular, { color: colors.textMuted }]}>
        {detail}
      </AmbientText>
      <CaretRightIcon size={IconSize.md} color={colors.textMuted} />
    </PressFade>
  );
}

function SheetTimerPanel({
  selectedDuration,
  onSelectDuration,
  close,
}: {
  selectedDuration: number;
  onSelectDuration: (minutes: number) => void;
  close: () => void;
}) {
  const { colors } = useTheme();
  const timerStatus = useAmbientAudioState((state) => state.timerStatus);
  const timerMinutes = useAmbientAudioState((state) => state.timerMinutes);
  const remainingSeconds = useAmbientAudioState((state) =>
    state.timerStatus === 'running' ? state.remainingSeconds : 0,
  );

  return (
    <>
      {timerStatus === 'running' ? (
        <View style={styles.timerReadout}>
          <TimeRing size={TIMER_RING} left={timerMinutes > 0 ? remainingSeconds / (timerMinutes * 60) : 0}>
            <AmbientText
              accessibilityRole="timer"
              accessibilityLabel={`${formatAmbientRemaining(remainingSeconds)} remaining`}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.timerHuge, { color: colors.text }]}
            >
              {formatAmbientRemaining(remainingSeconds)}
            </AmbientText>
            <AmbientText style={[styles.timerWord, { color: colors.textMuted }]}>
              remaining
            </AmbientText>
          </TimeRing>
        </View>
      ) : timerStatus === 'ended' ? null : (
        <AmbientText style={[styles.timerIdle, { color: colors.textMuted }]}>
          Music stops when the timer ends.
        </AmbientText>
      )}
      <View accessibilityRole="radiogroup" accessibilityLabel="Timer length">
        {TIMER_CHOICES.map((minutes, index) => (
          <OptionRow
            key={minutes}
            inset={false}
            label={`${minutes} minutes`}
            selected={selectedDuration === minutes}
            last={index === TIMER_CHOICES.length - 1}
            onPress={() => onSelectDuration(minutes)}
          />
        ))}
      </View>
      <Button
        size="lg"
        haptic={false}
        label={timerStatus === 'running' ? `Restart for ${selectedDuration} minutes` : `Start ${selectedDuration}-minute timer`}
        onPress={() => { setAmbientTimer(selectedDuration); close(); }}
        style={styles.primary}
      />
      {timerStatus === 'running' ? (
        <Button
          variant="ghost"
          quiet
          haptic={false}
          label="Stop"
          onPress={() => {
            setAmbientTimer(0);
            close();
          }}
          style={styles.silence}
        />
      ) : null}
    </>
  );
}

export function AmbientSoundSheet({
  visible,
  onClose,
  initialPanel = 'sounds',
  contained = false,
  returnFocusRef,
}: {
  visible: boolean;
  onClose: () => void;
  initialPanel?: 'sounds' | 'timer';
  contained?: boolean;
  returnFocusRef?: React.RefObject<View | null>;
}) {
  const { colors, isDark } = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const placement = useSheetPlacement();
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(height);
  /** The speed of the drag that closes the sheet. */
  const thrown = useRef(0);
  const animationGeneration = useRef(0);
  const grabbedAt = useRef(0);
  const title = useRef<View>(null);
  const [timerPanel, setTimerPanel] = useState(initialPanel === 'timer');
  // As it was when the page opened: starting or stopping the timer closes the sheet, which must not change height on its way.
  const [timerRunning, setTimerRunning] = useState(false);
  const showTimer = useCallback((shown: boolean) => {
    setTimerPanel(shown);
    if (shown) setTimerRunning(useAmbientAudioState.getState().timerStatus === 'running');
  }, []);
  const sheetHeight = Math.min(
    height - insets.top - 12,
    (!timerPanel ? SHEET.songs : timerRunning ? SHEET.timerRunning : SHEET.timer) * Math.min(fontScale, 1.5) + insets.bottom,
  );
  // The sheet slides its own height, like every other one.
  const travel = sheetHeight + SHEET_CLEARANCE;
  // Read when a slide begins, so that the timer's other height doesn't start one.
  const travelNow = useRef(travel);
  useLayoutEffect(() => {
    travelNow.current = travel;
  }, [travel]);
  const [selectedDuration, setSelectedDuration] = useState(15);
  const timerMinutes = useAmbientAudioState((state) => state.timerMinutes);
  const choose = useAmbientSoundActions();

  useEffect(() => {
    if (visible) {
      showTimer(initialPanel === 'timer');
    }
  }, [visible, initialPanel, showTimer]);
  useEffect(() => {
    if (visible) setSelectedDuration(timerMinutes || 15);
  }, [visible, timerMinutes]);

  const focusTitle = useCallback(() => {
    const handle = findNodeHandle(title.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, []);
  const restoreFocus = useCallback(() => {
    const handle = findNodeHandle(returnFocusRef?.current ?? null);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, [returnFocusRef]);
  const wasVisible = useRef(false);
  useEffect(() => {
    let frame: number | undefined;
    if (visible) frame = requestAnimationFrame(focusTitle);
    else if (wasVisible.current && (contained || Platform.OS === 'android')) {
      frame = requestAnimationFrame(restoreFocus);
    }
    wasVisible.current = visible;
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [visible, timerPanel, contained, focusTitle, restoreFocus]);

  const finishClose = useCallback((generation: number) => {
    if (generation === animationGeneration.current) onClose();
  }, [onClose]);

  const finishOpen = useCallback((generation: number) => {
    if (generation === animationGeneration.current) focusTitle();
  }, [focusTitle]);

  const close = useCallback(() => {
    const generation = ++animationGeneration.current;
    cancelAnimation(translateY);
    if (reducedMotion) {
      onClose();
      return;
    }
    const leave = sheetLeave(translateY.value, travelNow.current, thrown.current);
    thrown.current = 0;
    translateY.value = withTiming(travelNow.current, leave, (finished) => {
      if (finished) runOnJS(finishClose)(generation);
    });
  }, [finishClose, onClose, reducedMotion, translateY]);

  const openSheet = useCallback(() => {
    const generation = ++animationGeneration.current;
    cancelAnimation(translateY);
    translateY.value = reducedMotion ? 0 : travelNow.current;
    if (reducedMotion) {
      focusTitle();
      return;
    }
    translateY.value = withTiming(0, SHEET_SLIDE_IN, (finished) => {
      if (finished) runOnJS(finishOpen)(generation);
    });
  }, [finishOpen, focusTitle, reducedMotion, translateY]);

  useEffect(() => {
    if (visible && contained) {
      const frame = requestAnimationFrame(openSheet);
      return () => {
        cancelAnimationFrame(frame);
        cancelAnimation(translateY);
      };
    }
  }, [visible, contained, openSheet, translateY]);

  // Out of sight while closed, also after the phone turns or folds.
  useLayoutEffect(() => {
    if (!visible) translateY.value = height;
  }, [visible, height, translateY]);

  const pan = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          cancelAnimation(translateY);
          grabbedAt.current = translateY.value;
        },
        onPanResponderMove: (_, gesture) => {
          const next = grabbedAt.current + gesture.dy;
          translateY.value = next > 0 ? next : next * SHEET_RUBBER_BAND;
        },
        onPanResponderRelease: (_, gesture) => {
          const tapped = Math.abs(gesture.dx) < 4 && Math.abs(gesture.dy) < 4;
          // PanResponder speeds are points per millisecond.
          const velocity = gesture.vy * 1000;
          if (tapped || shouldDismissSheet(gesture.dy, velocity)) {
            thrown.current = velocity;
            close();
          } else if (reducedMotion) translateY.value = 0;
          else
            translateY.value = withSpring(0, { ...SHEET_RETURN, velocity });
        },
        onPanResponderTerminate: () => {
          translateY.value = 0;
        },
      }),
    [close, reducedMotion, translateY],
  );

  const contents = (
    <View collapsable={false} style={styles.modalRoot}>
      <SheetMotionLayer
        translateY={translateY}
        height={travel}
        backdrop
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <TapAway label="Close sound settings" onPress={close} />
      <SheetMotionLayer
        translateY={translateY}
        height={travel}
        onEscape={close}
        style={{
          position: 'absolute',
          bottom: 0,
          ...placement,
          height: sheetHeight,
          backgroundColor: colors.backgroundElevated,
          borderTopLeftRadius: Corner.sheet,
          borderTopRightRadius: Corner.sheet,
          overflow: 'hidden',
          ...elevated('sheet', isDark),
        }}
      >
        <View style={styles.sheetChrome}>
          <SheetHandle
            {...pan.panHandlers}
            collapsable={false}
            ref={title}
            accessible
            accessibilityRole="button"
            accessibilityLabel={timerPanel ? 'Close timer' : 'Close background sound'}
            onAccessibilityTap={close}
            style={styles.sheetHandleHit}
          />
          <View style={styles.sheetHeader}>
            {timerPanel ? (
              <PressFade
                onPress={() => setTimerPanel(false)}
                accessibilityRole="button"
                accessibilityLabel="Back to sounds"
                style={[styles.iconButton, styles.headerBack]}
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.text} />
              </PressFade>
            ) : null}
            {/* The title drags the sheet too, so the grab area is as tall as before. */}
            <View {...pan.panHandlers} collapsable={false} style={styles.flex}>
              <AmbientText accessibilityRole="header" style={[styles.sheetTitle, { color: colors.text }]}>
                {timerPanel ? 'Timer' : 'Music'}
              </AmbientText>
            </View>
            {/* The timer page has one way to finish, its own button. The arrow, the handle and a tap outside all leave it as it was. */}
            {timerPanel ? null : (
              <PressFade
                onPress={close}
                accessibilityRole="button"
                style={[styles.iconButton, styles.headerDone]}
              >
                <AmbientText style={[styles.actionText, { color: colors.accent }]}>
                  Done
                </AmbientText>
              </PressFade>
            )}
          </View>
        </View>
        <ScrollView
          contentContainerStyle={[
            styles.sheetContent,
            { paddingBottom: Math.max(insets.bottom, Spacing['6']) },
          ]}
        >
          <SheetEndedNote />
          {timerPanel ? (
            <SheetTimerPanel
              selectedDuration={selectedDuration}
              onSelectDuration={setSelectedDuration}
              close={close}
            />
          ) : (
            <>
              <AmbientPlaybackControls onToggle={() => choose()} />
              {/* Above the songs: a reading's header leaves the timer to this sheet. */}
              <SheetTimerStatusRow onPress={() => showTimer(true)} />
              <SheetSoundsList choose={choose} />
              <SheetShuffleRow />
              <AmbientVolumeControl />
              <Button
                variant="ghost"
                quiet
                haptic={false}
                label="Stop"
                onPress={() => {
                  stopAmbientSound();
                  close();
                }}
                style={styles.silence}
              />
            </>
          )}
        </ScrollView>
      </SheetMotionLayer>
    </View>
  );

  return contained ? (
    visible ? <GestureHandlerRootView style={StyleSheet.absoluteFill}>{contents}</GestureHandlerRootView> : null
  ) : (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={close}
      onShow={openSheet}
      onDismiss={restoreFocus}
      statusBarTranslucent
    >
      {/* A modal is a window of its own, where gestures need their own root. */}
      {visible ? <GestureHandlerRootView style={styles.flex}>{contents}</GestureHandlerRootView> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconButton: {
    minWidth: Size.touch,
    minHeight: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['1.5'],
  },
  modalRoot: { flex: 1 },
  backdrop: { backgroundColor: Fixed.scrim },
  sheetChrome: { position: 'relative' },
  sheetHandleHit: { minHeight: Spacing[6] },
  sheetContent: { paddingHorizontal: Page.gutter },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.touch,
    paddingHorizontal: Page.gutter,
  },
  // Both line up with the edges of the list below.
  headerBack: { marginLeft: -Spacing['2.5'] },
  headerDone: { marginRight: -Spacing['1.5'] },
  sheetTitle: { ...Typography.sheetTitle },
  actionText: { ...Type.block.text.footnote },
  tabular: { fontVariant: ['tabular-nums'] },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: Size.field,
    paddingVertical: Spacing[2],
  },
  songNumber: { ...Type.line.text.xs, flexShrink: 0 },
  optionTitle: { ...Type.line.medium.sm, minWidth: 0 },
  subtitle: { ...Type.line.text.xs },
  duration: { flexShrink: 0 },
  volumeLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing[5],
  },
  volumePercentSlot: { alignItems: 'flex-end', justifyContent: 'center' },
  volumePercentReserve: { color: 'transparent' },
  volumePercentValue: { position: 'absolute', right: 0 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
  slider: { flex: 1, marginVertical: Spacing[1] },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    minHeight: 53,
    borderTopWidth: Stroke.line,
    borderBottomWidth: Stroke.line,
    marginTop: Spacing[2],
  },
  // More than the gap between songs, so Timer doesn't read as one of them.
  timerAboveSongs: { marginBottom: Spacing[5] },
  silence: {
    marginTop: Spacing[2],
  },
  timerIdle: { ...Type.read.text.sm, marginBottom: Spacing[3] },
  timerReadout: { alignItems: 'center', marginBottom: Spacing[3] },
  timerWord: { ...Type.line.text.xs },
  timerHuge: { maxWidth: TIMER_RING - Spacing[7], ...Type.line.title.display, fontVariant: ['tabular-nums'] },
  primary: { marginTop: Spacing[5] },
  note: {
    ...Type.read.text.xs,
    marginTop: Spacing[4],
  },
});
