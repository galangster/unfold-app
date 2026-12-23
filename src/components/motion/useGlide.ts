import { useCallback } from 'react';
import type { ScrollView } from 'react-native';
import { cancelAnimation, scrollTo, useAnimatedReaction, useSharedValue, withTiming, type AnimatedRef } from 'react-native-reanimated';
import { Glide } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/**
 * One slow, unbroken scroll to a place further down the page. A finger on the
 * page stops it where it is: give `release` to the scroll view's
 * `onScrollBeginDrag`.
 *
 * Under Reduce Motion it goes there at once.
 */
export function useGlide(scroller: AnimatedRef<ScrollView>) {
  const { reducedMotion } = useAccessibleAnimation();
  const offset = useSharedValue(0);
  const gliding = useSharedValue(false);

  useAnimatedReaction(
    () => offset.value,
    (y) => {
      if (gliding.value) scrollTo(scroller, 0, y, false);
    },
  );

  const glideTo = useCallback(
    (from: number, to: number) => {
      cancelAnimation(offset);
      gliding.value = true;
      offset.value = from;
      offset.value = withTiming(to, reducedMotion ? { duration: 0 } : Glide, (finished) => {
        if (!finished) return;
        gliding.value = false;
        scrollTo(scroller, 0, to, false);
      });
    },
    [gliding, offset, reducedMotion, scroller],
  );

  const release = useCallback(() => {
    gliding.value = false;
    cancelAnimation(offset);
  }, [gliding, offset]);

  return { glideTo, release };
}
