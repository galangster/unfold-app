import { memo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { feel } from '../feel';
import { KEEP, OUT, REDUCED } from '../motion';
import type { Theme } from '../theme';
import { LAMP_GLOW } from '../theme';
import { FACE, face } from '../type';
import { scripture } from './Scripture';

type Line = { x: number; y: number; w: number; h: number };
export const lineOf = (size: number) => Math.round(size * 1.5 * 2) / 2;

/** A verse. A touch keeps it: light runs along the words at about the speed they are read, and the verse's number becomes a lamp, like a day that is done. */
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
  const lamp = useAnimatedStyle(() => ({ opacity: mark.value, transform: [{ scale: still ? 1 : 1.9 - 0.9 * mark.value }] }));
  const number = useAnimatedStyle(() => ({ opacity: 1 - mark.value }));
  // The bright point at the head of the light.
  const head = useAnimatedStyle(() => {
    let left = run.value;
    let i = 0;
    const span = (l: Line) => Math.max(KEEP.least / KEEP.msPerPoint, l.w);
    while (i < lines.length - 1 && left > span(lines[i]!)) { left -= span(lines[i]!); i++; }
    const l = lines[i];
    if (!l || still) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    return { opacity: shown.value * Math.min(1, run.value / 24) * Math.min(1, Math.max(0, length - run.value) / 24), transform: [{ translateX: l.x + l.w * Math.min(1, left / span(l)) - 4 }, { translateY: l.y + l.h / 2 - 4 }] };
  }, [lines, still, length]);
  let from = 0;
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ selected: kept }} accessibilityLabel={`Verse ${n}. ${text}`} accessibilityHint={kept ? 'Removes it from what you kept' : 'Keeps this verse'} style={styles.verse}>
      {lines.map((l, i) => {
        const start = from;
        const w = Math.max(KEEP.least / KEEP.msPerPoint, l.w);
        from += w;
        return <Light key={i} line={l} start={start} span={w} run={run} shown={shown} color={theme.kept} />;
      })}
      <Animated.Text maxFontSizeMultiplier={1.6} style={[styles.n, { color: here ? theme.accent : theme.soft, fontFamily: FACE[here ? 'uiBold' : 'uiMedium'].family }, number]}>{n}</Animated.Text>
      <Text style={{ ...face('read', SIZE), lineHeight: LINE, color: theme.ink }}
        onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; if (process.env.EXPO_OS === 'web') { const c = Math.round(size.current.h / LINE); setLines(Array.from({ length: c }, (_, i) => ({ x: 0, y: i * LINE, w: size.current.w * (i === c - 1 ? 0.7 : 1), h: LINE }))); } }}
        onTextLayout={(e) => setLines(e.nativeEvent.lines.map((l) => ({ x: l.x, y: l.y, w: l.width, h: l.height })))}>
        {scripture(text, SIZE)}
      </Text>
      <Animated.View pointerEvents="none" style={[styles.head, head]} />
      <Animated.View pointerEvents="none" style={[styles.lamp, { top: LINE / 2 - 5.5 }, lamp]}><LinearGradient colors={theme.lamp} style={styles.fire} /></Animated.View>
    </Pressable>
  );
});

/** One line's share of the light. It has no edge, so the lines run into one glow behind the words. */
function Light({ line, start, span, run, shown, color }: { line: Line; start: number; span: number; run: SharedValue<number>; shown: SharedValue<number>; color: string }) {
  const s = useAnimatedStyle(() => { const p = Math.max(0, Math.min(1, (run.value - start) / span)); return { opacity: shown.value * Math.min(1, p * 8), width: line.w * p }; });
  return <Animated.View pointerEvents="none" style={[styles.light, { left: line.x, top: line.y + line.h * 0.3, height: line.h * 0.4, backgroundColor: color, boxShadow: `0 0 ${Math.round(line.h * 0.42)}px ${Math.round(line.h * 0.3)}px ${color}` }, s]} />;
}

const styles = StyleSheet.create({
  verse: { marginBottom: 15 },
  n: { position: 'absolute', left: -34, top: 9, width: 20, textAlign: 'right', fontSize: 13 },
  light: { position: 'absolute', borderRadius: 999 },
  head: { position: 'absolute', left: 0, top: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFBEA', boxShadow: '0 0 10px 3px rgba(255,214,120,.95), 0 0 26px 10px rgba(255,190,80,.5)' },
  lamp: { position: 'absolute', left: -25, width: 11, height: 11, borderRadius: 5.5, boxShadow: LAMP_GLOW },
  fire: { flex: 1, borderRadius: 5.5 },
});
