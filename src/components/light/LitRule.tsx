import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { beat } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const RULE = 36;
const TIP = 56;

/** The short rule under a reading's title. It is drawn by a light that then goes out. */
export function LitRule({ gap, drawn: already = false }: {
  /** Space under it. */
  gap: number;
  /** It is there from the start, with no light to draw it. */
  drawn?: boolean;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const still = already || reducedMotion;
  const drawn = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    if (still) {
      drawn.value = 1;
      return;
    }
    drawn.value = 0;
    drawn.value = withDelay(beat(1), withTiming(1, LightMove.ring));
    return () => cancelAnimation(drawn);
  }, [drawn, still]);

  const rule = useAnimatedStyle(() => ({ transform: [{ scaleX: drawn.value }] }));
  const tip = useAnimatedStyle(() => ({
    opacity: interpolate(drawn.value, [0, 0.15, 0.8, 1], [0, 1, 0.8, 0]),
    transform: [{ translateX: drawn.value * RULE - TIP / 2 }],
  }));
  return (
    <View pointerEvents="none" style={[styles.row, { marginBottom: gap }]}>
      <Animated.View style={[styles.tip, tip]}>
        <LightPool width={TIP} color={light} strength={Glowing.sun[mode]} />
      </Animated.View>
      <Animated.View style={[styles.rule, { backgroundColor: colors.accent }, rule]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: Stroke.strong },
  rule: { width: RULE, height: Stroke.strong, borderRadius: Radius.full, transformOrigin: 'left' },
  tip: { position: 'absolute', left: 0, top: (Stroke.strong - TIP) / 2 },
});
