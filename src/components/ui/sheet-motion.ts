/** The numbers every bottom sheet moves by. Kept apart from the gesture hooks so any sheet can use them. */

import { Duration, Ease, SpringConfig } from '@/constants/animations';

/** Far enough below the screen edge to hide the tallest sheet's leading edge. */
export const SHEET_OFFSCREEN = 500;
export const SHEET_SLIDE_IN = { duration: Duration.slow, easing: Ease.sheet };
/** The surface going back to rest after a drag. It settles without a bounce. */
export const SHEET_RETURN = SpringConfig.smooth;
export const SHEET_DISMISS_MS = Duration.fast;

const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 500;
/** Share of an upward drag the surface follows, so it feels held rather than stuck. */
export const SHEET_RUBBER_BAND = 0.2;

/** A flick down or a long drag closes the sheet. A flick back up always keeps it. */
export function shouldDismissSheet(dragged: number, velocity: number): boolean {
  'worklet';
  if (velocity > DISMISS_VELOCITY) return true;
  return dragged > DISMISS_DISTANCE && velocity >= -DISMISS_VELOCITY;
}
