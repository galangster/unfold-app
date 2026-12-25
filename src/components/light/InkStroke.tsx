import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LightMove, LightStep } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { MARKER_LEAN } from '@/lib/marker-stroke';

/** The tip of a marker is cut at a slant. */
const TIP = `${(Math.atan(MARKER_LEAN) * 180) / Math.PI}deg`;

/** A long passage is inked as fast as this many lines. */
const MOST_LINES = 5;

/** By now every line of a mark has been drawn (ms). */
export const INK_DRIES = MOST_LINES * LightStep.ink + LightMove.ink.duration + 100;

/**
 * One line of highlighter, drawn from its start to its end when the reader makes
 * the mark. A mark that was already there is simply there.
 */
export function InkStroke({ line, width, drawn, leans = false, style, children }: {
  /** Which line of the passage this is. */
  line: number;
  width: number;
  /** Draw it now. */
  drawn: boolean;
  /** Drawn by a slanted tip. */
  leans?: boolean;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const draws = drawn && !reducedMotion;
  const at = useSharedValue(draws ? 0 : 1);

  useEffect(() => {
    if (!draws) {
      at.value = 1;
      return;
    }
    at.value = 0;
    at.value = withDelay(Math.min(line, MOST_LINES) * LightStep.ink, withTiming(1, LightMove.ink));
    return () => cancelAnimation(at);
  }, [at, draws, line]);

  // The window slides open while the ink inside it stays where it is.
  const open = useAnimatedStyle(() => ({ transform: leans
    ? [{ translateX: (at.value - 1) * width }, { skewX: `-${TIP}` }]
    : [{ translateX: (at.value - 1) * width }] }));
  const still = useAnimatedStyle(() => ({ transform: leans
    ? [{ skewX: TIP }, { translateX: (1 - at.value) * width }]
    : [{ translateX: (1 - at.value) * width }] }));
  return (
    <Animated.View pointerEvents="none" style={[style, styles.window, open]}>
      <Animated.View style={[StyleSheet.absoluteFill, still]}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ window: { overflow: 'hidden' } });
