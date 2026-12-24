import { useEffect } from 'react';
import { cancelAnimation, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow } from '@/constants/light';
import { useLightSeen } from './useLightSeen';

/**
 * The clock moving lines run on, in seconds of their own slow time. `still`
 * holds them where they look their best. They rest while the screen is not in
 * front and in Low Power Mode, go on from there, and stop by themselves on a
 * page left open.
 */
export function useFlow(still: boolean): SharedValue<number> {
  const seen = useLightSeen();
  const clock = useSharedValue<number>(still ? Flow.still : 0);
  useEffect(() => {
    if (still || !seen) return;
    clock.value = withTiming(Flow.lasts, { duration: Math.max(0, Flow.lasts - clock.value), easing: Ease.steady });
    return () => cancelAnimation(clock);
  }, [clock, seen, still]);
  // In whole frames, so nothing is worked out twice for one.
  return useDerivedValue(() => ((Math.floor(clock.value / Flow.frame) * Flow.frame) / 1000) * Flow.pace);
}
