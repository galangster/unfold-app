import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { Ease, Loop } from '@/constants/animations';
import { Corner } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { useLightSeen } from './useLightSeen';

export interface LineToCome {
  width: DimensionValue;
  height: number;
  /** Space under it. */
  gap?: number;
  /** A line that will be in the accent, such as a reference. */
  accent?: boolean;
}

/** How many lines the light covers at once. */
const REACH = 3;

function Line({ line, index, count, at }: { line: LineToCome; index: number; count: number; at: SharedValue<number> }) {
  const { colors } = useTheme();
  const lit = useAnimatedStyle(() => {
    // It starts above the first line and leaves under the last, so the page rests between two passes.
    const light = at.value * (count + REACH * 2) - REACH;
    return { opacity: Math.max(0, 1 - Math.abs(light - index) / REACH) };
  });
  return (
    <View style={[styles.line, { width: line.width, height: line.height, marginBottom: line.gap, backgroundColor: line.accent ? alpha(colors.accent, Tint.fill) : alpha(colors.text, Tint.fill) }]}>
      <Animated.View testID="line-light" style={[StyleSheet.absoluteFill, { backgroundColor: alpha(colors.accent, Tint.line) }, lit]} />
    </View>
  );
}

/** The shape of words that are on their way, with light passing down them as an eye would read. */
export function LinesToCome({ lines }: { lines: readonly LineToCome[] }) {
  const { reducedMotion } = useAccessibleAnimation();
  const moves = useLightSeen() && !reducedMotion;
  const at = useSharedValue(0);

  useEffect(() => {
    if (!moves) {
      at.value = 0;
      return;
    }
    at.value = 0;
    at.value = withRepeat(withTiming(1, { duration: Loop.float, easing: Ease.steady }), -1);
    return () => cancelAnimation(at);
  }, [at, moves]);

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {lines.map((line, index) => <Line key={index} line={line} index={index} count={lines.length} at={at} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { borderRadius: Corner.badge, overflow: 'hidden' },
});
