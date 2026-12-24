import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { feel } from '../feel';
import { KEEP, OUT, REDUCED } from '../motion';
import { PAGE } from '../layout';
import { RADIUS, SPACE } from '../space';
import { GLOW, SPARK, type Theme } from '../theme';
import { FACE, face, SIZE } from '../type';
import { scripture } from './Scripture';

type Line = { x: number; y: number; w: number; h: number };
/** A short last line still takes a moment. */
const span = (l: Line) => { 'worklet'; return Math.max(KEEP.least / KEEP.msPerPoint, l.w); };

/** A browser gives no lines, so they are read from where the words fell. */
function webLines({ target }: { target: Element }, h: number): Line[] {
  const box = target.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(target);
  const wide: number[] = [];
  for (const r of Array.from(range.getClientRects())) { const i = Math.floor((r.top + r.height / 2 - box.top) / h); wide[i] = Math.max(wide[i] ?? 0, r.right - box.left); }
  return wide.map((w, i) => ({ x: 0, y: i * h, w, h }));
}

/** A verse. A touch keeps it: light runs along the words at about the speed they are read, and the verse's number becomes a lamp, like a day that is done. */
export const Verse = memo(function Verse({ n, text, here, theme, still, size, onKeep, onFly }: { /** The light has run, and leaves from the verse's lamp. */ onFly: (from: { x: number; y: number }) => void; size: number; n: number; onKeep: (n: number, kept: boolean) => void; text: string; here: boolean; theme: Theme; still: boolean }) {
  const type = face('read', size);
  const LINE = type.lineHeight!;
  const [lines, setLines] = useState<Line[]>([]);
  const [kept, setKept] = useState(false);
  /** How much of the verse the light has run along, so it still covers all of it when the lines change. */
  const run = useSharedValue(0);
  const shown = useSharedValue(0);
  const mark = useSharedValue(0);
  const lit = useRef<View>(null);
  const flying = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(flying.current), []);
  const length = lines.reduce((a, l) => a + span(l), 0);

  const toggle = () => {
    clearTimeout(flying.current);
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
    shown.value = still ? withTiming(KEEP.rest, { duration: REDUCED }) : withSequence(withTiming(1, { duration: 0 }), withDelay(ms, withTiming(KEEP.rest, { duration: KEEP.settle })));
    run.value = still ? 1 : 0;
    if (!still) run.value = withTiming(1, { duration: ms, easing: Easing.linear });
    if (still) feel.land(); else feel.keep(ms / 1000);
    if (!still) flying.current = setTimeout(() => lit.current?.measureInWindow((x, y, w, h) => onFly({ x: x + w / 2, y: y + h / 2 })), ms + KEEP.mark);
    mark.value = withDelay(Math.max(0, ms - 80), withTiming(1, { duration: KEEP.mark, easing: OUT }));
  };
  const lamp = useAnimatedStyle(() => ({ opacity: mark.value, transform: [{ scale: still ? 1 : 1.9 - 0.9 * mark.value }] }));
  const number = useAnimatedStyle(() => ({ opacity: 1 - mark.value }));
  // The bright point at the head of the light. It goes behind the words, never over them.
  const head = useAnimatedStyle(() => {
    const gone = run.value * length;
    let left = gone;
    let i = 0;
    while (i < lines.length - 1 && left > span(lines[i]!)) { left -= span(lines[i]!); i++; }
    const l = lines[i];
    if (!l || still) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    return { opacity: shown.value * Math.min(1, gone / 24) * Math.min(1, Math.max(0, length - gone) / 24), transform: [{ translateX: l.x + l.w * Math.min(1, left / span(l)) - 4 }, { translateY: l.y + l.h / 2 - 4 }] };
  }, [lines, still, length]);
  let from = 0;
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ selected: kept }} accessibilityLabel={`Verse ${n}. ${text}`} accessibilityHint={kept ? 'Removes it from what you kept' : 'Keeps this verse'} style={styles.verse}>
      {lines.map((l, i) => {
        const start = from;
        const w = span(l);
        from += w;
        return <Light key={i} line={l} start={start} span={w} length={length} run={run} shown={shown} color={theme.kept} />;
      })}
      <Animated.Text maxFontSizeMultiplier={1.6} style={[styles.n, { color: here ? theme.accent : theme.soft, fontFamily: FACE[here ? 'uiBold' : 'uiMedium'].family }, number]}>{n}</Animated.Text>
      <Animated.View pointerEvents="none" style={[styles.head, head]} />
      <Text style={[type, { color: theme.ink }]}
        onLayout={process.env.EXPO_OS !== 'web' ? undefined : (e) => setLines(webLines(e.nativeEvent as unknown as { target: Element }, LINE))}
        onTextLayout={(e) => setLines(e.nativeEvent.lines.map((l) => ({ x: l.x, y: l.y, w: l.width, h: l.height })))}>
        {scripture(text, size)}
      </Text>
      <Animated.View ref={lit} collapsable={false} pointerEvents="none" style={[styles.lamp, { top: LINE / 2 - 5.5 }, lamp]}><LinearGradient colors={theme.lamp} style={styles.fire} /></Animated.View>
    </Pressable>
  );
});

/** One line's share of the light. It has no edge, so the lines run into one glow behind the words. */
function Light({ line, start, span, length, run, shown, color }: { line: Line; start: number; span: number; length: number; run: SharedValue<number>; shown: SharedValue<number>; color: string }) {
  const s = useAnimatedStyle(() => { const p = Math.max(0, Math.min(1, (run.value * length - start) / span)); return { opacity: shown.value * Math.min(1, p * 8), transform: [{ scaleX: Math.max(0.001, p) }] }; }, [length, span, start]);
  return <Animated.View pointerEvents="none" style={[styles.light, { width: line.w, left: line.x, top: line.y + line.h * 0.3, height: line.h * 0.4, backgroundColor: color, boxShadow: GLOW.kept(line.h, color) }, s]} />;
}

const styles = StyleSheet.create({
  verse: { marginBottom: SPACE[4] },
  n: { position: 'absolute', ...PAGE.beside.number, textAlign: 'right', fontSize: SIZE.ui.small },
  light: { position: 'absolute', transformOrigin: 'left', borderRadius: RADIUS.full },
  head: { position: 'absolute', left: 0, top: 0, width: 8, height: 8, borderRadius: RADIUS.full, backgroundColor: SPARK.point, boxShadow: GLOW.point },
  lamp: { position: 'absolute', ...PAGE.beside.lamp, width: 11, height: 11, borderRadius: RADIUS.full, boxShadow: GLOW.lamp },
  fire: { flex: 1, borderRadius: RADIUS.full },
});
