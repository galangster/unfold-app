import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useKeyboardHeight } from '@/components/methods/kit/useKeyboardHeight';

/**
 * Keeps today's reading in its place while the boxes beside it pass, until they
 * end. `room` is what the window shows of it: a part that doesn't fit, over the
 * keyboard too, scrolls into the window first. With one column it only holds the
 * reading, so folding the phone never starts it over.
 */
export function StaysBeside({ stays, scrollY, column, room, children }: { stays: boolean; scrollY: SharedValue<number>; /** How tall the columns are. */ column: SharedValue<number>; room: number; children: ReactNode }) {
  const tall = useSharedValue(0);
  const seen = room - useKeyboardHeight();
  const place = useAnimatedStyle(() => ({
    transform: [{ translateY: !stays ? 0 : Math.min(Math.max(0, scrollY.value - Math.max(0, tall.value - seen)), Math.max(0, column.value - tall.value)) }],
  }));
  return <Animated.View style={place} onLayout={(event: LayoutChangeEvent) => { tall.value = event.nativeEvent.layout.height; }}>{children}</Animated.View>;
}
