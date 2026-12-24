import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { Touch } from '@/lib/haptics';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/**
 * Something was finished or kept: a disc fills with light, a check is drawn on
 * it, and one ring of light goes out. It plays when `visible` turns true, with
 * one soft vibration as it fills.
 */
export function Kindled({ visible, size = 28, onLit, haptic = true }: {
  visible: boolean;
  size?: number;
  /** The mark is full. */
  onLit?: () => void;
  haptic?: boolean;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const full = useSharedValue(0);
  const ring = useSharedValue(0);
  const heard = useRef(onLit);
  useEffect(() => { heard.current = onLit; });

  useEffect(() => {
    if (!visible) {
      full.value = 0;
      ring.value = 0;
      return;
    }
    if (haptic) void Touch.soft();
    if (reducedMotion) {
      full.value = 1;
      heard.current?.();
      return;
    }
    full.value = withTiming(1, LightMove.kindle);
    ring.value = withTiming(1, LightMove.ring);
    const timer = setTimeout(() => heard.current?.(), LightMove.kindle.duration);
    return () => {
      clearTimeout(timer);
      cancelAnimation(full);
      cancelAnimation(ring);
    };
  }, [full, haptic, reducedMotion, ring, visible]);

  const disc = useAnimatedStyle(() => ({ opacity: full.value, transform: [{ scale: 0.6 + full.value * 0.4 }] }));
  const out = useAnimatedStyle(() => ({
    opacity: interpolate(ring.value, [0, 0.1, 1], [0, 0.7, 0]),
    transform: [{ scale: 0.8 + ring.value * 1.2 }],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: interpolate(ring.value, [0, 0.25, 1], [0, 1, reducedMotion ? 0 : 0.35]) }));
  const pool = size * 3.4;

  if (!visible) return null;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View pointerEvents="none" style={[styles.over, { left: (size - pool) / 2, top: (size - pool) / 2 }, glow]}>
        <LightPool width={pool} color={light} strength={Glowing.mark[mode]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: light }, out]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.disc, { backgroundColor: colors.accent }, disc]}>
        <DrawnCheck visible playKey={1} color={colors.contrastText ?? colors.background} size={size * 0.58} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  over: { position: 'absolute' },
  ring: { borderRadius: Radius.full, borderWidth: Stroke.strong },
  disc: { borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
});
