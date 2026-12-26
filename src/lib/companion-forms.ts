/**
 * The shapes the companion can take.
 *
 * Their outlines, their inner light and their few drawn lines are prepared in
 * one picture, `assets/companion/shapes.webp`, in this order. How it is laid out
 * is told in `companion-shader.ts`. Units are the radius of the pearl, measured
 * from the middle of the body, with y going up.
 */
export const COMPANION_FORMS = [
  'pearl',
  'flame',
  'heart',
  'star',
  'moon',
  'sun',
  'sprout',
  'book',
  'cloud',
  'bell',
  'lamb',
  'lion',
  'whale',
  'crown',
  'boat',
  'door',
] as const;

export type CompanionForm = (typeof COMPANION_FORMS)[number];

export type CompanionFormShape = {
  /** Where the face sits, how large it is and how far apart its eyes are, against the pearl's. */
  readonly face: readonly [x: number, y: number, scale: number, spread: number];
  /** Whether the halo rests above it. Some shapes are their own light. */
  readonly halo: boolean;
  /** The point its outline is measured from while it becomes something else. */
  readonly middle: readonly [x: number, y: number];
};

const HERE = [0, 0] as const;

export const COMPANION_FORM_SHAPES: Record<CompanionForm, CompanionFormShape> = {
  pearl: { face: [0, -0.06, 1, 1], halo: true, middle: HERE },
  flame: { face: [0, -0.3, 0.92, 1], halo: false, middle: [0, -0.15] },
  heart: { face: [0, 0.08, 0.92, 1], halo: true, middle: HERE },
  star: { face: [0, -0.02, 0.8, 1], halo: false, middle: HERE },
  moon: { face: [-0.45, -0.22, 0.62, 0.92], halo: false, middle: [-0.52, -0.3] },
  sun: { face: [0, -0.03, 0.84, 1], halo: false, middle: HERE },
  sprout: { face: [0, -0.2, 0.92, 1], halo: false, middle: [0, -0.2] },
  book: { face: [0, 0.02, 0.86, 1.08], halo: true, middle: HERE },
  cloud: { face: [0, -0.16, 0.88, 1.05], halo: true, middle: HERE },
  bell: { face: [0, -0.1, 0.8, 1], halo: false, middle: [0, -0.1] },
  lamb: { face: [0, -0.2, 0.74, 0.95], halo: true, middle: HERE },
  lion: { face: [0, -0.04, 0.8, 1], halo: false, middle: HERE },
  whale: { face: [-0.36, -0.12, 0.72, 1.15], halo: false, middle: [-0.25, -0.05] },
  crown: { face: [0, -0.32, 0.8, 1.1], halo: false, middle: [0, -0.2] },
  boat: { face: [0, -0.6, 0.78, 1.2], halo: false, middle: [0, -0.35] },
  door: { face: [0, -0.12, 0.86, 1], halo: true, middle: HERE },
};
