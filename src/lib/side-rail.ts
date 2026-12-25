/**
 * The side rail: Unfold's tabs and reading tools in the strip iOS reserves
 * beside the content on a closed iPhone Duo. The system draws the camera,
 * clock and status at the top of that strip and leaves the rest empty.
 *
 * Window-driven like adaptive-layout.ts: a compact portrait window with one
 * wide side inset, not a device name. No other iPhone or iPad reports that.
 */

import { Spacing } from '@/constants/spacing';

/** A phone's landscape cutout insets are about 60pt, so the strip has to be wider. */
export const SIDE_RAIL_MIN_INSET = 72;
export const SIDE_RAIL_MAX_WINDOW_WIDTH = 560;
/** Camera, clock and status end about 157pt down (measured on a real Duo). */
export const SIDE_RAIL_TOP = 168;
/** Fits "Companion" with air on both sides, and fills the strip up to the page. */
export const SIDE_RAIL_WIDTH = 72;
/** The clock is centered 48pt from the screen edge. The rail lines up with it. */
export const SIDE_RAIL_CENTER_FROM_EDGE = 48;
export const SIDE_RAIL_TAB_HEIGHT = 52;
/** Five tabs, two tools and the space between them. */
export const SIDE_RAIL_MIN_HEIGHT = 384;

/** Room the lamp takes above the home indicator (`LAMP_RISE` to its middle, and its light above that). */
export const TAB_BAR_CONTENT_HEIGHT = 72;

/** `low` while someone reads: sunk to the foot of the page, and still there to touch. `gone` when something stands in its place. */
export type LampStand = 'up' | 'low' | 'gone';

/** The room the lamp takes above the home indicator, for anything that floats over it. */
export const LAMP_ROOM: Record<LampStand, number> = {
  up: TAB_BAR_CONTENT_HEIGHT,
  low: Spacing['9'],
  gone: 0,
};

export type SideRail = {
  top: number;
  right: number;
  bottom: number;
  width: number;
};

export function resolveSideRail(input: {
  width: number;
  height: number;
  insetLeft: number;
  insetRight: number;
  insetBottom: number;
}): SideRail | null {
  const { width, height, insetLeft, insetRight, insetBottom } = input;
  if (width >= SIDE_RAIL_MAX_WINDOW_WIDTH || height <= width) return null;
  if (insetRight < SIDE_RAIL_MIN_INSET || insetLeft >= SIDE_RAIL_MIN_INSET) return null;
  const bottom = Math.max(insetBottom, 8);
  if (height - SIDE_RAIL_TOP - bottom < SIDE_RAIL_MIN_HEIGHT) return null;
  return {
    top: SIDE_RAIL_TOP,
    right: SIDE_RAIL_CENTER_FROM_EDGE - SIDE_RAIL_WIDTH / 2,
    bottom,
    width: SIDE_RAIL_WIDTH,
  };
}

const FOLDED_SCREENS = new Set(['reading', 'reader', 'journal', 'entry', 'note-detail', 'evening-wind-down']);

/** Screens for reading or writing, where the rail's tabs fold into one Menu button. */
export function foldsSideRail(segments: readonly string[]): boolean {
  return FOLDED_SCREENS.has(segments[segments.length - 1] ?? '');
}
