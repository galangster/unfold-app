import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Move } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { Caught } from './Caught';

const SIZE = 20;
const DOT = 7;

/** The mark of a single choice. It fills from its center, and the light it catches fades. */
export function RadioMark({ selected }: { selected: boolean }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const full = useSharedValue(selected ? 1 : 0);
  const was = useRef(selected);

  useEffect(() => {
    if (was.current === selected) return;
    was.current = selected;
    if (reducedMotion) {
      full.value = selected ? 1 : 0;
      return;
    }
    full.value = withTiming(selected ? 1 : 0, selected ? LightMove.gather : Move.leave);
  }, [full, reducedMotion, selected]);

  const disc = useAnimatedStyle(() => ({ opacity: full.value, transform: [{ scale: 0.4 + full.value * 0.6 }] }));

  return (
    <View pointerEvents="none" style={[styles.ring, { borderColor: selected ? colors.accent : colors.border }]}>
      <Caught on={selected} size={SIZE} />
      <Animated.View style={[styles.disc, { backgroundColor: colors.accent }, disc]}>
        <View style={[styles.dot, { backgroundColor: colors.background }]} />
      </Animated.View>
    </View>
  );
}

const INNER = SIZE - Stroke.ring * 2;

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, borderRadius: Radius.full, borderWidth: Stroke.ring, alignItems: 'center', justifyContent: 'center' },
  disc: { width: INNER, height: INNER, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: Radius.full },
});
