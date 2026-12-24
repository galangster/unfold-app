/**
 * The companion's frame: where its head sits, and how a size in points maps
 * to the units it is drawn in.
 */
export const HEAD = { cx: 25.8, cy: 25.8, r: 22.2 } as const;

export const VIEWBOX = { x: -8, y: -18, w: 68, h: 78 } as const;

export const COMPANION_EXPRESSIONS = ['gentle', 'thoughtful', 'encouraging', 'welcome'] as const;

export type CompanionExpression = (typeof COMPANION_EXPRESSIONS)[number];

/** While it thinks it is three equal pearls: how small, how far apart, how high they bob. */
export const COMPANION_SPHERE_SCALE = 0.27;
export const COMPANION_SPLIT_X = 17.5;
export const COMPANION_THINKING_Y = -3.8;

export type CompanionLayout = {
  /** Points for each unit it is drawn in. */
  viewScale: number;
  /** From the left of the drawing to the left of its frame. */
  stageLeft: number;
  headCenterX: number;
  headCenterY: number;
};

export function companionLayout(size: number): CompanionLayout {
  const viewScale = size / VIEWBOX.h;
  return {
    viewScale,
    stageLeft: (size - VIEWBOX.w * viewScale) / 2,
    headCenterX: (HEAD.cx - VIEWBOX.x) * viewScale,
    headCenterY: (HEAD.cy - VIEWBOX.y) * viewScale,
  };
}
