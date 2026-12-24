import { frac } from '@/lib/evening-twinkle';
import { pickFromBag } from '@/lib/variation-bag';

/**
 * The land a finished day's sun comes up over. Each is drawn in thin lines of
 * light, low in the middle and higher at the sides, so the sun and the stars of
 * the series always have the sky to themselves. Only shapes and times are here;
 * `DayLand` draws them.
 */
export const LANDS = [
  'hills', 'lake', 'field', 'mountains', 'doors', 'city', 'tree',
  'lanterns', 'lilies', 'desert', 'vine', 'harbor', 'clouds', 'pines',
] as const;
export type LandName = (typeof LANDS)[number];

/** Lines that stand still, or bend in the wind. */
export interface LandLayer {
  line: string;
  /** What stands in front of the layers before it. */
  body?: string;
  /** How thick its lines are drawn. */
  pen: number;
  /** How much of the light it takes. */
  glow: number;
  /** One line, drawn from its start, in these milliseconds of the scene. */
  drawn?: readonly [number, number];
  /** Many lines, coming up together. */
  comes?: readonly [number, number];
  /** Gone again between these. */
  fades?: readonly [number, number];
  /** Bends about its foot. */
  sway?: { y: number; by: number; ms: number; phase: number };
}

/** One small thing that moves through the scene. */
export interface LandMover {
  shape: string;
  /** Painted whole, or in outline. */
  full: boolean;
  /** Hides what is behind it. */
  solid?: boolean;
  from: { x: number; y: number; scale: number };
  to: { x: number; y: number; scale: number };
  /** When it sets off, and how long it takes (ms). */
  at: number;
  ms: number;
  glow: number;
  /** It stays where it arrives, or is gone. */
  stays: boolean;
  /** From and to, in degrees. */
  turn?: readonly [number, number];
  /** A wing's beat, or a leaf's tumble. */
  beat?: { ms: number; least: number; axis: 'x' | 'y' };
  /** How wide it is from start to end, such as a door seen from the front and then along its edge. */
  opens?: readonly [number, number];
  /** Light inside it, as a share of its own. */
  within?: number;
  /** Drifts from side to side on its way. */
  drift?: { by: number; ms: number };
}

export interface Land {
  layers: LandLayer[];
  movers: LandMover[];
}

export interface LandSpace {
  width: number;
  /** The top of the horizon, in the middle of the page. */
  horizon: number;
  /** How far below that the horizon is at its ends. */
  drop: number;
  /** The sky above the horizon. */
  room: number;
  /** How far above the horizon the lowest star of any picture can be. */
  clear: number;
}

type Spot = readonly [number, number];
const n = (value: number) => Math.round(value * 10) / 10;
const TAU = Math.PI * 2;
/** The same numbers every time, spread without pattern. */
const chance = (seed: number, at: number) => frac(Math.sin(seed * 127.1 + at * 311.7) * 43758.5453);
const mix = (a: number, b: number, at: number) => a + (b - a) * at;

/** Straight from spot to spot. */
const straight = (spots: readonly Spot[]) => spots.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
/** A soft line through the spots. */
const smooth = (spots: readonly Spot[]) => {
  if (spots.length < 3) return straight(spots);
  let d = `M${n(spots[0][0])} ${n(spots[0][1])}`;
  for (let i = 1; i < spots.length - 1; i += 1) {
    const end = i === spots.length - 2 ? spots[i + 1] : [(spots[i][0] + spots[i + 1][0]) / 2, (spots[i][1] + spots[i + 1][1]) / 2];
    d += `Q${n(spots[i][0])} ${n(spots[i][1])} ${n(end[0])} ${n(end[1])}`;
  }
  return d;
};
const circle = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;

/** Room for the light around the lowest star. */
const STAR = 8;

const BIRD = 'M-9 -3Q-5 -6 0 0Q5 -6 9 -3';
const SPARK = circle(0, 0, 1.3);
const LEAF = 'M0 -5Q5 0 0 5Q-5 0 0 -5Z';

/** Everything a land is drawn with: one page, one scale. */
function ground({ width, horizon, drop, room, clear }: LandSpace) {
  const u = Math.min(1.35, Math.max(0.6, Math.min(width / 390, room / 330)));
  const floor = horizon + drop + 2;
  /** The page's own horizon at x. */
  const at = (x: number) => { const t = x / width; return horizon + drop * (1 - 4 * t * (1 - t)); };
  /** 0 in the middle of the page, 1 at its sides. */
  const side = (x: number) => Math.min(1, Math.abs(x / width - 0.5) * 2);
  /** Spots along the page, `up(x, i)` points above the horizon. */
  const along = (steps: number, up: (x: number, i: number) => number, from = -0.02, to = 1.02): Spot[] =>
    Array.from({ length: steps + 1 }, (_, i) => { const x = width * mix(from, to, i / steps); return [x, at(x) - up(x, i) * u] as const; });
  const under = (line: string) => `${line}L${n(width * 1.02)} ${n(floor)}L${n(width * -0.02)} ${n(floor)}Z`;
  return { u, at, side, along, under, width, horizon, room, floor, clear };
}
type Ground = ReturnType<typeof ground>;

/** A rolling hill, with the lines of its slope under its edge. */
function hill(g: Ground, up: (x: number) => number, folds: number, glow: number): LandLayer[] {
  const edge = smooth(g.along(26, up));
  const slope = Array.from({ length: folds }, (_, k) => smooth(g.along(26, (x) => up(x) * (1 - (k + 1) / (folds + 1)) - Math.sin((x / g.width) * 9 + k) * 1.2))).join('');
  return [
    { line: edge, body: g.under(edge), pen: 1.1, glow },
    ...(slope ? [{ line: slope, pen: 0.6, glow: glow * 0.42 }] : []),
  ];
}

