import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { interpolate, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { placeInBible } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { ShapedScreenProps } from '../ShapedScreen';

/** How many chapters each of the 66 books has, from Genesis on. */
const CHAPTERS = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22];
const ALL = CHAPTERS.reduce((sum, count) => sum + count, 0);
const OLD = 39;
const LABELS = Spacing['8'];
const REACH = 130;

/** Where a verse stands along the whole Bible, from 0 to 1. */
export const alongBible = (ref: string): number => {
  const place = placeInBible(ref);
  if (!place) return 0;
  return (CHAPTERS.slice(0, place.book).reduce((sum, count) => sum + count, 0) + place.chapter - 0.5) / ALL;
};

/**
 * Cross-references. The whole Bible lies on its side, one bar for each book,
 * and an arc of light goes from each verse to the next one that answers it.
 */
export function CrossReferenceScreen({ experience, reference, ...screen }: ShapedScreenProps<'cross_reference'>) {
  const { still } = screen;
  const { thread, stops, meaning, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.54 });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: stops.length, way: 'left', reach: REACH, still });
  const { at, step } = steps;
  const row = centered(room.art, 640);
  const line = row.y + row.height - LABELS - 42;
  const xs = useMemo(() => stops.map((stop) => row.x + alongBible(stop.ref) * row.width), [row.width, row.x, stops]);
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return stops.map((stop, index) => [quote(stop.text), from(cited.at(stop.ref)), ...(index === stops.length - 1 ? [own(meaning)] : [])]);
  }, [meaning, reference, stops, translation]);
  const bars = useMemo(() => {
    const [old, late] = [Skia.PathBuilder.Make(), Skia.PathBuilder.Make()];
    let before = 0;
    CHAPTERS.forEach((count, book) => {
      const wide = (count / ALL) * row.width;
      (book < OLD ? old : late).addRect(Skia.XYWHRect(row.x + (before / ALL) * row.width, line + 7, Math.max(0.6, wide - 1), 5 + Math.sqrt(count) * 2.7));
      before += count;
    });
    return [old.build(), late.build()];
  }, [line, row.width, row.x]);
  const high = Math.min(row.height - LABELS - 60, row.width * 0.62);
  // Counted out here: React Compiler lifts a small function like this one out of a worklet, to where the drawing thread can't call it.
  const order = useMemo(() => xs.map((_, index) => index), [xs]);
  const x = useDerivedValue(() => interpolate(at.value, order, xs, 'clamp'), [order, xs]);

  return (
    <MethodFrame screen={screen} cue={steps.done ? `${thread}, from one end to the other.` : 'Swipe through the Bible, verse to verse.'} says={pages[step].map((said) => said.text).join('. ')} done={steps.done} onAgain={steps.again} testID="crossref-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={x} y={line} r={150} pen={pen} strength={pen.isDark ? 0.3 : 0.6} />
        <Path path={bars[0]} color={pen.text} opacity={0.3} />
        <Path path={bars[1]} color={pen.text} opacity={0.58} />
        {/* Every verse is joined to all that came before it, faintly, and brightly to the last one. */}
        {xs.flatMap((to, index) => xs.slice(0, index).map((start, before) => <Arc key={`${before}-${index}`} from={start} to={to} y={line} high={high} index={index} near={before === index - 1} runs={before === index - 1 && index <= step + 1} at={at} pen={pen} wide={row.width} />))}
        {xs.map((place, index) => <Stop key={index} x={place} y={line} index={index} at={at} pen={pen} />)}
        <Circle cx={x} cy={line} r={13} color={pen.line} style="stroke" strokeWidth={Stroke.line} opacity={0.7} />
      </Drawing>
      <Text pointerEvents="none" maxFontSizeMultiplier={TextCap.fixed} style={[Type.line.text.xs, styles.label, { left: row.x, top: row.y + row.height - LABELS, color: colors.textMuted }]}>Genesis</Text>
      <Text pointerEvents="none" maxFontSizeMultiplier={TextCap.fixed} style={[Type.line.text.xs, styles.label, { right: room.width - row.x - row.width, top: row.y + row.height - LABELS, color: colors.textMuted }]}>Revelation</Text>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="x" />
      <StepSurface steps={steps} label={thread} value={pages[step].map((said) => said.text).join('. ')} />
    </MethodFrame>
  );
}

/** One verse answering another: an arc, as high as they are far apart. */
function Arc({ from: start, to, y, high, wide, index, near, runs, at, pen }: { from: number; to: number; y: number; high: number; wide: number; index: number; near: boolean; /** Light only goes along the ones that have been reached. */ runs: boolean; at: SharedValue<number>; pen: Pen }) {
  const path = useMemo(() => {
    const tall = 14 + (high - 14) * Math.min(1, (to - start) / wide);
    return Skia.PathBuilder.Make().moveTo(start, y).cubicTo(start, y - tall * 1.33, to, y - tall * 1.33, to, y).build();
  }, [high, start, to, wide, y]);
  const drawn = useDerivedValue(() => Math.min(1, Math.max(0, near ? at.value - index + 1 : (at.value - index + 0.4) * 2.5)), [index, near]);
  const lit = useDerivedValue(() => (near ? 0.55 + 0.45 * Math.max(0, 1 - Math.abs(at.value - index)) : 0.34), [index, near]);
  return <Group opacity={lit}><Strand path={path} pen={pen} quiet={near ? 0.8 : 0.5} weight={near ? Stroke.strong : Stroke.line} drawn={drawn} runs={runs} shift={index * 0.3} /></Group>;
}

function Stop({ x, y, index, at, pen }: { x: number; y: number; index: number; at: SharedValue<number>; pen: Pen }) {
  const on = useDerivedValue(() => Math.min(1, Math.max(0, (at.value - index + 0.25) * 4)), [index]);
  return <Spark x={x} y={y} pen={pen} r={4} reach={4} on={on} />;
}

const styles = StyleSheet.create({ label: { position: 'absolute' } });
