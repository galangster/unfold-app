import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils';
import { Hold, Travel } from '@/constants/animations';
import { LightMove, Study } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Measure, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive, Leave } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import { pieces } from '@/lib/method-shapes';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { from, own, presetFor } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { SPACE, Words, usePlaces, type Face } from '../kit/Words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How near a finger has to pass to take a number with it (points). */
const NEAR = 48;
/** The most paragraphs a reader can begin. */
const BREAKS = 4;
const PAD = Spacing['5'];
const NUMBER = Type.line.medium.xs;

/**
 * Manuscript study. The page as it was before anyone numbered it. The reader
 * sweeps the verse numbers off with a finger, and then breaks the text where
 * they think a new thought begins.
 */
export function ManuscriptScreen({ experience, reference, verses, ...screen }: ShapedScreenProps<'manuscript'>) {
  const { still } = screen;
  const { first, last, question, translation } = experience;
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const room = useRoom({ art: 0.8, stacked: true });
  const paper = centered(room.art, Measure.dialog);
  const held = useMemo(() => verses.filter((verse) => verse.verse >= first && verse.verse <= last), [first, last, verses]);
  const words = useMemo(() => held.flatMap((verse) => pieces(verse.text)), [held]);
  const sizes = useFitted(useMemo(() => [[own(held.map((verse) => verse.text).join(' '))]], [held]), { width: paper.width - PAD * 2, height: paper.height - PAD * 3 }, true);
  const preset = presetFor('own', sizes.quote, sizes.own);
  const face = useMemo<Face>(() => ({ ...preset, fontFamily: readingFont.body }), [preset, readingFont.body]);

  const [swept, setSwept] = useState<ReadonlySet<number>>(new Set());
  const [clear, setClear] = useState(false);
  const [breaks, setBreaks] = useState<ReadonlySet<number>>(new Set());
  const numbers = usePlaces(held.length);
  const spots = usePlaces(words.length);
  const lean = useSharedValue(0);
  // A long passage on a small phone is taller than its paper. The text moves up as
  // its numbers go, and once they are gone the reader can pull it.
  const [tall, setTall] = useState(0);
  const most = Math.max(0, tall + PAD * 2 - paper.height);
  const up = useSharedValue(0);
  const began = useSharedValue(0);
  const pulled = useAnimatedStyle(() => ({ transform: [{ translateY: -up.value }] }));
  const measure = (event: LayoutChangeEvent) => setTall(event.nativeEvent.layout.height);
  const nextNumber = numbers.places?.[held.findIndex((_, index) => !swept.has(index))]?.y;
  useEffect(() => {
    const to = Math.min(most, Math.max(0, clear ? 0 : (nextNumber ?? 0) - paper.height * 0.5));
    up.value = still ? to : withTiming(to, LightMove.gather);
  }, [clear, most, nextNumber, paper.height, still, up]);
  const untouched = swept.size === 0;
  // `still` is Reduce Motion, from the reader page's `useAccessibleAnimation`.
  useEffect(() => {
    if (still || !untouched) return;
    lean.value = withRepeat(withSequence(withDelay(Hold.pause, withTiming(1, LightMove.travel)), withTiming(0, LightMove.travel)), 3);
    return () => cancelAnimation(lean);
  }, [lean, still, untouched]);

  const gone = useRef<ReadonlySet<number>>(new Set());
  const take = (taken: readonly number[]) => {
    // One sweep tells of several numbers before the page is drawn again.
    const fresh = taken.filter((index) => !gone.current.has(index));
    if (fresh.length === 0) return;
    gone.current = new Set([...gone.current, ...fresh]);
    Touch.notch(gone.current.size / held.length);
    setSwept(gone.current);
  };
  const all = swept.size === held.length;
  // The last number is off the page before the words close up.
  useEffect(() => {
    if (!all) return;
    const wait = setTimeout(() => setClear(true), still ? 0 : LightMove.kindle.duration);
    return () => clearTimeout(wait);
  }, [all, still]);
  const sweep = (x: number, y: number) => {
    if (clear || !numbers.places) return;
    take(numbers.places.flatMap((place, index) => (Math.hypot(place.x + place.width / 2 - x, place.y + place.height / 2 - y) < NEAR ? [index] : [])));
  };
  const split = (x: number, y: number) => {
    if (!clear) {
      const next = held.findIndex((_, index) => !swept.has(index));
      if (next >= 0) take([next]);
      return;
    }
    const index = spots.places?.findIndex((place) => x >= place.x - 3 && x <= place.x + place.width + 3 && y >= place.y && y <= place.y + place.height) ?? -1;
    if (index < 1) return;
    const now = new Set(breaks);
    if (now.has(index)) now.delete(index);
    else if (now.size < BREAKS) now.add(index);
    else return;
    Touch.select();
    setBreaks(now);
  };
  /** Without a finger to point with: all the numbers go at once, and then a thought begins at each next verse. */
  const act = () => {
    if (!clear) {
      take(held.map((_, index) => index));
      return;
    }
    let before = 0;
    const starts = held.map((verse) => { const at = before; before += pieces(verse.text).length; return at; });
    const next = starts.find((at) => at > 0 && !breaks.has(at));
    if (next === undefined || breaks.size >= BREAKS) return;
    Touch.select();
    setBreaks(new Set([...breaks, next]));
  };
  const gesture = Gesture.Exclusive(
    Gesture.Pan().minDistance(4).onStart(() => { began.value = up.value; }).onUpdate((event) => {
      if (clear) up.value = Math.min(most, Math.max(0, began.value - event.translationY));
      else runOnJS(sweep)(event.x - PAD, event.y - PAD + up.value);
    }),
    Gesture.Tap().maxDuration(400).onEnd((event, whole) => { if (whole) runOnJS(split)(event.x - PAD, event.y - PAD + up.value); }),
  );
  const again = () => {
    gone.current = new Set();
    setSwept(new Set());
    setClear(false);
    setBreaks(new Set());
  };
  const done = clear && breaks.size > 0;
  const inks = useMemo(() => new Map([...breaks].map((index) => [index, colors.accent])), [breaks, colors.accent]);
  const cue = done ? 'Tap a gold word to undo it.' : clear ? 'Tap a word where a new thought begins.' : 'Sweep the verse numbers off the page.';
  const cited = citedIn(reference, translation).verse(first);

  return (
    <MethodFrame screen={screen} cue={cue} done={done} onAgain={again} testID="manuscript-screen">
      <GestureDetector gesture={gesture}>
        <View collapsable={false} accessible accessibilityRole="button" accessibilityLabel={words.join(' ')} accessibilityHint={clear ? 'Begins a new thought at the next verse' : 'Takes the verse numbers off'} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={act} style={[styles.paper, { left: paper.x, top: paper.y, width: paper.width, height: paper.height, backgroundColor: colors.backgroundElevated, borderColor: colors.border }]} testID="manuscript-paper">
          <Animated.View style={[StyleSheet.absoluteFill, pulled]}>
            {clear ? (
              <Animated.View key="clear" entering={still ? undefined : Arrive.soft()} onLayout={measure} style={styles.text}><Words words={words} face={face} ink={colors.text} align="left" cap={TextCap.body} inks={inks} breaks={breaks} onPlace={spots.onPlace} /></Animated.View>
            ) : (
              <Animated.View key="numbered" exiting={still ? undefined : Leave.quick()} onLayout={measure} style={styles.text}>
                {held.map((verse, index) => <Numbered key={verse.verse} number={verse.verse} index={index} words={pieces(verse.text)} face={face} off={swept.has(index)} lean={lean} still={still} onPlace={numbers.onPlace} />)}
              </Animated.View>
            )}
          </Animated.View>
          {most > 0 ? <LinearGradient pointerEvents="none" colors={[alpha(colors.backgroundElevated, 0), colors.backgroundElevated]} style={styles.more} /> : null}
        </View>
      </GestureDetector>
      <Stack lines={done ? [own(question)] : [from(cited.replace(`:${first}`, `:${first}-${last}`))]} all={[[own(question)]]} name={done ? 'question' : 'cited'} rect={room.words} rest="center" still={still} />
    </MethodFrame>
  );
}