function flock(g: Ground, seed: number, many: number, first: number): LandMover[] {
  return Array.from({ length: many }, (_, i) => {
    const way = i % 2 ? 1 : -1;
    const far = chance(seed, i);
    const scale = mix(0.55, 1.35, far) * g.u;
    return {
      shape: BIRD, full: false, glow: mix(0.6, 1, far), stays: false,
      from: { x: g.width * (0.5 + way * 0.04 * far), y: g.horizon - (18 + chance(seed, i + 9) * 34) * g.u, scale: scale * 0.35 },
      to: { x: g.width * (0.5 + way * mix(0.34, 0.62, chance(seed, i + 20))), y: g.horizon - g.room * mix(0.42, 0.94, chance(seed, i + 31)), scale },
      at: first + i * 130, ms: mix(4200, 5600, far),
      beat: { ms: mix(300, 460, far), least: 0.15, axis: 'y' as const },
    };
  });
}

/** Motes that lift off the land into the light. */
function motes(g: Ground, seed: number, many: number, first: number): LandMover[] {
  return Array.from({ length: many }, (_, i) => {
    const x = g.width * chance(seed, i);
    const y = g.at(x) - 14 * g.u;
    return {
      shape: SPARK, full: true, glow: mix(0.5, 1, chance(seed, i + 40)), stays: false,
      from: { x, y, scale: 0.5 * g.u },
      to: { x: x + (chance(seed, i + 60) - 0.5) * 60 * g.u, y: y - mix(50, 170, chance(seed, i + 80)) * g.u, scale: mix(0.6, 1.3, chance(seed, i + 99)) * g.u },
      at: first + i * 90, ms: mix(2600, 4600, chance(seed, i + 7)),
      drift: { by: 7 * g.u, ms: 1600 },
    };
  });
}

function hills(g: Ground): Land {
  return {
    layers: [
      ...hill(g, (x) => 26 + g.side(x) ** 1.4 * 74 + Math.sin((x / g.width) * 7) * 9, 3, 0.55),
      ...hill(g, (x) => 12 + g.side(x) ** 1.6 * 62 + Math.sin((x / g.width) * 6 + 2.4) * 11, 4, 0.8),
      ...hill(g, (x) => 3 + g.side(x) ** 2 * 34 + Math.sin((x / g.width) * 5 + 4.4) * 4, 3, 1),
    ],
    movers: flock(g, 3, 11, 900),
  };
}

function mountains(g: Ground): Land {
  const range = (seed: number, tops: readonly Spot[], glow: number): LandLayer[] => {
    const spots = tops.map(([t, up]): Spot => [g.width * t, g.at(Math.min(g.width, Math.max(0, g.width * t))) - up * g.u]);
    const edge = straight(spots.flatMap((spot, i) => {
      const next = spots[i + 1];
      if (!next) return [spot];
      return [0, 0.22, 0.46, 0.7].map((t, k): Spot => [mix(spot[0], next[0], t), mix(spot[1], next[1], t) + (k ? (chance(seed, i * 5 + k) - 0.5) * 12 * g.u : 0)]);
    }));
    // A ridge runs down from each peak, and the side turned from the light is shaded off it.
    const shade = spots.map(([x, y], i) => {
      if (i % 2 === 0) return '';
      const away = x < g.width / 2 ? -1 : 1;
      const down = (g.horizon + g.at(x)) / 2 - y;
      const ridge = Array.from({ length: 7 }, (_, k): Spot => [x + away * (k % 2 ? 4.5 : -1.5) * g.u * (0.4 + k * 0.16), y + (down * k) / 6]);
      return straight(ridge) + ridge.slice(1).flatMap(([rx, ry], k) => [0, 0.5].map((half) => {
        const long = (5 + k * 3.4) * g.u;
        const from = ry - (down / 6) * half;
        return `M${n(rx)} ${n(from)}l${n(away * long)} ${n(long * 0.95)}`;
      })).join('');
    }).join('');
    return [{ line: edge, body: g.under(edge), pen: 1.1, glow }, { line: shade, pen: 0.6, glow: glow * 0.5 }];
  };
  return { layers: [
    ...range(4, [[-0.03, 70], [0.1, 132], [0.24, 62], [0.31, 84], [0.44, 26], [0.52, 40], [0.6, 28], [0.7, 92], [0.77, 74], [0.9, 146], [1.03, 84]], 0.6),
    ...range(11, [[-0.03, 58], [0.03, 82], [0.15, 34], [0.2, 52], [0.33, 14], [0.42, 22], [0.62, 10], [0.79, 58], [0.86, 40], [0.96, 74], [1.03, 50]], 0.9),
     ...hill(g, (x) => 2 + g.side(x) ** 2 * 18, 2, 1),
  ], movers: flock(g, 8, 6, 1500) };
}

function field(g: Ground): Land {
  const row = (seed: number, many: number, tall: number, glow: number, by: number): LandLayer[] => {
    const layers: LandLayer[] = [];
    const parts = 2;
    for (let part = 0; part < parts; part += 1) {
      let stems = '';
      let heads = '';
      for (let i = part; i < many; i += parts) {
        const x = g.width * ((i + chance(seed, i) * 0.9) / many);
        const h = tall * g.u * mix(0.6, 1.15, chance(seed, i + 50)) * (0.5 + g.side(x) * 0.62);
        const lean = (chance(seed, i + 90) - 0.42) * h * 0.34;
        const foot = g.at(x) + 3;
        const top: Spot = [x + lean, foot - h];
        stems += `M${n(x)} ${n(foot)}Q${n(x)} ${n(foot - h * 0.6)} ${n(top[0])} ${n(top[1])}`;
        const grain = h * 0.075;
        for (let k = 0; k < 5; k += 1) {
          const y = top[1] + k * grain * 1.05;
          const cx = top[0] - lean * 0.09 * k;
          heads += `M${n(cx)} ${n(y)}q${n(-grain)} ${n(-grain * 0.5)} ${n(-grain * 0.7)} ${n(-grain * 1.7)}M${n(cx)} ${n(y)}q${n(grain)} ${n(-grain * 0.5)} ${n(grain * 0.7)} ${n(-grain * 1.7)}`;
        }
        heads += `M${n(top[0])} ${n(top[1])}l${n(lean * 0.05)} ${n(-grain * 2.2)}`;
      }
      const sway = { y: g.horizon, by, ms: 2100 + part * 420, phase: part * 1.4 + seed };
      layers.push({ line: stems, pen: 0.7, glow: glow * 0.55, sway }, { line: heads, pen: 1, glow, sway });
    }
    return layers;
  };
  return {
    layers: [...hill(g, (x) => 20 + g.side(x) ** 1.5 * 40 + Math.sin((x / g.width) * 5) * 5, 2, 0.5), ...row(2, 44, 54, 0.6, 0.03), ...row(5, 34, 92, 1, 0.05)],
    movers: motes(g, 6, 22, 900),
  };
}

