import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Skia } from '@shopify/react-native-skia';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Measure, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { bare, pieces, plain, runsIn } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen } from '../kit/Drawing';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { centered, useRoom, type Rect } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { Words, usePlaces, type Face } from '../kit/Words';
import { otherOf } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** From this much of a line's height apart, a word stands on another line. */
const NEXT_LINE = 0.5;
/** When the words that go have gone, and when the ones that come arrive, along the slider. */
const LEAVES = [0.04, 0.34];
const COMES = [0.66, 0.96];
const TRACK = Size.touch + Spacing['6'];
/** How each translation is named under the slider. */
const NAMED: Record<string, string> = { BSB: 'BSB, today', KJV: 'KJV, 1611' };

const same = (word: string) => bare(plain(word)).toLowerCase();
/** The words two lines share, in order: the longest run of pairs, so as few as possible are called different. */
export const shared = (a: readonly string[], b: readonly string[]): [number, number][] => {
  const long = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) long[i][j] = same(a[i]) === same(b[j]) ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (same(a[i]) === same(b[j])) pairs.push([i++, j++]);
    else if (long[i + 1][j] >= long[i][j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
};

/**
 * Comparing translations. One verse and a slider. As it goes across, the words
 * both translations share glide to where the other one has them, and only the
 * ones that differ change, in gold.
 */
export function ComparativeScreen({ experience, reference, ...screen }: ShapedScreenProps<'comparative_translation'>) {
  const { still } = screen;
  const { line, other, notes, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.72 });
  const pen = usePen(useFlow(still));
  const [here, there] = useMemo(() => [pieces(line.text), pieces(other.text)], [line.text, other.text]);
  const pairs = useMemo(() => shared(here, there), [here, there]);
  const box: Rect = centered({ ...room.art, height: room.art.height - TRACK }, Measure.dialog);
  const track = centered({ ...room.art, y: room.art.y + room.art.height - TRACK, height: TRACK }, Measure.action);
  const knob = track.y + Size.touch / 2;
  const steps = useSteps({ count: 2, way: 'right', reach: track.width, still });
  const { at, step } = steps;
  const slid = useDerivedValue(() => Math.min(1, Math.max(0, at.value)));
  const sizes = useFitted(useMemo(() => [[quote(line.text)], [quote(other.text)]], [line.text, other.text]), { width: box.width * 0.94, height: box.height });
  const face = presetFor('quote', sizes.quote, sizes.own);
  const first = usePlaces(here.length);
  const second = usePlaces(there.length);
  const [picked, setPicked] = useState(0);
  const runs = useMemo(() => [notes.map((note) => runsIn(here, [note.here])[0]), notes.map((note) => runsIn(there, [note.there])[0])], [here, notes, there]);
  const pages = useMemo(() => notes.map((note) => [from(`${bare(note.here)}, ${bare(note.there)}`), own(note.note)]), [notes]);
  const pick = (index: number) => {
    Touch.select();
    setPicked(index);
  };
  const go = () => {
    if (step === 0) steps.next(); else steps.previous();
    // Each time it goes across, the next thing to notice comes up.
    if (steps.done) setPicked((picked + 1) % notes.length);
  };
  const tall = (places: readonly Rect[] | null) => (places ? Math.max(...places.map((place) => place.y + place.height)) : 0);
  const top = (places: readonly Rect[] | null) => box.y + Math.max(0, (box.height - tall(places)) / 2);
  const left = useDerivedValue(() => track.x + track.width * slid.value, [track.width, track.x]);
  const rail = useMemo(() => Skia.PathBuilder.Make().moveTo(track.x, knob).lineTo(track.x + track.width, knob).build(), [knob, track.width, track.x]);
  const texts = [line.text, other.text];
  const names = [translation, otherOf(translation)];
  const places = step === 0 ? first.places : second.places;
  const cited = citedIn(reference, names[step]).verse(line.verse);

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'Tap a gold word to read about it.' : 'Slide across. Only the gold words change.'} says={`${names[step]}. ${texts[step]}`} done={steps.done} onAgain={() => { setPicked(0); steps.again(); }} testID="comparative-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={left} y={knob} r={room.width * 0.6} pen={pen} strength={pen.isDark ? 0.26 : 0.6} />
        <Strand path={rail} pen={pen} quiet={0.5} weight={Stroke.strong} pace={0.12} />
        <Spark x={left} y={knob} pen={pen} r={11} reach={4} />
      </Drawing>
      {names.map((name, index) => <Text key={name} pointerEvents="none" maxFontSizeMultiplier={TextCap.fixed} style={[Type.line.text.sm, styles.at, { top: track.y + Size.touch, color: step === index ? colors.text : colors.textMuted }, index === 0 ? { left: track.x } : { right: room.width - track.x - track.width }]}>{NAMED[name] ?? name}</Text>)}
      {/* Both lines are laid out unseen, and the words then drawn between the two. */}
      {[{ words: here, on: first }, { words: there, on: second }].map(({ words, on }, index) => (
        <View key={index} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.at, styles.unseen, { left: box.x, width: box.width, top: box.y }]}><Words words={words} face={face} ink={colors.text} onPlace={on.onPlace} /></View>
      ))}
      <StepSurface steps={{ ...steps, next: go, previous: go }} label={cited} value={texts[step]} />
      {first.places && second.places ? (
        <View pointerEvents="none" style={[styles.at, { left: box.x, top: 0 }]}>
          {pairs.map(([i, j]) => <Shared key={`${i}-${j}`} a={first.places![i]} b={second.places![j]} up={top(first.places)} down={top(second.places)} text={here[i]} then={there[j]} at={slid} face={face} />)}
          {here.map((word, i) => (pairs.some(([held]) => held === i) ? null : <Different key={`a${i}`} place={first.places![i]} top={top(first.places)} text={word} at={slid} way={1} face={face} />))}
          {there.map((word, j) => (pairs.some(([, held]) => held === j) ? null : <Different key={`b${j}`} place={second.places![j]} top={top(second.places)} text={word} at={slid} way={-1} face={face} />))}
        </View>
      ) : null}
      {places ? runs[step].map((run, index) => {
        const start = places[run[0]];
        if (!start) return null;
        const wide = run.reduce((most, held) => (Math.abs(places[held].y - start.y) < 2 ? places[held].x + places[held].width - start.x : most), start.width);
        return <PressFade key={index} activeOpacity={PressOpacity.none} accessibilityRole="button" accessibilityLabel={pages[index].map((said) => said.text).join('. ')} onPress={() => pick(index)} style={[styles.at, { left: box.x + start.x - Spacing['1'], width: wide + Spacing['2'], top: top(places) + start.y + (start.height - Size.touch) / 2, height: Size.touch }]} testID={`comparative-${index}`} />;
      }) : null}
      <Stack lines={pages[picked]} all={pages} name={picked} rect={room.words} rest={room.aside ? 'center' : 'start'} still={still} />
    </MethodFrame>
  );
}

