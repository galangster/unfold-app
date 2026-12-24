import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Fixed } from '@/constants/colors';
import { LightMove, Sheen } from '@/constants/light';
import { alpha } from '@/components/ui/utils/alpha';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLight } from './useLight';

/** The band's width, as a share of what it passes over. */
const BAND = 0.6;

/**
 * A band of light passing once over a surface, left to right: something here
 * has just become ready. Change `playKey` to send another. Under Reduce Motion
 * nothing passes.
 */
export function LightPass({ playKey, color = Fixed.white, strength, delay = 0, radius = 0 }: {
  /** Nothing passes while this is null. */
  playKey: string | number | null;
  /** White, for a filled control, unless given. */
  color?: string;
  strength?: number;
  delay?: number;
  radius?: number;
}) {
  const { mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const [width, setWidth] = useState(0);
  const at = useSharedValue(0);
  const ready = width > 0;

  useEffect(() => {
    if (playKey === null || reducedMotion || !ready) return;
    at.value = 0;
    at.value = withDelay(delay, withTiming(1, LightMove.pass));
    return () => {
      cancelAnimation(at);
      at.value = 0;
    };
  }, [at, delay, playKey, ready, reducedMotion]);

  const band = width * BAND;
  const moving = useAnimatedStyle(() => ({
    opacity: at.value > 0 && at.value < 1 ? 1 : 0,
    transform: [{ translateX: -band + at.value * (width + band) }, { skewX: '-14deg' }],
  }));

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]}
    >
      <Animated.View style={[styles.band, { width: band }, moving]}>
        <LinearGradient
          colors={[alpha(color, 0), alpha(color, strength ?? Sheen.pass[mode]), alpha(color, 0)]}
          start={START}
          end={END}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const START = { x: 0, y: 0.5 };
const END = { x: 1, y: 0.5 };

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0 },
});
