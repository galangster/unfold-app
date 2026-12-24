import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Move } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { TouchLightState } from './TouchLight';

/** How many times faster than the light the whole fill comes up. */
const AT_ONCE = 5;

/**
 * The fill of a chosen control. It spreads from where the finger landed, or from
 * the middle when the choice was made some other way, and fades when it is taken
 * back. A control that is already chosen when it appears is simply filled.
 * `atOnce` fills the whole control in the first frames, for a label whose color
 * changes with the fill: it is never without its ground.
 */
export function Flood({ on, color, from, radius, atOnce = false }: {
  on: boolean;
  color: string;
  from: TouchLightState;
  /** The corner of the control it fills. */
  radius: number;
  atOnce?: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const spread = useSharedValue(on ? 1 : 0);
  const shown = useSharedValue(on ? 1 : 0);
  const was = useRef(on);
  const { x, y } = from;

  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (reducedMotion) {
      spread.value = 1;
      shown.value = on ? 1 : 0;
      return;
    }
    if (on) {
      spread.value = 0;
      shown.value = 1;
      spread.value = withTiming(1, LightMove.gather);
    } else {
      shown.value = withTiming(0, Move.leave);
    }
  }, [on, reducedMotion, shown, spread]);

  // Wide enough to cover the control from any corner of it.
  const across = Math.ceil(Math.hypot(size.width, size.height)) * 2;
  const filling = useAnimatedStyle(() => ({
    transform: [
      { translateX: (x.value < 0 ? size.width / 2 : x.value) - across / 2 },
      { translateY: (y.value < 0 ? size.height / 2 : y.value) - across / 2 },
      { scale: spread.value },
    ],
  }));
  // Once it has spread the whole control is filled, at any size and before it is measured.
  const whole = useAnimatedStyle(() => ({ opacity: atOnce ? Math.min(1, spread.value * AT_ONCE) : spread.value < 1 ? 0 : 1 }));
  const part = useAnimatedStyle(() => ({ opacity: atOnce || spread.value >= 1 ? 0 : 1 }));
  const fading = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, fading]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color }, whole]} />
        <Animated.View style={[styles.fill, { width: across, height: across, backgroundColor: color }, filling, part]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, borderRadius: Radius.full },
});
