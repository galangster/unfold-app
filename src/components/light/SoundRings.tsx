import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Size, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';

/** One ring's whole journey, and the time between two rings. */
const JOURNEY = LightMove.breath.duration;

function Ring({ index, color }: { index: number; color: string }) {
  const at = useSharedValue(0);
  useEffect(() => {
    at.value = withDelay((index * JOURNEY) / 2, withRepeat(withTiming(1, { duration: JOURNEY, easing: Ease.drift }), -1));
    return () => cancelAnimation(at);
  }, [at, index]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [0, 0.15, 1], [0, 0.55, 0]),
    transform: [{ scale: 0.45 + at.value * 0.55 }],
  }));
  return <Animated.View style={[styles.ring, { borderColor: color }, style]} />;
}

/** Quiet rings going out from the music button while music plays. */
export function SoundRings({ playing }: { playing: boolean }) {
  const { light } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  if (!playing || !seen || reducedMotion) return null;
  return (
    <View pointerEvents="none" style={styles.box}>
      <Ring index={0} color={light} />
      <Ring index={1} color={light} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: Size.touch, height: Size.touch, borderRadius: Radius.full, borderWidth: Stroke.line },
});
