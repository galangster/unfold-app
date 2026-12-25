import type { ViewStyle } from 'react-native';

/**
 * What a touchable part shows a trackpad or mouse. On an iPad the pointer takes
 * the part's own shape and lights it, as Apple's buttons do; on a finger it does nothing.
 */
export function pointerStyle(disabled?: boolean | null): ViewStyle | undefined {
  return disabled ? undefined : POINTS;
}

const POINTS: ViewStyle = { cursor: 'pointer' };
