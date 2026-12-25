import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { PressFade } from '@/components/ui/PressFade';
import { PressOpacity, Size, Spacing } from '@/constants/spacing';
import { Delay, Narrative, Ease } from '@/constants/animations';
import { Veil } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import type { Spot } from '@/lib/path-land';
import { useTheme } from '@/lib/theme';

export interface WayWord { id: string; word: string; label?: string }

/** The nearest word is the largest. */
const SIZES = [Type.block.title['4xl'], Type.block.title.hero, Type.block.title.headline, Type.block.title['2xl'], Type.block.title.xl, Type.block.title.lg] as const;
const TURNS = { duration: Narrative.reveal, easing: Ease.out };

/** Words that stand beside the path, one after another into the distance. Exactly one can be chosen. */
export function PathWords({ name, words, spots, chosen, onChoose, width, even = false }: {
  /** What is being chosen, for a screen reader. */
  name: string;
  words: readonly WayWord[];
  spots: readonly Spot[];
  chosen: string | null;
  onChoose: (index: number) => void;
  width: number;
  /** All one size, for choices that weigh the same. */
  even?: boolean;
}) {
  const { entering } = useAccessibleAnimation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={name} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {words.map((word, index) => {
        const spot = spots[index];
        if (!spot) return null;
        const size = even ? SIZES[4] : SIZES[Math.min(index, SIZES.length - 1)];
        return (
          <Animated.View
            key={word.id}
            entering={entering(Arrive.linger(Narrative.reveal + index * Delay.md))}
            style={[styles.spot, { top: spot.y - Size.touch / 2 }, spot.side > 0 ? { left: spot.x } : { right: width - spot.x }]}
          >
            <PressFade
              activeOpacity={PressOpacity.none}
              hitSlop={{ left: Spacing[4], right: Spacing[4], top: 0, bottom: 0 }}
              onPress={() => onChoose(index)}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen === word.id }}
              accessibilityLabel={word.label ?? word.word}
              style={styles.press}
            >
              <Word word={word.word} size={size} chosen={chosen === word.id} waits={chosen === null} />
            </PressFade>
          </Animated.View>
        );
      })}
    </View>
  );
}

function Word({ word, size, chosen, waits }: { word: string; size: (typeof SIZES)[number]; chosen: boolean; waits: boolean }) {
  const { colors } = useTheme();
  const lit = useSharedValue(chosen ? 1 : 0);
  const seen = useSharedValue<number>(chosen || waits ? 1 : Veil.half);
  useEffect(() => {
    lit.value = withTiming(chosen ? 1 : 0, TURNS);
    seen.value = withTiming(chosen || waits ? 1 : Veil.half, TURNS);
  }, [chosen, lit, seen, waits]);
  const style = useAnimatedStyle(() => ({ opacity: seen.value, color: interpolateColor(lit.value, [0, 1], [colors.text, colors.accent]) }));
  return <AnimatedText numberOfLines={1} maxFontSizeMultiplier={TextCap.display} style={[size, style]}>{word}</AnimatedText>;
}

const styles = StyleSheet.create({
  spot: { position: 'absolute' },
  press: { minHeight: Size.touch, justifyContent: 'center' },
});