/** A word both have. It glides along its line to where the other one has it. A word that stands on another line there, or opens with another mark, fades across instead, so that no two words cross. */
function Shared({ a, b, up, down, text, then, at, face }: { a: Rect; b: Rect; up: number; down: number; text: string; then: string; at: SharedValue<number>; face: Face }) {
  const { colors } = useTheme();
  // Told by the line itself: the whole verse also shifts when one of them is a line longer.
  const moves = Math.abs(b.y - a.y) > a.height * NEXT_LINE || text[0] !== then[0];
  const place = useAnimatedStyle(() => {
    // It only sets off once the words in its way are gone.
    const share = moves ? 0 : interpolate(at.value, [LEAVES[1], COMES[0]], [0, 1], 'clamp');
    return { transform: [{ translateX: a.x + (b.x - a.x) * share }, { translateY: up + a.y + (down + b.y - up - a.y) * share }] };
  }, [a, b, down, up, moves]);
  const before = useAnimatedStyle(() => ({ opacity: moves ? interpolate(at.value, LEAVES, [1, 0], 'clamp') : text === then ? 1 : interpolate(at.value, [0.5, 0.58], [1, 0], 'clamp') }), [moves, text, then]);
  const after = useAnimatedStyle(() => ({
    opacity: moves ? interpolate(at.value, COMES, [0, 1], 'clamp') : interpolate(at.value, [0.42, 0.5], [0, 1], 'clamp'),
    transform: [{ translateX: moves ? b.x - a.x : 0 }, { translateY: moves ? down + b.y - up - a.y : 0 }],
  }), [a, b, down, moves, up]);
  const word = [face, { color: colors.text }];
  return (
    <Animated.View style={[styles.at, styles.word, place]}>
      <Animated.View style={before}><Text maxFontSizeMultiplier={TextCap.display} numberOfLines={1} style={word}>{text}</Text></Animated.View>
      {text === then && !moves ? null : <Animated.View style={[styles.at, styles.word, after]}><Text maxFontSizeMultiplier={TextCap.display} numberOfLines={1} style={word}>{then}</Text></Animated.View>}
    </Animated.View>
  );
}

/** A word only one of them has. */
function Different({ place, top, text, at, way, face }: { place: Rect; top: number; text: string; at: SharedValue<number>; way: 1 | -1; face: Face }) {
  const { colors } = useTheme();
  const seen = useAnimatedStyle(() => {
    const share = way === 1 ? interpolate(at.value, LEAVES, [1, 0], 'clamp') : interpolate(at.value, COMES, [0, 1], 'clamp');
    return { opacity: share, transform: [{ translateY: (1 - share) * -way * Spacing['2'] }] };
  }, [way]);
  return <Animated.View style={[styles.at, styles.word, { left: place.x, top: top + place.y }, seen]}><Text maxFontSizeMultiplier={TextCap.display} numberOfLines={1} style={[face, { color: colors.accent }]}>{text}</Text></Animated.View>;
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  unseen: { opacity: 0 },
  word: { left: 0, top: 0, width: Measure.dialog },
});