function lake(g: Ground): Land {
  const shore = 46;
  const water = (x: number) => shore - (g.at(x) - g.horizon) / g.u * -1;
  const far = smooth(g.along(30, (x) => water(x) + 6 + g.side(x) ** 1.5 * 62 + Math.sin((x / g.width) * 11) * 6 * g.side(x)));
  const near = smooth(g.along(30, (x) => water(x) + 1 + g.side(x) ** 2.4 * 30 + Math.sin((x / g.width) * 17 + 1) * 3 * g.side(x)));
  const level = (up: number) => g.horizon - up * g.u;
  const pool = `M${n(-g.width * 0.02)} ${n(level(shore))}H${n(g.width * 1.02)}V${n(g.floor)}H${n(-g.width * 0.02)}Z`;
  const ripple = (part: number) => Array.from({ length: 15 }, (_, i) => {
    if (i % 3 !== part) return '';
    const up = shore - 3 - (i / 14) ** 1.5 * (shore + 18);
    const wide = g.width * mix(0.05, 0.3, chance(3, i)) * (1 + i / 20);
    const x = g.width * (0.5 + (chance(7, i) - 0.5) * 0.9);
    const y = level(up);
    return smooth([0, 1, 2, 3, 4, 5, 6].map((k) => [x - wide / 2 + (wide * k) / 6, y + (k % 2 ? 1.1 : -1.1) * g.u] as const));
  }).join('');
  // The sun's own road on the water.
  const road = (part: number) => Array.from({ length: 14 }, (_, i) => {
    if (i % 2 !== part) return '';
    const y = level(shore - 3 - i * 3.6);
    const wide = (9 + i * 3.4) * g.u * mix(0.6, 1.2, chance(12, i));
    const x = g.width / 2 + (chance(15, i) - 0.5) * 8 * g.u;
    return `M${n(x - wide)} ${n(y)}Q${n(x)} ${n(y + 1.6)} ${n(x + wide)} ${n(y)}`;
  }).join('');
  const boat = 'M-15 0Q0 7 15 0ZM0 0V-30M1.5 -29Q14 -14 13 -3H1.5ZM-1.5 -24Q-10 -12 -10 -3H-1.5Z';
  return {
    layers: [
      { line: far, body: g.under(far), pen: 0.9, glow: 0.5 },
      { line: near, body: g.under(near), pen: 1.1, glow: 0.8 },
      { line: `M0 ${n(level(shore))}H${n(g.width)}`, body: pool, pen: 0.8, glow: 0.7 },
      ...[0, 1, 2].map((part) => ({ line: ripple(part), pen: 0.8, glow: 0.6, sway: { y: g.floor + 60, by: 0.05, ms: 2600 + part * 500, phase: part * 2 } })),
      ...[0, 1].map((part) => ({ line: road(part), pen: 1.4, glow: 1, sway: { y: g.floor + 40, by: 0.05, ms: 1900 + part * 400, phase: part * 3 } })),
    ],
    movers: [
      { shape: boat, full: false, glow: 1, stays: true, from: { x: g.width * 0.02, y: level(shore - 20), scale: 0.8 * g.u }, to: { x: g.width * 0.24, y: level(shore - 22), scale: 0.86 * g.u }, at: 500, ms: 7000 },
      ...flock(g, 14, 4, 2100),
    ],
  };
}

function doors(g: Ground): Land {
  const x = g.width / 2;
  const foot = g.horizon + 3;
  const half = 33 * g.u;
  // Shut, the doors hide what is behind them, so they and their stones stay under the stars.
  const tall = Math.min(72 * g.u, Math.max(20 * g.u, g.clear - half - 15 * g.u - STAR));
  const arch = (grow: number) => `M${n(x - half - grow)} ${n(foot)}V${n(foot - tall)}A${n(half + grow)} ${n(half + grow)} 0 0 1 ${n(x + half + grow)} ${n(foot - tall)}V${n(foot)}`;
  // Stones around the arch, their joints turned to its middle.
  const joints = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * (1 + (i + 0.5) / 9);
    return `M${n(x + Math.cos(a) * (half + 5 * g.u))} ${n(foot - tall + Math.sin(a) * (half + 5 * g.u))}L${n(x + Math.cos(a) * (half + 15 * g.u))} ${n(foot - tall + Math.sin(a) * (half + 15 * g.u))}`;
  }).join('') + [0.25, 0.5, 0.75, 1].map((t) => [-1, 1].map((s) => `M${n(x + s * (half + 5 * g.u))} ${n(foot - tall * t)}H${n(x + s * (half + 15 * g.u))}`).join('')).join('');
  const wall = [-1, 1].map((s) => [16, 30, 44, 58].map((up, k) => {
    const from = x + s * (half + 16 * g.u);
    const to = s < 0 ? -4 : g.width + 4;
    return `M${n(from)} ${n(g.at(from) - up * g.u)}L${n(to)} ${n(g.at(to) - (up + k * 4) * g.u)}`;
  }).join('')).join('');
  // None straight up: it would be a line across the sun.
  const rays = Array.from({ length: 13 }, (_, i) => {
    if (i === 6) return '';
    const a = Math.PI * (1.08 + (0.84 * i) / 12);
    const from = 62 * g.u;
    const to = mix(120, 210, chance(9, i)) * g.u;
    return `M${n(x + Math.cos(a) * from)} ${n(foot - tall + Math.sin(a) * from)}L${n(x + Math.cos(a) * to)} ${n(foot - tall + Math.sin(a) * to)}`;
  }).join('');
  // One leaf of the door, hung at its own edge, so it opens by narrowing.
  const leaf = (s: 1 | -1) => {
    const w = s * half;
    return `M0 0V${n(-tall)}A${n(half)} ${n(half)} 0 0 ${s > 0 ? 1 : 0} ${n(w)} ${n(-tall - half)}V0Z`
      + `M${n(w * 0.22)} ${n(-tall * 0.1)}V${n(-tall * 0.46)}H${n(w * 0.78)}V${n(-tall * 0.1)}ZM${n(w * 0.22)} ${n(-tall * 0.56)}V${n(-tall * 1.02)}Q${n(w * 0.4)} ${n(-tall * 1.26)} ${n(w * 0.78)} ${n(-tall * 1.32)}V${n(-tall * 0.56)}Z`
      + circle(w * 0.9, -tall * 0.5, 1.4);
  };
  const open = (s: 1 | -1): LandMover => ({
    shape: leaf(s), full: false, solid: true, glow: 1, stays: true,
    from: { x: x - s * half, y: foot, scale: 1 }, to: { x: x - s * half, y: foot, scale: 1 },
    at: 900, ms: 2100, opens: [1, 0.16],
  });
  return {
    layers: [
      ...hill(g, (px) => 8 + g.side(px) ** 1.6 * 46 + Math.sin((px / g.width) * 6 + 1) * 5, 3, 0.45),
      { line: rays, pen: 0.8, glow: 0.7, comes: [1500, 3000], fades: [3400, 4900] },
      { line: wall, pen: 0.6, glow: 0.35 },
      { line: `${arch(0)}${arch(5 * g.u)}${arch(15 * g.u)}`, pen: 1.1, glow: 1, comes: [300, 1700] },
      { line: joints, pen: 0.7, glow: 0.6 },
    ],
    movers: [open(1), open(-1), ...motes(g, 21, 14, 1500)],
  };
}

