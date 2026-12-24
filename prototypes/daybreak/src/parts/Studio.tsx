import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { PSALM } from '../content';
import { feel } from '../feel';
import type { Frame } from '../layout';
import { FADE, KEEP, OUT, PRESS, STUDIO } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import { RADIUS, SPACE, TOUCH } from '../space';
import { GLOW, lightOf, SPARK, type Theme } from '../theme';
import { face, LEADING, SIZE } from '../type';
import { Button } from './Button';
import { Field, NO_RING } from './Field';
import { scripture } from './Scripture';
import { Verse } from './Verse';

type Props = { f: Frame; theme: Theme; sky: SkyHandle; still: boolean; onClose: () => void };
type Look = { theme: Theme; still: boolean };
const TEXT = PSALM[7]!;

/** Three working versions of each control, on the real sky, with a grade and the reason. Only the first of each is used in the app. */
export function Studio({ f, theme, sky, still, onClose }: Props) {
  const look = { theme, still };
  const [one, setOne] = useState('');
  const mid = f.page.x + f.page.w / 2;
  return (
    <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={[styles.all, { paddingTop: f.top + SPACE[6], paddingLeft: f.page.x + SPACE[6], paddingRight: f.W - f.page.x - f.page.w + SPACE[6] }]} keyboardShouldPersistTaps="handled">
      <Part theme={theme} title="The main button">
        <Try theme={theme} name="Gold" grade={9} used why="Reads as the next step at a glance, in any light. The glint keeps to the sun’s side, and letting go sends its light out as a ring."><Button gold label="Read Day 3" onPress={() => undefined} still={still} theme={theme} sky={sky} mid={mid} /></Try>
        <Try theme={theme} name="Lens" grade={7} why="The loveliest under a finger. At rest it is as pale as the sky, so the next step is easy to miss."><Lens {...look} /></Try>
        <Try theme={theme} name="Horizon" grade={6} why="Holding it raises a sun inside, which suits Amen. For an ordinary tap it is a wait."><Horizon {...look} /></Try>
      </Part>
      <Part theme={theme} title="Keeping a verse">
        <Try wide theme={theme} name="Light and a lamp" grade={9} used why="The light runs as fast as the words are read, and leaves the same lamp a finished day does."><Page theme={theme}><Verse n={8} text={TEXT} here={false} size={SIZE.reader.start} theme={theme} still={still} onKeep={() => undefined} onFly={() => undefined} /></Page></Try>
        <Try wide theme={theme} name="Underline" grade={7} why="Quiet and exact, like a pen. It says marked more than treasured."><Page theme={theme}><Under {...look} /></Page></Try>
        <Try wide theme={theme} name="Warm words" grade={6} why="Beautiful as it happens. Afterwards gold words are harder to read than ink."><Page theme={theme}><Warm {...look} /></Page></Try>
      </Part>
      <Part theme={theme} title="Writing">
        <Try wide theme={theme} name="Line of light" grade={9} used why="Nothing between the words and the sky. The line reaches out as the words come."><Field value={one} onChange={setOne} label="Line of light" placeholder="Write a line" theme={theme} still={still} /></Try>
        <Try wide theme={theme} name="Slip of paper" grade={7} why="The clearest place to write, and the best for a long answer. It feels like a form after so much sky."><Slip {...look} /></Try>
        <Try wide theme={theme} name="Glow" grade={5} why="The softest of the three. With nothing written, it is hard to tell it is a place to write."><Glow {...look} /></Try>
      </Part>
      <Button pill label="Back to Today" onPress={onClose} theme={theme} />
    </ScrollView>
  );
}

function Part({ title, theme, children }: { title: string; theme: Theme; children: ReactNode }) {
  return <View style={styles.part}><Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>{title}</Text>{children}</View>;
}

function Try({ name, grade, used, why, wide, theme, children }: { name: string; grade: number; used?: boolean; why: string; wide?: boolean; theme: Theme; children: ReactNode }) {
  return (
    <View style={styles.one}>
      <View style={wide ? styles.wide : styles.middle}>{children}</View>
      <Text style={[styles.name, { color: theme.ink }]}>{`${name}, ${grade} out of 10${used ? '. In the app' : ''}`}</Text>
      <Text style={[styles.why, { color: theme.ink }]}>{why}</Text>
    </View>
  );
}

const Page = ({ theme, children }: { theme: Theme; children: ReactNode }) => <View style={[styles.page, { backgroundColor: theme.paper }]}>{children}</View>;

