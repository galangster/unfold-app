/** A flick this fast turns the page however short it is (points a second). */
const FLICK = 450;

/** Which way the page goes when the finger lets go, or 0 to fall back. */
export function pageTurnDirection({ gone, dragged, speed, threshold, canGoOn, canGoBack }: {
  /** How far the page is past the chapter it stands at or is turning to, in points. */
  gone: number;
  /** How far this finger drew it. Differs when the page was caught while still turning. */
  dragged: number;
  /** How fast it was moving that way. */
  speed: number;
  threshold: number;
  canGoOn: boolean;
  canGoBack: boolean;
}): -1 | 0 | 1 {
  'worklet';
  // Caught on its way to a chapter, a flick the same way asks for the one after it.
  if (canGoOn && gone < 0 && dragged > 0 && speed > FLICK) return 1;
  if (canGoBack && gone > 0 && dragged < 0 && speed < -FLICK) return -1;
  // A flick back the other way calls the turn off.
  if (canGoOn && gone > 0 && dragged > 0 && speed > -FLICK && (gone > threshold || speed > FLICK)) return 1;
  if (canGoBack && gone < 0 && dragged < 0 && speed < FLICK && (gone < -threshold || speed < -FLICK)) return -1;
  return 0;
}
