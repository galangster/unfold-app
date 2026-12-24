import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Delay } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { LightMove } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { Breathing } from './Breathing';
import { SunMark } from './SunMark';
import { useLight } from './useLight';

const SIZE = 240;
const SUN = 92;
/** Points light in this many groups, so a year moves no more parts than a week. */
const GROUPS = 7;
/** The most points one ring holds before another is begun outside it. */
const RING_HOLDS = 100;
/** Where one ring stands, and where the first and last of several do. */
const ONE_RING = 104;
const INNER_RING = 78;
const OUTER_RING = 112;
const RING_GAP = 13;

type Point = { x: number; y: number };

function placesFor(days: number) {
  const places: Point[] = [];
  const rings = Math.ceil(days / RING_HOLDS);
  const gap = Math.min(RING_GAP, (OUTER_RING - INNER_RING) / Math.max(1, rings - 1));
  for (let ring = 0; ring < rings; ring += 1) {
    const here = Math.min(RING_HOLDS, days - ring * RING_HOLDS);
    const radius = rings === 1 ? ONE_RING : INNER_RING + ring * gap;
    for (let index = 0; index < here; index += 1) {
      const angle = (index / here) * Math.PI * 2 - Math.PI / 2;
      places.push({ x: SIZE / 2 + Math.cos(angle) * radius, y: SIZE / 2 + Math.sin(angle) * radius });
    }
  }
  return places;
}

function Group({ index, clock, points, size, color }: {
  index: number;
  clock: SharedValue<number>;
  points: Point[];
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

/** The empty place the next reading will fill. It breathes while that reading is still to be done today. */
function NextPlace({ at, size, color, still }: { at: Point; size: number; color: string; still: boolean }) {
  // It stands out from the day it will become. Between small, close days it stays smaller and swells less.
  const close = size < 2;
  const box = (size + (close ? 1.5 : 3)) * 2;
  return (
    <Breathing from={0.35} grow={close ? 0.05 : 0.25} still={still} style={[styles.next, { left: at.x - box / 2, top: at.y - box / 2 }]}>
      <View style={[styles.empty, { width: box, height: box, borderColor: color }]} />
    </Breathing>
  );
}

interface StreakSkyProps {
  days: number;
  /**
   * The day this streak is on its way to. The ring then has a place for every
   * day up to it, lit as far as the streak has come.
   */
  toward?: number;
  /** Today's reading is still to be done. */
  waits?: boolean;
}

/** A kept streak: the sun, and around it one point of light for every day. */
export function StreakSky({ days, toward, waits = false }: StreakSkyProps) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const clock = useSharedValue(reducedMotion ? 1 : 0);
  const around = toward ?? days;
  const places = placesFor(around);
  const points = places.slice(0, days);
  const each = Math.max(1, Math.ceil(points.length / GROUPS));
  const size = around <= 14 ? 4 : around <= 30 ? 3 : 1.8;

  useEffect(() => {
    clock.value = reducedMotion ? 1 : withDelay(Delay.md, withTiming(1, LightMove.rise));
    return () => cancelAnimation(clock);
  }, [clock, reducedMotion]);

  return (
    <View style={styles.sky} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        {places.slice(days + 1).map((place, index) => <Circle key={index} cx={place.x} cy={place.y} r={size} fill={colors.text} fillOpacity={Tint.firm} />)}
      </Svg>
      {Array.from({ length: Math.ceil(points.length / each) }, (_, index) => (
        <Group key={index} index={index} clock={clock} points={points.slice(index * each, (index + 1) * each)} size={size} color={light} />
      ))}
      {places[days] ? <NextPlace at={places[days]} size={size} color={light} still={!waits} /> : null}
      <SunMark size={SUN} color={colors.accent} light={light} mode={mode} lit={days > 0} appear breathes />
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  next: { position: 'absolute' },
  empty: { borderRadius: Radius.full, borderWidth: Stroke.strong },
});
