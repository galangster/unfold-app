/**
 * What is built of stone in a day's land: a town whose gates stand open, a
 * stairway up to the sky, a path of steps. Every corner is worked out on one
 * isometric grid, so all the edges run in the same three directions.
 */

type Spot = readonly [number, number];

/** One flat wall or roof, lit most at its top. */
export interface Face {
  d: string;
  /** How much of the light it takes. */
  tone: number;
  /** Where its light is strongest, and where it has gone. */
  from: number;
  to: number;
  /** Lit from its foot instead, such as a doorway. */
  rising?: boolean;
  /** Only the part of it inside this shape can be seen. */
  within?: string;
}

export interface Edge { d: string; glow: number }

/** What comes up out of the mist together. */
export interface Block {
  /** When it sets off (ms), and from how far down. */
  at: number;
  deep: number;
  /** In the order they are drawn: each edge lies on the faces before it. */
  parts: ({ face: Face } | { edge: Edge })[];
}

export interface Stone {
  blocks: Block[];
  /** Where the light comes out of it: the middle, the foot and half the width. */
  door: readonly [number, number, number];
}

export interface StoneSpace {
  width: number;
  /** Where the page meets the sky. */
  horizon: number;
  /** How far under it the words begin. */
  deep: number;
  /** How far over it the stone may stand. */
  clear: number;
}

const n = (value: number) => Math.round(value * 100) / 100;
const outline = (spots: readonly Spot[]) => spots.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
const COS = Math.cos(Math.PI / 6);
/** How far the walls go down before the mist has them. */
const LOW = -12;
const CURVE = 28;

/** The three kinds of piece, on a grid of `s` points with its middle on `foot`. */
function mason({ width, foot, s, mist }: { width: number; foot: number; s: number; mist: number }) {
  const middle = width / 2;
  const at = (x: number, y: number, z: number): Spot => [middle + (x - y) * COS * s, foot + ((x + y) * 0.5 - z) * s];

  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, lit = 1, from?: number): Block['parts'] => {
    const back = at(x0, y0, z1)[1];
    const top = from ?? back;
    const [left, front, right] = [at(x0, y1, z1), at(x1, y1, z1), at(x1, y0, z1)];
    const far = at(x0, y0, z1);
    return [
      { face: { d: `${outline([left, front, at(x1, y1, z0), at(x0, y1, z0)])}Z`, tone: 0.3 * lit, from: top, to: mist } },
      { face: { d: `${outline([right, front, at(x1, y1, z0), at(x1, y0, z0)])}Z`, tone: 0.15 * lit, from: top, to: mist } },
      { face: { d: `${outline([far, right, front, left])}Z`, tone: 0.58 * lit, from: back - 20, to: mist + 60 } },
      { edge: { d: outline([left, front, right]), glow: 0.55 * lit } },
      { edge: { d: outline([left, far, right]), glow: 0.8 * lit } },
    ];
  };

  /** An arch cut into the wall that faces left (at y) or right (at x). */
  const arch = (faces: 'left' | 'right', wall: number, center: number, half: number, z: number, tall: number, lit = 1): Block['parts'] => {
    const on = (along: number, up: number) => (faces === 'left' ? at(along, wall, up) : at(wall, along, up));
    const ring: Spot[] = [on(center - half, z)];
    for (let i = 0; i <= CURVE; i += 1) {
      const turn = Math.PI * (1 - i / CURVE);
      ring.push(on(center + Math.cos(turn) * half, z + tall - half + Math.sin(turn) * half));
    }
    ring.push(on(center + half, z));
    // The thickness of the wall shows on the side turned from the reader, and is cut to the opening.
    const thick = half * 0.62;
    const [dx, dy] = [(faces === 'left' ? thick : -thick) * COS * s, -thick * 0.5 * s];
    const jamb = `${outline([...ring, ...ring.map(([x, y]): Spot => [x + dx, y + dy]).reverse()])}Z`;
    const d = `${outline(ring)}Z`;
    return [
      { face: { d, tone: lit, from: on(center, z + tall)[1], to: on(center, z)[1] + 3, rising: true } },
      { face: { d: jamb, tone: 0.2 * lit, from: 0, to: 0, within: d } },
      { edge: { d, glow: 0.7 * lit } },
    ];
  };

  /** Four slopes that meet in a point; two of them face the reader. */
  const roof = (x: number, y: number, z: number, r: number, tall: number, lit = 1): Block['parts'] => {
    const [peak, left, front, right] = [at(x, y, z + tall), at(x - r, y + r, z), at(x + r, y + r, z), at(x + r, y - r, z)];
    const span = { from: peak[1] - 6, to: front[1] + 70 };
    return [
      { face: { d: `${outline([peak, left, front])}Z`, tone: 0.5 * lit, ...span } },
      { face: { d: `${outline([peak, front, right])}Z`, tone: 0.24 * lit, ...span } },
      { edge: { d: outline([left, peak, right]), glow: 0.8 * lit } },
      { edge: { d: outline([peak, front]), glow: 0.55 * lit } },
      { edge: { d: outline([left, front, right]), glow: 0.55 * lit } },
    ];
  };

  return { at, box, arch, roof };
}

