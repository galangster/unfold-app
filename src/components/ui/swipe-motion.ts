/** How a sideways swipe settles. A flick decides by its direction; otherwise the distance does. */

/** Finger speed, in points a second, that counts as a flick. */
const FLICK_VELOCITY = 500;
const SWIPE_AWAY_DISTANCE = 80;
/** A flick this short is a tap that slipped. */
const MIN_FLICK_DISTANCE = 20;

/** Whether a card or pill leaves the screen in the direction it was dragged. */
export function shouldSwipeAway(dragged: number, velocity: number): boolean {
  'worklet';
  if (Math.abs(velocity) > FLICK_VELOCITY) {
    return dragged * velocity > 0 && Math.abs(dragged) > MIN_FLICK_DISTANCE;
  }
  return Math.abs(dragged) > SWIPE_AWAY_DISTANCE;
}

/** Whether a row that slides left over its actions rests open. `translateX` runs from 0 to `-width`. */
export function actionsRestOpen(translateX: number, velocity: number, snapDistance: number): boolean {
  'worklet';
  if (Math.abs(velocity) > FLICK_VELOCITY) return velocity < 0;
  return translateX < -snapDistance;
}