/** Clear glass. Light opens from the finger until it fills the button. */
function Lens({ theme, still }: Look) {
  const onFill = theme.onFill;
  const fill = useSharedValue(0);
  const at = useSharedValue({ x: 100, y: 27 });
  const ink = theme.ink;
  const s = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1 - (1 - PRESS.scale) * fill.value }] }));
  const said = useAnimatedStyle(() => ({ color: interpolateColor(fill.value, [0, 0.5], [ink, onFill]) }));
  const light = useAnimatedStyle(() => ({ opacity: fill.value, transform: [{ translateX: at.value.x - STUDIO.lens / 2 }, { translateY: at.value.y - STUDIO.lens / 2 }, { scale: still ? 1 : 0.1 + fill.value }] }));
  return (
    <Animated.View style={s}>
      <Pressable accessibilityRole="button" accessibilityLabel="Lens" style={[styles.pill, { borderColor: theme.ring, backgroundColor: theme.veil }]}
        onPressIn={(e) => { at.value = { x: e.nativeEvent.locationX ?? 100, y: e.nativeEvent.locationY ?? 27 }; fill.value = withTiming(1, { duration: FADE.long, easing: OUT }); feel.press(); }}
        onPressOut={() => { fill.value = withTiming(0, { duration: FADE.slow, easing: OUT }); }}>
        <View pointerEvents="none" style={styles.clip}><Animated.View style={[styles.lens, { backgroundColor: SPARK.touch, boxShadow: GLOW.touch }, light]} /></View>
        <Animated.Text pointerEvents="none" style={[styles.label, said]}>Read Day 3</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

/** Held, a morning rises inside it. Let go early, it sets again. */
function Horizon({ theme, still }: Look) {
  const up = useSharedValue(0);
  const ink = theme.ink;
  const onFill = theme.onFill;
  const said = useAnimatedStyle(() => ({ color: interpolateColor(up.value, [0.3, 0.6], [ink, onFill]) }));
  const rise = useAnimatedStyle(() => ({ opacity: still ? up.value : 1, transform: [{ translateY: still ? 0 : (1 - up.value) * TOUCH.button }] }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Horizon" style={[styles.pill, { borderColor: theme.ring }]}
      onPressIn={() => { up.value = withTiming(1, { duration: STUDIO.horizon, easing: OUT }); feel.gather(STUDIO.horizon / 1000); }}
      onPressOut={() => { feel.stop(); up.value = withDelay(FADE.quick, withSpring(0, PRESS.spring)); }}>
      <View pointerEvents="none" style={styles.clip}><Animated.View style={[StyleSheet.absoluteFill, rise]}><LinearGradient colors={theme.lamp} style={styles.fill} /></Animated.View></View>
      <Animated.Text pointerEvents="none" style={[styles.label, said]}>Hold to begin</Animated.Text>
    </Pressable>
  );
}

/** A thin line of light under each line of the verse. */
function Under({ theme, still }: Look) {
  const [kept, setKept] = useState(false);
  const [lines, setLines] = useState<{ y: number; w: number; h: number }[]>([]);
  const run = useSharedValue(0);
  const leading = Math.round(SIZE.reader.start * LEADING.read);
  const press = () => { const on = !kept; setKept(on); if (on) feel.land(); run.value = withTiming(on ? 1 : 0, { duration: still ? FADE.quick : on ? STUDIO.verse : KEEP.off }); };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={TEXT} accessibilityState={{ selected: kept }} onPress={press}>
      <Text style={{ ...face('read', SIZE.reader.start), lineHeight: leading, color: theme.ink }}
        onLayout={(e) => { if (process.env.EXPO_OS !== 'web') return; const { width, height } = e.nativeEvent.layout; const n = Math.round(height / leading); setLines(Array.from({ length: n }, (_, i) => ({ y: i * leading, w: width * (i === n - 1 ? 0.6 : 0.96), h: leading }))); }}
        onTextLayout={(e) => setLines(e.nativeEvent.lines.map((l) => ({ y: l.y, w: l.width, h: l.height })))}>{scripture(TEXT, SIZE.reader.start)}</Text>
      {lines.map((l, i) => <Stroke key={i} i={i} n={lines.length} run={run} color={theme.fill} style={{ top: l.y + l.h - SPACE[1], width: l.w }} />)}
    </Pressable>
  );
}
function Stroke({ i, n, run, color, style }: { i: number; n: number; run: SharedValue<number>; color: string; style: object }) {
  const s = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.001, Math.min(1, run.value * n - i)) }] }));
  return <Animated.View pointerEvents="none" style={[styles.stroke, style, { backgroundColor: color }, s]} />;
}

