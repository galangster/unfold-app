import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Hold } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** How much of what is around the words stays while they are being written. */
const HUSHED = 0.3;

/**
 * Whether the reader is in the middle of writing: from the first letter until a
 * pause, or until the keyboard goes away. Call `wrote` for every change.
 */
export function useStillness() {
  const [writing, setWriting] = useState(false);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settle = useCallback(() => {
    clearTimeout(pause.current);
    setWriting(false);
  }, []);
  const wrote = useCallback(() => {
    clearTimeout(pause.current);
    pause.current = setTimeout(settle, Hold.pause);
    setWriting(true);
  }, [settle]);
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', settle);
    return () => {
      hidden?.remove?.();
      clearTimeout(pause.current);
    };
  }, [settle]);
  return { writing, wrote };
}

/** What is around the words steps back while they are being written. It still works when touched. */
export function Hush({ quiet, children }: { quiet: boolean; children: ReactNode }) {
  const { reducedMotion } = useAccessibleAnimation();
  const shown = useSharedValue(1);
  useEffect(() => {
    shown.value = withTiming(quiet && !reducedMotion ? HUSHED : 1, quiet ? LightMove.pass : LightMove.gather);
  }, [quiet, reducedMotion, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
