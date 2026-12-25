import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { ReduceMotion, cancelAnimation, runOnJS, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';
import { Study } from '@/constants/light';
import { Touch } from '@/lib/haptics';
import { useHum } from './useHum';

/**
 * A thumb that rests until something is full, and then lets go. Lifting early
 * only lets it slip back a little at a time, so it can be taken up again.
 * Whoever can't hold taps, and it fills by itself. `beats` is how many small
 * steps the hand feels on the way, over a hum that grows.
 */
export function useHold({ still, beats, onLetGo }: { still: boolean; beats: number; onLetGo: () => void }) {
  const held = useSharedValue(0);
  const [holding, setHolding] = useState(false);
  const [full, setFull] = useState(false);
  const [spent, setSpent] = useState(false);
  const letGo = useRef(onLetGo);
  letGo.current = onLetGo;
  const isFull = useRef(false);

  useEffect(() => () => cancelAnimation(held), [held]);

  const filled = useCallback(() => {
    if (isFull.current) return;
    isFull.current = true;
    setFull(true);
    Touch.arrives();
  }, []);
  useHum(held, holding && !full);
  const beat = useCallback((passed: number) => { Touch.notch(passed / beats); }, [beats]);
  useAnimatedReaction(() => Math.floor(held.value * beats), (now, before) => {
    if (before !== null && now > before && held.value < 1) runOnJS(beat)(now);
  }, [beat, beats]);

  const fill = useCallback(() => {
    held.value = still ? withTiming(1, { duration: Duration.instant, easing: Ease.out }, (done) => { if (done) runOnJS(filled)(); })
      : withTiming(1, { ...Study.hold, duration: Study.hold.duration * (1 - held.value), reduceMotion: ReduceMotion.Never }, (done) => { if (done) runOnJS(filled)(); });
  }, [filled, held, still]);
  const release = useCallback(() => {
    setSpent(true);
    Touch.blooms();
    letGo.current();
  }, []);
  const down = useCallback(() => {
    setHolding(true);
    if (!isFull.current) fill();
  }, [fill]);
  const up = useCallback((tapped: boolean) => {
    setHolding(false);
    if (isFull.current) release();
    else if (!tapped) held.value = withTiming(0, { ...Study.slip, reduceMotion: ReduceMotion.Never });
  }, [held, release]);
  const again = useCallback(() => {
    isFull.current = false;
    setFull(false);
    setSpent(false);
    held.value = still ? 0 : withTiming(0, Study.slip);
  }, [held, still]);
  /** The next thing to happen, without a finger. */
  const act = useCallback(() => (isFull.current ? release() : fill()), [fill, release]);

  const started = useSharedValue(0);
  const gesture = useMemo(() => Gesture.Pan().minDistance(0).shouldCancelWhenOutside(false)
    .onBegin(() => {
      started.value = Date.now();
      runOnJS(down)();
    })
    .onFinalize(() => { runOnJS(up)(Date.now() - started.value < 220); }), [down, started, up]);
  return { held, holding, full, spent, gesture, act, again };
}
