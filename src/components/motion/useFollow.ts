import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Follow, Passage } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { coastTo, heldWithin, nearestStop } from './follow';

/** How far a finger goes before the drag is ours and not a scroll. */
const CLAIM = 10;

interface FollowOptions {
  axis: 'x' | 'y';
  /** The places it can rest, in pt. Keep the array stable between renders. */
  stops: readonly number[];
  /** Where it starts. */
  initial?: number;
  /** How far it gives past the first and last stop. */
  room?: number;
  /** Called once the finger lets go, with the stop it is heading for. */
  onSettle?: (stop: number) => void;
}

/**
 * Something the reader moves by hand. It stays under the finger, can be caught
 * halfway, and comes to rest at the stop the throw was heading for, at the
 * speed the finger left it.
 *
 * Under Reduce Motion it still follows the finger, then goes to its stop in a
 * short, even move instead of coasting.
 */
export function useFollow({ axis, stops, initial = stops[0], room = 80, onSettle }: FollowOptions) {
  const { reducedMotion } = useAccessibleAnimation();
  const position = useSharedValue(initial);
  const grabbedAt = useSharedValue(initial);
  const held = useSharedValue(false);

  const gesture = useMemo(() => {
    const min = Math.min(...stops);
    const max = Math.max(...stops);
    const pan = Gesture.Pan();
    if (axis === 'x') pan.activeOffsetX([-CLAIM, CLAIM]).failOffsetY([-CLAIM, CLAIM]);
    else pan.activeOffsetY([-CLAIM, CLAIM]).failOffsetX([-CLAIM, CLAIM]);
    return pan
      .onStart((event) => {
        // Caught mid-move: take it from where it is, not from where it was going.
        cancelAnimation(position);
        held.value = true;
        grabbedAt.value = position.value - (axis === 'x' ? event.translationX : event.translationY);
      })
      .onUpdate((event) => {
        const moved = axis === 'x' ? event.translationX : event.translationY;
        position.value = heldWithin(grabbedAt.value + moved, min, max, room);
      })
      .onFinalize((event, completed) => {
        // A touch that never became a drag leaves whatever is moving alone.
        if (!held.value) return;
        held.value = false;
        const velocity = completed ? (axis === 'x' ? event.velocityX : event.velocityY) : 0;
        const stop = nearestStop(coastTo(position.value, velocity), stops);
        position.value = reducedMotion
          ? withTiming(stop, Passage.still)
          : withSpring(stop, { ...Follow.rest, velocity });
        if (onSettle) runOnJS(onSettle)(stop);
      });
  }, [axis, grabbedAt, held, onSettle, position, reducedMotion, room, stops]);

  return { position, gesture };
}
