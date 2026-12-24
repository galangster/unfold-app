/** The distance between things, in steps of 4. Things that belong together are closer than things that don't. */
export const SPACE = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 28, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80 } as const;

/** Corners. `full` is a pill or a circle, whatever the size. The page's own corner moves with the hand, so it is LIFT.corner in motion.ts. */
export const RADIUS = { full: 999, swatch: 18 } as const;
/** A corner around another, `by` points further out, so the two stay parallel. */
export const around = (radius: number, by: number) => radius + by;

/** Heights of what a finger meets. Nothing that answers a touch is under `least`. */
export const TOUCH = { least: 44, button: 54, tool: 56 } as const;
