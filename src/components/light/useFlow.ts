import { useEffect, useRef } from 'react';
import { cancelAnimation, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow } from '@/constants/light';
import { useLightSeen } from './useLightSeen';

/**
 * A clock in whole steps, so nothing is worked out twice for one. It turns over
 * a quarter of a step early: a frame that comes a hair too soon or too late
 * still counts as itself, and none is shown twice or left out.
 */
export const inSteps = (at: number, step: number) => {
  'worklet';
  return Math.floor(at / step + 0.25) * step;
};

/**
 * The clock moving lines run on, in seconds of their own slow time. `still`
 * holds them where they look their best. They rest while the screen is not in
 * front and in Low Power Mode, go on from there, and stop by themselves on a
 * page left open. `after` lets something else come first (ms).
 */
export function useFlow(still: boolean, after = 0): SharedValue<number> {
  const seen = useLightSeen();
  const clock = useSharedValue<number>(still ? Flow.still : 0);
  const begun = useRef<number | null>(null);
  useEffect(() => {
    if (still) {
      clock.value = Flow.still;
      return;
    }
    begun.current ??= Date.now();
    if (!seen) return;
    const on = withTiming(Flow.lasts, { duration: Math.max(0, Flow.lasts - clock.value), easing: Ease.steady });
    // Only what is left of the wait, for someone who went away during it and came back.
    const wait = after - (Date.now() - begun.current);
    clock.value = wait > 0 && clock.value === 0 ? withDelay(wait, on) : on;
    return () => cancelAnimation(clock);
  }, [after, clock, seen, still]);
  return useDerivedValue(() => (inSteps(clock.value, Flow.frame) / 1000) * Flow.pace);
}

/**
 * A scene that opens once and then only moves. `now` is how far into the
 * opening it is (ms), in whole frames. `seconds` is the clock its lines move
 * on: the opening's own, and the flow's from where that ends, so only one of
 * them runs at a time. With `still` it is open from the start.
 */
export function useOpening(still: boolean, lasts: number, { after = 0, ready = true }: { after?: number; ready?: boolean } = {}) {
  const time = useSharedValue<number>(still ? lasts : 0);
  useEffect(() => {
    if (still) {
      time.value = lasts;
      return;
    }
    if (!ready) return;
    time.value = withDelay(after, withTiming(lasts, { duration: lasts, easing: Ease.steady }));
    return () => cancelAnimation(time);
  }, [after, lasts, ready, still, time]);
  const flow = useFlow(still, after + lasts);
  const now = useDerivedValue(() => (time.value >= lasts ? lasts : inSteps(time.value, Flow.frame)));
  const seconds = useDerivedValue(() => (now.value / 1000) * Flow.pace + flow.value);
  return { now, seconds };
}
