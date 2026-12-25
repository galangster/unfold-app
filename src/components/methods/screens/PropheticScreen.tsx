import { useMemo } from 'react';
import { Group, Skia } from '@shopify/react-native-skia';
import { interpolate, useDerivedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { Stroke } from '@/constants/spacing';
import { citedIn } from '../kit/cited';
import { Drawing, Strand, usePen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { fieldEffect } from '../method-shaders';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 150;
/** The ring a camera shows where it is looking. */
const RING = 30;
/** How far each range stands from its own height in the middle of the page, where the ring is. */
const THERE = [-9, -24, 25] as const;

/**
 * Reading a prophet. Three ranges of hills one behind another, that look like
 * one from here. The reader pulls the focus from the near one, which is what
 * the words meant then, to where they came true, to what is still ahead.
 */
export function PropheticScreen(props: ShapedScreenProps<'prophetic_study'>) {
  return <AtNight><Prophetic {...props} /></AtNight>;
}

function Prophetic({ experience, reference, ...screen }: ShapedScreenProps<'prophetic_study'>) {
  const { still } = screen;
  const { near, nearNote, met, metNote, ahead, aheadNote, translation } = experience;
  const room = useRoom({ art: 0.5, stacked: true });
  const { art } = room;
  const seconds = useFlow(still);
  const pen = usePen(seconds);
  const steps = useSteps({ count: 3, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return [
      [from('Back then'), quote(near.text), from(cited.verse(near.verse)), own(nearNote)],
      [from('Where it came true'), quote(met.text), from(cited.at(met.ref)), own(metNote)],
      [from('Still ahead'), quote(ahead.text), from(cited.at(ahead.ref)), own(aheadNote)],
    ];
  }, [ahead, aheadNote, met, metNote, near, nearNote, reference, translation]);
  const crests = useMemo(() => [art.y + art.height * 0.93, art.y + art.height * 0.68, art.y + art.height * 0.46], [art.height, art.y]);
  const uniforms = useDerivedValue(() => ({ u_focus: Math.min(2, Math.max(0, at.value)), u_crest: crests, u_sunY: art.y + art.height * 0.34 }), [art.height, art.y, crests]);
  const ring = useMemo(() => {
    const oval = Skia.XYWHRect(-RING, -RING, RING * 2, RING * 2);
    return [30, 120, 210, 300].map((start) => Skia.PathBuilder.Make().addArc(oval, start, 30).build());
  }, []);
  const place = useDerivedValue(() => [
    { translateX: art.x + art.width / 2 },
    { translateY: interpolate(at.value, [0, 1, 2], [crests[0] + THERE[0], crests[1] + THERE[1], crests[2] + THERE[2]], 'clamp') },
    { rotate: at.value * (Math.PI / 4) },
    { scale: 1 - 0.12 * Math.abs(Math.sin(Math.PI * at.value)) },
  ], [art.width, art.x, crests]);
  const spoken = pages[step].map((line) => line.text).join('. ');

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'Near hills, far hills, one light.' : 'Swipe up to look at the hills farther away.'} says={spoken} done={steps.done} onAgain={steps.again} testID="prophetic-screen">
      <LightField effect={fieldEffect('ranges')} width={room.width} height={room.height} seconds={seconds} uniforms={uniforms} />
      <Drawing width={room.width} height={room.height}>
        <Group transform={place}>{ring.map((path, index) => <Strand key={index} path={path} pen={pen} color={pen.text} quiet={0.85} weight={Stroke.strong} runs={false} />)}</Group>
      </Drawing>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" />
      <StepSurface steps={steps} label="The hills" value={spoken} />
    </MethodFrame>
  );
}
