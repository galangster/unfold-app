/** The numbers every bottom sheet moves by. Kept apart from the gesture hooks so any sheet can use them. */

import { Duration, Ease, SpringConfig, easeAway } from '@/constants/animations';
import { Spacing } from '@/constants/spacing';

/** Below every window. A sheet waits here until it is on screen and its height is known. */
export const SHEET_WAITING = 10_000;
/** Below its own height, so that its edge and shadow are gone too. */
export const SHEET_CLEARANCE = Spacing['6'];
/** A sheet that is never told it is on screen comes up after this long anyway (ms). */
export const SHEET_LATEST_START_MS = 400;
export const SHEET_SLIDE_IN = { duration: Duration.slow, easing: Ease.sheet };
/** The surface going back to rest after a drag. It settles without a bounce. */
export const SHEET_RETURN = SpringConfig.smooth;
export const SHEET_DISMISS_MS = Duration.normal;
/** The app hears that a sheet has gone two frames late, so the last of it is never cut off (ms). */
export const SHEET_GONE_AFTER_MS = 34;

/** How fast a sheet sets off, against its average speed: after a tap, and at most after a flick. */
const TAPPED = 0.5;
const THROWN = 2.6;

/**
 * How a sheet leaves from where it is. It sets off at the speed the finger gave
 * it, or calmly after a tap, and a sheet already partly down needs less time.
 * `velocity` is in points per second.
 */
export function sheetLeave(from: number, to: number, velocity = 0) {
  const left = Math.max(1, to - from);
  const duration = Math.round(SHEET_DISMISS_MS * Math.min(1, Math.max(0.6, left / Math.max(1, to))));
  const start = Math.min(THROWN, Math.max(TAPPED, (velocity * duration) / 1000 / left));
  return { duration, easing: easeAway(start) };
}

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