/** The words themselves turn, one after another. */
function Warm({ theme, still }: Look) {
  const [kept, setKept] = useState(false);
  const run = useSharedValue(0);
  const words = useRef(TEXT.split(' ')).current;
  const press = () => { const on = !kept; setKept(on); if (on) feel.land(); run.value = withTiming(on ? 1 : 0, { duration: still ? FADE.quick : on ? STUDIO.verse : KEEP.off }); };
  return <Pressable accessibilityRole="button" accessibilityLabel={TEXT} accessibilityState={{ selected: kept }} onPress={press} style={styles.words}>{words.map((w, i) => <Turned key={i} i={i} n={words.length} run={run} theme={theme} word={`${w} `} />)}</Pressable>;
}
function Turned({ i, n, run, theme, word }: { i: number; n: number; run: SharedValue<number>; theme: Theme; word: string }) {
  const ink = theme.ink;
  const warm = theme.accent;
  const none = lightOf(theme, 0);
  const full = lightOf(theme, 0.7);
  const s = useAnimatedStyle(() => { const p = Math.max(0, Math.min(1, (run.value * (n + 4) - i) / 4)); return { color: interpolateColor(p, [0, 1], [ink, warm]), textShadowColor: interpolateColor(p, [0, 1], [none, full]) }; });
  return <Animated.Text style={[styles.word, s]}>{scripture(word, SIZE.reader.start)}</Animated.Text>;
}

/** Paper, for the words to be written on. */
function Slip({ theme }: Look) {
  const [value, set] = useState('');
  return <TextInput multiline value={value} onChangeText={set} accessibilityLabel="Slip of paper" placeholder="Write a line" placeholderTextColor={theme.soft} selectionColor={theme.fill} style={[styles.slip, NO_RING, { backgroundColor: theme.paper, color: theme.ink, boxShadow: GLOW.tool }]} />;
}

/** No edge at all. A light behind the words grows with them. */
function Glow({ theme, still }: Look) {
  const [value, set] = useState('');
  const lit = useSharedValue(0.2);
  const s = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scaleX: 0.3 + 0.7 * lit.value }] }));
  const change = (v: string) => { set(v); const to = Math.min(1, 0.3 + v.length / 40); lit.value = still ? to : withSpring(to, PRESS.spring); };
  return <View><Animated.View pointerEvents="none" style={[styles.glow, { boxShadow: GLOW.button(theme), backgroundColor: lightOf(theme, 0.3) }, s]} /><TextInput value={value} onChangeText={change} accessibilityLabel="Glow" placeholder="Write a line" placeholderTextColor={theme.soft} selectionColor={theme.fill} style={[styles.open, NO_RING, { color: theme.ink }]} /></View>;
}

const styles = StyleSheet.create({
  all: { paddingBottom: SPACE[20], gap: SPACE[16], alignItems: 'center' },
  part: { alignSelf: 'stretch', gap: SPACE[10] },
  title: { ...face('title', SIZE.title.heading), textAlign: 'center' },
  one: { alignItems: 'center' },
  middle: { minHeight: TOUCH.button, justifyContent: 'center' },
  wide: { alignSelf: 'stretch' },
  name: { ...face('uiBold', SIZE.ui.label), marginTop: SPACE[4] },
  why: { ...face('ui', SIZE.ui.label), textAlign: 'center', marginTop: SPACE[1], maxWidth: 320 },
  page: { borderRadius: RADIUS.swatch, borderCurve: 'continuous', paddingTop: SPACE[5], paddingBottom: SPACE[2], paddingLeft: SPACE[10], paddingRight: SPACE[4] },
  pill: { minHeight: TOUCH.button, minWidth: 200, borderRadius: RADIUS.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  clip: { ...StyleSheet.absoluteFill, borderRadius: RADIUS.full, overflow: 'hidden' },
  fill: { flex: 1 },
  lens: { position: 'absolute', width: STUDIO.lens, height: STUDIO.lens, borderRadius: RADIUS.full },
  label: face('uiBold', SIZE.ui.button),
  stroke: { position: 'absolute', left: 0, height: 2.5, borderRadius: RADIUS.full, transformOrigin: 'left' },
  words: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: SPACE[3] },
  word: { ...face('read', SIZE.reader.start), textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 }, ...({ whiteSpace: 'pre' } as object) },
  slip: { ...face('read', SIZE.read.answer, LEADING.passage), minHeight: 120, padding: SPACE[4], borderRadius: RADIUS.swatch, borderCurve: 'continuous', textAlignVertical: 'top' },
  glow: { position: 'absolute', left: SPACE[10], right: SPACE[10], top: SPACE[5], bottom: SPACE[5], borderRadius: RADIUS.full },
  open: { ...face('read', SIZE.read.answer, LEADING.passage), minHeight: TOUCH.button, textAlign: 'center' },
});
