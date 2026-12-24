import { useEffect } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Move } from '@/constants/animations';
import { Stroke } from '@/constants/spacing';

/** The ring that closes around a chosen page or font. It never moves what it surrounds. */
export function ChosenRing({ chosen, color, style }: { chosen: boolean; color: string; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const shown = useSharedValue(chosen ? 1 : 0);

  useEffect(() => {
    const to = chosen ? 1 : 0;
    shown.value = reducedMotion ? to : withTiming(to, chosen ? Move.arrive : Move.leave);
  }, [chosen, reducedMotion, shown]);

  const ring = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: color }, style, ring]} />;
}

const styles = StyleSheet.create({ ring: { borderWidth: Stroke.ring } });
