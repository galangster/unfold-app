/**
 * Unfold Design System — PressFade
 * A touchable that only dims under the finger. For full-width rows, tabs and
 * number grids, where shrinking would pull the edges away from the page.
 * Everything smaller uses `PressScale`, or a finished part such as `Button`.
 */

import React, { type Ref } from 'react';
import { TouchableOpacity, type TouchableOpacityProps, type View } from 'react-native';
import { PressOpacity } from '@/constants/spacing';

export function PressFade({ activeOpacity = PressOpacity.default, ...rest }: TouchableOpacityProps & { ref?: Ref<View> }) {
  return <TouchableOpacity activeOpacity={activeOpacity} {...rest} />;
}
