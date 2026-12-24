import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  measure, runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const SIZE = Spacing['2'];
const POOL = SIZE * 5;
/** A part is being read once it is this far up the page. */
const READING_LINE = 0.72;

/**
 * A small light beside each part of a longer reading. It comes on as the reader
 * gets there and stays on, so the way already gone is lit behind them.
 */
export function ReadingStar({ scroll }: { scroll: SharedValue<number> }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const { height } = useWindowDimensions();
  const place = useAnimatedRef<View>();
  const [ready, setReady] = useState(false);
  const [reached, setReached] = useState(false);
  const lit = useSharedValue(0);

  useAnimatedReaction(
    () => {
      // Reads the scroll so it runs again as the page moves.
      const moved = scroll.value;
      if (!ready || reached) return reached;
      const at = measure(place);
      return at !== null && moved >= 0 && at.pageY < height * READING_LINE;
    },
    (now, before) => { if (now && !before) runOnJS(setReached)(true); },
    [ready, reached, height],
  );
  useEffect(() => {
    if (reached) lit.value = reducedMotion ? 1 : withTiming(1, LightMove.kindle);
  }, [lit, reached, reducedMotion]);

  const on = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.4 + lit.value * 0.6 }] }));
  return (
    <View
      ref={place}
      collapsable={false}
      onLayout={() => setReady(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.ring, { borderColor: colors.textSubtle }]}
    >
      <Animated.View pointerEvents="none" style={[styles.pool, on]}>
        <LightPool width={POOL} color={light} strength={Glowing.mark[mode]} />
      </Animated.View>
      <Animated.View style={[styles.dot, { backgroundColor: colors.accent }, on]} />
    </View>
  );
}

const INNER = SIZE - Stroke.line * 2;

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, borderRadius: Radius.full, borderWidth: Stroke.line },
  pool: { position: 'absolute', left: (INNER - POOL) / 2, top: (INNER - POOL) / 2 },
  dot: { position: 'absolute', left: -Stroke.line, top: -Stroke.line, width: SIZE, height: SIZE, borderRadius: Radius.full },
});
