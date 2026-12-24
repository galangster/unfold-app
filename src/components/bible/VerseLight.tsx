import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { Move } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** The pool is drawn this tall and stretched to the verse. */
const DRAWN = 160;
/** How much taller than the verse the light is, so its edge falls past the words. */
const REACH = 1.9;
const SHORTEST = 150;

/**
 * Light falling on the verse a reader chose or came to find. It glides when the
 * choice moves, so the eye follows it. Put it behind the words.
 */
export function VerseLight({ place, width }: {
  place: { top: number; bottom: number } | null;
  width: number;
}) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const middle = useSharedValue(place ? (place.top + place.bottom) / 2 : 0);
  const tall = useSharedValue(SHORTEST);
  const on = useSharedValue(0);
  const wasOn = useRef(false);

  const top = place?.top;
  const bottom = place?.bottom;
  useEffect(() => {
    if (top === undefined || bottom === undefined) {
      wasOn.current = false;
      on.value = reducedMotion ? 0 : withTiming(0, Move.settle);
      return;
    }
    const glides = wasOn.current && !reducedMotion;
    const to = Math.max(SHORTEST, (bottom - top) * REACH);
    middle.value = glides ? withTiming((top + bottom) / 2, LightMove.gather) : (top + bottom) / 2;
    tall.value = glides ? withTiming(to, LightMove.gather) : to;
    on.value = reducedMotion ? 1 : withTiming(1, LightMove.gather);
    wasOn.current = true;
  }, [bottom, middle, on, reducedMotion, tall, top]);

  const falling = useAnimatedStyle(() => ({
    opacity: on.value,
    transform: [{ translateY: middle.value - DRAWN / 2 }, { scaleY: tall.value / DRAWN }],
  }));
  const wide = width * 1.7;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.pool, { left: (width - wide) / 2 }, falling]}>
        <LightPool width={wide} height={DRAWN} color={light} strength={Glowing.passage[mode]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ pool: { position: 'absolute', top: 0 } });
