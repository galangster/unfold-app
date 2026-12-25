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

/** A long passage is set smaller, so it stays above the light. */
export function sizeFor(count: number): TextStyle {
  if (count <= 24) return Typography.displayLg;
  return count <= 48 ? Typography.displayMd : Typography.bodyMd;
}

const Word = memo(function Word({ word, order, taken, light, middle, top, still, style }: {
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
      maxFontSizeMultiplier={TextCap.body}
      onLayout={({ nativeEvent: { layout } }) => { place.value = layout; }}
      style={[style, { color: colors.text }, going]}
    >
      {`${word} `}
    </AnimatedText>
  );
});

/** A verse whose words go into the light one after another, the last ones first, as it is lifted through them. */
export function LiftedWords({ text, taken, light, top, width, still }: {
  text: string;
  taken: SharedValue<number>;
  light: SharedValue<number>;
  top: number;
  width: number;
  still: boolean;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  const style = sizeFor(words.length);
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
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
