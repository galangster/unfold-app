import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { pieces } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Strand, usePen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How many times a few words leave before all of them are known. */
const ROUNDS = 5;
const NOTE = Spacing['16'] + Spacing['8'];
/** Words leave from all over the line, never two neighbors in a row. */
const SCATTER = 0.6180339887;

/** In which round each word leaves, 1 to `ROUNDS`. */
export const leavesIn = (count: number): number[] => {
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => ((a * SCATTER) % 1) - ((b * SCATTER) % 1));
  const rounds: number[] = [];
  order.forEach((word, place) => { rounds[word] = Math.min(ROUNDS, 1 + Math.floor((place * ROUNDS) / count)); });
  return rounds;
};

/**
 * Learning by heart. Say it, tap, and a few words leave the page; say it again.
 * The moon fills as the words move from the page into the reader. Holding the
 * page brings them all back for a look, as often as anyone likes.
 */
export function MemoryScreen({ experience, reference, ...screen }: ShapedScreenProps<'scripture_meditation'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.42, tight: 0.34 });
  const pen = usePen(useFlow(still));
  const [round, setRound] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const learned = useSharedValue(0);
  const peek = useSharedValue(0);
  const pressed = useSharedValue(false);
  const full = round >= ROUNDS;

  const words = useMemo(() => experience.lines.flatMap((line) => pieces(line.text)), [experience.lines]);
  const leaves = useMemo(() => leavesIn(words.length), [words.length]);
  const box = { ...room.words, height: room.words.height - NOTE };
  const sizes = useFitted(useMemo(() => [[quote(words.join('  '))]], [words]), box);
  const face = presetFor('quote', sizes.quote, sizes.own);
  const cited = citedIn(reference, experience.translation).verse(...experience.lines.map((line) => line.verse));

  const turn = (to: number) => {
    setRound(to);
    learned.value = still ? to : withTiming(to, LightMove.travel);
    if (to === ROUNDS) Touch.arrives(); else if (to) Touch.tap();
  };
  const look = (on: boolean) => {
    setPeeking(on);
    peek.value = still ? Number(on) : withTiming(on ? 1 : 0, LightMove.gather);
    if (on) Touch.soft();
  };
  const next = () => { if (!full) turn(round + 1); };
  const gesture = Gesture.Exclusive(
    Gesture.LongPress().minDuration(240).maxDistance(80)
      .onStart(() => { pressed.value = true; runOnJS(look)(true); })
      // However the hold ends, also when the thumb drifts off, the words go again.
      .onFinalize(() => { if (pressed.value) runOnJS(look)(false); pressed.value = false; }),
    Gesture.Tap().onEnd((_event, done) => { if (done) runOnJS(next)(); }),
  );

  const { art } = room;
  const r = Math.min(art.height * 0.3, art.width * 0.24, 92);
  const cx = art.x + art.width / 2;
  const cy = art.y + art.height / 2;
  const round_ = useMemo(() => Skia.PathBuilder.Make().addCircle(cx, cy, r).build(), [cx, cy, r]);
  const rings = useMemo(() => [1.32, 1.68, 2.08].map((k) => Skia.PathBuilder.Make().addCircle(cx, cy, r * k).build()), [cx, cy, r]);
  const lit = useDerivedValue(() => {
    const share = 0.03 + (learned.value / ROUNDS) * 0.97;
    const edge = Math.abs(1 - 2 * share) * r;
    return Skia.Path.MakeFromSVGString(`M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${Math.max(0.01, edge)} ${r} 0 0 ${share < 0.5 ? 0 : 1} ${cx} ${cy - r}Z`) ?? Skia.Path.Make();
  }, [cx, cy, learned, r]);
  const halo = useDerivedValue(() => 0.2 + (0.8 * learned.value) / ROUNDS, [learned]);

  const cue = full
    ? 'Now say all of it out loud.'
    : round > 0 ? 'Say it again, then tap.' : 'Say it out loud, then tap.';
  // Everything that comes under the words, so that all of it has room from the start.
  const notes = [[own(experience.carry)], [from(`Hold the page to look. ${cited}`)]];
  const note = full ? own(experience.carry) : from(round > 0 ? `Hold the page to look. ${cited}` : cited);

  return (
    <MethodFrame screen={screen} cue={cue} done={full} onAgain={() => turn(0)} testID="memory-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={cx} y={cy} r={r * 2.9} pen={pen} strength={pen.isDark ? 0.34 : 0.7} opacity={halo} />
        {rings.map((path, index) => <Strand key={index} path={path} pen={pen} quiet={0.2 - index * 0.05} pace={0.03 + index * 0.01} shift={index * 0.38} opacity={halo} />)}
        <Circle cx={cx} cy={cy} r={r} color={pen.page} />
        <Circle cx={cx} cy={cy} r={r} color={pen.light} opacity={Tint.soft} />
        <Path path={lit}>
          <RadialGradient c={vec(cx + r * 0.3, cy - r * 0.35)} r={r * 1.7} colors={[pen.isDark ? pen.text : pen.page, pen.light, pen.line]} positions={[0, 0.42, 1]} />
        </Path>
        <Strand path={round_} pen={pen} quiet={0.4} />
      </Drawing>
      <GestureDetector gesture={gesture}>
        <View
          style={StyleSheet.absoluteFill}
          collapsable={false}
          accessible
          accessibilityRole="button"
          accessibilityLabel={experience.lines.map((line) => line.text).join(' ')}
          accessibilityHint="Takes a few more words away"
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={next}
          testID="memory-next"
        />
      </GestureDetector>
      <View pointerEvents="none" style={[styles.words, { left: box.x, top: box.y, width: box.width, height: box.height, columnGap: face.fontSize * 0.26 }]}>
        {words.map((word, index) => <Word key={index} text={word} leaves={leaves[index]} learned={learned} peek={peek} style={[face, { color: colors.text }]} line={colors.accent} />)}
      </View>
      <Stack lines={[note]} all={notes} name={`${full}-${round > 0}`} rect={{ ...room.words, y: box.y + box.height, height: NOTE }} rest={room.aside ? 'start' : 'center'} still={still || peeking} />
    </MethodFrame>
  );
}

/** One word, and the line it leaves behind. */
function Word({ text, leaves, learned, peek, style, line }: { text: string; leaves: number; learned: SharedValue<number>; peek: SharedValue<number>; style: object; line: string }) {
  const gone = useDerivedValue(() => Math.min(1, Math.max(0, learned.value - leaves + 1)), [leaves]);
  const word = useAnimatedStyle(() => ({ opacity: Math.max(1 - gone.value, peek.value) }));
  const rule = useAnimatedStyle(() => ({ opacity: interpolate(gone.value, [0, 1], [0, 0.75]) * (1 - peek.value * 0.6) }));
  return (
    <View>
      <Animated.View style={word}><Text maxFontSizeMultiplier={TextCap.display} style={style}>{text}</Text></Animated.View>
      <Animated.View style={[styles.rule, { backgroundColor: line }, rule]} />
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'center' },
  rule: { position: 'absolute', left: 0, right: 0, bottom: Spacing['1'], height: Stroke.line, borderRadius: Radius.bar },
});
