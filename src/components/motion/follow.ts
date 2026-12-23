/**
 * The arithmetic of following a finger. Every function runs on the UI thread.
 */

/** Share of the speed kept each millisecond while something coasts, as in an iOS scroll view. */
const COAST = 0.998;
/** How firmly an edge holds. Lower gives less. */
const EDGE_GIVE = 0.55;

/** Where something let go at `velocity` (pt/s) would come to rest by itself. */
export function coastTo(position: number, velocity: number): number {
  'worklet';
  return position + (velocity / 1000) * (COAST / (1 - COAST));
}

/** The stop closest to `position`. `stops` holds at least one. */
export function nearestStop(position: number, stops: readonly number[]): number {
  'worklet';
  let best = stops[0];
  for (const stop of stops) if (Math.abs(stop - position) < Math.abs(best - position)) best = stop;
  return best;
}

/** `position` held softly inside `min` and `max`: past an edge it gives less and less, up to `room`. */
export function heldWithin(position: number, min: number, max: number, room: number): number {
  'worklet';
  if (room <= 0) return Math.min(max, Math.max(min, position));
  const past = position < min ? min - position : position > max ? position - max : 0;
  if (past === 0) return position;
  const give = (1 - 1 / ((past * EDGE_GIVE) / room + 1)) * room;
  return position < min ? min - give : max + give;
}
