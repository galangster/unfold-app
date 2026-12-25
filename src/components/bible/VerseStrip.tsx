import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { alpha } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FloatingSurface } from '@/components/ui/FloatingSurface';
import { Move } from '@/constants/animations';
import { Corner } from '@/constants/radius';
import { Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import { stripMarks } from '@/lib/place-picker';
import { useTheme } from '@/lib/theme';

/** The numbers keep this far from the round ends. */
const EDGE = Spacing['6'];
/** It leaves by itself after this long, and sooner once it has been used (ms). */
const STAYS = 6500;
const STAYS_AFTER = 1400;
const BUBBLE = Size.action;

/**
 * Every verse of the chapter on one line, for a moment after a jump to it. The
 * page follows the finger along it, so a verse is found by looking and not by
 * knowing its number.
 */
export function VerseStrip({ count, width, onScrub, onDone }: {
  count: number;
  width: number;
  /** The verse under the finger. `rests` once it is the one the reader let go of. */
  onScrub: (verse: number, rests: boolean) => void;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const long = width - EDGE * 2;
  const marks = useMemo(() => stripMarks(count, long), [count, long]);
  const [verse, setVerse] = useState(1);
  const at = useSharedValue(1);
  const held = useSharedValue(0);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wait = useCallback((ms: number | null) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = ms === null ? null : setTimeout(onDone, ms);
  }, [onDone]);
  useEffect(() => {
    wait(STAYS);
    return () => wait(null);
  }, [wait]);

  const passes = useCallback((next: number) => {
    wait(null);
    Touch.select();
    setVerse(next);
    onScrub(next, false);
  }, [onScrub, wait]);
  const rests = useCallback((last: number) => {
    onScrub(last, true);
    wait(STAYS_AFTER);
  }, [onScrub, wait]);

  const slide = useMemo(() => {
    const move = (x: number, first: boolean) => {
      'worklet';
      const share = Math.max(0, Math.min(1, (x - EDGE) / long));
      const next = 1 + Math.round(share * (count - 1));
      if (next === at.value && !first) return;
      at.value = next;
      runOnJS(passes)(next);
    };
    return Gesture.Pan()
      .minDistance(0)
      .maxPointers(1)
      .shouldCancelWhenOutside(false)
      .onBegin((event) => {
        held.value = withTiming(1, Move.answer);
        move(event.x, true);
      })
      .onUpdate((event) => move(event.x, false))
      .onFinalize(() => {
        held.value = withTiming(0, Move.leave);
        runOnJS(rests)(at.value);
      });
  }, [at, count, held, long, passes, rests]);

  const bubble = useAnimatedStyle(() => ({
    opacity: held.value,
    transform: [
      { translateX: EDGE + (count > 1 ? (at.value - 1) / (count - 1) : 0) * long - BUBBLE / 2 },
      { translateY: (1 - held.value) * Spacing['2'] },
    ],
  }));

  return (
    <Animated.View
      entering={entering(Arrive.rise())}
      exiting={exiting(Leave.drop())}
      // A screen reader has the verses in the picker, and this would leave before it is found.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <GestureDetector gesture={slide}>
        <View testID="bible-verse-strip" collapsable={false} style={{ width, height: Size.large }}>
          <FloatingSurface style={styles.bar}>
            {marks.map(({ verse: number, x, named }) => (named ? (
              <Text key={number} maxFontSizeMultiplier={TextCap.fixed} style={[styles.number, { left: EDGE + x - Size.small / 2, color: colors.textMuted }]}>{number}</Text>
            ) : (
              <View key={number} style={[styles.dot, { left: EDGE + x - 1, backgroundColor: alpha(colors.text, Tint.edge) }]} />
            )))}
          </FloatingSurface>
        </View>
      </GestureDetector>
      <Animated.View pointerEvents="none" style={[styles.bubble, { backgroundColor: colors.accent }, bubble]}>
        <Text maxFontSizeMultiplier={TextCap.fixed} style={[styles.bubbleText, { color: colors.background }]}>{verse}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, borderRadius: Corner.buttonMain },
  number: { ...Type.line.text.footnote, position: 'absolute', top: 0, width: Size.small, lineHeight: Size.large, textAlign: 'center' },
  dot: { position: 'absolute', top: Size.large / 2 - 1, width: 2, height: 2, borderRadius: Corner.track },
  bubble: {
    position: 'absolute', left: 0, bottom: Size.large + Spacing['2'], width: BUBBLE, height: BUBBLE,
    borderRadius: Corner.buttonMain, alignItems: 'center', justifyContent: 'center',
  },
  bubbleText: { ...Type.line.title.headline },
});
