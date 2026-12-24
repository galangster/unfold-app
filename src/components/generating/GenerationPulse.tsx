import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { LightFigure, type LightFigureName } from '@/components/light/LightFigure';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { useLightSeen } from '@/components/light/useLightSeen';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { Ease, Loop, Narrative } from '@/constants/animations';
import { Glowing, LightMove } from '@/constants/light';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** What goes into a series, in the order it is told: the reader, a heart, Scripture, the words. */
const STORY: readonly LightFigureName[] = ['you', 'heart', 'book', 'writing'];
/** How long each picture stands, its arrival included (ms). It ends in the rest after the heart's second beat. */
const STANDS_MS = 4600;
const SIZE = 200;
/** Where a word's way ends, from the middle down: the lower edge of the light within the reader (`you` in LightFigure). It has faded before then. */
const UNDER_THE_LIGHT = 48;
const NO_WORDS: readonly string[] = [];

/** One thing the reader said, rising into the light within them. It is gone just before it gets there, so it never lies on the light, and it draws in early enough to pass between the shoulders. */
function RisingWord({ word, from }: { word: string; from: number }) {
  const { colors } = useTheme();
  const risen = useSharedValue(0);

  useEffect(() => {
    risen.value = withTiming(1, { duration: Loop.tide, easing: Ease.loop });
    return () => cancelAnimation(risen);
  }, [risen]);

  const rising = useAnimatedStyle(() => ({
    opacity: interpolate(risen.value, [0, 0.15, 0.6, 0.8], [0, 1, 1, 0], 'clamp'),
    transform: [{ translateY: interpolate(risen.value, [0, 1], [from, UNDER_THE_LIGHT]) }, { scale: interpolate(risen.value, [0.1, 0.35, 1], [1, 0.78, 0.6], 'clamp') }],
  }));
  return <AnimatedText numberOfLines={1} maxFontSizeMultiplier={TextCap.display} style={[styles.word, { width: from * 3.2 }, { color: colors.text }, rising]}>{word}</AnimatedText>;
}

/**
 * Ongoing activity, without implying a percentage or time remaining. One handful
 * of lights stands as the reader while their own words rise into it, once each,
 * and leave it brighter. Then it goes on to stand as what goes into a series,
 * one picture after another. Whenever it can't move, it keeps the picture it has.
 */
export function GenerationPulse({ color, active = true, words = NO_WORDS }: {
  color: string;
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
  const telling = useLightSeen() && moving && word === undefined;
  const [step, setStep] = useState(0);

  // A word that was rising when the app went away rises again.
  useEffect(() => {
    if (!moving || word === undefined) return;
    const timer = setTimeout(() => {
      gathered.value = withTiming((taken + 1) / words.length, LightMove.kindle);
      setTaken(taken + 1);
    }, Loop.tide + Narrative.settle);
    return () => clearTimeout(timer);
  }, [moving, word, taken, words.length, gathered]);

  useEffect(() => {
    if (!telling) return;
    const timer = setInterval(() => setStep((at) => at + 1), STANDS_MS);
    return () => clearInterval(timer);
  }, [telling]);

  const gatheredStyle = useAnimatedStyle(() => ({ opacity: gathered.value }));

  return (
    <View
      testID="generation-pulse"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.container}
    >
      <Animated.View style={[styles.glow, gatheredStyle]}>
        <LightPool width={SIZE * 1.6} color={light} strength={Glowing.passage[mode]} />
      </Animated.View>
      <LightFigure name={STORY[step % STORY.length]} accent={color} />
      {moving && word !== undefined ? <RisingWord key={taken} word={word} from={SIZE / 2} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute' },
  word: { ...Type.line.medium.subhead, position: 'absolute', textAlign: 'center' },
});
