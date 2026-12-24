/**
 * The shapes the companion can take.
 *
 * Every shape is the same number of points, starting at the top and going round
 * clockwise, so one becomes another by moving its points. Units are the avatar
 * model's, measured from the middle of the head.
 */
import { HEAD } from './companion-avatar-model';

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
] as const;

export type CompanionForm = (typeof COMPANION_FORMS)[number];

/** Points in an outline. Enough that a pearl is round at its largest size. */
export const OUTLINE_POINTS = 72;

/** x0, y0, x1, y1, … */
export type Outline = readonly number[];

type Point = readonly [number, number];

const R = HEAD.r;

const cubic = (a: Point, b: Point, c: Point, d: Point, steps = 60): Point[] =>
  Array.from({ length: steps }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    const at = (axis: 0 | 1) => u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis];
    return [at(0), at(1)] as const;
  });

/** Evenly spaced points round a closed line, from its highest point clockwise. */
function outline(line: readonly Point[], soften: number, start?: number): Outline {
  const first = start ?? line.reduce((best, point, i) => (point[1] < line[best][1] ? i : best), 0);
  const around = [...line.slice(first), ...line.slice(0, first), line[first]];
  const lengths = around.slice(1).map((point, i) => Math.hypot(point[0] - around[i][0], point[1] - around[i][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);

  let points: Point[] = [];
  let segment = 0;
  let passed = 0;
  for (let i = 0; i < OUTLINE_POINTS; i += 1) {
    const target = (total * i) / OUTLINE_POINTS;
    while (passed + lengths[segment] < target) {
      passed += lengths[segment];
      segment += 1;
    }
    const t = lengths[segment] === 0 ? 0 : (target - passed) / lengths[segment];
    const [a, b] = [around[segment], around[segment + 1]];
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  // Everything it becomes is worn smooth, like the pearl it came from.
  for (let pass = 0; pass < soften; pass += 1) {
    points = points.map((point, i) => {
      const before = points[(i + OUTLINE_POINTS - 1) % OUTLINE_POINTS];
      const after = points[(i + 1) % OUTLINE_POINTS];
      return [(before[0] + 2 * point[0] + after[0]) / 4, (before[1] + 2 * point[1] + after[1]) / 4] as const;
    });
  }
  return points.flat();
}

/** A shape drawn as its distance from the middle at each angle. */
const polar = (radius: (angle: number) => number, soften = 0): Outline =>
  outline(
    Array.from({ length: 360 }, (_, i) => {
      const angle = (i / 360) * Math.PI * 2;
      const r = radius(angle);
      return [Math.sin(angle) * r, -Math.cos(angle) * r] as const;
    }),
    soften,
    0,
  );

/** The farthest edge of a cluster of circles, seen from the middle. */
const cluster = (circles: readonly (readonly [number, number, number])[], floor: number) => (angle: number) => {
  const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
  const reach = Math.max(
    ...circles.map(([cx, cy, r]) => {
      const along = cx * dx + cy * dy;
      const off = r * r - (cx * cx + cy * cy - along * along);
      return off < 0 ? 0 : along + Math.sqrt(off);
    }),
  );
  return dy > 0 ? Math.min(reach, floor / dy) : reach;
};

function moon(): Outline {
  const outer = 23.5;
  const bite = { x: 13.5, y: -7.5, r: 18.5 };
  // Where the two circles cross.
  const d = Math.hypot(bite.x, bite.y);
  const along = (outer * outer - bite.r * bite.r + d * d) / (2 * d);
  const half = Math.sqrt(outer * outer - along * along);
  const [ux, uy] = [bite.x / d, bite.y / d];
  const upper = [ux * along + uy * half, uy * along - ux * half] as const;
  const lower = [ux * along - uy * half, uy * along + ux * half] as const;
  const arc = (cx: number, cy: number, r: number, from: Point, to: Point, clockwise: boolean): Point[] => {
    const a = Math.atan2(from[1] - cy, from[0] - cx);
    let sweep = Math.atan2(to[1] - cy, to[0] - cx) - a;
    if (clockwise && sweep < 0) sweep += Math.PI * 2;
    if (!clockwise && sweep > 0) sweep -= Math.PI * 2;
    return Array.from({ length: 160 }, (_, i) => {
      const t = a + (sweep * i) / 160;
      return [cx + Math.cos(t) * r, cy + Math.sin(t) * r] as const;
    });
  };
  const inner = arc(bite.x, bite.y, bite.r, upper, lower, false);
  const outside = arc(0, 0, outer, lower, upper, true);
  return outline([...inner, ...outside], 3);
}

const flame = outline(
  [
    ...cubic([4, -36], [7, -22], [22, -13], [21, 4]),
    ...cubic([21, 4], [20.5, 16], [11, 23], [0, 23]),
    ...cubic([0, 23], [-11, 23], [-20.5, 16], [-21, 4]),
    ...cubic([-21, 4], [-21.5, -9], [-6, -14], [4, -36]),
  ],
  2,
);

const heart = outline(
  [
    ...cubic([0, -11], [5, -23], [25, -22], [24.5, -4]),
    ...cubic([24.5, -4], [24, 8], [9, 16], [0, 25]),
    ...cubic([0, 25], [-9, 16], [-24, 8], [-24.5, -4]),
    ...cubic([-24.5, -4], [-25, -22], [-5, -23], [0, -11]),
  ],
  2,
  0,
);

/** Two pages, opened toward the reader. */
const book = outline(
  [
    ...cubic([0, -12], [6, -19], [18, -20], [29, -15]),
    ...cubic([29, -15], [30, -5], [30, 8], [29, 17]),
    ...cubic([29, 17], [18, 13], [6, 14], [0, 21]),
    ...cubic([0, 21], [-6, 14], [-18, 13], [-29, 17]),
    ...cubic([-29, 17], [-30, 8], [-30, -5], [-29, -15]),
    ...cubic([-29, -15], [-18, -20], [-6, -19], [0, -12]),
  ],
  1,
  0,
);

const bell = outline(
  [
    ...cubic([0, -24], [13, -24], [16, -13], [16.5, -2]),
    ...cubic([16.5, -2], [17, 9], [20, 12], [25, 16]),
    ...cubic([25, 16], [26, 20], [24, 20], [20, 20]),
    ...cubic([20, 20], [8, 21], [-8, 21], [-20, 20]),
    ...cubic([-20, 20], [-24, 20], [-26, 20], [-25, 16]),
    ...cubic([-25, 16], [-20, 12], [-17, 9], [-16.5, -2]),
    ...cubic([-16.5, -2], [-16, -13], [-13, -24], [0, -24]),
  ],
  2,
  0,
);

export type CompanionFormShape = {
  readonly outline: Outline;
  /** Where the face sits, and how large it is, against the pearl's. */
  readonly face: { readonly x: number; readonly y: number; readonly scale: number; readonly spread: number };
  /** Whether the halo rests above it. Some shapes are their own light. */
  readonly halo: boolean;
};

const face = (x: number, y: number, scale: number, spread = 1) => ({ x, y, scale, spread });

export const COMPANION_FORM_SHAPES: Record<CompanionForm, CompanionFormShape> = {
  pearl: { outline: polar(() => R), face: face(0, 0, 1), halo: true },
  flame: { outline: flame, face: face(0, 5, 0.84), halo: false },
  heart: { outline: heart, face: face(0, -1.5, 0.86), halo: true },
  star: {
    outline: polar((a) => 21 * (1 + 0.2 * Math.cos(5 * a) + 0.045 * Math.cos(10 * a)), 1),
    face: face(0, 0.5, 0.76),
    halo: false,
  },
  moon: { outline: moon(), face: face(-9.5, 5.5, 0.62), halo: false },
  sun: { outline: polar(() => 18), face: face(0, 0, 0.84), halo: false },
  sprout: { outline: polar((a) => 20 * (1 + 0.035 * Math.cos(2 * a + Math.PI))), face: face(0, 1.5, 0.9), halo: false },
  book: { outline: book, face: face(0, -1, 0.84, 1.5), halo: true },
  cloud: {
    outline: polar(cluster([[0, 1, 17], [-16, 6, 12], [16, 6.5, 11.5], [-7, -8, 12.5], [9, -7, 12]], 17), 2),
    face: face(0, 2.5, 0.84),
    halo: true,
  },
  bell: { outline: bell, face: face(0, 0, 0.78), halo: false },
};
