import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { Ease } from '@/constants/animations';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** How long an offer still stands: a line along its foot that draws in to nothing. */
export function TimeLeft({ duration, color }: { /** ms */ duration: number; color: string }) {
  const { reducedMotion } = useAccessibleAnimation();
  const left = useSharedValue(1);
  useEffect(() => {
    if (reducedMotion) return;
    left.value = 1;
    left.value = withTiming(0, { duration, easing: Ease.steady });
    return () => cancelAnimation(left);
  }, [duration, left, reducedMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: left.value }] }));
  if (reducedMotion) return null;
  return (
    <View pointerEvents="none" style={[styles.track, { backgroundColor: alpha(color, Tint.line) }]}>
      <Animated.View style={[styles.line, { backgroundColor: color }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: Stroke.strong },
  line: { ...StyleSheet.absoluteFill, transformOrigin: 'left' },
});
