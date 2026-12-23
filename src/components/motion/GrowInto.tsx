import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Passage } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

export interface Frame { x: number; y: number; width: number; height: number }

interface GrowIntoProps {
  open: boolean;
  /** Where the touched thing is on screen, from `measureInWindow`. */
  from: Frame | null;
  /** Its corner, so the first moment matches it. */
  fromRadius: number;
  backgroundColor: string;
  onOpened?: () => void;
  onClosed?: () => void;
  children: ReactNode;
}

/**
 * The thing that was touched becomes the page. The page starts as a window the
 * size of the card and opens to the whole screen; closing goes back the same
 * way, from wherever it is. The page itself keeps its full size behind the
 * window, so its words are laid out once.
 *
 * Under Reduce Motion, or with nowhere to grow from, the page fades in place.
 * For moves between two routes on iOS 18 and later, use `ZoomLink` instead.
 */
export function GrowInto({ open, from, fromRadius, backgroundColor, onOpened, onClosed, children }: GrowIntoProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const { width, height } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  const progress = useSharedValue(0);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    const closed = () => {
      setMounted(false);
      onClosed?.();
    };
    progress.value = withTiming(open ? 1 : 0, reducedMotion ? Passage.still : Passage.open, (finished) => {
      if (!finished) return;
      if (!open) runOnJS(closed)();
      else if (onOpened) runOnJS(onOpened)();
    });
    // The callbacks are read when a move starts; a new one must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, open, progress, reducedMotion]);

  const grows = from !== null && !reducedMotion && width > 0;
  const start = from ?? { x: 0, y: 0, width, height };

  const windowStyle = useAnimatedStyle(() => {
    const at = grows ? progress.value : 1;
    return {
      opacity: grows ? 1 : progress.value,
      width: interpolate(at, [0, 1], [start.width, width]),
      height: interpolate(at, [0, 1], [start.height, height]),
      borderRadius: interpolate(at, [0, 1], [fromRadius, 0]),
      transform: [
        { translateX: interpolate(at, [0, 1], [start.x, 0]) },
        { translateY: interpolate(at, [0, 1], [start.y, 0]) },
      ],
    };
  });
  const pageStyle = useAnimatedStyle(() => ({
    opacity: grows ? interpolate(progress.value, [0, 0.35, 1], [0, 1, 1]) : 1,
    transform: [{ scale: grows ? interpolate(progress.value, [0, 1], [start.width / width, 1]) : 1 }],
  }));

  if (!mounted) return null;
  return (
    <Animated.View
      style={[styles.window, { backgroundColor }, windowStyle]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityViewIsModal={open}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
    >
      <Animated.View style={[styles.page, { width, height }, pageStyle]}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  page: { transformOrigin: 'top left' },
});
