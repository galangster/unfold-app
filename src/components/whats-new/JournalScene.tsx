import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolateColor, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming, runOnJS, type SharedValue } from 'react-native-reanimated';
import { RuledPage } from '@/components/journal/RuledPage';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { alpha } from '@/components/ui/utils/alpha';
import { Ease, Narrative, beat } from '@/constants/animations';
import { Glowing, LightMove, WordLight } from '@/constants/light';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { useSceneSound, type SceneProps } from './scene';

/** What someone might write. It is never the reader's own. */
const PAGE = 'The house was quiet this morning. I read one line twice, and it stayed with me all day. I want to remember how light that felt.';
const WORDS = PAGE.split(' ');
/** These light by themselves, to show how. */
const HINT = 3;
/** How near a finger has to come to a word (points). */
const NEAR = { across: 14, down: 26 } as const;
const HAND = 220;
const COMES = { duration: WordLight.comes, easing: Ease.loop };
const STYLE = Type.read.title['2xl'];
const LINE = STYLE.lineHeight + Spacing['3'];

const Word = memo(function Word({ word, order, finger, all, still, onLit }: {
  word: string;
  order: number;
  finger: SharedValue<{ x: number; y: number } | null>;
  all: SharedValue<boolean>;
  still: boolean;
  onLit: (order: number) => void;
}) {
  const { colors } = useTheme();
  const place = useSharedValue({ x: 0, y: 0, width: 0, height: 0 });
  const lit = useSharedValue(still ? 1 : 0);
  const done = useSharedValue(still);
  useEffect(() => {
    if (still) {
      lit.value = 1;
      return;
    }
    if (order < HINT) lit.value = withDelay(beat(8) + order * beat(2), withTiming(1, COMES));
  }, [lit, order, still]);
  useAnimatedReaction(
    () => {
      if (all.value) return true;
      const { x, y, width, height } = place.value;
      const at = finger.value;
      return !!at && at.x > x - NEAR.across && at.x < x + width + NEAR.across && Math.abs(at.y - y - height / 2) < NEAR.down;
    },
    (near) => {
      if (!near || done.value) return;
      done.value = true;
      lit.value = withDelay(all.value ? order * WordLight.apart : 0, withTiming(1, COMES));
      if (!all.value) runOnJS(onLit)(order);
    },
  );
  const dim = alpha(colors.text, Tint.lineStrong);
  const { accent, text } = colors;
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(lit.value, [0, 0.45, 1], [dim, accent, text]) }));
  return (
    <AnimatedText
      maxFontSizeMultiplier={TextCap.display}
      onLayout={({ nativeEvent: { layout } }) => { place.value = { x: layout.x, y: layout.y, width: layout.width, height: layout.height }; }}
      style={[styles.word, ink]}
    >
      {word}
    </AnimatedText>
  );
});

/** A page of a journal in the dark. Its words come up where a finger goes over them. */
export function JournalScene({ area }: SceneProps) {
  const { light, mode } = useLight();
  const { reducedMotion } = useAccessibleAnimation();
  const finger = useSharedValue<{ x: number; y: number } | null>(null);
  const hand = useSharedValue({ x: 0, y: 0 });
  const held = useSharedValue(0);
  const all = useSharedValue(false);
  const [felt] = useState(() => (order: number) => Touch.notch(order / WORDS.length));
  useSceneSound('name');

  const writing = useMemo(() => {
    const follow = (x: number, y: number) => {
      'worklet';
      finger.value = { x, y };
      hand.value = { x, y };
    };
    const pan = Gesture.Pan().minDistance(4)
      .onBegin(({ x, y }) => { hand.value = { x, y }; held.value = withTiming(1, LightMove.kindle); })
      .onUpdate(({ x, y }) => follow(x, y))
      .onFinalize(() => { finger.value = null; held.value = withTiming(0, { duration: Narrative.linger, easing: Ease.loop }); });
    const tap = Gesture.Tap().onEnd(() => { all.value = true; });
    return Gesture.Simultaneous(pan, tap);
  }, [all, finger, hand, held]);
  const pool = useAnimatedStyle(() => ({
    opacity: held.value,
    transform: [{ translateX: hand.value.x - HAND / 2 }, { translateY: hand.value.y - HAND / 2 }],
  }));

  return (
    <View style={[styles.area, { left: area.x, top: area.y, width: area.width, height: area.height }]}>
      <GestureDetector gesture={writing}>
        <View accessible accessibilityLabel={`A page of a journal. ${PAGE}`} testID="whats-new-page" style={styles.page}>
          <Animated.View pointerEvents="none" style={[styles.pool, pool]}>
            <LightPool width={HAND} color={light} strength={Glowing.action[mode]} />
          </Animated.View>
          <RuledPage line={LINE} lines={0} contained>
            <View style={styles.words}>
              {WORDS.map((word, order) => <Word key={order} word={word} order={order} finger={finger} all={all} still={reducedMotion} onLit={felt} />)}
            </View>
          </RuledPage>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute', justifyContent: 'center', alignItems: 'center', paddingHorizontal: Page.gutter },
  page: { width: '100%', maxWidth: Measure.panel },
  pool: { position: 'absolute', left: 0, top: 0 },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing['2'] },
  word: { ...STYLE, lineHeight: LINE },
});
