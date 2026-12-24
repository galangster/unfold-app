import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Delay } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { SunMark } from './SunMark';
import { useLight } from './useLight';

/** The turn from one seed of a sunflower to the next. It never lines up, so the points stay evenly apart. */
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
/** Points light in this many rings, so years move no more parts than a week. */
const RINGS = 8;
/** Past this many the field is full and stays as it is. */
const MOST = 1000;
/** How much of the field the sun keeps for itself, as shares of its radius. */
const SUN_ROOM = 0.34;
const SUN = 0.24;

/** The side a far field is drawn at. Its points are only specks, so a page-sized one is the same drawing scaled up, in one layer. */
const DRAWN_FAR = 360;
const FAR_DOT = 1.8;

interface Point { x: number; y: number }

export function daysOfLight(days: number, size: number, room = (size / 2) * SUN_ROOM): { points: Point[]; dot: number } {
  const count = Math.min(days, MOST);
  const outer = size / 2 - 5;
  const inner = Math.min(room, outer);
  const points = Array.from({ length: count }, (_, index) => {
    const radius = Math.sqrt(inner ** 2 + (outer ** 2 - inner ** 2) * ((index + 0.5) / count));
    const angle = index * GOLDEN_TURN - Math.PI / 2;
    return { x: size / 2 + Math.cos(angle) * radius, y: size / 2 + Math.sin(angle) * radius };
  });
  return { points, dot: Math.max(0.9, Math.min(3.6, (outer / Math.sqrt(count)) * 0.2)) };
}

const Ring = memo(function Ring({ index, clock, points, size, dot, color }: {
  index: number;
  clock: SharedValue<number>;
  points: Point[];
  size: number;
  dot: number;
  color: string;
}) {
  const from = (index / RINGS) * 0.75;
  // Each ring is drawn once, then fades and settles outward as a whole.
  const style = useAnimatedStyle(() => {
    const at = interpolate(clock.value, [from, from + 0.25], [0, 1], 'clamp');
    return { opacity: at, transform: [{ scale: 0.86 + at * 0.14 }] };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size}>
        {points.map((point, at) => <Circle key={at} cx={point.x} cy={point.y} r={dot} fill={color} />)}
      </Svg>
    </Animated.View>
  );
});

/**
 * Every day a reader has read, whenever it was: one point of light each, opening
 * out from the sun the way seeds sit in a sunflower.
 */
export function DaysOfLight({ days, size, room, sun = true, still = false }: {
  days: number;
  size: number;
  /** Keep this far from the middle clear, for the sun or for words. */
  room?: number;
  sun?: boolean;
  /** Already open, such as in a picture that is saved. */
  still?: boolean;
}) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const whole = still || reducedMotion;
  const clock = useSharedValue(whole ? 1 : 0);
  const { points, dot } = daysOfLight(days, size, room);
  const each = Math.max(1, Math.ceil(points.length / RINGS));

  useEffect(() => {
    clock.value = whole ? 1 : withDelay(Delay.md, withTiming(1, LightMove.rise));
    return () => cancelAnimation(clock);
  }, [clock, whole]);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.field, { width: size, height: size }]}
    >
      {Array.from({ length: Math.ceil(points.length / each) }, (_, index) => (
        <Ring key={index} index={index} clock={clock} points={points.slice(index * each, (index + 1) * each)} size={size} dot={dot} color={light} />
      ))}
      {sun ? <SunMark size={size * SUN} color={colors.accent} light={light} mode={mode} lit={days > 0} appear={!whole} breathes={!still} /> : null}
    </View>
  );
}

/** The same days as far stars, for behind a page. The words keep `room` around the middle to themselves. */
export const FarDays = memo(function FarDays({ days, size, room }: { days: number; size: number; room: number }) {
  const { light } = useLight();
  const grow = Math.max(1, size / DRAWN_FAR);
  const drawn = size / grow;
  const { points, dot } = daysOfLight(days, drawn, room / grow);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.field, { width: size, height: size }]}>
      <View style={{ width: drawn, height: drawn, transform: [{ scale: grow }] }}>
        <Svg width={drawn} height={drawn}>
          {points.map((point, at) => <Circle key={at} cx={point.x} cy={point.y} r={Math.min(dot, FAR_DOT / grow)} fill={light} />)}
        </Svg>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({ field: { alignItems: 'center', justifyContent: 'center' } });
