import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { cancelAnimation, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow, Unfolds } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { LightField } from './LightField';
import { unfoldingEffect } from './unfolding-lines';
import { calmly, share } from './sunrise';
import { inSteps, useFlow } from './useFlow';

/** Strands never lie wider than this to a side, so a wide window keeps one figure and not a carpet. */
const WIDEST = 380;
/** What the page around them leaves for the strands: a share of its width, and of the room above the light. */
const SHARE = { width: 0.43, above: 0.6 };

/** Where the words over the light are, in the area's own points. */
export interface WordsPlace { width: number; bottom: number }

/**
 * A page's one light, opening. Strands stand folded over it and lie down to
 * both sides, like the pages of a book, for a moment that is a beginning. It
 * fills the area it is put in. With Reduce Motion it stands open.
 */
export function Unfolding({ foot, words, after = 0, halo = true }: {
  /** The light, from the bottom of the area (points). */
  foot: number;
  /** No strand runs behind these. */
  words?: WordsPlace;
  /** It begins to open this long after it is there (ms). */
  after?: number;
  /** It lights the page around it. Not where a sun already does. */
  halo?: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const time = useSharedValue<number>(reducedMotion ? Unfolds.lasts : 0);
  const ready = size !== null;

  useEffect(() => {
    if (reducedMotion) {
      time.value = Unfolds.lasts;
      return;
    }
    if (!ready) return;
    time.value = withDelay(after, withTiming(Unfolds.lasts, { duration: Unfolds.lasts, easing: Ease.steady }));
    return () => cancelAnimation(time);
  }, [after, ready, reducedMotion, time]);

  const onLayout = ({ nativeEvent: { layout: { width, height } } }: LayoutChangeEvent) => {
    setSize((was) => (was?.width === width && was.height === height ? was : { width, height }));
  };

  const fixed = useMemo(() => {
    const { width, height } = size ?? { width: 0, height: 0 };
    const base = height - foot;
    return {
      u_base: [width / 2, base],
      u_reach: Math.max(1, Math.min(WIDEST, width * SHARE.width, base * SHARE.above)),
      u_halo: halo ? 1 : 0,
      u_words: words ? [words.width / 2, words.bottom] : [0, -100],
    };
  }, [foot, halo, size, words]);
  // One clock at a time: the lines move on the opening's own, and go on from there once it is over.
  const flow = useFlow(reducedMotion, after + Unfolds.lasts);
  const now = useDerivedValue(() => (time.value >= Unfolds.lasts ? Unfolds.lasts : inSteps(time.value, Flow.frame)));
  const seconds = useDerivedValue(() => (now.value / 1000) * Flow.pace + flow.value);
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    u_told: calmly(share(now.value, Unfolds.lights[0], Unfolds.lights[1])),
    u_open: calmly(share(now.value, Unfolds.opens[0], Unfolds.opens[1])),
  }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout} testID="unfolding">
      {size ? <LightField effect={unfoldingEffect()} width={size.width} height={size.height} seconds={seconds} uniforms={uniforms} /> : null}
    </View>
  );
}
