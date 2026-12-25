import { interpolate } from 'react-native-reanimated';
import { Daybreak } from '@/constants/light';

/** Over how many points the light's own rest turns into the sun's rise. */
const SOFT = 80;

/** How far along a stretch of the scene is, from 0 to 1. */
export const share = (at: number, from: number, to: number) => {
  'worklet';
  return interpolate(at, [from, to], [0, 1], 'clamp');
};
/** Leaves and arrives at rest. */
export const calmly = (at: number) => {
  'worklet';
  return at * at * at * (at * (at * 6 - 15) + 10);
};

/** From one value to another. */
export const between = (from: number, to: number, at: number) => {
  'worklet';
  return from + (to - from) * at;
};

/** How far the sun of a finished day has come up. */
export const risen = (at: number) => {
  'worklet';
  // A soft start, then longer in coming to rest.
  return calmly(1 - (1 - share(at, Daybreak.rises, Daybreak.climbs)) ** 1.5);
};
/** How far it has gone to its place among the stars. */
export const goneOver = (at: number) => {
  'worklet';
  return calmly(share(at, Daybreak.climbs, Daybreak.lands));
};
/** Where it stands while it comes up, from under the horizon to where it rests. */
export const sunHeight = (up: number, horizon: number, rest: number) => {
  'worklet';
  return horizon + 90 + (rest - horizon - 90) * up;
};
/**
 * The middle of the light it throws: held just under the horizon, then up with
 * it. The two run into one another over a stretch, so it never sets off with a jolt.
 */
export const lightHeight = (up: number, horizon: number, rest: number) => {
  'worklet';
  const [held, sun] = [horizon + 20, sunHeight(up, horizon, rest)];
  const near = Math.max(0, 1 - Math.abs(held - sun) / SOFT);
  return Math.min(held, sun) - (near * near * SOFT) / 4;
};
/** Where it rests, halfway up the sky. */
export const sunRest = (horizon: number, top: number) => top + (horizon - top) * 0.5;
