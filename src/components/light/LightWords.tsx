import { memo, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';
import { cancelAnimation, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { AppText as Text } from '@/components/ui/AppText';
import { Ease } from '@/constants/animations';
import { WordLight } from '@/constants/light';
import { alpha } from '@/components/ui/utils/alpha';
import { preventOrphan } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { calmly, share } from './sunrise';

const Word = memo(function Word({ word, at, clock, light, ink }: { word: string; at: number; clock: SharedValue<number>; light: string; ink: string }) {
  const dark = alpha(light, 0);
  const coming = useAnimatedStyle(() => {
    const since = clock.value - at;
    const { after, over } = WordLight.cools;
    const lit = calmly(share(since, 0, WordLight.comes));
    return { color: lit < 1 && since < after ? interpolateColor(lit, [0, 1], [dark, light]) : interpolateColor(calmly(share(since, after, after + over)), [0, 1], [interpolateColor(lit, [0, 1], [dark, light]), ink]) };
  });
  return <AnimatedText style={coming}>{word}</AnimatedText>;
});

/** Two last words that fit on the narrowest phone in the largest headline: up to this text size, and this long together. */
const BOUND = { scale: 1.2, letters: 18 } as const;

/**
 * Words that come up into the light one after another, right where they stand.
 * They are one text with its own line breaks from the first moment, for the eye
 * and for VoiceOver. `gold` stays in the light. With Reduce Motion all of it is
 * there at once.
 */
export function LightWords({ text, style, color, gold: asked, delay = 0, header = false, onArrive, testID }: {
  text: string;
  style?: StyleProp<TextStyle>;
  /** The color they settle into. */
  color?: string;
  /** One word that keeps the light's color. */
  gold?: string;
  delay?: number;
  header?: boolean;
  /** The last word can be read. */
  onArrive?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const ink = color ?? colors.text;
  const light = colors.accent;
  const gold = asked && text.includes(asked) ? asked : undefined;
  // Bound from the start, so a last word alone on its line doesn't move once they have settled.
  // Only a pair sure to fit on a line: one that doesn't would be cut inside a word.
  const { fontScale } = useWindowDimensions();
  const pair = text.trim().split(/\s+/).slice(-2).join(' ');
  const bound = fontScale <= BOUND.scale && pair.length <= BOUND.letters ? preventOrphan(text) : text;
  const parts = bound.split(/(\s+)/).filter(Boolean);
  const count = parts.filter((part) => part.trim()).length;
  const apart = WordLight.apart * Math.min(1, WordLight.most / count);
  const arrives = (count - 1) * apart + WordLight.readable;
  const lasts = (count - 1) * apart + WordLight.cools.after + WordLight.cools.over;
  // Plain text from the moment they have settled, so nothing can leave them half lit.
  const [settled, setSettled] = useState<string | null>(null);
  const clock = useSharedValue(0);
  const arrived = useRef(onArrive);
  arrived.current = onArrive;

  useEffect(() => {
    if (reducedMotion) {
      setSettled(text);
      arrived.current?.();
      return;
    }
    clock.value = 0;
    clock.value = withDelay(delay, withTiming(lasts, { duration: lasts, easing: Ease.steady }));
    const there = setTimeout(() => arrived.current?.(), delay + arrives);
    const done = setTimeout(() => setSettled(text), delay + lasts + WordLight.apart);
    return () => {
      cancelAnimation(clock);
      clearTimeout(there);
      clearTimeout(done);
    };
    // Its words are its own: a new text starts over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, reducedMotion, text]);

  const plain = reducedMotion || settled === text;
  const isGold = (part: string) => gold !== undefined && part.includes(gold);
  let order = -1;
  return (
    <Text testID={testID} accessible accessibilityLabel={text.replace(/\s+/g, ' ')} accessibilityRole={header ? 'header' : 'text'} style={[style, { color: ink }]}>
      {plain && gold === undefined ? bound : parts.map((part, i) => {
        if (!part.trim()) return part;
        order += 1;
        const own = isGold(part) ? light : ink;
        return plain
          ? <AnimatedText key={i} style={{ color: own }}>{part}</AnimatedText>
          : <Word key={i} word={part} at={order * apart} clock={clock} light={light} ink={own} />;
      })}
    </Text>
  );
}
