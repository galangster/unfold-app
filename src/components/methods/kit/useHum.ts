import { useCallback, useEffect, useRef } from 'react';
import { runOnJS, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { Touch } from '@/lib/haptics';

/** How finely the hum follows: the hand can't tell smaller steps apart. */
const STEPS = 24;

/** A hum under a thumb that holds something, which grows as `held` fills. It ends with the hold. */
export function useHum(held: SharedValue<number>, holding: boolean) {
  // The last step may still be on its way here when the thumb has already lifted.
  const here = useRef(holding);
  useEffect(() => {
    here.current = holding;
    if (!holding) return;
    return () => {
      here.current = false;
      Touch.letGo();
    };
  }, [holding]);
  const hum = useCallback((step: number) => { if (here.current) Touch.hold(step / STEPS); }, []);
  useAnimatedReaction(() => Math.round(held.value * STEPS), (now, before) => {
    if (holding && before !== null && now !== before) runOnJS(hum)(now);
  }, [holding, hum]);
}
