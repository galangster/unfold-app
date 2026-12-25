import { useMemo } from 'react';
import { useDerivedValue, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { LightMove } from '@/constants/light';
import { citedIn } from '../kit/cited';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { fieldEffect } from '../method-shaders';
import { storyFrom } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 150;
/** The height a fire of its own size is drawn at (points). */
const FIRE = 176;

/**
 * Storytelling. Someone tells the story by a fire at night, a line at a tap,
 * and the fire leans in for each one. Under every line stands where it is from,
 * so what is imagined is never taken for what is written.
 */
export function StorytellingScreen(props: ShapedScreenProps<'storytelling_renarration'>) {
  return <AtNight><Storytelling {...props} /></AtNight>;
}

function Storytelling({ experience, reference, ...screen }: ShapedScreenProps<'storytelling_renarration'>) {
  const { still } = screen;
  const { lines, ask, translation } = experience;
  const room = useRoom({ art: 0.36, wordsFirst: true, stacked: true });
  const seconds = useFlow(still);
  const flare = useSharedValue(0);
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return [...lines.map((line) => [quote(line.text), from(storyFrom(line.from, line.verse, (verse) => cited.verse(verse)))]), [own(ask)]];
  }, [ask, lines, reference, translation]);
  const steps = useSteps({ count: pages.length, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const base = room.art.y + room.art.height * 0.94;
  const tall = Math.min(room.art.height * 0.86, room.width * 0.62) / FIRE;
  const uniforms = useDerivedValue(() => {
    // It leans in while a line is on its way.
    const between = Math.sin(Math.PI * (at.value - Math.floor(at.value)));
    return { u_base: [room.width / 2, base], u_scale: tall, u_flare: Math.max(flare.value, between) };
  }, [base, flare, room.width, tall]);
  const next = () => {
    if (!still) flare.value = withSequence(withTiming(1, LightMove.gather), withTiming(0, LightMove.turn));
    steps.next();
  };
  const cue = steps.done ? 'That is the story. Now it is your turn.' : step === 0 ? 'Sit down by the fire. Tap for the next line.' : ' ';

  return (
    <MethodFrame screen={screen} cue={cue} says={pages[step].map((line) => line.text).join('. ')} done={steps.done} onAgain={steps.again} testID="storytelling-screen">
      <LightField effect={fieldEffect('fire')} width={room.width} height={room.height} seconds={seconds} uniforms={uniforms} />
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" />
      <StepSurface steps={{ ...steps, next }} label="The story" value={pages[step].map((line) => line.text).join('. ')} />
    </MethodFrame>
  );
}