function city(g: Ground): Land {
  const rise = (x: number) => 6 + g.side(x) ** 1.5 * 58;
  const layers: LandLayer[] = [...hill(g, (x) => 30 + g.side(x) ** 1.3 * 62 + Math.sin((x / g.width) * 8) * 6, 2, 0.45)];
  const movers: LandMover[] = [];
  let lit = 0;
  [0, 1].forEach((row) => {
    let line = '';
    let body = '';
    const many = row ? 11 : 13;
    for (let i = 0; i < many; i += 1) {
      const x = g.width * ((i + 0.5 + (chance(row + 3, i) - 0.5) * 0.4) / many);
      if (g.side(x) < 0.2 + row * 0.14) continue;
      const w = mix(16, 25, chance(row + 5, i)) * g.u;
      const h = mix(14, 28, chance(row + 8, i)) * g.u;
      const foot = g.at(x) - (rise(x) * (row ? 0.35 : 0.9)) * g.u;
      const kind = Math.floor(chance(row + 13, i) * 4);
      const l = x - w / 2;
      const r = x + w / 2;
      const roof = kind === 0 ? `L${n(l - 2)} ${n(foot - h)}L${n(x)} ${n(foot - h - w * 0.46)}L${n(r + 2)} ${n(foot - h)}`
        : kind === 1 ? `L${n(l)} ${n(foot - h)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(r)} ${n(foot - h)}`
        : kind === 2 ? `L${n(l)} ${n(foot - h - 5 * g.u)}L${n(r)} ${n(foot - h)}`
        : `L${n(l)} ${n(foot - h - 3)}H${n(r)}`;
      const shape = `M${n(l)} ${n(foot + 34 * g.u)}L${n(l)} ${n(foot - h)}${roof}L${n(r)} ${n(foot + 34 * g.u)}`;
      line += shape;
      body += `${shape}Z`;
      const panes = chance(row + 21, i) > 0.45 ? [-0.22, 0.22] : [0];
      panes.forEach((p) => {
        const pw = 1.9 * g.u;
        const at = { x: x + p * w, y: foot - h * 0.42, scale: 1 };
        movers.push({
          shape: `M${n(-pw)} ${n(pw * 1.5)}V${n(-pw * 0.4)}A${n(pw)} ${n(pw)} 0 0 1 ${n(pw)} ${n(-pw * 0.4)}V${n(pw * 1.5)}Z`,
          full: true, glow: 1, stays: true, from: at, to: at, at: 500 + ((lit * 7) % 23) * 120, ms: 700,
        });
        lit += 1;
      });
    }
    layers.push({ line, body, pen: 0.9, glow: row ? 1 : 0.7 });
  });
  layers.push(...hill(g, (x) => 1 + g.side(x) ** 2.2 * 14, 1, 0.9));
  return { layers, movers: [...movers, ...flock(g, 31, 4, 2000)] };
}

