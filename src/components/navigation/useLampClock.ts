import { useEffect, useMemo } from 'react';
import { cancelAnimation, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Ease } from '@/constants/animations';
import { Flow } from '@/constants/light';

const RUN = { duration: Flow.lasts, easing: Ease.steady };

/**
 * The lamp's clock, in milliseconds. The lamp is never left the way a page is,
 * so its clock does not stop for good: it rests by itself after a while and
 * goes on from there each time a finger wakes it. In Low Power Mode it only
 * runs while the lamp is in use.
 */
export function useLampClock(still: boolean): { clock: SharedValue<number>; wake: () => void; rest: () => void } {
  const seen = useLightSeen();
  const clock = useSharedValue<number>(Flow.still);
  const { wake, rest } = useMemo(() => ({
    wake: () => {
      'worklet';
      if (still) return;
      clock.value = withTiming(clock.value + RUN.duration, RUN);
    },
    rest: () => {
      'worklet';
      if (!seen) cancelAnimation(clock);
    },
  }), [clock, seen, still]);
  useEffect(() => {
    if (still || !seen) return;
    wake();
    return () => cancelAnimation(clock);
  }, [clock, seen, still, wake]);
  return { clock, wake, rest };
}
