import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Dawn, Travel } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { ceremonyPart } from './useCeremony';

export type DawnKind = keyof typeof Dawn;

/** How long a page of `count` parts takes to arrive (ms). The length to give `useCeremony`. */
export function dawnLength(kind: DawnKind, count: number): number {
  const { start, each, lasts } = Dawn[kind];
  return start + each * Math.max(0, count - 1) + lasts;
}

interface InTurnProps {
  /** The page's clock, from `useCeremony`. */
  clock: SharedValue<number>;
  /** Its turn, from the top of the page. */
  turn: number;
  kind?: DawnKind;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * One part of a page, rising into the light in its turn. Every part reads the
 * same clock, so a tap completes the whole page together. It can be tapped and
 * read by VoiceOver from the first frame.
 */
export function InTurn({ clock, turn, kind = 'usual', children, style }: InTurnProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const { start, each, lasts } = Dawn[kind];
  const offset = reducedMotion ? 0 : Travel.rise;
  const rising = useAnimatedStyle(() => {
    const come = ceremonyPart(clock.value, start + each * turn, lasts);
    return { opacity: come, transform: [{ translateY: (1 - come) * offset }] };
  });
  return <Animated.View style={[style, rising]}>{children}</Animated.View>;
}
