import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Ease, Travel } from '@/constants/animations';
import { LightMove, LightStep } from '@/constants/light';
import { TextCap } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** Longer titles arrive as fast as this many words. */
const MOST_STEPS = 5;
/** A title longer than this is plain text, which can be cut at a line. */
const LONGEST = 60;

function Word({ word, order, count, clock, stands, style, maxFontSizeMultiplier }: {
  word: string;
  order: number;
  count: number;
  clock: SharedValue<number>;
  stands: boolean;
  style: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
}) {
  const step = Math.min(order, MOST_STEPS) * LightStep.word;
  const total = LightMove.kindle.duration + Math.min(count - 1, MOST_STEPS) * LightStep.word;
  const from = step / total;
  const to = (step + LightMove.kindle.duration) / total;
  const arriving = useAnimatedStyle(() => {
    const at = interpolate(clock.value, [from, to], [0, 1], 'clamp');
    const eased = 1 - (1 - at) ** 4;
    return { opacity: eased, transform: [{ translateY: stands ? 0 : (1 - eased) * Travel.rise }] };
  });
  return (
    <Animated.View style={arriving}>
      <Text style={style} maxFontSizeMultiplier={maxFontSizeMultiplier}>{word}</Text>
    </Animated.View>
  );
}

interface UnveilProps {
  text: string;
  style: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  /** Already lit when it is first seen, with the same line breaks as one that arrives. */
  lit?: boolean;
  /** Something else comes first (ms). */
  after?: number;
  /** Every word is in its place from the start, and only the light comes to it. */
  stands?: boolean;
  /** A new key plays it again. */
  playKey?: string;
  maxFontSizeMultiplier?: number;
  /** Where a long title is cut. */
  numberOfLines?: number;
  testID?: string;
}

/**
 * A title whose words come up into the light one after another. For the one
 * title a screen opens on. VoiceOver reads it whole from the first moment. A
 * long title is plain text, and so is every title under Reduce Motion.
 */
export function Unveil({ text, style, containerStyle, playKey = text, maxFontSizeMultiplier = TextCap.app, numberOfLines, lit, after, stands, testID }: UnveilProps) {
  const { reducedMotion } = useAccessibleAnimation();
  // Loose words can't be cut at a line, so a title that runs past its lines goes back to plain text.
  const [tooTall, setTooTall] = useState<string | null>(null);
  if (reducedMotion || text.length > LONGEST || tooTall === text) {
    return (
      <Text
        testID={testID}
        accessibilityRole="header"
        style={[style, containerStyle as StyleProp<TextStyle>]}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        numberOfLines={numberOfLines}
      >
        {text}
      </Text>
    );
  }
  // A new title starts from its own first frame, not from the last one's end.
  return <Arriving key={playKey} text={text} style={style} containerStyle={containerStyle} maxFontSizeMultiplier={maxFontSizeMultiplier} numberOfLines={numberOfLines} lit={lit} after={after} stands={stands} onTooTall={() => setTooTall(text)} testID={testID} />;
}

function Arriving({ text, style, containerStyle, maxFontSizeMultiplier, numberOfLines, lit = false, after = 0, stands = false, onTooTall, testID }: UnveilProps & { onTooTall: () => void }) {
  const { fontScale } = useWindowDimensions();
  const clock = useSharedValue(lit ? 1 : 0);
  const lines = text.split('\n').map((line) => line.split(' ').filter(Boolean));
  const count = lines.reduce((sum, line) => sum + line.length, 0);
  const before = (line: number) => lines.slice(0, line).reduce((sum, words) => sum + words.length, 0);

  useEffect(() => {
    if (lit) return;
    clock.value = withDelay(after, withTiming(1, {
      duration: LightMove.kindle.duration + Math.min(count - 1, MOST_STEPS) * LightStep.word,
      easing: Ease.steady,
    }));
    return () => cancelAnimation(clock);
  }, [after, clock, count, lit]);

  const flat = StyleSheet.flatten(style) ?? {};
  // A space in the title's own size, so lines break where plain text would.
  const grown = Math.min(fontScale, maxFontSizeMultiplier || fontScale);
  const space = ((flat.fontSize ?? 0) * SPACE_WIDTH + (flat.letterSpacing ?? 0)) * grown;
  const tallest = numberOfLines && flat.lineHeight ? (numberOfLines + 0.5) * flat.lineHeight * grown : Infinity;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="header"
      accessibilityLabel={text.replace(/\n/g, ' ')}
      onLayout={(event) => { if (event.nativeEvent.layout.height > tallest) onTooTall(); }}
      style={[flat.textAlign === 'center' && styles.across, containerStyle]}
    >
      {lines.map((words, line) => (
        <View key={line} style={[styles.line, flat.textAlign === 'center' && styles.centered, { columnGap: space }]}>
          {words.map((word, index) => (
            <Word
              key={`${word}-${index}`}
              word={word}
              order={before(line) + index}
              count={count}
              clock={clock}
              stands={stands}
              style={style}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** PP Editorial New Light's space, as a share of its size. */
const SPACE_WIDTH = 0.21;

const styles = StyleSheet.create({
  // A row only as wide as its words can break in two after it was measured as one line, and what follows is drawn over the second.
  across: { alignSelf: 'stretch' },
  line: { flexDirection: 'row', flexWrap: 'wrap' },
  centered: { justifyContent: 'center' },
});
