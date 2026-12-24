import { useMemo, useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { ReduceMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Ripple } from '@/constants/light';
import { Touch } from '@/lib/haptics';

/** One touch: where it was, and how far it has gone out, from 0 to 1. At 1 there is nothing left of it. */
export interface Rippling { x: SharedValue<number>; y: SharedValue<number>; gone: SharedValue<number> }

export interface Ripples {
  touches: readonly Rippling[];
  /** For a view of the same size as the drawing. They only listen: a scroll or a press under the finger goes on as ever. */
  listen: {
    onTouchStart: (event: GestureResponderEvent) => void;
    onTouchMove: (event: GestureResponderEvent) => void;
  };
}

function useRippling(): Rippling {
  const [x, y, gone] = [useSharedValue(0), useSharedValue(0), useSharedValue(1)];
  return useMemo(() => ({ x, y, gone }), [x, y, gone]);
}

/**
 * Lets a finger touch moving lines. Each touch sends one soft ring of light out
 * from where it was, and it comes to rest by itself. A finger that moves leaves
 * more of them behind it. Nothing runs until there is a touch.
 */
export function useRipples(): Ripples {
  const [a, b, c, d] = [useRippling(), useRippling(), useRippling(), useRippling()];
  const last = useRef({ at: 0, x: 0, y: 0 });
  /** When each one is over. */
  const until = useRef([0, 0, 0, 0]);

  return useMemo(() => {
    const touches = [a, b, c, d];
    const send = (x: number, y: number) => {
      const now = Date.now();
      // One that is still going out is never cut off. With all of them on their way, the lines are moving as it is.
      const free = until.current.findIndex((end) => end <= now);
      if (free < 0) return false;
      until.current[free] = now + Ripple.lasts;
      last.current = { at: now, x, y };
      const touch = touches[free];
      touch.x.value = x;
      touch.y.value = y;
      touch.gone.value = 0;
      // The drawing already answers Reduce Motion. Left alone, Reanimated would be done at once and nothing would show.
      touch.gone.value = withTiming(1, { duration: Ripple.lasts, easing: Ease.steady, reduceMotion: ReduceMotion.Never });
      return true;
    };
    return {
      touches,
      listen: {
        onTouchStart: ({ nativeEvent }) => {
          if (send(nativeEvent.locationX, nativeEvent.locationY)) void Touch.soft();
        },
        onTouchMove: ({ nativeEvent: { locationX, locationY } }) => {
          const { at, x, y } = last.current;
          if (Date.now() - at < Ripple.apart.time || Math.hypot(locationX - x, locationY - y) < Ripple.apart.way) return;
          send(locationX, locationY);
        },
      },
    };
  }, [a, b, c, d]);
}
