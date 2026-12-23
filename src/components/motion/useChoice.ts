import { useEffect, useRef } from 'react';
import { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Passage } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

interface ChoiceColors {
  /** [resting, chosen] */
  background: readonly [string, string];
  border: readonly [string, string];
}

/**
 * An option taking hold. `chosen` runs from 0 to 1, `surfaceStyle` carries the
 * fill and the edge with it, and `markStyle` grows a mark from its center.
 * Choosing again halfway turns it around from where it is.
 *
 * Under Reduce Motion the colors still fade, and the mark fades without growing.
 */
export function useChoice(selected: boolean, { background, border }: ChoiceColors) {
  const { reducedMotion } = useAccessibleAnimation();
  const chosen = useSharedValue(selected ? 1 : 0);
  const was = useRef(selected);

  useEffect(() => {
    if (was.current === selected) return;
    was.current = selected;
    chosen.value = withTiming(selected ? 1 : 0, reducedMotion ? Passage.still : Passage.touch);
  }, [chosen, reducedMotion, selected]);

  const [restFill, chosenFill] = background;
  const [restEdge, chosenEdge] = border;
  const surfaceStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(chosen.value, [0, 1], [restFill, chosenFill]),
    borderColor: interpolateColor(chosen.value, [0, 1], [restEdge, chosenEdge]),
  }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: chosen.value,
    transform: [{ scale: reducedMotion ? 1 : 0.4 + chosen.value * 0.6 }],
  }));

  return { chosen, surfaceStyle, markStyle };
}
