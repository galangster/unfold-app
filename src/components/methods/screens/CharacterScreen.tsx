import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Group, Skia, rect } from '@shopify/react-native-skia';
import Animated, { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Measure, Spacing, Stroke } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Spark, Strand, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { steadyLine } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** The heights a scene may have. */
const HEIGHTS = { low: 1, high: 9 } as const;

/**
 * Character study. A person's life as one line that goes up and down, and a
 * level one that never does. The reader walks the light along it, scene by
 * scene, and at the end the page says whose the level line is.
 */
export function CharacterScreen({ experience, reference, ...screen }: ShapedScreenProps<'character_study'>) {
  const { still } = screen;
  const { name, scenes, steady, translation, meaning } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.5 });
  const pen = usePen(useFlow(still));
  const { art } = room;
  const gap = Math.min(Measure.pill, art.width * 0.42);
  const steps = useSteps({ count: scenes.length, way: 'left', reach: gap, still });
  const { at, step } = steps;
  const middle = art.x + art.width / 2;
  const top = art.y + art.height * 0.1;
  const tall = art.height * 0.8;
  const level = top + tall * 0.5;
  const yOf = useMemo(() => scenes.map(({ height }) => top + tall * (1 - (height - HEIGHTS.low) / (HEIGHTS.high - HEIGHTS.low))), [scenes, tall, top]);

  // It comes in from far left and goes on past the last scene, since the life was longer than what is told.
  const life = useMemo(() => {
    const path = Skia.PathBuilder.Make().moveTo(-gap * 2, level).cubicTo(-gap * 1.2, level, -gap * 0.6, yOf[0], 0, yOf[0]);
    for (let i = 1; i < yOf.length; i += 1) path.cubicTo((i - 0.5) * gap, yOf[i - 1], (i - 0.5) * gap, yOf[i], i * gap, yOf[i]);
    const end = (yOf.length - 1) * gap;
    return path.cubicTo(end + gap * 0.6, yOf[yOf.length - 1], end + gap * 1.2, level, end + gap * 2, level).build();
  }, [gap, level, yOf]);
  const flat = useMemo(() => Skia.PathBuilder.Make().moveTo(0, level).lineTo(room.width, level).build(), [level, room.width]);
  const slide = useDerivedValue(() => [{ translateX: middle - at.value * gap }], [gap, middle]);
  const y = useDerivedValue(() => {
    const i = Math.min(yOf.length - 2, Math.max(0, Math.floor(at.value)));
    const t = Math.min(1, Math.max(0, at.value - i));
    // The same curve as the line: level at each scene, steepest between two.
    let u = t;
    for (let k = 0; k < 4; k += 1) {
      const x = 1.5 * u * (1 - u) * (1 - u) + 1.5 * u * u * (1 - u) + u * u * u;
      const slope = 1.5 - 3 * u + 3 * u * u;
      u = Math.min(1, Math.max(0, u - (x - t) / Math.max(0.3, slope)));
    }
    return yOf[i] + (yOf[i + 1] - yOf[i]) * u * u * (3 - 2 * u);
  }, [yOf]);

  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return scenes.map((scene, index) => [quote(scene.title), own(scene.line.text), from(cited.at(scene.line.ref)), ...(index === scenes.length - 1 ? [own(meaning)] : [])]);
  }, [meaning, reference, scenes, translation]);
  // The level line's name stands on the side of it that the life is not on there.
  const before = step - (middle - art.x - Spacing['5']) / gap;
  const last = Math.floor(before);
  const height = (index: number) => yOf[index] ?? level;
  const share = before - last;
  // Before the first scene the line is on its way there.
  const under = before < 0 ? yOf[0] < level : height(last) + (height(last + 1) - height(last)) * share * share * (3 - 2 * share) < level;
  const edge = room.aside ? room.words.x - Spacing['4'] : room.width;

  return (
    <MethodFrame screen={screen} cue={steps.done ? steadyLine(steady) : `Swipe along ${name}’s life.`} says={pages[step].map((line) => line.text).join('. ')} done={steps.done} onAgain={steps.again} testID="character-screen">
      <Drawing width={room.width} height={room.height}>
        <Group clip={rect(0, 0, edge, room.height)}>
          <Strand path={flat} pen={pen} quiet={0.8} color={pen.text} pace={0.07} />
          <Group transform={slide}><Strand path={life} pen={pen} quiet={0.28} runs={false} /></Group>
          <Group clip={rect(0, 0, middle, room.height)}>
            <Group transform={slide}><Strand path={life} pen={pen} quiet={0.9} weight={Stroke.ring} pace={0.09} /></Group>
          </Group>
          {yOf.map((height, index) => <Scene key={index} index={index} at={at} gap={gap} middle={middle} y={height} pen={pen} />)}
          <Spark x={middle} y={y} pen={pen} r={7} reach={8} />
        </Group>
      </Drawing>
      <Animated.View key={under ? 'under' : 'over'} pointerEvents="none" entering={still ? undefined : Arrive.soft()} style={[styles.steady, { left: art.x, top: under ? level + Spacing['1.5'] : level - Spacing['6'] }]}>
        <Text maxFontSizeMultiplier={TextCap.label} style={[Type.line.medium.sm, { color: colors.text }]}>{steady}</Text>
      </Animated.View>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="x" />
      <StepSurface steps={steps} label={`${name}’s life`} value={pages[step].map((line) => line.text).join('. ')} />
    </MethodFrame>
  );
}

/** A small mark where a scene is told. */
function Scene({ index, at, gap, middle, y, pen }: { index: number; at: SharedValue<number>; gap: number; middle: number; y: number; pen: Pen }) {
  const x = useDerivedValue(() => middle + (index - at.value) * gap, [gap, index, middle]);
  const on = useDerivedValue(() => Math.min(1, Math.max(0, at.value - index + 1)), [index]);
  return <Spark x={x} y={y} pen={pen} r={3.5} reach={5} on={on} />;
}

const styles = StyleSheet.create({ steady: { position: 'absolute' } });