/** Revelation 21:25, a city whose gates are never shut at the end of the day. */
function city({ width, horizon, deep, clear }: StoneSpace): Stone {
  const foot = horizon + deep * 0.28;
  const s = Math.max(6, Math.min(11.5, width / 34, (clear + deep * 0.28 - 6) / 7.2));
  const { at, box, arch, roof } = mason({ width, foot, s, mist: horizon + deep * 1.5 });
  /** Towers stand at the sides of the page, however wide it is. */
  const reach = Math.min(1.5, width / 2 / (17.4 * s));

  const tower = (x: number, y: number, w: number, z: number, sets: number, lit: number, roofed: boolean): Block => ({
    at: sets,
    deep: 12 * s,
    parts: [
      ...box(x - w, x + w, y - w, y + w, LOW, z, lit),
      ...arch('left', y + w, x, w * 0.42, z - w * 3.1, w * 1.7, lit),
      ...arch('right', x + w, y, w * 0.42, z - w * 3.1, w * 1.7, lit),
      ...box(x - w * 1.16, x + w * 1.16, y - w * 1.16, y + w * 1.16, z, z + 0.32, lit),
      ...(roofed ? roof(x, y, z + 0.32, w * 0.98, w * 1.9, lit) : []),
    ],
  });
  /** Moves a tower out to the side without lifting it. */
  const out = (x: number, y: number): [number, number] => {
    const [aside, near] = [((x - y) / 2) * reach, (x + y) / 2];
    return [near + aside, near - aside];
  };

  const W = 1.75;
  const house: Block = {
    at: 300,
    deep: 10 * s,
    parts: [
      ...box(-W, W, -W, W, LOW, 4.2),
      ...arch('left', W, 0, 0.78, 0, 3),
      ...arch('right', W, 0, 0.78, 0, 3),
      ...box(-W - 0.22, W + 0.22, -W - 0.22, W + 0.22, 4.2, 4.55),
      ...box(-1.2, 1.2, -1.2, 1.2, 4.55, 5.3),
      ...roof(0, 0, 5.3, 1.2, 1.9),
    ],
  };
  const landing = at(W, 0, 0)[1];
  const steps = Array.from({ length: 7 }, (_, k): Block => {
    const from = W + k * 0.62;
    const z = -0.42 * (k + 1);
    return {
      at: 900 + k * 130,
      deep: 5 * s,
      parts: [...box(from, from + 0.62, -0.9, 0.9, LOW - 3, z, 1, landing), ...box(-0.9, 0.9, from, from + 0.62, LOW - 3, z, 1, landing)],
    };
  });

  return {
    blocks: [
      tower(...out(-7.6, 6.9), 1, 8.2, 420, 0.7, true),
      tower(...out(7.3, -6.6), 0.95, 5.4, 560, 0.7, true),
      tower(...out(-4.4, 5.2), 1.15, 1.9, 700, 0.86, false),
      tower(...out(5, -4.4), 1.15, 0.6, 820, 0.86, false),
      house,
      ...steps,
    ],
    door: [width / 2, foot, 3.6 * s],
  };
}

