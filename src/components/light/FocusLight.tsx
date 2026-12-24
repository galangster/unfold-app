import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha } from '@/components/ui/utils/alpha';
import { FOCUS_RING as RING, LightMove } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useLight } from './useLight';

/** A soft ring of light around the field being written in. */
export function FocusLight({ focused, radius = Corner.field }: { focused: boolean; /** The field's corner. */ radius?: number }) {
  const { light } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const on = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    const to = focused ? 1 : 0;
    on.value = reducedMotion ? to : withTiming(to, focused ? LightMove.gather : LightMove.release);
  }, [focused, on, reducedMotion]);

  const style = useAnimatedStyle(() => ({ opacity: on.value }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: alpha(light, Tint.fill), borderRadius: radius + RING }, style]} />;
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    top: -RING - 1,
    bottom: -RING - 1,
    left: -RING - 1,
    right: -RING - 1,
    borderWidth: RING,
  },
});
