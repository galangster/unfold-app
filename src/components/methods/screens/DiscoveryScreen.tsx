import { useEffect, useMemo, useState } from 'react';
import { Group, vec } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { Stroke } from '@/constants/spacing';
import { Cut, Drawing, Glow, Spark, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { ring } from '../kit/figures';
import { own, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { StackPages } from '../kit/Stack';
import { fitView, useRoom, type View2D } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import { discoverySeats } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 120;
const VIEW = [330, 330] as const;
const MIDDLE = 165;
const TABLE = 92;
const SEATS = 128;
const PLATES = 70;

/**
 * Discovery study. A round table seen from above, with seven seats and a
 * question at each. The reader turns the table, and the last chair is empty:
 * it is for whoever they are going to tell.
 */
export function DiscoveryScreen({ experience, reference: _reference, ...screen }: ShapedScreenProps<'discovery_bible_study'>) {
  const { still } = screen;
  const seats = useMemo(() => discoverySeats(experience), [experience]);
  const room = useRoom({ art: 0.6, wordsFirst: true });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: seats.length, way: 'left', reach: REACH, still });
  const { at, step } = steps;
  const [seen, setSeen] = useState(0);
  useEffect(() => { setSeen((before) => Math.max(before, step)); }, [step]);
  const view = useMemo(() => fitView(VIEW, room.art), [room.art]);
  const middle = view.at(MIDDLE, MIDDLE);
  const pages = useMemo(() => seats.map((seat) => [quote(seat.asks), own(seat.says)]), [seats]);
  const each = (Math.PI * 2) / seats.length;
  const turn = useDerivedValue(() => [{ rotate: -at.value * each }], [each]);
  const table = useMemo(() => inPlace(ring(MIDDLE, MIDDLE, TABLE), view), [view]);
  const rim = useMemo(() => inPlace(ring(MIDDLE, MIDDLE, TABLE * 0.52), view), [view]);
  const plates = useMemo(() => inPlace(seats.map((_, index) => {
    const [x, y] = [MIDDLE + PLATES * Math.sin(index * each), MIDDLE - PLATES * Math.cos(index * each)];
    return ring(x, y, 10) + ring(x, y, 6);
  }).join(''), view), [each, seats, view]);
  const spoken = `Question ${step + 1} of ${seats.length}. ${pages[step].map((line) => line.text).join(' ')}`;
  const top = view.at(MIDDLE, MIDDLE - SEATS);

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'The empty chair is the last question.' : 'Turn the table. Each seat has a question.'} says={spoken} done={steps.done} onAgain={() => { setSeen(0); steps.again(); }} testID="discovery-screen">
      <Drawing width={room.width} height={room.height}>
        <Glow x={middle.x} y={middle.y} r={190 * view.scale} pen={pen} strength={pen.isDark ? 0.36 : 0.7} />
        <Glow x={top.x} y={top.y} r={64 * view.scale} pen={pen} strength={0.7} />
        <Group origin={vec(middle.x, middle.y)} transform={turn}>
          {seats.map((_, index) => <Seat key={index} index={index} angle={index * each} empty={index === seats.length - 1} at={at} view={view} pen={pen} told={index <= seen} />)}
          <Cut path={table} pen={pen} tint={0.12} />
          <Strand path={table} pen={pen} quiet={0.75} weight={Stroke.strong} pace={0.04} />
          <Strand path={rim} pen={pen} quiet={0.2} runs={false} />
          <Strand path={plates} pen={pen} quiet={0.5} runs={false} />
        </Group>
        <Glow x={middle.x} y={middle.y} r={54 * view.scale} pen={pen} strength={0.9} />
        <Spark x={middle.x} y={middle.y} pen={pen} r={5} reach={7} />
      </Drawing>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="x" />
      <StepSurface steps={steps} label="The table" value={spoken} />
    </MethodFrame>
  );
}

/** Someone at the table from above, shoulders and head, with a plate in front of them. An empty chair is only its outline. */
function Seat({ index, angle, empty, at, view, pen, told }: { index: number; angle: number; empty: boolean; at: SharedValue<number>; view: View2D; pen: Pen; told: boolean }) {
  const paths = useMemo(() => {
    const [x, y] = [MIDDLE, MIDDLE - SEATS];
    return {
      chair: inPlace(`M${x - 25} ${y + 9}V${y - 7}C${x - 25} ${y - 24} ${x + 25} ${y - 24} ${x + 25} ${y - 7}V${y + 9}`, view),
      body: inPlace(`M${x - 13} ${y - 7}H${x + 13}A8 8 0 0 1 ${x + 13} ${y + 9}H${x - 13}A8 8 0 0 1 ${x - 13} ${y - 7}Z`, view),
      head: inPlace(ring(x, y + 3, 10.5), view),
    };
  }, [view]);
  const middle = view.at(MIDDLE, MIDDLE);
  const lit = useDerivedValue(() => 0.5 + 0.5 * Math.max(told ? 0.3 : 0, 1 - Math.abs(at.value - index)), [index, told]);
  return (
    <Group origin={vec(middle.x, middle.y)} transform={[{ rotate: angle }]} opacity={lit}>
      <Strand path={paths.chair} pen={pen} quiet={empty ? 0.95 : 0.55} weight={empty ? Stroke.strong : Stroke.line} runs={empty} pace={0.16} />
      {empty ? null : (
        <>
          <Cut path={paths.body} pen={pen} tint={0.3} />
          <Strand path={paths.body} pen={pen} quiet={0.75} runs={false} />
          <Cut path={paths.head} pen={pen} tint={0.5} />
          <Strand path={paths.head} pen={pen} quiet={0.95} weight={Stroke.strong} runs={false} />
        </>
      )}
    </Group>
  );
}