function tree(g: Ground): Land {
  const lines = ['', '', '', ''];
  const tips: Spot[] = [];
  const grow = (x: number, y: number, angle: number, long: number, depth: number, seed: number) => {
    const bend = (chance(seed, depth) - 0.5) * 0.5;
    const ex = x + Math.cos(angle + bend) * long;
    const ey = y + Math.sin(angle + bend) * long;
    lines[Math.min(3, depth)] += `M${n(x)} ${n(y)}Q${n(x + Math.cos(angle) * long * 0.55)} ${n(y + Math.sin(angle) * long * 0.55)} ${n(ex)} ${n(ey)}`;
    if (depth >= 3) tips.push([(x + ex) / 2, (y + ey) / 2]);
    if (depth >= 5) { tips.push([ex, ey]); return; }
    const arms = depth === 0 ? 4 : 2 + (chance(seed, depth + 3) > 0.72 ? 1 : 0);
    for (let i = 0; i < arms; i += 1) {
      const open = (i / (arms - 1) - 0.5) * (depth === 0 ? 1.9 : 1.15);
      grow(ex, ey, angle + bend * 0.4 + open + (chance(seed, i + 11) - 0.5) * 0.3, long * mix(0.66, 0.82, chance(seed, i + 17)), depth + 1, seed * 1.7 + i + 1);
    }
  };
  const x = g.width * 0.1;
  const foot = g.at(x) - 14 * g.u;
  grow(x, foot, -Math.PI / 2 + 0.06, 39 * g.u, 0, 5);
  const trunk = [-1, 1].map((s) => `M${n(x + s * 9 * g.u)} ${n(foot + 6 * g.u)}Q${n(x + s * 3 * g.u)} ${n(foot - 4 * g.u)} ${n(x + s * 2.4 * g.u + 2)} ${n(foot - 36 * g.u)}`).join('');
  const wind = (phase: number) => ({ y: foot, by: 0.014, ms: 2800, phase });
  const leaves = [0, 1, 2].map((part) => tips.filter((_, i) => i % 3 === part).map(([lx, ly], i) => {
    const a = chance(part + 2, i) * TAU;
    const r = 4.6 * g.u;
    const c = Math.cos(a) * r;
    const s = Math.sin(a) * r;
    return `M${n(lx)} ${n(ly)}q${n(c * 0.5 - s * 0.45)} ${n(s * 0.5 + c * 0.45)} ${n(c)} ${n(s)}q${n(-c * 0.5 + s * 0.45)} ${n(-s * 0.5 - c * 0.45)} ${n(-c)} ${n(-s)}`;
  }).join(''));
  return {
    layers: [
      ...hill(g, (px) => 18 + g.side(px) ** 1.4 * 44 + Math.sin((px / g.width) * 6 + 3) * 7, 3, 0.5),
      ...hill(g, (px) => 4 + g.side(px) ** 1.6 * 16 + Math.max(0, 1 - Math.abs(px / g.width - 0.1) * 3.4) * 10, 2, 0.9),
      { line: `${trunk}${lines[0]}`, pen: 1.5, glow: 1, comes: [250, 1100], sway: wind(0) },
      { line: lines[1], pen: 1.2, glow: 0.95, comes: [700, 1700], sway: wind(0) },
      { line: lines[2], pen: 0.9, glow: 0.85, comes: [1000, 2200], sway: wind(0) },
      { line: lines[3], pen: 0.6, glow: 0.6, comes: [1300, 2900], sway: wind(0) },
      ...leaves.map((line, part) => ({ line, pen: 0.8, glow: 1, comes: [1500 + part * 300, 3300 + part * 300] as const, sway: { ...wind(part * 0.5), by: 0.018 } })),
    ],
    movers: Array.from({ length: 12 }, (_, i): LandMover => {
      const from = tips[Math.floor(chance(41, i) * tips.length)];
      return {
        shape: LEAF, full: i % 3 === 0, glow: 0.95, stays: false, turn: [0, mix(-300, 420, chance(43, i))],
        from: { x: from[0], y: from[1], scale: 0.7 * g.u },
        to: { x: from[0] + g.width * mix(0.4, 0.95, chance(44, i)), y: g.horizon - mix(8, 120, chance(45, i)) * g.u, scale: mix(0.7, 1.2, chance(46, i)) * g.u },
        at: 2300 + i * 210, ms: mix(3400, 5000, chance(47, i)), beat: { ms: 700, least: 0.3, axis: 'x' }, drift: { by: 14 * g.u, ms: 1300 },
      };
    }),
  };
}

function lanterns(g: Ground): Land {
  const shape = 'M-5 5Q-8 -4 -5 -9Q0 -12 5 -9Q8 -4 5 5ZM-5 5Q0 7.4 5 5M-2.2 5.6Q-3.4 -4 -2 -10M2.2 5.6Q3.4 -4 2 -10M0 1V4';
  return {
    layers: [
      ...hill(g, (x) => 26 + g.side(x) ** 1.3 * 64 + Math.sin((x / g.width) * 9 + 5) * 9, 3, 0.55),
      ...hill(g, (x) => 8 + g.side(x) ** 1.6 * 46 + Math.sin((x / g.width) * 7 + 1) * 5, 3, 0.95),
    ],
    movers: Array.from({ length: 22 }, (_, i) => {
      const near = chance(51, i) ** 1.5;
      const x = g.width * frac(0.08 + i * 0.618034);
      const scale = mix(0.5, 1.7, near) * g.u;
      return {
        shape, full: false, within: 0.42, glow: mix(0.65, 1, near), stays: false,
        from: { x: mix(x, g.width / 2, 0.3), y: g.at(x) + 6, scale: scale * 0.5 },
        to: { x, y: g.horizon - g.room * mix(0.5, 1.2, chance(53, i)), scale },
        at: 500 + i * 90, ms: mix(5200, 7000, chance(54, i)), drift: { by: 6 * g.u, ms: 2400 },
      };
    }),
  };
}

function lilies(g: Ground): Land {
  const layers: LandLayer[] = [...hill(g, (x) => 14 + g.side(x) ** 1.5 * 40 + Math.sin((x / g.width) * 5 + 2) * 6, 3, 0.5)];
  const petal = (a: number, long: number, wide: number) => {
    const tip: Spot = [Math.cos(a) * long, Math.sin(a) * long];
    const s: Spot = [-Math.sin(a) * wide, Math.cos(a) * wide];
    return `M0 0C${n(tip[0] * 0.3 + s[0])} ${n(tip[1] * 0.3 + s[1])} ${n(tip[0] * 0.75 + s[0])} ${n(tip[1] * 0.75 + s[1])} ${n(tip[0])} ${n(tip[1])}C${n(tip[0] * 0.75 - s[0])} ${n(tip[1] * 0.75 - s[1])} ${n(tip[0] * 0.3 - s[0])} ${n(tip[1] * 0.3 - s[1])} 0 0Z`;
  };
  const flower = [-2.7, -2.2, -1.57, -0.94, -0.44].map((a, i) => petal(a, i === 2 ? 21 : 19, 5)).join('') + [-1.95, -1.57, -1.2].map((a) => `M0 -3L${n(Math.cos(a) * 14)} ${n(Math.sin(a) * 14)}`).join('');
  const movers: LandMover[] = [];
  const blades = ['', '', ''];
  for (let i = 0; i < 90; i += 1) {
    const x = g.width * ((i + chance(61, i)) / 90);
    const h = mix(12, 40, chance(62, i)) * g.u * (0.45 + g.side(x) * 0.8);
    blades[i % 3] += `M${n(x)} ${n(g.at(x) + 3)}q0 ${n(-h * 0.6)} ${n((chance(63, i) - 0.5) * h * 0.7)} ${n(-h)}`;
  }
  let stems = '';
  [0.05, 0.14, 0.23, 0.325, 0.42, 0.6, 0.69, 0.78, 0.87, 0.955].forEach((t, i) => {
    const x = g.width * t;
    const h = (24 + g.side(x) ** 1.2 * 74) * g.u * mix(0.78, 1.12, chance(64, i));
    const lean = (t < 0.5 ? 1 : -1) * h * mix(0.04, 0.18, chance(65, i));
    const foot = g.at(x) + 3;
    stems += `M${n(x)} ${n(foot)}Q${n(x)} ${n(foot - h * 0.55)} ${n(x + lean)} ${n(foot - h)}M${n(x)} ${n(foot - h * 0.22)}q${n(lean + 7)} ${n(-h * 0.12)} ${n(lean + 11)} ${n(-h * 0.38)}q${n(-9)} ${n(h * 0.08)} ${n(-lean - 11)} ${n(h * 0.38)}`;
    const scale = mix(0.72, 1.12, g.side(x)) * g.u;
    movers.push({
      shape: flower, full: false, glow: 1, stays: true, turn: [0, (t < 0.5 ? 1 : -1) * 14],
      from: { x: x + lean, y: foot - h, scale: scale * 0.18 }, to: { x: x + lean, y: foot - h, scale },
      at: 900 + Math.abs(t - 0.5) * 2600, ms: 1900, opens: [0, 1],
    });
  });
  layers.push(...blades.map((line, part) => ({ line, pen: 0.7, glow: 0.6, sway: { y: g.horizon, by: 0.05, ms: 2300 + part * 300, phase: part } })), { line: stems, pen: 1, glow: 0.85, comes: [300, 1900] });
  return { layers, movers: [...movers, ...motes(g, 66, 16, 1500)] };
}