/** Genesis 28:12, a stairway that rests on the earth with its top reaching up to heaven. */
function ladder({ width, horizon, deep, clear }: StoneSpace): Stone {
  const foot = horizon + deep * 0.1;
  const s = Math.max(6, Math.min(12, width / 32, (clear + deep * 0.1 - 6) / 6.5));
  const { at, box, arch } = mason({ width, foot, s, mist: horizon + deep * 1.6 });
  const TIERS = 4;
  const TOP = 1.5;
  const STEP = 1.05;
  const tiers = Array.from({ length: TIERS }, (_, k): Block => {
    const w = TOP + (TIERS - 1 - k) * STEP;
    return { at: 300 + k * 170, deep: (5 + k * 1.5) * s, parts: box(-w, w, -w, w, k === 0 ? LOW : k, k + 1, 0.78 + k * 0.07) };
  });
  const stairs = Array.from({ length: 10 }, (_, k): Block => {
    const from = TOP + k * STEP * 0.4;
    const z = TIERS - (k + 1) * 0.4;
    const top = at(TOP, 0, TIERS)[1];
    return {
      at: 1900 - k * 110,
      deep: 3 * s,
      parts: [...box(from, from + STEP * 0.4, -0.62, 0.62, LOW, z, 1.15, top), ...box(-0.62, 0.62, from, from + STEP * 0.4, LOW, z, 1.15, top)],
    };
  });
  const gate: Block = {
    at: 1000,
    deep: 9 * s,
    parts: [
      ...box(-0.72, 0.72, -0.72, 0.72, TIERS, TIERS + 1.75, 1.1),
      ...arch('left', 0.72, 0, 0.36, TIERS, 1.35),
      ...arch('right', 0.72, 0, 0.36, TIERS, 1.35),
    ],
  };
  return { blocks: [...tiers, gate, ...stairs], door: [width / 2, at(0, 0, TIERS + 1.75)[1], 1.5 * s] };
}

/** Proverbs 4:18, a path like the first gleam of dawn, shining brighter and brighter. */
function path({ width, horizon, deep, clear }: StoneSpace): Stone {
  const STEPS = 8;
  const unit = Math.min(1.4, width / 393);
  const rise = Math.min(clear - 12, 66 * unit) + deep * 0.62;
  // Under a low sky it is a shorter path, not a flatter one.
  const low = Math.min(1, rise / (66 * unit + deep * 0.62));
  const blocks = Array.from({ length: STEPS }, (_, i): Block => {
    const along = i / (STEPS - 1);
    const s = (11.5 - along * 8) * unit * low;
    const aside = (1 - along) ** 1.6 * -118 * unit * low;
    const { box } = mason({ width: width + aside * 2, foot: horizon + deep * 0.62 - rise * along ** 0.94, s, mist: horizon + deep * 1.8 });
    return { at: 500 + i * 230, deep: 2.6 * s, parts: box(-1.2, 1.2, -1.2, 1.2, -0.55, 0, 0.5 + along * 0.9) };
  });
  return { blocks: blocks.reverse(), door: [width / 2, horizon, 1] };
}

const BUILT = { city, ladder, path };
export type StoneName = keyof typeof BUILT;
export const isStone = (name: string): name is StoneName => name in BUILT;
export const drawStone = (name: StoneName, space: StoneSpace): Stone => BUILT[name](space);