/** A verse with its number, which flies off the page when a finger passes it. */
function Numbered({ number, index, words, face, off, lean, still, onPlace }: { number: number; index: number; words: readonly string[]; face: Face; off: boolean; lean: SharedValue<number>; still: boolean; onPlace: (index: number, event: LayoutChangeEvent) => void }) {
  const { colors } = useTheme();
  const gone = useSharedValue(0);
  useEffect(() => { gone.value = still ? Number(off) : withTiming(off ? 1 : 0, LightMove.kindle); }, [gone, off, still]);
  const way = index % 2 === 0 ? 1 : -1;
  const flying = useAnimatedStyle(() => {
    const by = gone.value + lean.value * Study.lean * 0.4;
    return { opacity: 1 - gone.value, transform: [{ translateX: way * by * Travel.place * 2 }, { translateY: -by * Travel.place * 4 }, { rotate: `${way * by * 40}deg` }] };
  }, [way]);
  return (
    <>
      <Animated.View onLayout={(event) => onPlace(index, event)} style={[styles.number, { height: face.lineHeight }, flying]}>
        <Text maxFontSizeMultiplier={TextCap.body} style={[NUMBER, { color: colors.accent }]}>{number}</Text>
      </Animated.View>
      {words.map((word, at) => <Text key={at} maxFontSizeMultiplier={TextCap.body} style={[face, { color: colors.text, marginRight: face.fontSize * SPACE }]}>{word}</Text>)}
    </>
  );
}

const styles = StyleSheet.create({
  paper: { position: 'absolute', borderRadius: Radius.xs, borderWidth: Stroke.hair, overflow: 'hidden' },
  more: { position: 'absolute', left: 0, right: 0, bottom: 0, height: Spacing['8'] },
  text: { position: 'absolute', left: PAD, right: PAD, top: PAD, flexDirection: 'row', flexWrap: 'wrap' },
  number: { justifyContent: 'flex-start', marginRight: Spacing['1'] },
});