function desert(g: Ground): Land {
  const dune = (up: (x: number) => number, glow: number, waves: number): LandLayer[] => {
    const edge = smooth(g.along(24, up));
    const sand = Array.from({ length: waves }, (_, k) => smooth(g.along(24, (x) => up(x) - (k + 1) * mix(3, 6.4, g.side(x)) - Math.sin((x / g.width) * 22 + k * 0.9) * 0.8, 0.02 + k * 0.015, 0.98 - k * 0.02))).join('');
    return [{ line: edge, body: g.under(edge), pen: 1.1, glow }, { line: sand, pen: 0.55, glow: glow * 0.42 }];
  };
  const palm = (x: number, tall: number, lean: number) => {
    const foot = g.at(x) - 12 * g.u;
    const top: Spot = [x + lean, foot - tall * g.u];
    let d = [-1.4, 1.4].map((s) => `M${n(x + s * 1.6)} ${n(foot + 14 * g.u)}Q${n(x + s)} ${n(foot - tall * 0.5 * g.u)} ${n(top[0] + s * 0.7)} ${n(top[1])}`).join('');
    for (let k = 0; k < 9; k += 1) {
      const a = Math.PI * (1.02 + (0.96 * k) / 8);
      const long = mix(24, 34, chance(71, k + tall)) * g.u;
      const tip: Spot = [top[0] + Math.cos(a) * long, top[1] + Math.sin(a) * long * 0.55 + 13 * g.u * Math.abs(Math.cos(a))];
      const mid: Spot = [top[0] + Math.cos(a) * long * 0.55, top[1] + Math.sin(a) * long * 0.75 - 3 * g.u];
      d += `M${n(top[0])} ${n(top[1])}Q${n(mid[0])} ${n(mid[1])} ${n(tip[0])} ${n(tip[1])}`;
      for (let j = 2; j < 8; j += 1) {
        const t = j / 8;
        const px = (1 - t) ** 2 * top[0] + 2 * t * (1 - t) * mid[0] + t * t * tip[0];
        const py = (1 - t) ** 2 * top[1] + 2 * t * (1 - t) * mid[1] + t * t * tip[1];
        d += `M${n(px)} ${n(py)}l${n(Math.cos(a) * 3 * g.u)} ${n(7 * g.u * (1.1 - t * 0.5))}`;
      }
    }
    return d;
  };
  const camel = 'M-13 0L-12 -9Q-15 -12 -13 -15Q-9 -17 -6 -15Q-3 -22 1 -20Q4 -18 5 -14Q9 -12 11 -17L12 -23L18 -22L17 -19.5L14 -19Q14 -11 8 -8L8.5 0M6 -8L5 0M-9 -8L-9.5 0M-7 -8L-6 0';
  return {
    layers: [
      ...dune((x) => 34 + g.side(x) ** 1.3 * 48 + Math.sin((x / g.width) * 6.5 + 0.6) * 12, 0.5, 4),
      ...dune((x) => 14 + g.side(x) ** 1.5 * 40 + Math.sin((x / g.width) * 5 + 3.4) * 12, 0.8, 6),
      { line: palm(g.width * 0.84, 92, 12 * g.u) + palm(g.width * 0.93, 70, -8 * g.u) + palm(g.width * 0.765, 56, -6 * g.u), pen: 0.9, glow: 1, sway: { y: g.horizon, by: 0.02, ms: 2700, phase: 0 } },
      ...dune((x) => 3 + g.side(x) ** 2 * 22 + Math.sin((x / g.width) * 4 + 5) * 3, 1, 4),
    ],
    movers: [0, 1, 2, 3].map((i) => {
      const x = g.width * (0.05 + i * 0.105);
      const y = (px: number) => g.at(px) - (14 + g.side(px) ** 1.5 * 40 + Math.sin((px / g.width) * 5 + 3.4) * 12) * g.u + 1;
      const to = x + g.width * 0.05;
      return { shape: camel, full: false, glow: 0.95, stays: true, from: { x, y: y(x), scale: 0.62 * g.u }, to: { x: to, y: y(to), scale: 0.62 * g.u }, at: 300, ms: 8000 };
    }),
  };
}

