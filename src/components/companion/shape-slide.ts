/** Where the companion stands between its shapes while a finger slides it, counted in shapes from the first. */

/** How far a finger goes from one shape to the next (pt). */
const STEP = 110;
/** How far ahead a flick is read (seconds). */
const AHEAD = 0.12;

export function heldAt(start: number, moved: number, count: number): number {
  'worklet';
  return Math.max(0, Math.min(count - 1, start - moved / STEP));
}

/** The shape it settles into: the nearest one, or the next one after a flick. */
export function restsAt(start: number, moved: number, speed: number, count: number): number {
  'worklet';
  const at = heldAt(start, moved, count);
  const goes = Math.round(at - (speed * AHEAD) / STEP);
  return Math.max(Math.floor(at), Math.min(Math.ceil(at), goes));
}
