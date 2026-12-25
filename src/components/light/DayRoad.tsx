import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Road } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { PIECE_DAYS, ROAD_BREADTH, dayY, roadPieces, type DayRoadPlan, type RoadPiece } from '@/lib/day-road';
import { LightField } from './LightField';
import { dayRoadEffect } from './day-road-shader';
import { useFlow } from './useFlow';

/** How a day stands on the road. */
export type RoadDay = 'closed' | 'open' | 'read';
const STATE = { closed: 0, open: 1, read: 2 } as const;

/** What a finger tells the road. */
export interface RoadTouch { day: SharedValue<number>; held: SharedValue<number> }

const Piece = memo(function Piece({ piece, plan, width, days, here, framed, touch, told, seconds }: {
  piece: RoadPiece;
  plan: DayRoadPlan;
  width: number;
  days: readonly RoadDay[];
  here: number;
  framed: boolean;
  touch: RoadTouch;
  told: SharedValue<number>;
  seconds: SharedValue<number>;
}) {
  const wide = piece.whole ? width : Math.min(width, ROAD_BREADTH);
  const fixed = useMemo(() => {
    const allRead = plan.seeds === 0 && days.every((day) => day === 'read');
    const reach = days.reduce((last, day, index) => (day === 'closed' ? last : index + 1), 0);
    return {
      u_top: piece.top,
      u_sun: plan.sun,
      u_middle: width / 2,
      u_end: plan.end,
      u_rest: plan.rest,
      u_seeds: plan.seeds,
      u_row: plan.row,
      u_first: plan.first,
      u_days: plan.days,
      u_from: piece.from,
      u_day: Array.from({ length: PIECE_DAYS }, (_, index) => STATE[days[piece.from - 1 + index] ?? 'closed']),
      u_here: dayY(plan, here),
      // Once every day is read, the road is lit all the way into the sun.
      u_open: allRead ? plan.sun : dayY(plan, reach),
      u_fades: [framed ? 1 : 0, framed || wide < width ? 1 : 0],
    };
  }, [days, framed, here, piece, plan, wide, width]);
  const uniforms = useDerivedValue(() => ({
    ...fixed,
    u_told: told.value,
    u_press: [dayY(plan, touch.day.value), touch.held.value],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: piece.top, width: wide, height: piece.height }}>
      <LightField effect={dayRoadEffect()} width={wide} height={piece.height} seconds={seconds} uniforms={uniforms} />
    </View>
  );
});

/**
 * The road through a series, from day 1 up into the sun. It lies in the scrolled
 * page itself, in pieces, so it can never lag behind the titles beside it. Only
 * the pieces from `near[0]` to `near[1]` are drawn.
 */
export function DayRoad({ plan, width, days, here, near, touch, framed }: {
  plan: DayRoadPlan;
  width: number;
  /** Day 1 first. */
  days: readonly RoadDay[];
  /** The day being read. */
  here: number;
  near: readonly [number, number];
  touch: RoadTouch;
  /** The road stands in the middle of a wider page. */
  framed: boolean;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const seconds = useFlow(reducedMotion);
  const told = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    told.value = reducedMotion ? 1 : withTiming(1, Road.comes);
  }, [reducedMotion, told]);
  const pieces = useMemo(() => roadPieces(plan), [plan]);
  return (
    <>
      {pieces.map((piece, index) => (index >= near[0] && index <= near[1] ? (
        <Piece key={index} piece={piece} plan={plan} width={width} days={days} here={here} framed={framed} touch={touch} told={told} seconds={seconds} />
      ) : null))}
    </>
  );
}
