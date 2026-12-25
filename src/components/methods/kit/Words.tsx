import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TextCap } from '@/constants/typography';
import type { Rect } from './useRoom';

/** The space between two words, as a share of their size. A space at the end of its own text is not kept on every phone. */
export const SPACE = 0.28;
export type Face = { fontFamily: string; fontSize: number; lineHeight: number };

/** Where each word of a text landed, once they all have. */
export function usePlaces(count: number) {
  const held = useRef<(Rect | undefined)[]>([]);
  const waiting = useRef(0);
  const [places, setPlaces] = useState<readonly Rect[] | null>(null);
  useEffect(() => () => cancelAnimationFrame(waiting.current), []);
  const onPlace = useCallback((index: number, event: LayoutChangeEvent) => {
    held.current[index] = event.nativeEvent.layout;
    cancelAnimationFrame(waiting.current);
    waiting.current = requestAnimationFrame(() => {
      const all = held.current.slice(0, count);
      if (all.length === count && all.every(Boolean)) setPlaces(all as Rect[]);
    });
  }, [count]);
  return { places, onPlace };
}

/**
 * A text laid out word by word, so that single words can be found, moved or
 * touched. It is read out as one line, not as its words.
 */
export const Words = memo(function Words({ words, face, ink, align = 'center', cap = TextCap.display, inks, onPlace, breaks, apart = 0 }: {
  words: readonly string[];
  face: Face;
  ink: string;
  align?: 'center' | 'left';
  cap?: number;
  /** Words in another color, by where they stand. */
  inks?: ReadonlyMap<number, string>;
  onPlace?: (index: number, event: LayoutChangeEvent) => void;
  /** More room between the lines than the face has (points). */
  apart?: number;
  /** Words that begin a new paragraph. */
  breaks?: ReadonlySet<number>;
}) {
  return (
    <View pointerEvents="none" accessible accessibilityLabel={words.join(' ')} style={[styles.words, { rowGap: apart, justifyContent: align === 'center' ? 'center' : 'flex-start' }]}>
      {words.flatMap((word, index) => [
        breaks?.has(index) ? <View key={`break-${index}`} style={[styles.whole, { height: face.lineHeight * 0.5 }]} /> : null,
        <View key={index} onLayout={onPlace ? (event) => onPlace(index, event) : undefined} style={{ marginRight: align === 'left' ? face.fontSize * SPACE : 0, marginHorizontal: align === 'center' ? (face.fontSize * SPACE) / 2 : undefined }}>
          <Text maxFontSizeMultiplier={cap} style={[face, { color: inks?.get(index) ?? ink }]}>{word}</Text>
        </View>,
      ])}
    </View>
  );
});

const styles = StyleSheet.create({
  words: { width: '100%', flexDirection: 'row', flexWrap: 'wrap' },
  whole: { width: '100%' },
});
