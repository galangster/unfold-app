/**
 * Unfold Design System — PressFade
 * A touchable that only dims under the finger. For full-width rows, tabs and
 * number grids, where shrinking would pull the edges away from the page.
 * Everything smaller uses `PressScale`, or a finished part such as `Button`.
 */

import React, { type Ref } from 'react';
import { TouchableOpacity, type TouchableOpacityProps, type View } from 'react-native';
import { PressOpacity } from '@/constants/spacing';
import { pointerStyle } from './utils/pointer';

type PressFadeProps = TouchableOpacityProps & {
  ref?: Ref<View>;
  /** Set when it fills a page or the space around a sheet, so that a pointer resting there lights nothing. */
  surface?: boolean;
};

export function PressFade({ activeOpacity = PressOpacity.default, surface = false, style, ...rest }: PressFadeProps) {
  return <TouchableOpacity activeOpacity={activeOpacity} {...rest} style={[pointerStyle(surface || rest.disabled), style]} />;
}
