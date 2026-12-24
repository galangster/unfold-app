/**
 * Where an hour sits on the sky of the reminder page. The sun crosses the line at
 * six in the morning and six in the evening, and stands highest at noon. Pure.
 */
export const DAY_MINUTES = 24 * 60;
/** A drag moves the time a quarter of an hour at a step. */
export const DRAG_STEP = 15;

/** From -1 at midnight, through 0 on the line, to 1 at noon. */
export function skyHeight(minutes: number): number {
  'worklet';
  return Math.sin(((minutes - DAY_MINUTES / 4) / DAY_MINUTES) * Math.PI * 2);
}

/** The time under a finger that is `share` of the way across, on a quarter of an hour. */
export function minutesAcross(share: number): number {
  'worklet';
  const held = Math.min(Math.max(share, 0), 1);
  return Math.min(Math.round((held * DAY_MINUTES) / DRAG_STEP) * DRAG_STEP, DAY_MINUTES - DRAG_STEP);
}
