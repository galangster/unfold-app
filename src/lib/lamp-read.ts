import { useEffect } from 'react';
import { makeMutable, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';

/** How much of the open page has been read, 0 to 1. The lamp's ring fills with it. */
export const lampRead = makeMutable(0);

const STEPS = 200;

/** Fills the lamp's ring as `progress` goes on, while `reading` is so. */
export function useLampRead(progress: SharedValue<number>, reading: boolean) {
  useAnimatedReaction(
    () => progress.value,
    // In steps finer than the ring can show, so a scroll does not draw the lamp again for nothing.
    (told) => { if (reading) lampRead.value = Math.round(told * STEPS) / STEPS; },
    [reading],
  );
  useEffect(() => {
    if (!reading) return;
    return () => { lampRead.value = 0; };
  }, [reading]);
}
