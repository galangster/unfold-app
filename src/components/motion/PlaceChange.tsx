import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Passage, Travel } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

interface PlaceChangeProps {
  /** This place's position in the menu, from the top. */
  index: number;
  /** The place the reader is in now. */
  current: number;
  children: ReactNode;
}

/**
 * A main place coming into view. It settles in from the way it lies in the menu:
 * up from below when it is further down, and back down from above. The sky sits
 * behind the places and doesn't move with them.
 *
 * Under Reduce Motion it fades without moving.
 */
export function PlaceChange({ index, current, children }: PlaceChangeProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const here = index === current;
  const arrived = useSharedValue(1);
  const side = useSharedValue(0);
  const previous = useRef(current);

  // Before the frame is drawn, or the place would show at rest and then jump back.
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = current;
    if (!here || from === current) return;
    side.value = reducedMotion ? 0 : Math.sign(index - from) * Travel.place;
    arrived.value = 0;
    arrived.value = withTiming(1, reducedMotion ? Passage.still : Passage.arrive);
  }, [arrived, current, here, index, reducedMotion, side]);

  const settling = useAnimatedStyle(() => ({
    opacity: arrived.value,
    transform: [{ translateY: (1 - arrived.value) * side.value }],
  }));
  return <Animated.View style={[styles.fill, settling]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
