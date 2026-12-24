import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Move } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/**
 * A lit line that marks one place in a row. When the place changes, its front
 * edge leaves first and its back edge follows, so it stretches across and
 * settles; the light it casts goes with it. A new width puts it in place.
 */
export function TravelingLine({ x, width, thickness = 2, reach, casts, color }: {
  x: number;
  width: number;
  thickness?: number;
  /** How far its light falls. */
  reach: number;
  /** Which way the light falls from the line. */
  casts: 'up' | 'down';
  color: string;
}) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const left = useSharedValue(x);
  const right = useSharedValue(x + width);
  const placed = useRef({ x, width });

  useEffect(() => {
    const before = placed.current;
    placed.current = { x, width };
    if (before.x === x && before.width === width) return;
    if (before.width !== width || before.width === 0 || reducedMotion) {
      left.value = x;
      right.value = x + width;
      return;
    }
    const forward = x > before.x;
    left.value = withTiming(x, forward ? LightMove.gather : Move.arrive);
    right.value = withTiming(x + width, forward ? Move.arrive : LightMove.gather);
  }, [left, reducedMotion, right, width, x]);

  const line = useAnimatedStyle(() => ({
    transform: [
      { translateX: (left.value + right.value) / 2 - width / 2 },
      { scaleX: width > 0 ? (right.value - left.value) / width : 1 },
    ],
  }));
  const cast = useAnimatedStyle(() => ({ transform: [{ translateX: (left.value + right.value) / 2 - width / 2 }] }));

  if (width <= 0) return null;
  const edge = casts === 'up' ? { bottom: 0 } : { top: 0 };
  return (
    <>
      <View pointerEvents="none" style={[styles.reach, { height: reach }, edge]}>
        <Animated.View style={[styles.at, casts === 'up' ? { bottom: -reach } : { top: -reach }, cast]}>
          <LightPool width={width} height={reach * 2} color={light} strength={Glowing.tab[mode]} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" style={[styles.at, edge, { width, height: thickness, backgroundColor: color }, styles.round, line]} />
    </>
  );
}

const styles = StyleSheet.create({
  reach: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  at: { position: 'absolute', left: 0 },
  round: { borderRadius: Radius.full },
});
