import { useCallback, useMemo } from 'react';
import { useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Look } from './useOnScreen';

/** How far the page moves before anything looks again whether it can be seen. */
const STEP = 120;

/** Everything on a page that wants to know whether it is seen. The page looks once for all of them, a few times in a scroll. */
export function useLookers(scrollY: SharedValue<number>): Set<Look> {
  const lookers = useMemo(() => new Set<Look>(), []);
  const look = useCallback(() => lookers.forEach((one) => one()), [lookers]);
  useAnimatedReaction(
    () => Math.round(scrollY.value / STEP),
    (step, before) => {
      if (step !== before) scheduleOnRN(look);
    },
  );
  return lookers;
}
