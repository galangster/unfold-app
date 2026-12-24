import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Delay } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { SunMark } from './SunMark';
import { useLight } from './useLight';

const SIZE = 240;
const SUN = 92;
/** Points light in this many groups, so a year moves no more parts than a week. */
const GROUPS = 7;
/** The most points one ring holds before another is begun outside it. */
const RING_HOLDS = 100;
const FIRST_RING = 78;
const RING_GAP = 13;

function pointsFor(days: number) {
  const points: { x: number; y: number }[] = [];
  for (let ring = 0; ring * RING_HOLDS < days; ring += 1) {
    const here = Math.min(RING_HOLDS, days - ring * RING_HOLDS);
    const radius = FIRST_RING + ring * RING_GAP;
    for (let index = 0; index < here; index += 1) {
      const angle = (index / here) * Math.PI * 2 - Math.PI / 2;
      points.push({ x: SIZE / 2 + Math.cos(angle) * radius, y: SIZE / 2 + Math.sin(angle) * radius });
    }
  }
  return points;
}

function Group({ index, clock, points, size, color }: {
  index: number;
  clock: SharedValue<number>;
  points: { x: number; y: number }[];
  size: number;
  color: string;
}) {
  const from = (index / GROUPS) * 0.8;
  // Each group is drawn once and faded as a whole.
  const style = useAnimatedStyle(() => ({ opacity: interpolate(clock.value, [from, from + 0.2], [0, 1], 'clamp') }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={SIZE} height={SIZE}>
        {points.map((point, at) => <Circle key={at} cx={point.x} cy={point.y} r={size} fill={color} />)}
      </Svg>
    </Animated.View>
  );
}

/** A kept streak: the sun, and around it one point of light for every day. */
export function StreakSky({ days }: { days: number }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const clock = useSharedValue(reducedMotion ? 1 : 0);
  const points = pointsFor(days);
  const each = Math.ceil(points.length / GROUPS);
  const size = days <= 14 ? 4 : days <= 30 ? 3 : 1.8;

  useEffect(() => {
    clock.value = reducedMotion ? 1 : withDelay(Delay.md, withTiming(1, LightMove.rise));
    return () => cancelAnimation(clock);
  }, [clock, reducedMotion]);

  return (
    <View style={styles.sky} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: Math.ceil(points.length / each) }, (_, index) => (
        <Group key={index} index={index} clock={clock} points={points.slice(index * each, (index + 1) * each)} size={size} color={light} />
      ))}
      <SunMark size={SUN} color={colors.accent} light={light} mode={mode} lit appear breathes />
    </View>
  );
}

const styles = StyleSheet.create({ sky: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' } });
