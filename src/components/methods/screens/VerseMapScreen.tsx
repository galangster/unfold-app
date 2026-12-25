import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, Skia } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { LightMove } from '@/constants/light';
import { Gap, Measure, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { bare, pieces, runsIn } from '@/lib/method-shapes';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen, type Pen } from '../kit/Drawing';
import { from, linesOf, own, presetFor, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { centered, useRoom, type Rect } from '../kit/useRoom';
import { Words, usePlaces } from '../kit/Words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** The margin on either side that the lines run in. */
const LANE = Spacing['5'];
const HEAD = Type.block.medium.base;
const CITED = Spacing['8'];
const TURN = 12;
/** Room between two lines of the verse, for a line of light to run in. */
const APART = Spacing['3'];
/** On a small phone. */
const CLOSE = Spacing['2'];

/** From under a word along the gap between two lines to the margin, and up or down it to the note. */
const wayTo = (word: Rect, note: { x: number; y: number }, lane: number, foot: number) => {
  const side = Math.sign(lane - (word.x + word.width / 2)) || 1;
  const start = side > 0 ? word.x : word.x + word.width;
  const down = Math.sign(note.y - foot) || 1;
  const into = Math.sign(note.x - lane) || -side;
  return Skia.PathBuilder.Make()
    .moveTo(start, foot)
    .lineTo(lane - side * TURN, foot)
    .quadTo(lane, foot, lane, foot + down * TURN)
    .lineTo(lane, note.y - down * TURN)
    .quadTo(lane, note.y, lane + into * TURN, note.y)
    .lineTo(note.x, note.y)
    .build();
};

/**
 * Verse mapping. The verse stands in the middle with a few of its words in
 * gold. Touching one draws a line out of it to what it means, until the whole
 * verse is a map.
 */
export function VerseMapScreen({ experience, reference, ...screen }: ShapedScreenProps<'verse_mapping'>) {
  const { still } = screen;
  const { line, roots, translation } = experience;
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const room = useRoom({ stacked: true });
  const pen = usePen(useFlow(still));
  const box = centered(room.all, Measure.page, Math.min(room.all.height, 640));
  const upper = Math.ceil(roots.length / 2);
  const wide = (box.width - Gap.between) / 2;
  const tall = Math.min(190, box.height * (room.short ? 0.25 : 0.27));
  const apart = room.short ? CLOSE : APART;
  const middle: Rect = { x: box.x + LANE, y: box.y + tall, width: box.width - LANE * 2, height: box.height - tall * 2 - CITED };

  const words = useMemo(() => pieces(line.text), [line.text]);
  const runs = useMemo(() => runsIn(words, roots.map((root) => root.words)), [roots, words]);
  const { places, onPlace } = usePlaces(words.length);
  const sizes = useFitted(useMemo(() => [[quote(line.text)]], [line.text]), { width: middle.width * 0.96, height: (middle.height - Spacing['4']) * (room.short ? 0.8 : 0.74) });
  const heads = Math.max(...roots.map((root) => linesOf(root.words, wide / (HEAD.fontSize * 0.56))));
  const small = useFitted(useMemo(() => roots.map((root) => [own(root.means)]), [roots]), { width: wide - Spacing['2'], height: tall - HEAD.lineHeight * heads - Spacing['2'] });
  const face = presetFor('quote', sizes.quote, sizes.own);
  const told = { ...presetFor('own', small.quote, small.own), fontFamily: readingFont.body };

  const [open, setOpen] = useState<readonly number[]>([]);
  const all = open.length === roots.length;
  const show = (index: number) => {
    if (index < 0 || open.includes(index)) return;
    if (open.length + 1 === roots.length) Touch.soft(); else Touch.select();
    setOpen([...open, index]);
  };
  const next = () => show(roots.findIndex((_, index) => !open.includes(index)));
  const inks = useMemo(() => new Map(runs.flat().map((index) => [index, colors.accent])), [colors.accent, runs]);

  // The verse stands in the middle of its room, however many lines it came to.
  const used = places ? Math.max(...places.map((place) => place.y + place.height)) : 0;
  const offset = middle.y + Math.max(0, (middle.height - used) / 2);
  const map = useMemo(() => {
    if (!places) return [];
    const spots = runs.map((run) => {
      // A run of words broken over two lines is marked where it begins.
      const parts = run.map((index) => places[index]).filter((place, _, held) => Math.abs(place.y - held[0].y) < 2);
      const [start, end] = [parts[0], parts[parts.length - 1]];
      return start && end ? { x: middle.x + start.x, y: offset + start.y, width: end.x + end.width - start.x, height: start.height } : null;
    });
    return roots.map((_, index) => {
      const word = spots[index];
      if (!word) return null;
      const above = index < upper;
      const partner = above ? (index === 0 ? 1 : 0) : index === upper ? upper + 1 : upper;
      const beside = partner < roots.length && (partner < upper) === above ? spots[partner] : null;
      const center = word.x + word.width / 2;
      const left = beside ? center < beside.x + beside.width / 2 || (center === beside.x + beside.width / 2 && index < partner) : center < box.x + box.width / 2;
      const note: Rect = { x: left ? box.x : box.x + box.width - wide, y: above ? box.y : box.y + box.height - CITED - tall, width: wide, height: tall };
      const lane = left ? box.x + 3 : box.x + box.width - 3;
      const end = { x: left ? box.x + Spacing['8'] : box.x + box.width - Spacing['8'], y: above ? note.y + note.height - Spacing['2'] : note.y + Spacing['2'] };
      return { word, note, above, left, end, path: wayTo(word, end, lane, word.y + word.height + apart / 2 - 1) };
    });
  }, [apart, box.height, box.width, box.x, box.y, middle.x, offset, places, roots, runs, tall, upper, wide]);

  return (
    <MethodFrame screen={screen} cue={all ? 'That is your map of the verse.' : 'Tap a gold word. See where it leads.'} says={open.length > 0 ? `${roots[open[open.length - 1]].words}. ${roots[open[open.length - 1]].means}` : undefined} done={all} onAgain={() => setOpen([])} testID="versemap-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={room.width / 2} y={middle.y + middle.height / 2} r={Math.max(middle.width, middle.height) * 0.62} pen={pen} strength={pen.isDark ? 0.24 : 0.5} />
        {map.map((root, index) => (root ? <Branch key={index} path={root.path} end={root.end} on={open.includes(index)} pen={pen} still={still} shift={index * 0.23} /> : null))}
      </Drawing>
      <PressFade activeOpacity={PressOpacity.none} accessible={false} onPress={next} style={StyleSheet.absoluteFill} testID="versemap-next" />
      <View pointerEvents="none" style={[styles.at, { left: middle.x, width: middle.width, top: offset }]}><Words words={words} face={face} ink={colors.text} inks={inks} apart={apart} onPlace={onPlace} /></View>
      {map.map((root, index) => (root ? (
        <PressFade
          key={index}
          activeOpacity={PressOpacity.none}
          accessibilityRole="button"
          accessibilityLabel={bare(roots[index].words)}
          accessibilityValue={open.includes(index) ? { text: roots[index].means } : undefined}
          onPress={() => show(index)}
          style={[styles.at, { left: root.word.x - Spacing['1'], width: root.word.width + Spacing['2'], top: root.word.y + (root.word.height - Size.touch) / 2, height: Size.touch }]}
          testID={`versemap-${index}`}
        />
      ) : null))}
      {map.map((root, index) => (root ? (
        <Note key={index} rect={root.note} above={root.above} left={root.left} on={open.includes(index)} still={still}>
          <Text maxFontSizeMultiplier={TextCap.label} style={[HEAD, { color: colors.accent, textAlign: root.left ? 'left' : 'right' }]}>{bare(roots[index].words)}</Text>
          <Text maxFontSizeMultiplier={TextCap.body} style={[told, { color: colors.text, textAlign: root.left ? 'left' : 'right' }]}>{roots[index].means}</Text>
        </Note>
      ) : null))}
      <Stack lines={[from(citedIn(reference, translation).verse(line.verse))]} name="cited" rect={{ x: box.x, y: box.y + box.height - CITED, width: box.width, height: CITED }} rest="end" still={still} />
    </MethodFrame>
  );
}

function Branch({ path, end, on, pen, still, shift }: { path: ReturnType<typeof wayTo>; end: { x: number; y: number }; on: boolean; pen: Pen; still: boolean; shift: number }) {
  const drawn = useSharedValue(on ? 1 : 0);
  useEffect(() => { drawn.value = still ? Number(on) : withTiming(on ? 1 : 0, LightMove.travel); }, [drawn, on, still]);
  return (
    <>
      <Strand path={path} pen={pen} quiet={0.7} weight={Stroke.strong} drawn={drawn} opacity={drawn} pace={0.12} shift={shift} />
      <Group opacity={drawn}><Spark x={end.x} y={end.y} pen={pen} r={3} reach={6} /></Group>
    </>
  );
}

function Note({ rect, above, left, on, still, children }: { rect: Rect; above: boolean; left: boolean; on: boolean; still: boolean; children: ReactNode }) {
  const seen = useSharedValue(on ? 1 : 0);
  useEffect(() => { seen.value = still ? Number(on) : withTiming(on ? 1 : 0, LightMove.travel); }, [on, seen, still]);
  const style = useAnimatedStyle(() => {
    const share = Math.max(0, (seen.value - 0.5) * 2);
    return { opacity: share, transform: [{ translateY: (1 - share) * (above ? Spacing['2'] : -Spacing['2']) }] };
  }, [above]);
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'} style={[styles.at, styles.note, { left: rect.x, top: rect.y, width: rect.width, height: rect.height, justifyContent: above ? 'flex-end' : 'flex-start', paddingLeft: left ? Spacing['2'] : 0, paddingRight: left ? 0 : Spacing['2'] }, style]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  note: { paddingVertical: Spacing['5'], gap: Spacing['1'] },
});
