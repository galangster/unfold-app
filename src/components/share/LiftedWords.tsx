import { memo } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { interpolateColor, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { TextCap, Typography } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { calmly, share } from '@/components/light/sunrise';

/** How much of the way the first word has for itself before the last one leaves. */
const SPREAD = 0.95;
const WAY = 2;
/** A word this far along is all light. */
const GOLD_BY = 0.4;
const SMALLEST = 0.18;

/** The sizes the words can have, and how far each may grow with the reader's own text size. */
const SIZES: readonly { style: TextStyle; grows: number }[] = [
  { style: Typography.displayLg, grows: TextCap.body },
  { style: Typography.displayLg, grows: TextCap.fixed },
  { style: Typography.displayMd, grows: TextCap.body },
  { style: Typography.displayMd, grows: TextCap.fixed },
  { style: Typography.bodyMd, grows: TextCap.body },
  { style: Typography.bodyMd, grows: TextCap.fixed },
  { style: Typography.uiMd, grows: TextCap.fixed },
];
export const SMALLEST_SIZE = SIZES.length - 1;
/** Past the smallest size, every step leaves this many more words out at the end. */
const FEWER = 8;

/** A long passage starts smaller. The page goes on to the next size while the words don't fit above the light. */
export function sizeFor(count: number): number {
  if (count <= 24) return 0;
  return count <= 48 ? 2 : 4;
}

/** Whether a passage of `count` words can take less room than it does at `size`. */
export function canShrink(size: number, count: number): boolean {
  return size < SMALLEST_SIZE || count >= (size - SMALLEST_SIZE + 2) * FEWER;
}

const Word = memo(function Word({ word, order, taken, light, middle, top, still, style, grows }: {
  word: string;
  /** When it goes, 0 for the last word and 1 for the first. */
  order: number;
  taken: SharedValue<number>;
  /** Where the light is, down the page. */
  light: SharedValue<number>;
  /** The middle of the words' own area, across. */
  middle: number;
  /** Where that area begins, down the page. */
  top: number;
  still: boolean;
  style: TextStyle;
  grows: number;
}) {
  const { colors } = useTheme();
  const place = useSharedValue({ x: 0, y: 0, width: 0, height: 0 });
  const going = useAnimatedStyle(() => {
    const at = taken.value;
    if (still) return { opacity: 1 - at };
    const from = place.value;
    const gone = calmly(share(at * WAY, order * SPREAD, order * SPREAD + 1));
    const x = (middle - from.x - from.width / 2) * gone * gone;
    const y = (light.value - top - from.y - from.height / 2) * gone;
    return {
      opacity: 1 - calmly(share(gone, 0.55, 0.98)),
      color: interpolateColor(share(gone, 0, GOLD_BY), [0, 1], [colors.text, colors.accent]),
      transform: [{ translateX: x }, { translateY: y }, { scale: 1 - (1 - SMALLEST) * gone }],
    };
  });
  return (
    <AnimatedText
      maxFontSizeMultiplier={grows}
      onLayout={({ nativeEvent: { layout } }) => { place.value = layout; }}
      style={[style, { color: colors.text }, going]}
    >
      {`${word} `}
    </AnimatedText>
  );
});

/** A verse whose words go into the light one after another, the last ones first, as it is lifted through them. */
export function LiftedWords({ text, size, taken, light, top, width, still }: {
  text: string;
  /** One of `SIZES`, by its place there, or a step past the last. */
  size: number;
  taken: SharedValue<number>;
  light: SharedValue<number>;
  top: number;
  width: number;
  still: boolean;
}) {
  const all = text.split(/\s+/).filter(Boolean);
  const { style, grows } = SIZES[Math.min(size, SMALLEST_SIZE)];
  const words = size > SMALLEST_SIZE ? all.slice(0, (SMALLEST_SIZE - size) * FEWER) : all;
  if (words.length < all.length) words[words.length - 1] += '…';
  return (
    <View accessible accessibilityLabel={text} style={[styles.words, { width }]}>
      {words.map((word, i) => (
        <Word
          // The same word can come twice, and none of them ever moves.
          key={i}
          word={word}
          order={words.length > 1 ? (words.length - 1 - i) / (words.length - 1) : 0}
          taken={taken}
          light={light}
          middle={width / 2}
          top={top}
          still={still}
          style={style}
          grows={grows}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
