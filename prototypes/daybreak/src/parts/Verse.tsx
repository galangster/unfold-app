import { memo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { feel } from '../feel';
import { KEEP, OUT, REDUCED } from '../motion';
import type { Theme } from '../theme';
import { FACE, face } from '../type';
import { scripture } from './Scripture';

type Line = { x: number; y: number; w: number; h: number };
export const lineOf = (size: number) => Math.round(size * 1.5 * 2) / 2;

/** A verse. A touch keeps it: light runs along the words at about the speed they are read. */
export const Verse = memo(function Verse({ n, text, here, theme, still, size: SIZE, onKeep }: { size: number; n: number; onKeep: (n: number, kept: boolean) => void; text: string; here: boolean; theme: Theme; still: boolean }) {
  const LINE = lineOf(SIZE);
  const [lines, setLines] = useState<Line[]>([]);
  const [kept, setKept] = useState(false);
  const run = useSharedValue(0);
  const shown = useSharedValue(0);
  const mark = useSharedValue(0);
  const size = useRef({ w: 0, h: 0 });
  const length = lines.reduce((a, l) => a + Math.max(KEEP.least / KEEP.msPerPoint, l.w), 0);

  const toggle = () => {
    if (kept) {
      feel.stop();
      setKept(false);
      onKeep(n, false);
      shown.value = withTiming(0, { duration: KEEP.off });
      mark.value = withTiming(0, { duration: KEEP.off });
      return;
    }
    setKept(true);
    onKeep(n, true);
    const ms = still ? REDUCED : length * KEEP.msPerPoint;
    shown.value = still ? withTiming(1, { duration: REDUCED }) : 1;
    run.value = still ? length : 0;
    if (!still) run.value = withTiming(length, { duration: ms, easing: Easing.linear });
    if (still) feel.land(); else feel.keep(ms / 1000);
    mark.value = withDelay(Math.max(0, ms - 80), withTiming(1, { duration: KEEP.mark, easing: OUT }));
  };
  const drop = useAnimatedStyle(() => ({ opacity: mark.value, transform: [{ translateY: still ? 0 : (mark.value - 1) * 8 }] }));
  let from = 0;
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ selected: kept }} accessibilityLabel={`Verse ${n}. ${text}`} accessibilityHint={kept ? 'Removes it from what you kept' : 'Keeps this verse'} style={styles.verse}>
      {lines.map((l, i) => {
        const start = from;
        const w = Math.max(KEEP.least / KEEP.msPerPoint, l.w);
        from += w;
        return <Light key={i} line={l} start={start} span={w} run={run} shown={shown} color={theme.kept} first={i === 0} last={i === lines.length - 1} />;
      })}
      <Text maxFontSizeMultiplier={1.6} style={[styles.n, { color: here ? theme.accent : theme.soft, fontFamily: FACE[here ? 'uiBold' : 'uiMedium'].family }]}>{n}</Text>
      <Text style={{ ...face('read', SIZE), lineHeight: LINE, color: theme.ink }}
        onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; if (process.env.EXPO_OS === 'web') { const c = Math.round(size.current.h / LINE); setLines(Array.from({ length: c }, (_, i) => ({ x: 0, y: i * LINE, w: size.current.w * (i === c - 1 ? 0.7 : 0.97), h: LINE }))); } }}
        onTextLayout={(e) => setLines(e.nativeEvent.lines.map((l) => ({ x: l.x, y: l.y, w: l.width, h: l.height })))}>
        {scripture(text, SIZE)}
      </Text>
      <Animated.View style={[styles.mark, drop]}><View style={[styles.ribbon, { backgroundColor: theme.accent }]} /></Animated.View>
    </Pressable>
  );
});

function Light({ line, start, span, run, shown, color, first, last }: { line: Line; start: number; span: number; run: SharedValue<number>; shown: SharedValue<number>; color: string; first: boolean; last: boolean }) {
  const s = useAnimatedStyle(() => ({ opacity: shown.value, width: (line.w + 6) * Math.max(0, Math.min(1, (run.value - start) / span)) }));
  const r = { borderTopLeftRadius: first ? 7 : 0, borderTopRightRadius: first ? 7 : 0, borderBottomLeftRadius: last ? 7 : 0, borderBottomRightRadius: last ? 7 : 0 };
  return <Animated.View style={[styles.light, { left: line.x - 3, top: line.y, height: line.h, backgroundColor: color }, r, s]} />;
}

const styles = StyleSheet.create({
  verse: { marginBottom: 15 },
  n: { position: 'absolute', left: -28, top: 9, width: 20, textAlign: 'right', fontSize: 13 },
  light: { position: 'absolute' },
  mark: { position: 'absolute', left: -20, top: 34 },
  ribbon: { width: 9, height: 14, borderTopLeftRadius: 2, borderTopRightRadius: 2, borderBottomLeftRadius: 1, borderBottomRightRadius: 1 },
});
