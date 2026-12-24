import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { Beats, Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';

const CORE = 150;
/** On a wide window the light stays this size, so it never reaches the words under it. */
const WIDEST = 670;

function Ring({ index, clock, color, size }: { index: number; clock: SharedValue<number>; color: string; size: number }) {
  const style = useAnimatedStyle(() => {
    const at = interpolate(clock.value, [index * 0.18, 0.64 + index * 0.18], [0, 1], 'clamp');
    return { opacity: at === 0 ? 0 : 0.5 * (1 - at) ** 1.5, transform: [{ scale: 0.12 + at * 0.88 }] };
  });
  return <Animated.View style={[styles.ring, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderColor: color }, style]} />;
}

/**
 * The end of a day's reading. The light under the reader's finger leaves the
 * button, travels up the page and becomes the sun of the day just finished;
 * then it sends out three rings and breathes. Under Reduce Motion the sun is
 * already up.
 */
export function RisingSun({ from, at = REST_PLACE }: {
  /** Where the finger was, in window points. Without it the sun comes from under the page. */
  from?: { x: number; y: number } | null;
  /** Where it comes to rest, as a share of the page. */
  at?: { x: number; y: number };
}) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  const { width, height } = useWindowDimensions();
  const up = useSharedValue(reducedMotion ? 1 : 0);
  const rings = useSharedValue(0);
  const breath = useSharedValue(0);
  const startX = from?.x ?? width * at.x;
  const startY = from?.y ?? height * 1.1;
  const halo = Math.min(WIDEST, Math.min(width, height) * 1.7);

  useEffect(() => {
    if (reducedMotion) {
      up.value = 1;
      return;
    }
    up.value = withTiming(1, LightMove.rise);
    rings.value = withDelay(Beats.rings, withTiming(1, { ...LightMove.ring, duration: LightMove.ring.duration * 2 }));
    return () => {
      cancelAnimation(up);
      cancelAnimation(rings);
    };
  }, [reducedMotion, rings, up]);

  useEffect(() => {
    if (reducedMotion || !seen) return;
    breath.value = withDelay(LightMove.rise.duration, withRepeat(withSequence(withTiming(1, LightMove.breath), withTiming(0, LightMove.breath)), -1));
    return () => {
      cancelAnimation(breath);
      breath.value = withTiming(0, LightMove.release);
    };
  }, [breath, reducedMotion, seen]);

  const travel = useAnimatedStyle(() => {
    // The path bows a little, as the sun's does.
    const bow = Math.sin(up.value * Math.PI) * width * 0.06;
    return {
      transform: [
        { translateX: startX + (at.x * width - startX) * up.value + bow },
        { translateY: startY + (at.y * height - startY) * up.value },
      ],
    };
  });
  const haloStyle = useAnimatedStyle(() => ({
    opacity: interpolate(up.value, [0, 0.15, 1], [0, 0.55, 0.86]) + breath.value * 0.14,
    transform: [{ scale: 0.2 + up.value * 0.76 + breath.value * 0.04 }],
  }));
  const coreStyle = useAnimatedStyle(() => ({
    opacity: interpolate(up.value, [0, 0.1, 1], [0, 1, 0.9]),
    transform: [{ scale: 0.35 + up.value * 0.65 }],
  }));

  return (
    <View
      testID="rising-sun"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.clip]}
    >
      <Animated.View style={[styles.point, travel]}>
        <Animated.View style={[styles.point, { left: -halo / 2, top: -halo / 2 }, haloStyle]}>
          <LightPool width={halo} color={light} strength={Glowing.sun[mode]} />
        </Animated.View>
        <Animated.View style={[styles.point, { left: -CORE / 2, top: -CORE / 2 }, coreStyle]}>
          <LightPool width={CORE} color={light} strength={1} />
        </Animated.View>
        {reducedMotion ? null : RINGS.map((index) => <Ring key={index} index={index} clock={rings} color={light} size={halo * 0.9} />)}
      </Animated.View>
    </View>
  );
}

const RINGS = [0, 1, 2];
const REST_PLACE = { x: 0.5, y: 0.24 };

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  point: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', left: 0, top: 0, borderRadius: Radius.full, borderWidth: Stroke.line },
});
