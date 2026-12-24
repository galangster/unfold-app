import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolateColor, measure, useAnimatedRef, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { REDUCED, WORDS } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import { lightOf, type Theme } from '../theme';
import { SPACE } from '../space';
import { face, type Role } from '../type';
import { scripture } from './Scripture';

/** Around each word, as far as its light reaches. */
const ROOM = SPACE[6];

// The same shapes as OUT and IN_OUT in motion.ts, written out so each word costs nothing.
const ease = (p: number) => { 'worklet'; return 1 - Math.pow(1 - p, 5); };
const easeOut = (p: number) => { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };

export type WordsHandle = {
  /** Light the words, nearest the sun first, or with `read` in the order they are read, this many milliseconds apart. `sun` is where the sun will be; without it, where it is going now. */
  light: (o?: { delay?: number; per?: number; read?: number; sun?: { x: number; y: number } }) => void;
  leave: () => void;
  finish: () => void;
  hide: () => void;
};
type Props = { text: string; size: number; role?: Role; color: string; theme: Theme; sky: SkyHandle; still: boolean; shown?: boolean; leading?: number; heading?: boolean; align?: 'center' | 'left'; /** The room there is. With it, the lines come out even, and no word is left alone. */ within?: number; /** How far the phone's own text size may grow it. 0 is as far as it likes, for words that belong to a page of reading. */ cap?: number; style?: ViewStyle };

const lineCount = (w: number[], room: number) => { let n = 1, x = 0; for (const v of w) { if (x > 0 && x + v > room) { n++; x = 0; } x += v; } return n; };
/** The narrowest measure that needs no more lines than the room itself does. */
function even(w: number[], room: number) {
  const n = lineCount(w, room);
  if (n === 1) return undefined;
  let lo = Math.max(...w), hi = room;
  while (hi - lo > 1) { const mid = (lo + hi) / 2; if (lineCount(w, mid) > n) lo = mid; else hi = mid; }
  return Math.min(room, Math.ceil(hi) + 1);
}

