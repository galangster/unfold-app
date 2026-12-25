import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { alpha } from '@/components/ui/utils/alpha';
import { Ease } from '@/constants/animations';
import { Glowing, SECOND } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';
import { LightPool } from './LightPool';
import { useLight } from './useLight';
import { useLightSeen } from './useLightSeen';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const GLOW = 52;
const HEART = 7;

/** The time that is left, as a ring that draws in with a small light at its end. */
export function TimeRing({ left, size, children }: { /** The share of the time that is left, told every second. */ left: number; size: number; children: ReactNode }) {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const glides = useLightSeen() && !reducedMotion;
  const share = Math.max(0, Math.min(1, left));
  const shown = useSharedValue(share);
  const box = size + GLOW;
  const radius = (size - Stroke.ring) / 2;
  const length = Math.PI * 2 * radius;

  useEffect(() => {
    shown.value = !glides ? share : withTiming(share, { duration: SECOND, easing: Ease.steady });
    return () => cancelAnimation(shown);
  }, [glides, share, shown]);

  const ring = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - shown.value) }));
  const end = useAnimatedStyle(() => ({ transform: [{ rotate: `${shown.value * 360}deg` }] }));

  return (
    <View style={[styles.box, { width: box, height: box }]}>
      <Svg width={box} height={box} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Circle cx={box / 2} cy={box / 2} r={radius} fill="none" stroke={alpha(colors.text, Tint.fill)} strokeWidth={Stroke.ring} />
        <AnimatedCircle
          cx={box / 2}
          cy={box / 2}
          r={radius}
          fill="none"
          stroke={colors.accent}
          strokeWidth={Stroke.ring}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          transform={`rotate(-90 ${box / 2} ${box / 2})`}
          animatedProps={ring}
        />
      </Svg>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.hand, end]}>
        <View style={[styles.glow, { top: box / 2 - radius - GLOW / 2 }]}><LightPool width={GLOW} color={light} strength={Glowing.mark[mode]} /></View>
        <View style={[styles.heart, { top: box / 2 - radius - HEART / 2, backgroundColor: colors.accent }]} />
      </Animated.View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  hand: { alignItems: 'center' },
  glow: { position: 'absolute' },
  heart: { position: 'absolute', width: HEART, height: HEART, borderRadius: Radius.full },
});
