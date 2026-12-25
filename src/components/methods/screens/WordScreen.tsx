import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Group, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils';
import { Stroke, Spacing } from '@/constants/spacing';
import { Tint, Veil } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Cut, Drawing, Glow, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { fitView, useRoom, type View2D } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { languageOf } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const VIEW = [360, 190] as const;
/** The prism's middle, and where the light goes in and comes out of it. */
const PRISM = { x: 150, y: 96, enter: [124, 100], leave: [174, 98] } as const;
const SPREAD = 116;
const REACH = 150;
/** The word itself is a picture here, as large as the page has. */
const WORD = Type.block.title['7xl'];
const HEAD = WORD.lineHeight + Spacing['8'];

/**
 * Word study. One old word goes into a prism as a single beam, and comes out as
 * the several English words it was turned into. Turning the prism brings up one
 * at a time, with the verse it stands in.
 */
export function WordScreen({ experience, reference, ...screen }: ShapedScreenProps<'word_study'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const { senses, word, script, strong, meaning, translation } = experience;
  const room = useRoom({ art: 0.52 });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: senses.length, way: 'left', reach: REACH, still });
  const { at, step } = steps;
  const view = fitView(VIEW, { ...room.art, y: room.art.y + HEAD, height: room.art.height - HEAD });
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return senses.map((sense, index) => [
      quote(sense.english),
      own(sense.line.text),
      from(cited.at(sense.line.ref)),
      ...(index === senses.length - 1 ? [own(meaning)] : []),
    ]);
  }, [meaning, reference, senses, translation]);
  const beam = useMemo(() => inPlace(`M-140 158L${PRISM.enter[0]} ${PRISM.enter[1]}L${PRISM.leave[0]} ${PRISM.leave[1]}`, view), [view]);
  const cue = steps.done ? 'One word, and all of this was in it.' : `One ${languageOf(strong)} word. Swipe to turn it.`;

  return (
    <MethodFrame screen={screen} cue={cue} says={`${pages[step].map((line) => line.text).join(' ')}`} done={steps.done} onAgain={steps.again} testID="word-screen">
      <View pointerEvents="none" style={[styles.head, { left: room.art.x, width: room.art.width, top: room.art.y }]}>
        <Text maxFontSizeMultiplier={TextCap.fixed} style={[styles.word, { color: colors.text }]}>{script}</Text>
        <Text maxFontSizeMultiplier={TextCap.label} style={[Type.block.text.base, { color: colors.textMuted }]}>{word}</Text>
      </View>
      <Drawing width={room.width} height={room.height}>
        {senses.map((sense, index) => <Ray key={index} index={index} count={senses.length} at={at} view={view} pen={pen} edge={room.art.x + room.art.width + (room.aside ? 0 : Spacing['6'])} />)}
        <Strand path={beam} pen={pen} quiet={0.75} weight={Stroke.ring} pace={0.22} />
        <Prism view={view} at={at} middle={(senses.length - 1) / 2} pen={pen} />
      </Drawing>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="x" />
      <StepSurface steps={steps} label={`${word}, ${languageOf(strong)}`} value={pages[step].map((line) => line.text).join(' ')} />
    </MethodFrame>
  );
}

/** One English word's share of the light. */
function Ray({ index, count, at, view, pen, edge }: { index: number; count: number; at: SharedValue<number>; view: View2D; pen: Pen; edge: number }) {
  const start = view.at(PRISM.leave[0], PRISM.leave[1] + (index - (count - 1) / 2) * 5);
  const y = view.at(0, PRISM.y + (index - (count - 1) / 2) * (SPREAD / (count - 1))).y;
  const near = useDerivedValue(() => Math.max(0, 1 - Math.abs(index - at.value) * 1.1), [index]);
  const wedge = useDerivedValue(() => {
    const half = (2 + 11 * near.value) * view.scale;
    return Skia.PathBuilder.Make().moveTo(start.x, start.y - 0.8).lineTo(edge, y - half).lineTo(edge, y + half).lineTo(start.x, start.y + 0.8).close().build();
  }, [edge, start.x, start.y, view.scale, y]);
  const middle = useMemo(() => Skia.PathBuilder.Make().moveTo(start.x, start.y).lineTo(edge, y).build(), [edge, start.x, start.y, y]);
  const lit = useDerivedValue(() => 0.16 + 0.84 * near.value, [near]);
  return (
    <Group opacity={lit}>
      <Path path={wedge}>
        <LinearGradient start={vec(start.x, 0)} end={vec(edge, 0)} colors={[alpha(pen.light, pen.isDark ? Veil.glass : Veil.nearly), alpha(pen.light, pen.isDark ? Tint.firm : Tint.ring)]} />
      </Path>
      <Strand path={middle} pen={pen} quiet={0.55} pace={0.16} shift={index * 0.21} />
    </Group>
  );
}

function Prism({ view, at, middle, pen }: { view: View2D; at: SharedValue<number>; middle: number; pen: Pen }) {
  const { x, y } = view.at(PRISM.x, PRISM.y);
  const glass = useMemo(() => inPlace('M150 38L206 134L94 134Z', view), [view]);
  const facet = useMemo(() => inPlace('M150 38L150 102M150 102L206 134M150 102L94 134', view), [view]);
  const turn = useDerivedValue(() => [{ rotate: (at.value - middle) * 0.13 }], [middle]);
  return (
    <Group origin={vec(x, y)} transform={turn}>
      <Glow x={x} y={y} r={120 * view.scale} pen={pen} strength={pen.isDark ? 0.36 : 0.7} />
      <Cut path={glass} pen={pen} tint={0.14} />
      <Strand path={facet} pen={pen} quiet={0.26} runs={false} />
      <Strand path={glass} pen={pen} quiet={0.75} weight={Stroke.strong} pace={0.08} />
    </Group>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', alignItems: 'center' },
  word: { ...WORD, textAlign: 'center' },
});
