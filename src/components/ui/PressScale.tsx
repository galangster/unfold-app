/**
 * Unfold Design System — press feedback
 * A touchable that gives slightly under the finger. It answers on touch down,
 * not on release, and returns if the finger drags away.
 *
 * Under reduced motion only the opacity changes.
 */

import React, { type Ref } from 'react';
import { StyleProp, TouchableOpacity, TouchableOpacityProps, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { PRESS_SCALE, Move } from '@/constants/animations';
import { PressOpacity } from '@/constants/spacing';
import { pointerStyle } from './utils/pointer';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

export function PressScale({ activeOpacity = PressOpacity.default, onPressIn, onPressOut, style, ...rest }: TouchableOpacityProps & { ref?: Ref<View> }) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedTouchable
      {...rest}
      activeOpacity={activeOpacity}
      onPressIn={(event) => {
        if (!reducedMotion) {
          scale.value = withTiming(PRESS_SCALE, Move.answer);
        }
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.value = reducedMotion ? 1 : withTiming(1, Move.leave);
        onPressOut?.(event);
      }}
      style={[pointerStyle(rest.disabled), style as StyleProp<ViewStyle>, pressStyle]}
    />
  );
}
