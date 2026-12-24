import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Glowing, LightMove, LightStep } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightPool } from './LightPool';
import { useLightSeen } from './useLightSeen';

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RAYS = 8;
const BOX = 32;
const CENTER = BOX / 2;
const DISC = 5.6;
const RAY_FROM = 9.4;
const RAY_TO = 13;
const RAY_LENGTH = RAY_TO - RAY_FROM;
/** The disc is lit first; the rays follow around it. */
const DISC_SHARE = 0.4;

const angleOf = (index: number) => (index / RAYS) * Math.PI * 2 - Math.PI / 2;
/** Every ray at once, faint, for a sun that is still to be lit. */
const RAY_OUTLINE = Array.from({ length: RAYS }, (_, index) => {
  const angle = angleOf(index);
  const point = (at: number) => `${CENTER + Math.cos(angle) * at} ${CENTER + Math.sin(angle) * at}`;
  return `M${point(RAY_FROM)} L${point(RAY_TO)}`;
}).join(' ');

function Ray({ index, lit, color }: { index: number; lit: SharedValue<number>; color: string }) {
  const angle = angleOf(index);
  const from = DISC_SHARE + (index / RAYS) * (1 - DISC_SHARE - 0.15);
  const animatedProps = useAnimatedProps(() => {
    const out = interpolate(lit.value, [from, from + 0.15], [0, 1], 'clamp');
    return { strokeDashoffset: RAY_LENGTH * (1 - out), strokeOpacity: out === 0 ? 0 : 1 };
  });
  return (
    <AnimatedLine
      x1={CENTER + Math.cos(angle) * RAY_FROM}
      y1={CENTER + Math.sin(angle) * RAY_FROM}
      x2={CENTER + Math.cos(angle) * RAY_TO}
      y2={CENTER + Math.sin(angle) * RAY_TO}
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeDasharray={[RAY_LENGTH, RAY_LENGTH]}
      animatedProps={animatedProps}
    />
  );
}

interface SunMarkProps {
  size: number;
  /** The drawn sun. */
  color: string;
  /** The glow around it; none without it. */
  light?: string;
  mode?: 'dark' | 'light';
  /** A finished day has a full sun. An unfinished one has a faint ring. */
  lit: boolean;
  /** Draw the lighting on first render too. */
  appear?: boolean;
  /** The glow keeps breathing while it is lit. */
  breathes?: boolean;
}

/**
 * The app's sun. When it is lit its disc fills, then its rays come out one after
 * another around it. A sun that was already lit is simply there.
 */
export function SunMark({ size, color, light, mode = 'dark', lit, appear = false, breathes = false }: SunMarkProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  const progress = useSharedValue(lit && !appear ? 1 : 0);
  const breath = useSharedValue(0);
  const wasLit = useRef(lit && !appear);

  useEffect(() => {
    if (wasLit.current === lit) return;
    wasLit.current = lit;
    progress.value = reducedMotion
      ? lit ? 1 : 0
      : withTiming(lit ? 1 : 0, { ...LightMove.kindle, duration: LightMove.kindle.duration + RAYS * LightStep.ray });
  }, [lit, progress, reducedMotion]);

  useEffect(() => {
    if (!breathes || !lit || !seen || reducedMotion) return;
    breath.value = withRepeat(withSequence(withTiming(1, LightMove.breath), withTiming(0, LightMove.breath)), -1);
    return () => {
      cancelAnimation(breath);
      breath.value = withTiming(0, LightMove.release);
    };
  }, [breath, breathes, lit, reducedMotion, seen]);

  const disc = useAnimatedProps(() => {
    const full = interpolate(progress.value, [0, DISC_SHARE], [0, 1], 'clamp');
    return { r: DISC * full, fillOpacity: full };
  });
  const glow = useAnimatedStyle(() => ({
    opacity: progress.value * (0.7 + breath.value * 0.3),
    transform: [{ scale: 0.6 + progress.value * 0.34 + breath.value * 0.06 }],
  }));
  const pool = size * 3;

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {light ? (
        <Animated.View pointerEvents="none" style={[styles.glow, { left: (size - pool) / 2, top: (size - pool) / 2 }, glow]}>
          <LightPool width={pool} color={light} strength={Glowing.mark[mode]} />
        </Animated.View>
      ) : null}
      <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
        <Circle cx={CENTER} cy={CENTER} r={DISC} fill="none" stroke={color} strokeWidth={1.7} />
        <Path d={RAY_OUTLINE} stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeOpacity={0.45} />
        <AnimatedCircle cx={CENTER} cy={CENTER} fill={color} animatedProps={disc} />
        {Array.from({ length: RAYS }, (_, index) => <Ray key={index} index={index} lit={progress} color={color} />)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ glow: { position: 'absolute' } });
