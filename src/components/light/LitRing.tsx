import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { LightMove } from '@/constants/light';
import { Stroke } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useTheme } from '@/lib/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const GAP = 3;

/** A ring drawn around a face once today's reading is done. */
export function LitRing({ size, lit }: { /** The face's width. */ size: number; lit: boolean }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const box = size + (GAP + Stroke.ring) * 2;
  const radius = (box - Stroke.ring) / 2;
  const length = Math.PI * 2 * radius;
  const drawn = useSharedValue(lit ? 1 : 0);
  const was = useRef(lit);

  useEffect(() => {
    if (was.current === lit) return;
    was.current = lit;
    drawn.value = reducedMotion ? (lit ? 1 : 0) : withTiming(lit ? 1 : 0, LightMove.travel);
  }, [drawn, lit, reducedMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - drawn.value),
    strokeOpacity: drawn.value === 0 ? 0 : 1,
  }));
  return (
    <Svg width={box} height={box} pointerEvents="none" style={[styles.ring, { left: (size - box) / 2, top: (size - box) / 2 }]}>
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
        animatedProps={animatedProps}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({ ring: { position: 'absolute' } });