function vine(g: Ground): Land {
  const layers: LandLayer[] = [];
  const movers: LandMover[] = [];
  const leaf = 'M0 0Q-3 -3 -9 -3Q-7 -7 -10 -11Q-5 -11 -4 -16Q-1 -14 0 -20Q1 -14 4 -16Q5 -11 10 -11Q7 -7 9 -3Q3 -3 0 0ZM0 0V-14M0 -4L-5 -8M0 -4L5 -8';
  const curl = 'M0 0Q7 -2 9 -8Q10 -13 5 -13Q1 -12 3 -9Q5 -7 7 -9';
  const grapes = [[0, 0], [-6, 0], [6, 0], [-3, 5.4], [3, 5.4], [-9, -1], [9, -1], [0, 10.6], [-6, 9], [6, 9], [-3, 15], [3, 15], [0, 20]].map(([x, y]) => circle(x, y + 5, 3.2)).join('') + 'M0 2V-8';
  [-1, 1].forEach((s) => {
    const edge = s < 0 ? 0 : g.width;
    const spots: Spot[] = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      const out = Math.sin(t * Math.PI * 0.92) * 0.085 + Math.sin(t * 14) * 0.014;
      return [edge - s * g.width * (0.01 + out), g.at(edge) - 6 * g.u - t * g.room * 0.74];
    });
    const second: Spot[] = spots.map(([x, y], i) => [x + Math.sin(i * 1.5) * 8 * g.u, y]);
    layers.push({ line: smooth(spots), pen: 1.5, glow: 1, drawn: [250, 3100] }, { line: smooth(second), pen: 0.8, glow: 0.7, drawn: [450, 3500] });
    spots.forEach(([x, y], i) => {
      if (i === 0) return;
      const at = 450 + i * 190;
      const way = i % 2 ? 1 : -1;
      const size = mix(0.75, 1.25, chance(81 + s, i)) * g.u;
      movers.push({ shape: leaf, full: false, glow: 1, stays: true, turn: [way * 20, way * mix(50, 105, chance(82 + s, i))], from: { x, y, scale: 0 }, to: { x, y, scale: size }, at, ms: 1100 });
      if (i % 3 === 1) movers.push({ shape: curl, full: false, glow: 0.8, stays: true, turn: [0, way * -40], from: { x, y, scale: 0 }, to: { x, y, scale: size * 1.1 }, at: at + 200, ms: 1300 });
      if (i === 4 || i === 8 || i === 11) movers.push({ shape: grapes, full: false, glow: 1, stays: true, from: { x: x - s * 13 * g.u, y: y + 4, scale: 0 }, to: { x: x - s * 13 * g.u, y: y + 4, scale: size * 0.92 }, at: at + 500, ms: 1300 });
    });
  });
  // Rows of the vineyard that run to where the sun comes up.
  const rows = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12 - 0.5;
    return `M${n(g.width * 0.5 + t * g.width * 0.22)} ${n(g.horizon - 20 * g.u)}L${n(g.width * 0.5 + t * g.width * 2)} ${n(g.floor)}`;
  }).join('');
  return {
    layers: [
      ...hill(g, (x) => 24 + g.side(x) ** 1.4 * 46 + Math.sin((x / g.width) * 7 + 2) * 6, 2, 0.5),
      ...hill(g, () => 20, 0, 0.8),
      { line: rows, pen: 0.8, glow: 0.7 },
      ...layers,
    ],
    movers,
  };
}

function harbor(g: Ground): Land {
  const x = g.width * 0.86;
  const foot = g.at(x) - 26 * g.u;
  const tall = 104 * g.u;
  const b = 11 * g.u;
  const t = 6.4 * g.u;
  const top = foot - tall;
  const tower = `M${n(x - b)} ${n(foot + 8)}L${n(x - t)} ${n(top)}H${n(x + t)}L${n(x + b)} ${n(foot + 8)}`;
  const bands = [0.2, 0.36, 0.52, 0.68, 0.84].map((k) => { const w = mix(b, t, k); const y = foot - tall * k; return `M${n(x - w)} ${n(y)}Q${n(x)} ${n(y + 3)} ${n(x + w)} ${n(y)}`; }).join('');
  const head = `M${n(x - t - 3)} ${n(top)}H${n(x + t + 3)}M${n(x - t)} ${n(top)}V${n(top - 11 * g.u)}H${n(x + t)}V${n(top)}M${n(x - t - 2)} ${n(top - 11 * g.u)}Q${n(x)} ${n(top - 24 * g.u)} ${n(x + t + 2)} ${n(top - 11 * g.u)}M${n(x)} ${n(top - 18 * g.u)}V${n(top - 25 * g.u)}`;
  const rock = straight(g.along(16, (px, i) => (px > g.width * 0.6 ? mix(4, 38, Math.min(1, (px / g.width - 0.6) / 0.22)) + (chance(91, i) - 0.5) * 9 : -4)));
  const waves = (row: number) => smooth(Array.from({ length: 45 }, (_, i): Spot => [g.width * mix(-0.02, 1.02, i / 44), g.horizon - (34 - row * 9 + (i % 2 ? 1.6 : -1.6)) * g.u]));
  const lamp = { x, y: top - 5 * g.u };
  // Each inside the last, so its edge is soft.
  const beam = (wide: number): LandMover => ({
    shape: `M0 0L${n(-g.width * 1.3)} ${-wide}V${wide}Z`, full: true, glow: 0.045, stays: false, turn: [58, -8],
    from: { ...lamp, scale: 1 }, to: { ...lamp, scale: 1 }, at: 200, ms: 3600,
  });
  return {
    layers: [
      ...[0, 1, 2, 3].map((row): LandLayer => ({ line: waves(row), body: g.under(waves(row)), pen: 0.8, glow: 0.45 + row * 0.16, sway: { y: g.floor + 80, by: (row % 2 ? 1 : -1) * 0.05, ms: 2400 + row * 260, phase: row } })),
      { line: rock, body: g.under(rock), pen: 1.1, glow: 1 },
      { line: `${tower}${head}`, body: `${tower}Z`, pen: 1.1, glow: 1, comes: [200, 1500] },
      { line: bands, pen: 0.7, glow: 0.7 },
    ],
    movers: [
      ...[100, 84, 69, 55, 42, 30, 19, 9].map(beam),
      { shape: circle(0, 0, 3.4), full: true, glow: 1, stays: true, from: { ...lamp, scale: 0.2 }, to: { ...lamp, scale: g.u }, at: 100, ms: 700 },
      { shape: 'M-15 0Q0 7 15 0ZM0 0V-30M1.5 -29Q14 -14 13 -3H1.5ZM-1.5 -24Q-10 -12 -10 -3H-1.5Z', full: false, glow: 1, stays: true, from: { x: -20, y: g.horizon - 20 * g.u, scale: 0.9 * g.u }, to: { x: g.width * 0.2, y: g.horizon - 18 * g.u, scale: 0.9 * g.u }, at: 200, ms: 8000 },
      ...flock(g, 95, 5, 1900),
    ],
  };
}

