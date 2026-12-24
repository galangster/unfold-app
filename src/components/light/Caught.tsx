import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Glowing, LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** How much wider the light is than the mark. */
const SPREAD = 3.2;

/**
 * A mark catching the light as it turns on, such as a ribbon being saved. The
 * light fades by itself. Put it first inside the mark, which it is centered on.
 */
export function Caught({ on, size }: { on: boolean; /** The mark's width. */ size: number }) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const at = useSharedValue(0);
  const was = useRef(on);
  // Most marks are never touched, so there is no light to draw until one turns on.
  const [woken, setWoken] = useState(on);
  if (on && !woken) setWoken(true);

  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (!on || reducedMotion) return;
    at.value = 0;
    at.value = withTiming(1, LightMove.ring);
    return () => {
      cancelAnimation(at);
      at.value = 0;
    };
  }, [at, on, reducedMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [0, 0.2, 1], [0, 1, 0]),
    transform: [{ scale: 0.6 + at.value * 0.4 }],
  }));
  if (!woken || reducedMotion) return null;
  return (
    <View pointerEvents="none" style={styles.middle}>
      <Animated.View style={style}>
        <LightPool width={size * SPREAD} color={light} strength={Glowing.mark[mode]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Wider than the mark on every side, so the light is never squeezed to fit it.
  middle: { position: 'absolute', top: '-200%', bottom: '-200%', left: '-200%', right: '-200%', alignItems: 'center', justifyContent: 'center' },
});
