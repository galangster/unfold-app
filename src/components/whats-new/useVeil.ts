import { useCallback, useEffect, useRef } from 'react';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

const CLOSES = { duration: Narrative.settle, easing: Ease.loop };
const OPENS = { duration: Narrative.linger, easing: Ease.loop };

/** The dark between two scenes, so one is gone before the next is drawn. `style` is for a cover over them. */
export function useVeil() {
  const { reducedMotion } = useAccessibleAnimation();
  const dark = useSharedValue(0);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (waiting.current) clearTimeout(waiting.current); }, []);

  /** Goes dark, changes what is under it, and comes back. Asked again on the way, only the last change is made. */
  const through = useCallback((change: () => void) => {
    if (waiting.current) clearTimeout(waiting.current);
    if (reducedMotion) {
      change();
      return;
    }
    dark.value = withTiming(1, CLOSES);
    waiting.current = setTimeout(() => {
      waiting.current = null;
      change();
      dark.value = withTiming(0, OPENS);
    }, Narrative.settle);
  }, [dark, reducedMotion]);
  /** What was about to change stays as it is, and the light comes back. */
  const stop = useCallback(() => {
    if (!waiting.current) return;
    clearTimeout(waiting.current);
    waiting.current = null;
    dark.value = withTiming(0, OPENS);
  }, [dark]);
  const style = useAnimatedStyle(() => ({ opacity: dark.value }));
  return { through, stop, style };
}
