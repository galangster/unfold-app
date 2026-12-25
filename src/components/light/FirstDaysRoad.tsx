import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { cancelAnimation, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';
import { firstDaysRoadEffect } from './first-days-road';
import { LightField } from './LightField';
import type { RoadPlace } from './road-place';
import { useFlow } from './useFlow';

/**
 * The road of a short series over the whole window, however its parent is
 * placed: `origin` is where the parent starts in the window. When `place`
 * changes, the road moves there. `scroll` is how far the words over it have
 * been scrolled, so its days stay beside theirs.
 */
export function FirstDaysRoad({ days, today, place, origin, scroll, still }: {
  days: number;
  today: number;
  /** In the window. Null until the words it stands by have been laid out. */
  place: RoadPlace | null;
  origin: { x: number; y: number };
  scroll?: SharedValue<number>;
  still: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const seconds = useFlow(still);
  const told = useSharedValue(still ? 1 : 0);
  const from = useSharedValue<RoadPlace | null>(null);
  const to = useSharedValue<RoadPlace | null>(null);
  const moved = useSharedValue(1);
  const { zero, row, rise, mid, bend } = place ?? {};
  const isPlaced = place !== null;

  useEffect(() => {
    if (!isPlaced) return;
    if (still) {
      told.value = 1;
      return;
    }
    told.value = withTiming(1, { duration: Narrative.epilogue, easing: Ease.loop });
    return () => cancelAnimation(told);
  }, [isPlaced, still, told]);

  useEffect(() => {
    if (zero === undefined || row === undefined || rise === undefined || mid === undefined || bend === undefined) return;
    const next: RoadPlace = { zero, row, rise, mid, bend };
    // From wherever it is now, also halfway through an earlier move.
    from.value = to.value ? between(from.value ?? to.value, to.value, moved.value) : next;
    to.value = next;
    moved.value = still ? 1 : 0;
    if (!still) moved.value = withTiming(1, { duration: Narrative.sweep, easing: Ease.loop });
  }, [bend, from, mid, moved, rise, row, still, to, zero]);

  const uniforms = useDerivedValue(() => {
    const at = to.value ? between(from.value ?? to.value, to.value, moved.value) : place ?? NOWHERE;
    return {
      u_zero: at.zero,
      u_row: at.row,
      u_rise: at.rise,
      u_mid: at.mid,
      u_bend: at.bend,
      u_days: days,
      u_today: today,
      u_scroll: scroll?.value ?? 0,
      u_told: told.value,
    };
  });

  if (!isPlaced) return null;
  return (
    <View pointerEvents="none" style={[styles.place, { left: -origin.x, top: -origin.y, width, height }]} testID="first-days-road">
      <LightField effect={firstDaysRoadEffect()} width={width} height={height} seconds={seconds} uniforms={uniforms} />
    </View>
  );
}

const NOWHERE: RoadPlace = { zero: 0, row: 1, rise: 1, mid: 0, bend: 0 };

function between(a: RoadPlace, b: RoadPlace, share: number): RoadPlace {
  'worklet';
  const mix = (from: number, to: number) => from + (to - from) * share;
  return {
    zero: mix(a.zero, b.zero),
    row: mix(a.row, b.row),
    rise: mix(a.rise, b.rise),
    mid: mix(a.mid, b.mid),
    bend: mix(a.bend, b.bend),
  };
}

const styles = StyleSheet.create({
  place: { position: 'absolute' },
});
