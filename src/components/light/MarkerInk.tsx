import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { InkStroke } from '@/components/light/InkStroke';
import { HIGHLIGHT_STROKE_STOPS, highlightInk, type StrokeFit } from '@/constants/bible-highlight-colors';
import { getBibleHighlightStrokeStyle, type BibleTextLine } from '@/lib/bible-reader-visuals';
import { MARKER_ROOM, markerStroke } from '@/lib/marker-stroke';
import type { BibleHighlightColor } from '@/lib/store';

/**
 * One line of a highlight, as a marker leaves it. Put it behind the words. A
 * mark the reader has just made is drawn by the pen; an older one is there.
 */
export function MarkerInk({ line, fontSize, fit, color, isDark, seed, order = 0, drawn = false, snug = false, testID }: {
  /** Where the words of this line are. */
  line: BibleTextLine;
  fontSize: number;
  fit: StrokeFit;
  color: BibleHighlightColor;
  isDark: boolean;
  /** Any whole number that stays with this line of this mark. It picks the unevenness. */
  seed: number;
  /** Which line of the mark this is, so the pen draws them in turn. */
  order?: number;
  drawn?: boolean;
  /** Something stands right before the words, such as a verse number. */
  snug?: boolean;
  testID?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const frame = getBibleHighlightStrokeStyle(line, fontSize, fit, snug);
  const width = frame.width + MARKER_ROOM * 2;
  const height = frame.height + MARKER_ROOM * 2;
  const stroke = useMemo(() => markerStroke({ width, height, seed }), [height, seed, width]);
  const { rgb, peak } = highlightInk(color, isDark);
  const ink = `rgb(${rgb})`;
  return (
    <InkStroke
      line={order}
      width={width}
      drawn={drawn}
      leans
      style={[styles.stroke, { left: frame.left - MARKER_ROOM, top: frame.top - MARKER_ROOM, width, height }]}
    >
      <View testID={testID} style={StyleSheet.absoluteFill}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`ink${id}`} x1="0" y1="0" x2="1" y2="0">
              {HIGHLIGHT_STROKE_STOPS.map((stop) => (
                <Stop key={stop.location} offset={stop.location} stopColor={ink} stopOpacity={peak * stop.alpha} />
              ))}
            </LinearGradient>
            <ClipPath id={`edge${id}`}><Path d={stroke.outline} /></ClipPath>
          </Defs>
          <Path d={stroke.outline} fill={`url(#ink${id})`} />
          <G clipPath={`url(#edge${id})`}>
            {stroke.streaks.map((streak) => (
              <Path key={streak.path} d={streak.path} stroke={ink} strokeWidth={streak.width} strokeOpacity={peak * streak.strength} />
            ))}
          </G>
        </Svg>
      </View>
    </InkStroke>
  );
}

const styles = StyleSheet.create({ stroke: { position: 'absolute' } });