export const Words = forwardRef<WordsHandle, Props>(function Words(p, ref) {
  const { text, size, role = 'title', color, theme, sky, still, leading, heading, within, align = 'center', cap = 1.35 } = p;
  // "O LORD" is one breath, so it is never split over two lines.
  const words = useMemo(() => text.replace(/\bO (?=LORD|God)/g, 'O\u00a0').split(' '), [text]);
  const box = useAnimatedRef<Animated.View>();
  const [first] = useState(p.shown ? 1e6 : -1);
  const clock = useSharedValue(first);
  const gone = useSharedValue(0);
  const spots = useSharedValue<{ x: number; y: number }[]>([]);
  const delays = useSharedValue<number[]>([]);
  const laid = useRef<{ x: number; y: number }[]>([]);
  const want = useRef<(() => void) | null>(null);
  const wide = useRef<number[]>([]);
  const [widths, setWidths] = useState<number[]>([]);
  const measured = useMemo(() => (within && widths.length === words.length ? even(widths, within) : undefined), [widths, within, words.length]);

  useImperativeHandle(ref, () => {
    const run = (delay: number, per: number, read: number, sun: { x: number; y: number } | null) => {
      'worklet';
      gone.value = 0;
      if (still) { delays.value = []; clock.value = -1; clock.value = withTiming(WORDS.ms, { duration: REDUCED, easing: Easing.linear }); return; }
      const at = measure(box);
      const s = sun ?? { x: sky.store.value.to.x, y: sky.store.value.to.y };
      const far = spots.value.map((w) => Math.hypot((at?.pageX ?? 0) + w.x - s.x, (at?.pageY ?? 0) + w.y - s.y));
      const near = Math.min(...far);
      const d = far.map((f, i) => delay + (read ? i * read : (f - near) * per + i * WORDS.each));
      delays.value = d;
      const total = Math.max(...d) + WORDS.ms;
      clock.value = -1;
      clock.value = withTiming(total, { duration: total, easing: Easing.linear });
    };
    return {
      light: (o = {}) => {
        const go = () => scheduleOnUI(run, o.delay ?? 0, o.per ?? WORDS.per, o.read ?? 0, o.sun ?? null);
        if (laid.current.filter(Boolean).length === words.length) go();
        else want.current = go;
      },
      leave: () => { const end = words.length * WORDS.leaveEach + WORDS.leaveMs; gone.value = withTiming(end, { duration: still ? 1 : end, easing: Easing.linear }); },
      finish: () => { want.current = null; gone.value = 0; clock.value = 1e6; },
      hide: () => { gone.value = 0; clock.value = -1; },
    };
  }, [box, clock, delays, gone, sky.store, spots, still, words.length]);

  const place = (i: number, x: number, y: number, w: number) => {
    laid.current[i] = { x, y };
    wide.current[i] = w;
    if (laid.current.filter(Boolean).length < words.length) return;
    if (within) setWidths((was) => (was.length === words.length && was.every((v, k) => Math.abs(v - wide.current[k]!) < 0.5) ? was : [...wide.current]));
    spots.value = [...laid.current];
    const go = want.current;
    want.current = null;
    go?.();
  };
  const type: TextStyle = { ...face(role, size, leading), color };
  return (
    <Animated.View ref={box} accessible accessibilityRole={heading ? 'header' : 'text'} accessibilityLabel={text}
      style={[styles.row, { justifyContent: align === 'center' ? 'center' : 'flex-start' }, measured ? { maxWidth: measured } : null, p.style]}>
      {words.map((w, i) => (
        <Word key={i} cap={cap} i={i} word={i < words.length - 1 ? w + ' ' : w} type={type} from={lightOf(theme, 0)} to={lightOf(theme, 0.95)} clock={clock} gone={gone} delays={delays} still={still} onPlace={place} />
      ))}
    </Animated.View>
  );
});

type WordProps = { cap: number; i: number; word: string; type: TextStyle; from: string; to: string; clock: SharedValue<number>; gone: SharedValue<number>; delays: SharedValue<number[]>; still: boolean; onPlace: (i: number, x: number, y: number, w: number) => void };
function Word({ cap, i, word, type, from, to, clock, gone, delays, still, onPlace }: WordProps) {
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (clock.value - (delays.value[i] ?? 0)) / WORDS.ms));
    const e = clock.value < 0 ? 0 : still ? p : ease(p);
    const q = still ? (gone.value > 0 ? 1 : 0) : easeOut(Math.max(0, Math.min(1, (gone.value - i * WORDS.leaveEach) / WORDS.leaveMs)));
    const light = still ? 0 : 1 - Math.max(0, (p - WORDS.glowUntil) / (1 - WORDS.glowUntil));
    return {
      opacity: e * (1 - q),
      transform: [{ translateY: still ? 0 : (1 - e) * WORDS.lift - q * WORDS.leaveLift }],
      textShadowColor: interpolateColor(light, [0, 1], [from, to]),
    };
  });
  return (
    <Animated.Text allowFontScaling maxFontSizeMultiplier={cap} style={[type, styles.word, style]}
      onLayout={(e) => { const l = e.nativeEvent.layout; onPlace(i, l.x + l.width / 2, l.y + l.height / 2, l.width - ROOM * 2); }}>
      {scripture(word, type.fontSize ?? 20)}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  // Room for the light and for the ends of letters, without moving the line. An iPhone cuts off what is drawn past it.
  word: { paddingHorizontal: ROOM, paddingTop: ROOM, paddingBottom: ROOM, marginHorizontal: -ROOM, marginTop: -ROOM, marginBottom: -ROOM, textShadowRadius: 22, textShadowOffset: { width: 0, height: 0 }, ...({ whiteSpace: 'pre' } as object) },
});
