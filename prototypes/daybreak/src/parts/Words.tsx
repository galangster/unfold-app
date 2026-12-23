import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, interpolateColor, measure, useAnimatedRef, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { REDUCED, WORDS } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import type { Theme } from '../theme';
import { scripture } from './Scripture';

// The same shapes as OUT and IN_OUT in motion.ts, written out so each word costs nothing.
const ease = (p: number) => { 'worklet'; return 1 - Math.pow(1 - p, 5); };
const easeOut = (p: number) => { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };

export type WordsHandle = {
  /** Light the words, nearest the sun first. `sun` is where the sun will be; without it, where it is going now. */
  light: (o?: { delay?: number; per?: number; sun?: { x: number; y: number } }) => void;
  leave: () => void;
  finish: () => void;
  hide: () => void;
};
type Props = { text: string; size: number; font: string; color: string; theme: Theme; sky: SkyHandle; still: boolean; shown?: boolean; leading?: number; heading?: boolean; align?: 'center' | 'left'; style?: ViewStyle };

export const Words = forwardRef<WordsHandle, Props>(function Words(p, ref) {
  const { text, size, font, color, theme, sky, still, leading = 1.08, heading, align = 'center' } = p;
  const words = useMemo(() => text.split(/\s+/), [text]);
  const box = useAnimatedRef<Animated.View>();
  const [first] = useState(p.shown ? 1e6 : -1);
  const clock = useSharedValue(first);
  const gone = useSharedValue(0);
  const spots = useSharedValue<{ x: number; y: number }[]>([]);
  const delays = useSharedValue<number[]>([]);
  const laid = useRef<{ x: number; y: number }[]>([]);
  const want = useRef<(() => void) | null>(null);

  useImperativeHandle(ref, () => {
    const run = (delay: number, per: number, sun: { x: number; y: number } | null) => {
      'worklet';
      gone.value = 0;
      if (still) { delays.value = []; clock.value = -1; clock.value = withTiming(WORDS.ms, { duration: REDUCED, easing: Easing.linear }); return; }
      const at = measure(box);
      const s = sun ?? { x: sky.store.value.to.x, y: sky.store.value.to.y };
      const far = spots.value.map((w) => Math.hypot((at?.pageX ?? 0) + w.x - s.x, (at?.pageY ?? 0) + w.y - s.y));
      const near = Math.min(...far);
      const d = far.map((f, i) => delay + (f - near) * per + i * WORDS.each);
      delays.value = d;
      const total = Math.max(...d) + WORDS.ms;
      clock.value = -1;
      clock.value = withTiming(total, { duration: total, easing: Easing.linear });
    };
    return {
      light: (o = {}) => {
        const go = () => scheduleOnUI(run, o.delay ?? 0, o.per ?? WORDS.per, o.sun ?? null);
        if (laid.current.filter(Boolean).length === words.length) go();
        else want.current = go;
      },
      leave: () => { gone.value = withTiming(1e4, { duration: still ? 1 : 1e4, easing: Easing.linear }); },
      finish: () => { want.current = null; gone.value = 0; clock.value = 1e6; },
      hide: () => { gone.value = 0; clock.value = -1; },
    };
  }, [box, clock, delays, gone, sky.store, spots, still, words.length]);

  const place = (i: number, x: number, y: number) => {
    laid.current[i] = { x, y };
    if (laid.current.filter(Boolean).length < words.length) return;
    spots.value = [...laid.current];
    const go = want.current;
    want.current = null;
    go?.();
  };
  const type: TextStyle = { fontFamily: font, fontSize: size, lineHeight: Math.round(size * leading), color, letterSpacing: font.startsWith('PP') ? -0.012 * size : 0 };
  return (
    <Animated.View ref={box} accessible accessibilityRole={heading ? 'header' : 'text'} accessibilityLabel={text}
      style={[styles.row, { justifyContent: align === 'center' ? 'center' : 'flex-start' }, p.style]}>
      {words.map((w, i) => (
        <Word key={i} i={i} word={i < words.length - 1 ? w + ' ' : w} type={type} glow={theme.glow} clock={clock} gone={gone} delays={delays} still={still} onPlace={place} />
      ))}
    </Animated.View>
  );
});

type WordProps = { i: number; word: string; type: TextStyle; glow: string; clock: SharedValue<number>; gone: SharedValue<number>; delays: SharedValue<number[]>; still: boolean; onPlace: (i: number, x: number, y: number) => void };
function Word({ i, word, type, glow, clock, gone, delays, still, onPlace }: WordProps) {
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (clock.value - (delays.value[i] ?? 0)) / WORDS.ms));
    const e = clock.value < 0 ? 0 : still ? p : ease(p);
    const q = still ? (gone.value > 0 ? 1 : 0) : easeOut(Math.max(0, Math.min(1, (gone.value - i * WORDS.leaveEach) / WORDS.leaveMs)));
    const light = still ? 0 : 1 - Math.max(0, (p - WORDS.glowUntil) / (1 - WORDS.glowUntil));
    return {
      opacity: e * (1 - q),
      transform: [{ translateY: still ? 0 : (1 - e) * WORDS.lift - q * WORDS.leaveLift }],
      textShadowColor: interpolateColor(light, [0, 1], [`rgba(${glow},0)`, `rgba(${glow},0.95)`]),
    };
  });
  return (
    <Animated.Text allowFontScaling maxFontSizeMultiplier={1.35} style={[type, styles.word, style]}
      onLayout={(e) => { const l = e.nativeEvent.layout; onPlace(i, l.x + l.width / 2, l.y + l.height / 2); }}>
      {scripture(word, type.fontSize ?? 20)}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  // Room for the light and for the ends of letters, without moving the line.
  word: { textShadowRadius: 22, textShadowOffset: { width: 0, height: 0 }, ...({ whiteSpace: 'pre' } as object) },
});
