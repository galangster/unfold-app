import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Circle, Path, Skia } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Measure, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Spark, Strand, usePen, type Pen } from '../kit/Drawing';
import { own, presetFor, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { useRoom, type Rect } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 220;
const POINTS = 110;
const MEANING = Spacing['16'];
const BESIDE = Spacing['12'];
const BEADS = 5;
const REF = Type.block.text.sm;

/** Where the thread is at `t` along itself, between tangled (0) and straight (1). */
const threadAt = (t: number, straight: number, seconds: number, box: Rect) => {
  'worklet';
  const loose = 1 - straight;
  const swell = Math.sin(Math.PI * t);
  const middle = box.x + box.width / 2;
  const wide = box.width * 0.36;
  const x = (box.x + 16) * straight + middle * loose + loose * swell * (wide * Math.sin(t * 17.2 + 0.4) + 5 * Math.sin(seconds * 0.9 + t * 8));
  const y = box.y + box.height * (t * (0.62 + 0.38 * straight) + 0.19 * loose) + loose * swell * (box.height * 0.17 * Math.sin(t * 23.6 + 1) + 4 * Math.sin(seconds * 0.7 + t * 6));
  return { x, y };
};
const beadAt = (index: number) => {
  'worklet';
  return (index + 0.5) / BEADS;
};

/**
 * Following a theme. One thread lies in a tangle with five beads somewhere on
 * it. Pulled straight, the beads are five verses in order, from one end of the
 * Bible to the other.
 */
export function ThreadScreen({ experience, reference, ...screen }: ShapedScreenProps<'thematic_thread'>) {
  const { still } = screen;
  const { thread, beads, meaning, translation } = experience;
  const room = useRoom({ stacked: true });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: 2, way: 'down', reach: REACH, still });
  const { at, step } = steps;
  const width = Math.min(room.all.width, Measure.dialog);
  const box = useMemo<Rect>(() => ({ x: (room.width - width) / 2, y: room.all.y, width, height: room.all.height - MEANING }), [room.all, room.width, width]);
  const path = useDerivedValue(() => {
    const line = Skia.PathBuilder.Make();
    for (let i = 0; i <= POINTS; i += 1) {
      const p = threadAt(i / POINTS, Math.min(1, Math.max(0, at.value)), pen.seconds.value, box);
      if (i === 0) line.moveTo(p.x, p.y); else line.lineTo(p.x, p.y);
    }
    return line.build();
  }, [box]);
  const end = useDerivedValue(() => threadAt(1, Math.min(1, Math.max(0, at.value)), pen.seconds.value, box), [box]);
  const endX = useDerivedValue(() => end.value.x);
  const endY = useDerivedValue(() => end.value.y);
  const hold = useDerivedValue(() => 1 - Math.min(1, Math.max(0, at.value)));

  const each = box.height / BEADS;
  const sizes = useFitted(useMemo(() => beads.map((bead) => [quote(bead.text)]), [beads]), { width: width - BESIDE, height: each - REF.lineHeight - Spacing['3'] }, true);
  // On the smallest phones five verses only fit a size down from any other page.
  const face = sizes.fits ? presetFor('quote', Math.max(1, sizes.quote), sizes.own) : Type.block.title.base;
  const cited = citedIn(reference, translation);
  const last = [own(meaning)];
  const whole = beads.map((bead) => `${bead.text} ${cited.at(bead.ref)}.`).join(' ');

  return (
    <MethodFrame screen={screen} cue={steps.done ? `${thread}, all the way through.` : 'Pull the thread down until it is straight.'} says={step === 1 ? `${whole} ${meaning}` : undefined} done={steps.done} onAgain={steps.again} testID="thread-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={room.width / 2} y={box.y + box.height / 2} r={Math.min(room.width, box.height) * 0.62} pen={pen} strength={pen.isDark ? 0.26 : 0.6} opacity={hold} />
        <Path path={path} style="stroke" strokeWidth={8} strokeCap="round" strokeJoin="round" color={pen.light} opacity={0.08} />
        <Strand path={path} pen={pen} quiet={0.75} weight={Stroke.strong} pace={0.07} />
        {beads.map((bead, index) => <Bead key={bead.ref} index={index} at={at} box={box} pen={pen} />)}
        <Glow x={endX} y={endY} r={44} pen={pen} strength={0.5} opacity={hold} />
        <Circle cx={endX} cy={endY} r={17} color={pen.line} style="stroke" strokeWidth={Stroke.strong} opacity={hold} />
      </Drawing>
      {beads.map((bead, index) => <Verse key={bead.ref} index={index} at={at} box={box} face={face} text={bead.text} cited={cited.at(bead.ref)} beside={!sizes.fits} />)}
      <Stack lines={step === 1 ? last : null} all={[last]} name="meaning" rect={{ x: box.x, y: box.y + box.height + Spacing['2'], width, height: MEANING - Spacing['2'] }} still={still} />
      <StepSurface steps={steps} label={thread} value={step === 1 ? whole : 'A tangled thread'} />
    </MethodFrame>
  );
}

function Bead({ index, at, box, pen }: { index: number; at: SharedValue<number>; box: Rect; pen: Pen }) {
  const place = useDerivedValue(() => threadAt(beadAt(index), Math.min(1, Math.max(0, at.value)), pen.seconds.value, box), [box, index]);
  const x = useDerivedValue(() => place.value.x);
  const y = useDerivedValue(() => place.value.y);
  return <Spark x={x} y={y} pen={pen} r={6} reach={5} />;
}

/** A verse beside its bead. It comes once the thread is nearly straight. */
function Verse({ index, at, box, face, text, cited, beside }: { index: number; at: SharedValue<number>; box: Rect; face: object; text: string; cited: string; /** On the smallest phones the place stands at the end of the line. */ beside: boolean }) {
  const { colors } = useTheme();
  const each = box.height / BEADS;
  const seen = useAnimatedStyle(() => {
    const share = Math.min(1, Math.max(0, (at.value - 0.58 - index * 0.05) / 0.2));
    return { opacity: share, transform: [{ translateX: (1 - share) * Spacing['4'] }] };
  }, [index]);
  return (
    <Animated.View pointerEvents="none" style={[styles.verse, { left: box.x + BESIDE, width: box.width - BESIDE, top: box.y + each * index, height: each }, seen]}>
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, { color: colors.text }]}>{text}{beside ? <Text style={[REF, { color: colors.textMuted }]}>{`  ${cited}`}</Text> : null}</Text>
      {beside ? null : <Text maxFontSizeMultiplier={TextCap.label} style={[REF, { color: colors.textMuted }]}>{cited}</Text>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ verse: { position: 'absolute', justifyContent: 'center' } });
