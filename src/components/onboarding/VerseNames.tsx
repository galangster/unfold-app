import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { versePlaces, type VerseSight } from '@/components/light/VerseLights';
import { AppText as Text } from '@/components/ui/AppText';
import { Verses } from '@/constants/light';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { verseAt } from '@/lib/answer-verses';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { NAME_HEIGHT, NAME_WIDTH, placeNames } from './verse-names';

/** The names of the reader's own verses, beside their lights, once the field has come to rest. */
export function VerseNames({ verses, sight, over }: {
  verses: readonly number[];
  sight: VerseSight;
  /** Where the words under the field begin. The names stay over them. */
  over?: number;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityLabel={`Lit for you: ${verses.map((n) => verseAt(n)?.reference).filter(Boolean).join(', ')}`}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      {size ? placeNames(versePlaces(verses, sight, size), size.width, over).map(({ n, toLeft, left, top }, i) => (
        <Animated.View key={n} entering={reducedMotion ? undefined : Arrive.soft(Verses.moves * 0.8 + i * 120)} style={[styles.name, { left, top }]}>
          <Text maxFontSizeMultiplier={TextCap.fixed} numberOfLines={1} style={[styles.words, { color: colors.text, textAlign: toLeft ? 'right' : 'left' }]}>{verseAt(n)?.reference}</Text>
        </Animated.View>
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { position: 'absolute', width: NAME_WIDTH, height: NAME_HEIGHT, justifyContent: 'center' },
  words: { ...Type.line.text.xs },
});
