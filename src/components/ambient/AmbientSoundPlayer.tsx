/** @jsxImportSource react */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MusicNotesIcon, PauseIcon, PlayIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { SoundBars } from '@/components/light/SoundBars';
import { useLight } from '@/components/light/useLight';
import { CloseButton } from '@/components/ui/CloseButton';
import { FloatingSurface } from '@/components/ui/FloatingSurface';
import { alpha } from '@/components/ui/utils/alpha';
import { Glowing } from '@/constants/light';
import { Tint } from '@/constants/tint';
import { useTheme } from '@/lib/theme';
import { getAmbientTrack } from '@/lib/ambient-audio-catalog';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { AmbientText } from './AmbientText';
import { ambientStatusText, useAmbientSoundActions } from './AmbientSoundControls';
import { Spring, Move } from '@/constants/animations';
import { IconSize, Spacing, IconWeight, Size, Stroke } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Type } from '@/constants/typography';

type PlayerDisplay = {
  selectedTrackId: ReturnType<typeof useAmbientAudioState.getState>['selectedTrackId'];
  status: ReturnType<typeof useAmbientAudioState.getState>['status'];
  pauseReason: string | null;
  volume: number;
};

export function AmbientSoundPlayer({
  onOpen,
  onDismissStart,
  onDismissEnd,
  onFocusReturn,
}: {
  onOpen: () => void;
  onDismissStart: () => void;
  onDismissEnd: () => void;
  onFocusReturn?: () => void;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const reducedMotion = useReducedMotion();
  const selectedTrackId = useAmbientAudioState((state) => state.selectedTrackId);
  const status = useAmbientAudioState((state) => state.status);
  const pauseReason = useAmbientAudioState((state) => state.pauseReason);
  const volume = useAmbientAudioState((state) => state.volume);
  const liveDisplay = useMemo<PlayerDisplay>(
    () => ({ selectedTrackId, status, pauseReason, volume }),
    [pauseReason, selectedTrackId, status, volume],
  );
  const displayRef = useRef(liveDisplay);
  displayRef.current = liveDisplay;
  const onDismissStartRef = useRef(onDismissStart);
  const onDismissEndRef = useRef(onDismissEnd);
  const onFocusReturnRef = useRef(onFocusReturn);
  onDismissStartRef.current = onDismissStart;
  onDismissEndRef.current = onDismissEnd;
  onFocusReturnRef.current = onFocusReturn;
  const [frozenState, setFrozenState] = useState<PlayerDisplay | null>(null);
  const displayState = frozenState ?? liveDisplay;
  const toggle = useAmbientSoundActions();
  const track = getAmbientTrack(displayState.selectedTrackId);
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const dockWidth = useSharedValue(320);
  const dismissing = useSharedValue(false);

  useEffect(() => {
    translateX.value = 0;
    opacity.value = reducedMotion ? 1 : withTiming(1, Move.leave);
  }, [opacity, reducedMotion, translateX]);

  const finishDismiss = useCallback(() => {
    onFocusReturnRef.current?.();
    onDismissEndRef.current();
  }, []);

  const commitDismiss = useCallback(() => {
    setFrozenState(displayRef.current);
    onDismissStartRef.current();
  }, []);

  const close = () => {
    onDismissStart();
    onFocusReturn?.();
    onDismissEnd();
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        .onUpdate((event) => {
          if (dismissing.value) return;
          translateX.value = event.translationX;
          opacity.value = 1 - Math.min(0.35, Math.abs(event.translationX) / dockWidth.value * 0.35);
        })
        .onEnd((event) => {
          if (dismissing.value) return;
          const sameDirection = Math.sign(event.translationX) === Math.sign(event.velocityX);
          const shouldDismiss =
            Math.abs(event.translationX) >= dockWidth.value * 0.25
            || (Math.abs(event.translationX) > 28 && sameDirection && Math.abs(event.velocityX) > 550);
          if (shouldDismiss) {
            dismissing.value = true;
            const direction = Math.sign(event.translationX) || 1;
            runOnJS(commitDismiss)();
            if (reducedMotion) {
              opacity.value = 0;
              runOnJS(finishDismiss)();
              return;
            }
            translateX.value = withTiming(direction * (dockWidth.value + 36), Move.leave);
            opacity.value = withTiming(0, Move.leave, () => {
              runOnJS(finishDismiss)();
            });
            return;
          }
          translateX.value = reducedMotion ? 0 : withSpring(0, Spring.press);
          opacity.value = reducedMotion ? 1 : withSpring(1, Spring.press);
        })
        .onFinalize((_event, success) => {
          if (success || dismissing.value) return;
          translateX.value = reducedMotion ? 0 : withSpring(0, Spring.press);
          opacity.value = reducedMotion ? 1 : withSpring(1, Spring.press);
        }),
    [commitDismiss, dismissing, dockWidth, finishDismiss, opacity, reducedMotion, translateX],
  );

  const motionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  const playing = displayState.status === 'playing';

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        pointerEvents={frozenState ? 'none' : 'auto'}
        onLayout={(event) => {
          dockWidth.value = event.nativeEvent.layout.width;
        }}
        accessibilityRole="none"
        style={motionStyle}
      >
        <FloatingSurface style={styles.dock}>
          <PressFade
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={`Change background sound. ${track.title}. ${ambientStatusText(displayState)}`}
            style={styles.detail}
          >
            <View style={styles.mark}>
              {playing ? (
                <>
                  {/* The song gives the bar its light. */}
                  <View pointerEvents="none" style={styles.glow}>
                    <LightPool width={GLOW} color={light} strength={Glowing.mark[mode]} />
                  </View>
                  <SoundBars playing color={colors.accent} size={IconSize.lg} />
                </>
              ) : (
                <MusicNotesIcon size={IconSize.xl} color={colors.textMuted} weight={IconWeight.base} />
              )}
            </View>
            <View style={styles.copy}>
              <AmbientText style={[styles.title, { color: colors.text }]}>
                {track.title}
              </AmbientText>
              <AmbientText style={[styles.subtitle, { color: colors.textMuted }]}>
                {ambientStatusText(displayState)}
              </AmbientText>
            </View>
          </PressFade>
          <PressScale
            onPress={() => toggle()}
            accessibilityRole="button"
            accessibilityLabel={
              playing
                ? 'Pause sound'
                : displayState.status === 'loading'
                  ? 'Cancel loading sound'
                  : displayState.status === 'error'
                    ? 'Retry sound'
                    : 'Play sound'
            }
            style={[styles.play, { backgroundColor: alpha(colors.accent, Tint.fill), borderColor: alpha(colors.accent, Tint.ring) }]}
          >
            {playing ? (
              <PauseIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.on} />
            ) : (
              <PlayIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.on} />
            )}
          </PressScale>
          <CloseButton onPress={close} accessibilityLabel="Stop and dismiss music" />
        </FloatingSurface>
      </Animated.View>
    </GestureDetector>
  );
}

const GLOW = 96;

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.rowTall,
    paddingRight: Spacing[1],
  },
  detail: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: Size.rowLarge,
    paddingLeft: Spacing[4],
    paddingRight: Spacing[3],
    paddingVertical: Spacing['2.5'],
  },
  mark: { width: Size.small, height: Size.small, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', top: (Size.small - GLOW) / 2, left: (Size.small - GLOW) / 2 },
  copy: { flex: 1 },
  title: { ...Type.line.medium.sm },
  subtitle: { ...Type.line.text.xs, marginTop: Spacing['0.5'] },
  play: {
    width: Size.touch,
    height: Size.touch,
    borderRadius: Radius.full,
    borderWidth: Stroke.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
