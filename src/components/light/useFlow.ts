import { useEffect } from 'react';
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
  useEffect(() => {
    if (still) {
      clock.value = Flow.still;
      return;
    }
    if (!seen) return;
    const on = withTiming(Flow.lasts, { duration: Math.max(0, Flow.lasts - clock.value), easing: Ease.steady });
    clock.value = after > 0 && clock.value === 0 ? withDelay(after, on) : on;
    return () => cancelAnimation(clock);
  }, [after, clock, seen, still]);
  return useDerivedValue(() => (inSteps(clock.value, Flow.frame) / 1000) * Flow.pace);
}
