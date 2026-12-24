/**
 * Unfold Design System — GesturePressFade
 * `PressFade` with the press handled by the gesture library. On You, in
 * Settings and on the Premium pages the plain one can lose its taps, so rows
 * and links there use this one.
 */

import React, { type ComponentProps } from 'react';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { PressOpacity } from '@/constants/spacing';

export function GesturePressFade({ activeOpacity = PressOpacity.default, ...rest }: ComponentProps<typeof TouchableOpacity>) {
  return <TouchableOpacity activeOpacity={activeOpacity} {...rest} />;
}
