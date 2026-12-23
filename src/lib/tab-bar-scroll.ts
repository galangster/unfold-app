/** At the very top the bar is always there. */
const TOP_EDGE = 10;
/** Smaller moves are a resting finger, not a direction. */
const DIRECTION_THRESHOLD = 5;

/**
 * Whether the tab bar should be out of the way after a scroll event. Reading
 * on hides it. Scrolling back, the top and the end of the page bring it back.
 */
export function nextTabBarHidden(input: {
  hidden: boolean;
  offsetY: number;
  previousY: number;
  viewportHeight: number;
  contentHeight: number;
}): boolean {
  'worklet';
  const { hidden, offsetY, previousY, viewportHeight, contentHeight } = input;
  if (offsetY <= TOP_EDGE || offsetY + viewportHeight >= contentHeight - TOP_EDGE) return false;
  if (offsetY - previousY > DIRECTION_THRESHOLD) return true;
  if (previousY - offsetY > DIRECTION_THRESHOLD) return false;
  return hidden;
}
