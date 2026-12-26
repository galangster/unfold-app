import { useEffect } from 'react';
import { makeMutable, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';

/** How much of the open page has been read, 0 to 1. The lamp's ring fills with it. */
export const lampRead = makeMutable(0);

/** How much of a reading has been heard, 0 to 1. The ring shows it on every page that isn't being read itself. */
export const lampHeard = makeMutable(0);

/** Steps finer than the ring can show, so the lamp is not drawn again for nothing. */
const STEPS = 200;
/** A page being read never stands at nothing, or the ring would show what is heard instead. Too little for the ring to draw. */
const BEGUN = 0.001;

/** Fills the lamp's ring as `progress` goes on, while `reading` is so. */
export function useLampRead(progress: SharedValue<number>, reading: boolean) {
  useAnimatedReaction(
    () => progress.value,
    (told) => { if (reading) lampRead.value = Math.max(BEGUN, Math.round(told * STEPS) / STEPS); },
    [reading],
  );
  useEffect(() => {
    if (!reading) return;
    return () => { lampRead.value = 0; };
  }, [reading]);
}

/** Shows how much of a reading has been heard, 0 to 1, for as long as its bar is there. */
export function useLampHeard(share: number) {
  useEffect(() => { lampHeard.value = Math.round(share * STEPS) / STEPS; }, [share]);
  useEffect(() => () => { lampHeard.value = 0; }, []);
}
