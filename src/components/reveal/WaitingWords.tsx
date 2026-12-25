import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type NativeSyntheticEvent, type TextLayoutEventData } from 'react-native';
import { AppText as Text, useLineBreaks } from '@/components/ui/AppText';
import { dayTitleStyle } from '@/components/reading/day-title';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import type { FontSize } from '@/lib/reading-size';
import { useTheme } from '@/lib/theme';
import type { Box } from './reveal-touch';
import { cutTitle, pieceBoxes, type LineCut, type TitleLine } from './title-pieces';

/** Where the words stand, from the top left of the window. */
export interface WordsPlace {
  /** The title alone. */
  title: Box;
  /** With the quiet words over and under it. */
  all: Box;
  /** The title in pieces, for the way that hides them; empty where it stays whole. */
  pieces: Box[];
}

const boxOf = ({ nativeEvent: { layout } }: LayoutChangeEvent): Box => [layout.x, layout.y, layout.x + layout.width, layout.y + layout.height];

/**
 * The day's title and the quiet words around it, as real text, so they follow
 * the reader's font, size and language. A scene draws them from a picture of
 * this; without one they are read here.
 */
export function WaitingWords({ ref, series, title, day, fontSize, left, width, titleTop, onPlace }: {
  ref?: Ref<View>;
  series: string;
  title: string;
  day: string;
  fontSize: FontSize;
  left: number;
  width: number;
  /** The top of the title. */
  titleTop: number;
  onPlace?: (place: WordsPlace) => void;
}) {
  const { colors } = useTheme();
  const quiet = [Typography.cardMeta, { color: colors.textMuted }];
  const setTitle = [dayTitleStyle(fontSize), { color: colors.text }];
  const [measured, setMeasured] = useState<{ lines: TitleLine[]; cuts: LineCut[] } | null>(null);
  const known = useRef({ widths: new Map<string, number>(), title: undefined as Box | undefined, foot: 0, set: null as { lines: TitleLine[]; cuts: LineCut[] } | null, told: '' });

  // The measurements come in no fixed order, and some from a render long past, so all of them are kept in one place.
  const tell = useCallback(() => {
    const { widths, title: box, foot, set: now } = known.current;
    if (!box || !foot || !now) return;
    const boxes = pieceBoxes(now.lines, now.cuts, (cut) => widths.get(`${cut.line}|${cut.text}`));
    if (!boxes) return;
    const widest = Math.max(...now.lines.map((line) => line.x + line.width));
    const place: WordsPlace = {
      title: [left, titleTop, left + widest, titleTop + box[3] - box[1]],
      all: [left, titleTop - ABOVE, left + widest, titleTop + foot],
      pieces: boxes.map(([x0, y0, x1, y1]) => [left + x0, titleTop + y0, left + x1, titleTop + y1]),
    };
    const said = JSON.stringify(place);
    if (said === known.current.told) return;
    known.current.told = said;
    onPlace?.(place);
  }, [left, onPlace, titleTop]);
  // Moved, but set the same: nothing is measured again.
  useEffect(tell, [tell]);

  const onLines = useCallback(({ nativeEvent: { lines } }: NativeSyntheticEvent<TextLayoutEventData>) => {
    if (!lines.length) return;
    const next = { lines: lines.map(({ text, x, y, width: long, height }) => ({ text, x, y, width: long, height })), cuts: cutTitle(lines) };
    known.current.set = next;
    setMeasured(next);
    tell();
  }, [tell]);

  const onTitleLayout = useCallback((event: LayoutChangeEvent) => {
    known.current.title = boxOf(event);
    tell();
  }, [tell]);
  // Told its lines, `AppText` leaves the breaks alone, so they are asked for here: the reader's title breaks by the same rule.
  const breaks = useLineBreaks({ children: title, onLayout: onTitleLayout });
  return (
    <View ref={ref} collapsable={false} cssInterop={false} style={StyleSheet.absoluteFill}>
      <View style={[styles.words, { left, width, top: titleTop }]}>
        <Text style={[quiet, styles.series]} numberOfLines={1}>{series}</Text>
        <Text
          style={setTitle}
          onLayout={breaks.onLayout ?? onTitleLayout}
          onTextLayout={(event) => { breaks.onTextLayout?.(event); onLines(event); }}
        >
          {breaks.children ?? title}
        </Text>
        <Text style={[quiet, styles.day]} onLayout={(event) => { known.current.foot = boxOf(event)[3]; tell(); }}>{day}</Text>
        {/* How far along its line each piece of the title begins. Measured, never seen. */}
        {measured?.cuts.filter((cut) => cut.before).map(({ line, before }) => (
          <Text
            key={`${line}|${before}`}
            style={[setTitle, styles.measure]}
            numberOfLines={1}
            onTextLayout={({ nativeEvent: { lines: [only] } }) => {
              if (!only) return;
              known.current.widths.set(`${line}|${before}`, only.width);
              tell();
            }}
          >
            {before}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** The quiet line over the title, and the space between them. */
const ABOVE = Typography.cardMeta.lineHeight + Spacing['2'];

const styles = StyleSheet.create({
  words: { position: 'absolute' },
  series: { position: 'absolute', left: 0, right: 0, top: -ABOVE },
  day: { marginTop: Spacing['3'] },
  measure: { position: 'absolute', opacity: 0 },
});
