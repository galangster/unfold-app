import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { LightPool } from '@/components/light/LightPool';
import { MarkGlow } from '@/components/light/MarkGlow';
import { useLight } from '@/components/light/useLight';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { Ease, Loop, Narrative } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { Stroke } from '@/constants/spacing';
import { Veil } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

const RINGS = [0, 1, 2] as const;
const NO_WORDS: readonly string[] = [];

function Ripple({ color, size, index, moving }: {
  color: string;
  size: number;
  index: number;
  moving: boolean;
}) {
  const phase = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(phase);
    phase.value = 0;
    if (!moving) return;

    phase.value = withDelay(index * (Loop.float / 3), withRepeat(
      withTiming(1, { duration: Loop.float, easing: Ease.out }),
      -1,
      false,
    ));
    return () => cancelAnimation(phase);
  }, [moving, index, phase]);

  const motionStyle = useAnimatedStyle(() => ({
    opacity: moving ? interpolate(phase.value, [0, 0.2, 1], [0, 0.5, 0]) : 0.22 - index * 0.05,
    transform: [{ scale: moving ? interpolate(phase.value, [0, 1], [0.25, 1]) : 0.45 + index * 0.25 }],
  }));

  return (
    <Animated.View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }, motionStyle]}
    />
  );
}

/** One thing the reader said, rising into the light. It is gone before the brightest part, so it can always be read. */
function RisingWord({ word, from }: { word: string; from: number }) {
  const { colors } = useTheme();
  const risen = useSharedValue(0);

  useEffect(() => {
    risen.value = withTiming(1, { duration: Loop.tide, easing: Ease.loop });
    return () => cancelAnimation(risen);
  }, [risen]);

  const rising = useAnimatedStyle(() => ({
    opacity: interpolate(risen.value, [0, 0.2, 0.6, 0.85], [0, 1, 1, 0], 'clamp'),
    transform: [{ translateY: interpolate(risen.value, [0, 1], [from, 0]) }, { scale: interpolate(risen.value, [0, 0.4, 1], [1, 1, 0.6]) }],
  }));
  return <AnimatedText numberOfLines={1} style={[styles.word, { width: from * 3.2 }, { color: colors.text }, rising]}>{word}</AnimatedText>;
}

/**
 * Ongoing activity, without implying a percentage or time remaining. The words
 * rise into it once each and leave it brighter; under Reduce Motion it rests.
 */
export function GenerationPulse({ color, size = 200, active = true, words = NO_WORDS }: {
  color: string;
  size?: number;
  active?: boolean;
  words?: readonly string[];
}) {
  const { light, mode } = useLight();
  const [taken, setTaken] = useState(0);
  const gathered = useSharedValue(0);
  const { reducedMotion } = useAccessibleAnimation();
  const foregrounded = useAppForegrounded();
  const moving = active && foregrounded && !reducedMotion;
  const word = words[taken];

  // A word that was rising when the app went away rises again.
  useEffect(() => {
    if (!moving || word === undefined) return;
    const timer = setTimeout(() => {
      gathered.value = withTiming((taken + 1) / words.length, LightMove.kindle);
      setTaken(taken + 1);
    }, Loop.tide + Narrative.settle);
    return () => clearTimeout(timer);
  }, [moving, word, taken, words.length, gathered]);

  const gatheredStyle = useAnimatedStyle(() => ({ opacity: gathered.value }));
  const dotSize = Math.max(5, size * 0.04);

  return (
    <View
      testID="generation-pulse"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.container, { width: size, height: size }]}
    >
      {RINGS.map((index) => (
        <Ripple key={index} index={index} color={color} size={size * 0.9} moving={moving} />
      ))}
      <Animated.View style={[styles.glow, gatheredStyle]}>
        <LightPool width={size * 1.6} color={light} strength={Glowing.passage[mode]} />
      </Animated.View>
      {active ? (
        <View style={[styles.glow, { width: size * 0.4, height: size * 0.4 }]}>
          <MarkGlow size={size * 0.4} />
        </View>
      ) : null}
      <View style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2, backgroundColor: color, opacity: Veil.strong }} />
      {moving && word !== undefined ? <RisingWord key={taken} word={word} from={size / 2} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute' },
  word: { ...Type.line.medium.subhead, position: 'absolute', textAlign: 'center' },
  ring: { position: 'absolute', borderWidth: Stroke.strong },
});