function clouds(g: Ground): Land {
  // A cloud is never wider than this, or on a tablet it would stand as high as the stars.
  const puffs = (most: number) => Math.max(most, g.width / (48 * g.u));
  const low = Math.min(1, (g.clear - STAR) / (100 * g.u));
  const bank = (seed: number, up: (x: number) => number, puffs: number, glow: number, ms: number): LandLayer => {
    let d = '';
    let x = g.width * -0.12;
    const start: Spot = [x, g.at(0) - up(0) * g.u];
    d = `M${n(start[0])} ${n(start[1])}`;
    let i = 0;
    let y = start[1];
    while (x < g.width * 1.12) {
      const w = (g.width / puffs) * mix(0.6, 1.5, chance(seed, i));
      const next = x + w;
      const px = Math.min(g.width, Math.max(0, next));
      const ny = g.at(px) - (up(px) + (chance(seed, i + 40) - 0.5) * 11) * g.u;
      const r = Math.hypot(w, ny - y) * mix(0.52, 0.62, chance(seed, i + 70));
      d += `A${n(r)} ${n(r)} 0 0 1 ${n(next)} ${n(ny)}`;
      x = next;
      y = ny;
      i += 1;
    }
    return { line: d, body: `${d}L${n(x)} ${n(g.floor)}L${n(g.width * -0.12)} ${n(g.floor)}Z`, pen: 1.1, glow, sway: { y: g.floor + 120, by: (seed % 2 ? 1 : -1) * 0.05, ms, phase: seed } };
  };
  return {
    layers: [
      bank(3, (x) => (34 + g.side(x) ** 1.4 * 92) * low, puffs(8), 0.45, 5200),
      bank(6, (x) => (20 + g.side(x) ** 1.5 * 66) * low, puffs(9), 0.65, 4600),
      bank(9, (x) => (9 + g.side(x) ** 1.6 * 42) * low, puffs(10), 0.85, 4000),
      bank(12, (x) => 1 + g.side(x) ** 1.8 * 20, puffs(12), 1, 3600),
    ],
    movers: flock(g, 13, 15, 700),
  };
}

function pines(g: Ground): Land {
  const wood = (seed: number, many: number, tall: number, up: (x: number) => number, glow: number): LandLayer => {
    let line = '';
    let body = '';
    for (let i = 0; i < many; i += 1) {
      const x = g.width * ((i + 0.5 + (chance(seed, i) - 0.5) * 0.7) / many);
      if (g.side(x) < 0.26) continue;
      const h = tall * g.u * mix(0.6, 1.15, chance(seed, i + 30)) * (0.35 + g.side(x) * 0.75);
      const foot = g.at(x) - up(x) * g.u + 3;
      const tiers = 6;
      const left: Spot[] = [];
      const right: Spot[] = [];
      for (let k = 0; k <= tiers; k += 1) {
        const y = foot - h + (h * 0.92 * k) / tiers;
        const w = (h * 0.2 * k) / tiers;
        if (k) { left.push([x - w, y]); right.push([x + w, y]); }
        if (k < tiers) { left.push([x - w * 0.5, y + 1]); right.push([x + w * 0.5, y + 1]); }
      }
      const shape = straight([[x, foot - h - 3], ...left]) + `L${n(x - 1.4)} ${n(foot - h * 0.08)}V${n(foot)}M${n(x + 1.4)} ${n(foot)}V${n(foot - h * 0.08)}` + right.slice().reverse().map(([a, c]) => `L${n(a)} ${n(c)}`).join('') + `L${n(x)} ${n(foot - h - 3)}`;
      line += shape;
      body += `${straight([[x, foot - h - 3], ...left, ...right.slice().reverse()])}Z`;
    }
    return { line, body, pen: 0.8, glow };
  };
  return {
    layers: [
      ...hill(g, (x) => 26 + g.side(x) ** 1.4 * 56 + Math.sin((x / g.width) * 6 + 1) * 8, 3, 0.45),
      wood(4, 24, 62, (x) => 14 + g.side(x) ** 1.4 * 34, 0.6),
      ...hill(g, (x) => 13 + g.side(x) ** 1.5 * 32, 2, 0.75),
      wood(7, 15, 118, (x) => 4 + g.side(x) ** 1.8 * 12, 1),
      ...hill(g, (x) => 2 + g.side(x) ** 2 * 13, 2, 1),
    ],
    // A shower of stars, one after another, all from the same place.
    movers: Array.from({ length: 13 }, (_, i): LandMover => {
      const a = mix(0.32, 0.95, chance(101, i));
      const x = g.width * mix(-0.1, 0.85, chance(102, i));
      const y = g.horizon - g.room * mix(0.62, 1.1, chance(103, i));
      const long = mix(130, 260, chance(104, i)) * g.u;
      return {
        shape: 'M0 0L-46 -0.9L-46 0.9Z', full: true, glow: mix(0.6, 1, chance(105, i)), stays: false,
        turn: [(a * 180) / Math.PI, (a * 180) / Math.PI],
        from: { x, y, scale: 0.4 }, to: { x: x + Math.cos(a) * long, y: y + Math.sin(a) * long, scale: mix(0.8, 1.4, chance(106, i)) },
        at: 500 + i * 330 + chance(107, i) * 200, ms: mix(700, 1100, chance(108, i)),
      };
    }),
  };
}

const DRAWN: Record<LandName, (g: Ground) => Land> = { hills, lake, field, mountains, doors, city, tree, lanterns, lilies, desert, vine, harbor, clouds, pines };

export const drawLand = (name: LandName, space: LandSpace): Land => DRAWN[name](ground(space));

/** How long the last of it keeps moving (ms). */
export const LAND_RESTS = 8600;

/** The land of one day of a series: every land once before any comes back, in an order of the series' own. */
export const landFor = (seriesId: string, day: number): LandName => pickFromBag(LANDS, `${seriesId}|land`, Math.max(0, day - 1)) ?? LANDS[0];
