import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { LightFigure, type LightFigureName } from '@/components/light/LightFigure';
import { useLightSeen } from '@/components/light/useLightSeen';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { Ease, Loop, Narrative } from '@/constants/animations';
import { LightMove } from '@/constants/light';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';

/** What goes into a series, in the order it is told: the reader, a heart, Scripture, the lamp it is to their feet. */
const STORY: readonly LightFigureName[] = ['you', 'heart', 'book', 'flame'];
/** How long each picture stands, its arrival included (ms). */
const STANDS_MS = 7200;
const SIZE = 200;
/** Where a word's way ends, from the middle down: just under the ring (`you` in figure-lines). It has faded before then. */
const UNDER_THE_RING = 72;
/** The light within the ring before anyone's words have come into it, and once they all have. */
const WITHIN = { before: 0.35, after: 1 };
const lightAfter = (taken: number, of: number) => (of ? interpolate(taken, [0, of], [WITHIN.before, WITHIN.after], 'clamp') : WITHIN.after);
/** A word begins to fade this far into its rise, and the light takes it up from there (ms). */
const TAKEN_UP_MS = Loop.tide * 0.55;
const NO_WORDS: readonly string[] = [];

/** One thing the reader said, rising toward the ring of light. It is gone just before it gets there, so it never lies on the strands, and the light within takes it up. */
function RisingWord({ word, from }: { word: string; from: number }) {
  const { colors } = useTheme();
  const risen = useSharedValue(0);

  useEffect(() => {
    risen.value = withTiming(1, { duration: Loop.tide, easing: Ease.loop });
    return () => cancelAnimation(risen);
  }, [risen]);

  const rising = useAnimatedStyle(() => ({
    opacity: interpolate(risen.value, [0, 0.15, 0.6, 0.8], [0, 1, 1, 0], 'clamp'),
    transform: [{ translateY: interpolate(risen.value, [0, 1], [from, UNDER_THE_RING]) }, { scale: interpolate(risen.value, [0, 1], [1, 0.85]) }],
  }));
  return <AnimatedText numberOfLines={1} maxFontSizeMultiplier={TextCap.display} style={[styles.word, { width: from * 3.2 }, { color: colors.text }, rising]}>{word}</AnimatedText>;
}

/**
 * Ongoing activity, without implying a percentage or time remaining. One
 * woven ring of light stands as the reader while their own words rise into it,
 * once each, and leave the light within it brighter. Then it goes on to stand as
 * what goes into a series, one picture after another. Whenever it can't move, it
 * keeps the picture it has.
 */
export function GenerationPulse({ active = true, words = NO_WORDS }: {
  active?: boolean;
  words?: readonly string[];
}) {
  const [taken, setTaken] = useState(0);
  const { reducedMotion } = useAccessibleAnimation();
  const within = useSharedValue<number>(reducedMotion ? WITHIN.after : lightAfter(0, words.length));
  const foregrounded = useAppForegrounded();
  const moving = active && foregrounded && !reducedMotion;
  const word = words[taken];
  const telling = useLightSeen() && moving && word === undefined;
  const [step, setStep] = useState(0);

  // A word that was rising when the app went away rises again.
  useEffect(() => {
    if (!moving || word === undefined) return;
    within.value = withDelay(TAKEN_UP_MS, withTiming(lightAfter(taken + 1, words.length), LightMove.pass));
    const timer = setTimeout(() => setTaken(taken + 1), Loop.tide + Narrative.settle);
    return () => {
      clearTimeout(timer);
      cancelAnimation(within);
    };
  }, [moving, word, taken, words.length, within]);

  // Without the words rising there is nothing for the light to wait for.
  useEffect(() => {
    if (reducedMotion) within.value = WITHIN.after;
  }, [reducedMotion, within]);

  useEffect(() => {
    if (!telling) return;
    const timer = setInterval(() => setStep((at) => at + 1), STANDS_MS);
    return () => clearInterval(timer);
  }, [telling]);

  return (
    <View
      testID="generation-pulse"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.container}
    >
      <LightFigure name={STORY[step % STORY.length]} size={SIZE} within={within} />
      {moving && word !== undefined ? <RisingWord key={taken} word={word} from={SIZE / 2} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  word: { ...Type.line.medium.subhead, position: 'absolute', textAlign: 'center' },
});
