import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useDerivedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { Button } from '@/components/ui/Button';
import { Spacing } from '@/constants/spacing';
import { Arrive, Leave } from '@/lib/arrive';
import { citedIn } from '../kit/cited';
import { Drawing, Spark, usePen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { fieldEffect } from '../method-shaders';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 150;
/** The reader's own turn, between the hard lines and whatever comes after them. */
const YOURS = [quote('Say your own here.'), own('Take as long as you need. Nothing here is timed.')];

/**
 * Lament. A way down into a valley, one hard line at a time. Anyone can stop
 * and stay where they are. If the passage finds its way up again the sun comes
 * up out of the bottom of the valley; if it doesn't, the page says so.
 */
export function LamentScreen(props: ShapedScreenProps<'lament_study'>) {
  return <AtNight><Lament {...props} /></AtNight>;
}

function Lament({ experience, reference, ...screen }: ShapedScreenProps<'lament_study'>) {
  const { still } = screen;
  const { dark, light } = experience;
  const room = useRoom({ art: 0.36, wordsFirst: true, stacked: true });
  const seconds = useFlow(still);
  const pen = usePen(seconds);
  const [stays, setStays] = useState(false);
  const pages = useMemo(() => {
    const cited = citedIn(reference, experience.translation);
    const page = ({ line, thought }: (typeof dark)[number]) => [quote(line.text), from(cited.verse(line.verse)), own(thought)];
    return [...dark.map(page), YOURS, ...light.map(page)];
  }, [dark, experience.translation, light, reference]);
  const steps = useSteps({ count: pages.length, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const last = pages.length - 1;
  /** Where the dark lines end and the reader's own turn is: the bottom of the valley. */
  const bottom = dark.length;

  const side = room.width * 0.09;
  const rim = room.art.y + room.art.height * 0.16;
  const deep = room.art.height * 0.62;
  const uniforms = useDerivedValue(() => ({
    u_rim: rim,
    u_deep: deep,
    u_side: side,
    u_dusk: Math.max(0, 1 - Math.max(0, at.value) / Math.max(1, bottom * 0.7)),
    u_dawn: light.length === 0 ? 0 : Math.min(1, Math.max(0, (at.value - bottom - 0.2) / (last - bottom - 0.2))),
  }), [bottom, deep, last, light.length, rim, side]);

  // Down to the bottom with the dark lines, and as far up again as there are lines that go up.
  const along = useDerivedValue(() => {
    const share = at.value <= bottom ? (at.value / bottom) * 0.5 : 0.5 + ((at.value - bottom) / Math.max(1, last - bottom)) * 0.5;
    return Math.min(1, Math.max(0, share));
  }, [bottom, last]);
  const x = useDerivedValue(() => side + (room.width - side * 2) * along.value, [room.width, side]);
  const y = useDerivedValue(() => rim + deep * Math.sin(Math.PI * Math.pow(along.value, 0.92)), [deep, rim]);

  const done = steps.done || stays;
  const cue = stays
    ? 'Stay here. God is not in a hurry.'
    : step === last ? (light.length > 0 ? 'The light comes up out of the valley.' : 'This one ends in the dark. God kept it in the Bible that way.')
      : step === 0 ? 'Swipe up to go down into it.' : step === bottom ? 'This is the bottom. It is allowed to be.' : 'You can stop at any line.';
  const again = () => {
    setStays(false);
    steps.again();
  };

  return (
    <MethodFrame screen={screen} cue={cue} says={`${pages[step].map((line) => line.text).join(' ')} ${cue}`} done={done} onAgain={again} testID="lament-screen">
      <LightField effect={fieldEffect('valley')} width={room.width} height={room.height} seconds={seconds} uniforms={uniforms} />
      <Drawing width={room.width} height={room.height}><Spark x={x} y={y} pen={pen} r={5} reach={7} /></Drawing>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" />
      <StepSurface steps={steps} label="The way through the lament" value={pages[step].map((line) => line.text).join(' ')} />
      {step > 0 && !done ? (
        <Animated.View entering={still ? undefined : Arrive.page()} exiting={still ? undefined : Leave.quick()} pointerEvents="box-none" style={[styles.stay, { bottom: room.bottom }]}>
          <Button variant="ghost" quiet label="Stay here for today" onPress={() => setStays(true)} testID="lament-stay" />
        </Animated.View>
      ) : null}
    </MethodFrame>
  );
}

const styles = StyleSheet.create({ stay: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Spacing['6'] } });
