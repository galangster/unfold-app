import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Glowing } from '@/constants/light';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/**
 * Day behind a curtain: a line of light under its lower edge that grows as the
 * curtain is lifted. Put it first inside the curtain.
 */
export function DawnEdge({ lift, enough }: {
  /** How far the curtain has moved, in points; up is negative. */
  lift: SharedValue<number>;
  /** The lift that opens it, also negative. */
  enough: number;
}) {
  const { light, mode } = useLight();
  const { width } = useWindowDimensions();
  const wide = width * 2.2;
  const tall = width * 1.5;
  const growing = useAnimatedStyle(() => {
    const share = interpolate(lift.value, [enough, 0], [1, 0], 'clamp');
    return { opacity: 0.5 + share * 0.5, transform: [{ scale: 0.72 + share * 0.5 }] };
  });
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip]}>
      <Animated.View style={[styles.pool, { left: (width - wide) / 2, bottom: -tall / 2 }, growing]}>
        <Breathing>
          <LightPool width={wide} height={tall} color={light} strength={Glowing.passage[mode]} />
        </Breathing>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  pool: { position: 'absolute' },
});
