/**
 * StoryProgressBar — Stories-style segmented progress for the Unfolded recap.
 * Each active segment fills over `duration` ms and fires onSegmentComplete.
 */
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import { Duration, Ease, Narrative } from '@/constants/animations';
import { Colors, DarkColors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Corner } from '@/constants/radius';

const GOLD = Colors.accent;

export function StoryProgressBar({
  current,
  total,
  paused,
  duration,
  onSegmentComplete,
}: {
  current: number;
  total: number;
  paused: boolean;
  duration: number;
  onSegmentComplete: () => void;
}) {
  return (
    <View style={styles.progressContainer}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={styles.progressSegment}>
          <ProgressFill
            isActive={i === current}
            isComplete={i < current}
            paused={paused}
            duration={duration}
            onComplete={onSegmentComplete}
          />
        </View>
      ))}
    </View>
  );
}

function ProgressFill({
  isActive,
  isComplete,
  paused,
  duration,
  onComplete,
}: {
  isActive: boolean;
  isComplete: boolean;
  paused: boolean;
  duration: number;
  onComplete: () => void;
}) {
  const width = useSharedValue(isComplete ? 100 : 0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef(0);
  const elapsedRef = useRef(0);

  // Read by the start effect without being one of its deps, so a pause toggle
  // never restarts the segment.
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Start animation + timer when this segment becomes active
  useEffect(() => {
    clearTimer();
    elapsedRef.current = 0;

    if (isComplete) {
      width.value = 100;
      return;
    }
    if (!isActive) {
      width.value = withTiming(0, { duration: Duration.normal, easing: Ease.out });
      return;
    }
    if (duration === 0) {
      // Last card (no auto-advance) — fill bar immediately
      width.value = withTiming(100, { duration: Narrative.settle, easing: Ease.out });
      return;
    }

    // A segment that becomes active while the recap is paused (an
    // overflowing card, a held press) waits for the resume effect below.
    if (pausedRef.current) {
      width.value = 0;
      startTimeRef.current = Date.now();
      return clearTimer;
    }

    // Start fill animation and auto-advance timer
    width.value = 0;
    width.value = withTiming(100, { duration, easing: Easing.linear });
    startTimeRef.current = Date.now();

    timerRef.current = setTimeout(() => {
      onComplete();
    }, duration);

    return clearTimer;
  }, [isActive, isComplete, duration, onComplete, clearTimer]);

  // Pause/resume. Runs only on a paused transition: on the mount pass the
  // start effect above already owns the timer, and starting a second one here
  // orphaned the first so clearTimer could never cancel it.
  const wasPausedRef = useRef(paused);
  useEffect(() => {
    const wasPaused = wasPausedRef.current;
    wasPausedRef.current = paused;
    if (!isActive || duration === 0 || isComplete) return;
    if (!paused && !wasPaused) return;

    if (paused) {
      // Freeze
      clearTimer();
      elapsedRef.current += Date.now() - startTimeRef.current;
      cancelAnimation(width);
    } else {
      // Resume
      const remaining = duration - elapsedRef.current;
      if (remaining > 100) {
        width.value = withTiming(100, { duration: remaining, easing: Easing.linear });
        startTimeRef.current = Date.now();
        timerRef.current = setTimeout(() => {
          onComplete();
        }, remaining);
      }
    }

    return clearTimer;
  }, [paused]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
    backgroundColor: isComplete ? DarkColors.textMuted : GOLD,
  }));

  return <Animated.View style={[styles.progressFill, fillStyle]} />;
}

const styles = StyleSheet.create({
  progressContainer: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing[1],
    height: 3,
  },
  progressSegment: {
    flex: 1,
    backgroundColor: DarkColors.buttonBackgroundPressed,
    borderRadius: Corner.track,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Corner.track,
  },
});
