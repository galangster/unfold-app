import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { FADES, firstRow, NICHE, nearMiddle, NEAR_SILL, RAISED, type WallLayout } from '@/lib/prayer-wall';
import { LightField } from './LightField';
import { prayerWallEffect } from './prayer-wall-shader';
import { between, calmly, share } from './sunrise';

/** What the drawing is told. Everything but the lamps goes from 0 to 1. */
export interface WallLight {
  /** Four numbers for each lamp in its place: flame, window, heat, seed. */
  lamps: SharedValue<number[]>;
  /** How far down the wall the page is (points). */
  scroll: SharedValue<number>;
  /** The lamps have come up. */
  told: SharedValue<number>;
  /** The lamp that is stood before, and how near it is. */
  current: SharedValue<number>;
  near: SharedValue<number>;
  /** The one before it, and how far along the wall the way from there has come. */
  before: SharedValue<number>;
  turned: SharedValue<number>;
  /** The lamp has gone up to make room for the keyboard. */
  raised: SharedValue<number>;
  /** It has taken its light. */
  kindled: SharedValue<number>;
  /** It has become a window. */
  answered: SharedValue<number>;
  hold: SharedValue<number>;
  /** The whole picture, for a cut that is faded over. */
  shown: SharedValue<number>;
}

/** Further apart than this the way is not walked: the light goes down here and comes up there. */
const WALK = 3;
/** The light in the wall, one lamp after another. */
const APART = 0.05;
/**
 * The wall of prayers: a lamp for each one that waits, and a window onto a
 * morning for each that was answered. The page can look at the whole wall or
 * stand before one lamp, and only the rows that can be seen are drawn.
 */
export const PrayerWallLight = memo(function PrayerWallLight({ layout, light, seconds, cells }: {
  layout: WallLayout;
  light: WallLight;
  seconds: SharedValue<number>;
  /** How many niches the wall has. */
  cells: number;
}) {
  const { columns, rows, places, scale, near, top, middle, sideFades, width, height } = layout;
  const cellHeight = layout.cell.height / scale;
  const allRows = Math.ceil(cells / columns);

  const uniforms = useDerivedValue(() => {
    const at = light.near.value;
    const cur = light.current.value;
    const raised = light.raised.value;
    const turned = light.turned.value;
    const rowOf = Math.floor(cur / columns);
    const beforeRow = Math.floor(light.before.value / columns);
    const far = Math.abs(rowOf - beforeRow) > WALK;
    // Along the wall from one lamp to the next.
    const on = far ? (turned < 0.5 ? 0 : 1) : turned;
    const across = (index: number) => {
      'worklet';
      return (index - Math.floor(index / columns) * columns - (columns - 1) / 2) * NICHE.width;
    };
    const eyeX = between(across(light.before.value), across(cur), on);
    const eyeY = between(beforeRow, rowOf, on) * cellHeight + NICHE.middle;
    const zoom = Math.exp(between(Math.log(scale), Math.log(near * between(1, RAISED, raised)), at));
    // It goes in a straight line from its place on the wall to where it stands when it is near.
    const x = between(middle + eyeX * scale, middle, at);
    const y = between(top + eyeY * scale - light.scroll.value, nearMiddle(layout, raised), at);
    const first = firstRow(eyeY - (y - top * (1 - at)) / zoom, cellHeight, rows, allRows);
    const all = light.lamps.value;
    const mine = cur - first * columns;
    const lamps: number[] = [];
    for (let i = 0; i < places; i += 1) {
      const n = (first * columns + i) * 4;
      const there = i < rows * columns && n < all.length;
      const wake = calmly(share(light.told.value * 1.8 - i * APART, 0, 1));
      let flame = there ? all[n] : 0;
      let open = there ? all[n + 1] : 0;
      let heat = there ? all[n + 2] : 0;
      // While it is stood before. On the wall each lamp goes by its own prayer again.
      if (there && i === mine && at > 0) {
        const answer = light.answered.value;
        open = calmly(share(answer, 0.42, 0.92));
        flame = (1 - calmly(share(answer, 0.72, 1))) * light.kindled.value;
        heat = Math.max(heat, light.hold.value, calmly(share(answer, 0, 0.33)) * (1 - calmly(share(answer, 0.7, 1))));
      }
      lamps.push(flame * wake, open * wake, heat, there ? all[n + 3] : 0);
    }
    const sill = y + NEAR_SILL * zoom;
    const answer = light.answered.value;
    return {
      u_lamps: lamps,
      u_columns: columns,
      u_cell: [NICHE.width, cellHeight],
      u_org: [(-columns * NICHE.width) / 2, first * cellHeight],
      u_eye: [eyeX, eyeY],
      u_at: [x, y],
      u_zoom: zoom,
      u_cur: mine,
      u_near: at,
      u_hold: light.hold.value,
      u_lift: answer < 1 ? answer : 0,
      u_wall: calmly(share(light.told.value, 0, 0.6)) * (far ? Math.abs(2 * turned - 1) : 1),
      u_edge: [top + FADES.light.head[0], top + FADES.light.head[1], height - FADES.light.foot[0], height - FADES.light.foot[1]],
      u_side: sideFades,
      u_foot: [sill + 16, sill + 84],
    };
  });
  const fading = useAnimatedStyle(() => ({ opacity: light.shown.value }));

  return (
    <Animated.View pointerEvents="none" testID="prayer-wall-light" style={[StyleSheet.absoluteFill, fading]}>
      <LightField effect={prayerWallEffect(places)} width={width} height={height} seconds={seconds} uniforms={uniforms} />
    </Animated.View>
  );
});
