import { useMemo } from 'react';
import { Circle, Group, RadialGradient, vec } from '@shopify/react-native-skia';
import { interpolate, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { alpha } from '@/components/ui/utils';
import { Stroke } from '@/constants/spacing';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, Strand, inPlace, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame, StepSurface } from '../kit/MethodFrame';
import { FULFILLED_SHAPES, SHADOW_VIEW, TYPE_SHAPES } from '../kit/shapes';
import { StackPages } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 230;

/**
 * Typology. Something small from an old story stands on the floor with a lamp
 * beside it. As the reader moves the lamp its shadow on the wall grows, bends,
 * and is something else: what the old thing was the shape of.
 */
export function TypologicalScreen(props: ShapedScreenProps<'typological'>) {
  return <AtNight><Typological {...props} /></AtNight>;
}

function Typological({ experience, reference, ...screen }: ShapedScreenProps<'typological'>) {
  const { still } = screen;
  const { shape, becomes, before, after, meaning, translation } = experience;
  const room = useRoom({ art: 0.6 });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: 2, way: 'right', reach: REACH, still });
  const { at, step } = steps;
  const { art } = room;
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return [[quote(before.text), from(cited.verse(before.verse))], [quote(after.text), from(cited.at(after.ref)), own(meaning)]];
  }, [after, before, meaning, reference, translation]);

  const middle = art.x + art.width / 2;
  const floor = art.y + art.height * 0.84;
  const wall = Math.min((art.height * 0.8) / SHADOW_VIEW[1], (art.width * 0.72) / SHADOW_VIEW[0]);
  const small = wall * 0.3;
  const lampAt = floor + art.height * 0.1;
  const lampX = useDerivedValue(() => middle + interpolate(at.value, [0, 1], [-art.width * 0.38, art.width * 0.38]), [art.width, middle]);

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'The same shape, a long time later.' : 'Move the lamp. Watch the shadow.'} says={pages[step].map((line) => line.text).join('. ')} done={steps.done} onAgain={steps.again} testID="typological-screen">
      <Drawing width={room.width} height={room.height}>
        <Wall x={lampX} y={floor} r={Math.max(art.width, art.height) * 0.95} width={room.width} height={room.height} pen={pen} />
        <Shadow first={TYPE_SHAPES[shape]} then={FULFILLED_SHAPES[becomes]} at={at} x={middle} y={floor} scale={wall} pen={pen} />
        <Strand path={useMemo(() => inPlace(`M0 0H${room.width}`, { scale: 1, x: 0, y: floor, at: (x, y) => ({ x, y }) }), [floor, room.width])} pen={pen} quiet={0.4} />
        <Thing d={TYPE_SHAPES[shape].d} x={middle} y={lampAt - 6} scale={small} pen={pen} />
        <Glow x={lampX} y={lampAt} r={64} pen={pen} strength={0.8} />
        <Circle cx={lampX} cy={lampAt} r={6} color={pen.text} />
      </Drawing>
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="x" />
      <StepSurface steps={steps} label="The lamp" value={pages[step].map((line) => line.text).join('. ')} />
    </MethodFrame>
  );
}

/** The wall, lit from where the lamp is. */
function Wall({ x, y, r, width, height, pen }: { x: SharedValue<number>; y: number; r: number; width: number; height: number; pen: Pen }) {
  const c = useDerivedValue(() => vec(x.value * 0.5 + width * 0.25, y - r * 0.3), [r, width, y]);
  return (
    <Circle cx={width / 2} cy={height / 2} r={Math.hypot(width, height)}>
      <RadialGradient c={c} r={r} colors={[0.44, 0.27, 0.1, 0].map((share) => alpha(pen.light, share))} positions={[0, 0.36, 0.7, 1]} />
    </Circle>
  );
}

interface Drawn { d: string; fine?: string }
/** One shadow going soft and wide as the light moves, and another coming out of it. */
function Shadow({ first, then, at, x, y, scale, pen }: { first: Drawn; then: Drawn; at: SharedValue<number>; x: number; y: number; scale: number; pen: Pen }) {
  const lean = useDerivedValue(() => Math.min(1, Math.max(0, at.value)));
  const gone = useDerivedValue(() => interpolate(lean.value, [0.25, 0.62], [1, 0], 'clamp'));
  const come = useDerivedValue(() => interpolate(lean.value, [0.42, 0.9], [0, 1], 'clamp'));
  // Low light throws a long shadow to the far side. Under the middle it stands straight.
  const one = useDerivedValue(() => {
    const skew = 0.16 * (1 - lean.value * 2);
    const tall = 1 - 0.22 * lean.value;
    return [1 + 0.3 * lean.value, -skew, x + skew * y, 0, tall, y * (1 - tall), 0, 0, 1];
  }, [x, y]);
  const two = useDerivedValue(() => {
    const skew = 0.2 * (1 - lean.value);
    const tall = 0.82 + 0.18 * lean.value;
    return [1.24 - 0.24 * lean.value, -skew, x + skew * y, 0, tall, y * (1 - tall), 0, 0, 1];
  }, [x, y]);
  return (
    <>
      <Cast shape={first} matrix={one} on={gone} y={y} scale={scale} pen={pen} />
      <Cast shape={then} matrix={two} on={come} y={y} scale={scale} pen={pen} />
    </>
  );
}

/** A shape in shadow: dark where the light doesn't reach, with a rim where it just does. */
function Cast({ shape, matrix, on, y, scale, pen }: { shape: Drawn; matrix: SharedValue<number[]>; on: SharedValue<number>; y: number; scale: number; pen: Pen }) {
  const place = useMemo(() => ({ scale, x: (-SHADOW_VIEW[0] / 2) * scale, y: y - SHADOW_VIEW[1] * scale, at: (px: number, py: number) => ({ x: px, y: py }) }), [scale, y]);
  const outline = useMemo(() => inPlace(shape.d, place), [place, shape.d]);
  const fine = useMemo(() => inPlace(shape.fine ?? '', place), [place, shape.fine]);
  return (
    <Group matrix={matrix} opacity={on}>
      <Strand path={outline} pen={pen} color={pen.page} quiet={0.5} weight={15 * scale} runs={false} />
      <Strand path={outline} pen={pen} color={pen.page} quiet={0.9} weight={9 * scale} runs={false} />
      <Strand path={fine} pen={pen} color={pen.page} quiet={0.7} weight={3.4 * scale} runs={false} />
      <Strand path={outline} pen={pen} quiet={0.5} weight={Stroke.line} pace={0.06} />
    </Group>
  );
}

/** The thing itself, small and close, drawn in light. */
function Thing({ d, x, y, scale, pen }: { d: string; x: number; y: number; scale: number; pen: Pen }) {
  const path = useMemo(() => inPlace(d, { scale, x: x - (SHADOW_VIEW[0] / 2) * scale, y: y - SHADOW_VIEW[1] * scale, at: (px, py) => ({ x: px, y: py }) }), [d, scale, x, y]);
  return (
    <>
      <Glow x={x} y={y - SHADOW_VIEW[1] * scale * 0.5} r={SHADOW_VIEW[1] * scale * 0.8} pen={pen} strength={0.3} />
      <Strand path={path} pen={pen} color={pen.text} quiet={0.95} weight={Stroke.strong} runs={false} />
    </>
  );
}
