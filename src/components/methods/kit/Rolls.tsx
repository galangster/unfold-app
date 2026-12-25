import { useMemo } from 'react';
import { Line, Skia, vec } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { Spacing, Stroke } from '@/constants/spacing';
import { Cut, Drawing, Strand, type Pen } from './Drawing';
import type { Rect } from './useRoom';

/** How tall one roll of a scroll is, and how far its handles stand out on each side. */
export const ROLL = { tall: Spacing['9'], end: Spacing['4'] } as const;
const GROOVES = [0, 1, 2, 3];

/** The two rolls of a scroll, over and under what lies between them. They turn as it goes by. */
export function Rolls({ rect, at, gap, pen, width, height }: { rect: Rect; at: SharedValue<number>; gap: number; pen: Pen; width: number; height: number }) {
  return (
    <Drawing width={width} height={height}>
      <Roll rect={rect} y={rect.y} at={at} gap={gap} pen={pen} shift={0} />
      <Roll rect={rect} y={rect.y + rect.height - ROLL.tall} at={at} gap={gap} pen={pen} shift={0.5} />
    </Drawing>
  );
}

function Roll({ rect, y, at, gap, pen, shift }: { rect: Rect; y: number; at: SharedValue<number>; gap: number; pen: Pen; shift: number }) {
  const { x, width } = rect;
  const body = useMemo(() => Skia.PathBuilder.Make().addRRect(Skia.RRectXY(Skia.XYWHRect(x + ROLL.end, y, width - ROLL.end * 2, ROLL.tall), 7, 7)).build(), [width, x, y]);
  const handles = useMemo(() => {
    const path = Skia.PathBuilder.Make();
    for (const left of [x, x + width - ROLL.end]) path.addRRect(Skia.RRectXY(Skia.XYWHRect(left, y + ROLL.tall * 0.28, ROLL.end, ROLL.tall * 0.44), 4, 4));
    return path.build();
  }, [width, x, y]);
  return (
    <>
      <Cut path={handles} pen={pen} tint={0.22} />
      <Strand path={handles} pen={pen} quiet={0.6} runs={false} />
      <Cut path={body} pen={pen} tint={0.1} />
      {GROOVES.map((index) => <Groove key={index} index={index} x={x + ROLL.end} width={width - ROLL.end * 2} y={y} at={at} gap={gap} pen={pen} />)}
      <Strand path={body} pen={pen} quiet={0.75} pace={0.05} shift={shift} />
    </>
  );
}

/** A line on the roll. It comes up over the edge, goes across the front and away under it. */
function Groove({ index, x, width, y, at, gap, pen }: { index: number; x: number; width: number; y: number; at: SharedValue<number>; gap: number; pen: Pen }) {
  const turn = useDerivedValue(() => {
    const p = index / GROOVES.length - (at.value * gap) / (Math.PI * ROLL.tall);
    return p - Math.floor(p);
  }, [gap, index]);
  const line = useDerivedValue(() => y + (ROLL.tall / 2) * (1 - Math.cos(turn.value * Math.PI)), [turn, y]);
  const p1 = useDerivedValue(() => vec(x, line.value), [line, x]);
  const p2 = useDerivedValue(() => vec(x + width, line.value), [line, width, x]);
  const seen = useDerivedValue(() => 0.42 * Math.sin(turn.value * Math.PI), [turn]);
  return <Line p1={p1} p2={p2} color={pen.line} strokeWidth={Stroke.hair} opacity={seen} />;
}
