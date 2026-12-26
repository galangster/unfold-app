/**
 * ThinkingDots — where a reply is about to begin. Three small lights breathe
 * in turn, the same three the companion comes apart into while it thinks.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Ease, Loop } from '@/constants/animations';
import { Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { PlaceOfThought, usePlaceOfThought } from './ThinksInPlace';

const DOTS = [0, 1, 2] as const;
const DOT = Spacing['1.5'];
/** How far through the breath each dot follows the one before it. */
const FOLLOW = 0.16;
const REST = 0.3;

function Dot({ place, breath, color }: { place: number; breath: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const lift = Math.max(0, Math.sin((breath.value - place * FOLLOW) * Math.PI * 2));
    return { opacity: REST + lift * (1 - REST), transform: [{ translateY: -lift * 3 }, { scale: 0.85 + lift * 0.15 }] };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

export function ThinkingDots({ moving, testID }: { moving: boolean; testID?: string }) {
  const { colors } = useTheme();
  const breath = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const thought = usePlaceOfThought();

  useEffect(() => {
    if (!moving || reducedMotion || thought) return;
    breath.value = 0;
    breath.value = withRepeat(withTiming(1, { duration: Loop.breath, easing: Ease.steady }), -1);
    return () => cancelAnimation(breath);
  }, [breath, moving, reducedMotion, thought]);

  // The companion itself comes to think here.
  if (thought) return <View testID={testID}><PlaceOfThought {...thought} height={styles.row.height} /></View>;
  return (
    <View testID={testID} style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {DOTS.map((place) => <Dot key={place} place={place} breath={breath} color={colors.accent} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  // As tall as the first line of the reply, so the words arrive in its place.
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1.5'], height: Leading[26] },
  dot: { width: DOT, height: DOT, borderRadius: Radius.full },
});
