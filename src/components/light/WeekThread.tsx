import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Move } from '@/constants/animations';
import { LightStep } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';

function Link({ order, left, width, color }: { order: number; left: number; width: number; color: string }) {
  const { reducedMotion } = useAccessibleAnimation();
  const drawn = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    drawn.value = reducedMotion ? 1 : withDelay(order * LightStep.day, withTiming(1, Move.arrive));
  }, [drawn, order, reducedMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: drawn.value }] }));
  return <Animated.View style={[styles.link, { left, width, backgroundColor: color }, style]} />;
}

/** A thread that joins one read day to the next, so a week kept reads as one line. */
export function WeekThread({ days, dot }: {
  /** Which days were read, in order. */
  days: readonly boolean[];
  /** A day mark's width. The first and last sit at the edges. */
  dot: number;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const step = days.length > 1 ? (width - dot) / (days.length - 1) : 0;
  return (
    <View pointerEvents="none" style={[styles.row, { height: dot }]} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? days.map((read, index) => (read && days[index + 1] ? (
        <Link key={index} order={index} left={dot / 2 + index * step} width={step} color={colors.accent} />
      ) : null)) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, top: 0, justifyContent: 'center' },
  link: { position: 'absolute', height: Stroke.strong, borderRadius: Radius.full, transformOrigin: 'left' },
});
