import type { BUILDINGS, BuildingName } from '@/lib/method-shapes';

/**
 * The buildings a reader can open, drawn as a model on a table: straight lines
 * from one corner, nothing smaller in the distance. Each is a list of faces from
 * back to front, and `lid` is what is lifted off to see inside.
 */
export interface Face { d: string; /** How much light lies on it. */ tint: number; fine?: boolean }
export interface Building {
  base: readonly Face[];
  lid: readonly Face[];
  spots: Readonly<Record<string, readonly [number, number]>>;
}
/** The size they are drawn at. The lid needs the room over them. */
export const BUILDING_VIEW = [360, 380] as const;

const UNIT = 26;
const ORIGIN = [168, 176] as const;
/** A place in the room, in steps along its two walls and up, on the page. */
const at = (x: number, y: number, z: number): readonly [number, number] => [ORIGIN[0] + (x - y) * 0.866 * UNIT, ORIGIN[1] + (x + y) * 0.5 * UNIT - z * UNIT];
type Point = readonly [number, number, number];
const face = (points: readonly Point[], tint: number, fine = false): Face => ({ d: `M${points.map((point) => at(...point).map((value) => value.toFixed(1)).join(' ')).join('L')}Z`, tint, fine });
const line = (points: readonly Point[]): Face => ({ d: `M${points.map((point) => at(...point).map((value) => value.toFixed(1)).join(' ')).join('L')}`, tint: 0, fine: true });

/** Light comes from the upper left: tops are brightest, the wall to the left next. */
const TOP = 0.2;
const LEFT = 0.12;
const RIGHT = 0.06;
const block = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, fine = false): Face[] => [
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], RIGHT, fine),
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], LEFT, fine),
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], TOP, fine),
];
const disc = (x: number, y: number, z: number, r: number): string => {
  const [cx, cy] = at(x, y, z);
  return `M${(cx - r).toFixed(1)} ${cy.toFixed(1)}a${r} ${(r * 0.55).toFixed(1)} 0 1 0 ${r * 2} 0a${r} ${(r * 0.55).toFixed(1)} 0 1 0 ${-r * 2} 0Z`;
};
const round = (x: number, y: number, z: number, r: number): Face => {
  const [cx, cy] = at(x, y, z);
  return { d: `M${(cx - r).toFixed(1)} ${cy.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`, tint: LEFT };
};
/** A post or a pillar. */
const post = (x: number, y: number, z0: number, z1: number, r: number): Face[] => {
  const [cx, low] = at(x, y, z0);
  const high = at(x, y, z1)[1];
  const flat = (r * 0.55).toFixed(1);
  return [
    { d: `M${(cx - r).toFixed(1)} ${high.toFixed(1)}V${low.toFixed(1)}a${r} ${flat} 0 0 0 ${r * 2} 0V${high.toFixed(1)}Z`, tint: LEFT },
    { d: disc(x, y, z1, r), tint: TOP },
  ];
};
const someone = (x: number, y: number, z: number, tall = 1.7): Face[] => {
  const [cx, cy] = at(x, y, z);
  const h = tall * UNIT;
  const w = h * 0.24;
  const n = (value: number) => value.toFixed(1);
  return [
    { d: `M${n(cx - w)} ${n(cy)}C${n(cx - w)} ${n(cy - h * 0.42)} ${n(cx - w * 0.7)} ${n(cy - h * 0.8)} ${n(cx)} ${n(cy - h * 0.8)}C${n(cx + w * 0.7)} ${n(cy - h * 0.8)} ${n(cx + w)} ${n(cy - h * 0.42)} ${n(cx + w)} ${n(cy)}Z`, tint: TOP },
    { d: `M${n(cx - h * 0.115)} ${n(cy - h * 0.9)}a${n(h * 0.115)} ${n(h * 0.115)} 0 1 0 ${n(h * 0.23)} 0a${n(h * 0.115)} ${n(h * 0.115)} 0 1 0 ${n(-h * 0.23)} 0Z`, tint: TOP },
  ];
};

const WIDE = 6;
const DEEP = 5;
const HIGH = 2.5;
const LOW = 0.34;
const THICK = 0.26;
/** The ground it stands on, the floor, and the two walls at the back. */
const room = (high = HIGH): Face[] => [
  ...block(-0.8, -0.8, -0.34, WIDE + 1.6, DEEP + 1.2, -0.1),
  face([[0, 0, 0], [0, DEEP, 0], [0, DEEP, high], [0, 0, high]], 0.05),
  face([[0, 0, 0], [WIDE, 0, 0], [WIDE, 0, high], [0, 0, high]], 0.09),
  face([[0, 0, 0], [WIDE, 0, 0], [WIDE, DEEP, 0], [0, DEEP, 0]], 0.04),
  face([[-THICK, -THICK, high], [WIDE, -THICK, high], [WIDE, 0, high], [0, 0, high], [0, DEEP, high], [-THICK, DEEP, high]], TOP),
];
/** The two walls in front, cut down so the eye goes over them, with a way in on the right. */
const front = (doorFrom: number, doorTo: number): Face[] => [
  ...block(0, DEEP, 0, WIDE + THICK, DEEP + THICK, LOW),
  ...block(WIDE, 0, 0, WIDE + THICK, doorFrom, LOW),
  ...block(WIDE, doorTo, 0, WIDE + THICK, DEEP + THICK, LOW),
];
/** What was cut off them, and the roof. */
const shut = (doorFrom: number, doorTo: number): Face[] => [
  ...block(0, DEEP, LOW, WIDE + THICK, DEEP + THICK, HIGH),
  ...block(WIDE, 0, LOW, WIDE + THICK, doorFrom, HIGH),
  ...block(WIDE, doorTo, LOW, WIDE + THICK, DEEP + THICK, HIGH),
  ...block(WIDE, doorFrom, HIGH - 0.45, WIDE + THICK, doorTo, HIGH),
];
const flatRoof = (): Face[] => [
  ...block(-0.45, -0.45, HIGH, WIDE + 0.5, DEEP + 0.5, HIGH + 0.26),
  ...block(-0.45, -0.45, HIGH + 0.26, WIDE + 0.5, -0.2, HIGH + 0.6),
  ...block(-0.45, -0.2, HIGH + 0.26, -0.2, DEEP + 0.5, HIGH + 0.6),
  ...block(WIDE + 0.25, -0.2, HIGH + 0.26, WIDE + 0.5, DEEP + 0.5, HIGH + 0.6),
  ...block(-0.2, DEEP + 0.25, HIGH + 0.26, WIDE + 0.25, DEEP + 0.5, HIGH + 0.6),
];
const door = (from: number, to: number, high = 2): Face[] => [
  face([[WIDE + 0.27, from, 0], [WIDE + 0.27, to, 0], [WIDE + 0.27, to, high], [WIDE + 0.27, from, high]], 0.16),
  ...[0.33, 0.66].map((share) => line([[WIDE + 0.28, from + (to - from) * share, 0], [WIDE + 0.28, from + (to - from) * share, high]])),
  face([[WIDE + 0.32, from - 0.12, high * 0.48], [WIDE + 0.32, to + 0.12, high * 0.48], [WIDE + 0.32, to + 0.12, high * 0.58], [WIDE + 0.32, from - 0.12, high * 0.58]], 0.3),
];
const lampStand = (x: number, y: number, z = 0): Face[] => [
  ...post(x, y, z, z + 1, 3.4),
  { d: disc(x, y, z + 1.06, 9), tint: 0.3 },
  { d: (() => { const [cx, cy] = at(x, y, z + 1.12); return `M${cx} ${cy}C${cx - 5} ${cy - 5} ${cx - 2} ${cy - 10} ${cx} ${cy - 15}C${cx + 2} ${cy - 10} ${cx + 5} ${cy - 5} ${cx} ${cy}Z`; })(), tint: 0.85 },
];
const mat = (y: number, long: number): Face[] => [
  ...block(0.3, y, 0, 3.5, y + 0.74, 0.1, true),
  ...block(1.05, y + 0.06, 0.1, 1.05 + long, y + 0.68, 0.42),
  round(0.72, y + 0.38, 0.32, 5.4),
];
const window = (x: number): Face => face([[x, 0.01, 1.25], [x + 0.7, 0.01, 1.25], [x + 0.7, 0.01, 1.95], [x, 0.01, 1.95]], 0);

export const BUILDING_ART: { readonly [N in BuildingName]: Building & { spots: Readonly<Record<(typeof BUILDINGS)[N][number], readonly [number, number]>> } } = {
  house: {
    base: [...room(), window(1.3), ...mat(0.45, 2.3), ...mat(1.5, 1.4), ...mat(2.55, 1.6), ...mat(3.6, 2.3), ...lampStand(4.75, 0.8), ...front(1.7, 3.3), ...door(1.7, 3.3), ...someone(7.1, 3.9, -0.1)],
    lid: [...shut(1.7, 3.3), ...flatRoof()],
    spots: { mats: at(2.1, 2.3, 0.4), lamp: at(4.75, 0.8, 1.4), door: at(6.3, 2.5, 0.8), outside: at(7.1, 3.9, 0.8), roof: at(3.2, -0.1, HIGH) },
  },
  tent: {
    base: [
      ...block(-0.8, -0.8, -0.34, WIDE + 1.6, DEEP + 1.2, -0.1),
      face([[0, 0, 0], [WIDE, 0, 0], [WIDE, DEEP, 0], [0, DEEP, 0]], 0.04),
      face([[0, 0, 0], [0, DEEP, 0], [0, DEEP, 1.5], [0, DEEP / 2, 2.7], [0, 0, 1.5]], 0.05),
      face([[0, 0, 0], [WIDE, 0, 0], [WIDE, 0, 1.5], [0, 0, 1.5]], 0.09),
      ...[1, 2, 3, 4, 5].map((x) => line([[x, 0, 0], [x, 0, 1.5]])),
      ...post(0.5, 2.5, 0, 2.7, 2.6),
      ...block(0.8, 0.5, 0, 2.7, 1.9, 0.08), ...block(0.8, 3.1, 0, 2.7, 4.5, 0.08), ...block(1.0, 0.7, 0.08, 1.7, 1.7, 0.4), ...block(1.0, 3.3, 0.08, 1.7, 4.3, 0.4),
      face([[3.1, 0, 0], [3.1, DEEP * 0.62, 0], [3.1, DEEP * 0.62, 1.95], [3.1, DEEP * 0.42, 2.35], [3.1, 0, 1.5]], 0.14),
      ...[0.7, 1.5, 2.3].map((y) => line([[3.1, y, 0], [3.1, y, 1.7]])),
      ...post(3.1, 2.5, 0, 2.7, 2.6),
      { d: disc(4.5, 3.3, 0, 19), tint: 0.12 }, { d: disc(4.5, 3.3, 0.05, 11), tint: 0.5 },
      ...post(5.6, 2.5, 0, 2.7, 2.6),
      ...someone(7, 1.5, -0.1),
    ],
    lid: [
      face([[0, 0, 1.5], [WIDE, 0, 1.5], [WIDE, DEEP / 2, 2.8], [0, DEEP / 2, 2.8]], 0.1),
      face([[WIDE, 0, 0], [WIDE, DEEP, 0], [WIDE, DEEP, 1.5], [WIDE, DEEP / 2, 2.8], [WIDE, 0, 1.5]], 0.07),
      face([[0, DEEP, 0], [WIDE, DEEP, 0], [WIDE, DEEP, 1.5], [0, DEEP, 1.5]], 0.12),
      face([[0, DEEP, 1.5], [WIDE, DEEP, 1.5], [WIDE, DEEP / 2, 2.8], [0, DEEP / 2, 2.8]], 0.2),
      ...[1, 2, 3, 4, 5].flatMap((x) => [line([[x, DEEP, 0], [x, DEEP, 1.5], [x, DEEP / 2, 2.8]])]),
      line([[WIDE, DEEP / 2, 2.8], [WIDE, DEEP / 2, 0]]),
    ],
    spots: { poles: at(3.1, 2.5, 2.4), hearth: at(4.5, 3.3, 0.1), curtain: at(3.1, 1.1, 1), outside: at(7, 1.5, 0.8), rugs: at(1.8, 3.8, 0.2) },
  },
  boat: {
    base: [
      ...[-0.3, 0.7, 1.8, 3, 4.3, 5.6].map((y, i) => { const [x0, y0] = at(-2, y, -0.6); return { d: `M${x0} ${y0}q22 -7 44 0t44 0t44 0t44 0t44 0t44 0`, tint: 0, fine: i % 2 === 1 }; }),
      face([[-0.9, 2.4, 1.7], [0.6, 0.9, 1.2], [5.4, 0.9, 1.2], [6.4, 1.6, 1.5], [6.4, 3.2, 1.5], [5.4, 3.9, 1.2], [0.6, 3.9, 1.2]], 0.05),
      face([[0.4, 1.4, 0.2], [5.3, 1.4, 0.2], [5.3, 3.5, 0.2], [0.4, 3.5, 0.2]], 0.08),
      ...block(0.9, 1.7, 0.2, 1.9, 2.5, 0.8), ...block(1, 2.7, 0.2, 1.7, 3.3, 0.6), ...block(2.1, 1.6, 0.2, 2.8, 2.2, 0.6),
      ...block(4, 1.0, 0.9, 4.4, 3.8, 1.02),
      ...post(3.3, 2.4, 0.2, 5, 3),
      line([[3.3, 0.6, 4.1], [3.3, 4.2, 4.1]]), line([[3.3, 0.6, 4.1], [3.3, 2.4, 5], [3.3, 4.2, 4.1]]),
      line([[3.3, 2.4, 5], [-0.9, 2.4, 1.7]]), line([[3.3, 2.4, 5], [6.4, 2.4, 1.5]]),
      ...someone(5.7, 2.4, 0.9, 1.5),
      face([[-0.9, 2.4, 1.7], [0.6, 3.9, 1.2], [0.9, 3.4, -0.5], [0.2, 2.6, -0.4]], 0.16),
      face([[0.6, 3.9, 1.2], [5.4, 3.9, 1.2], [5.1, 3.4, -0.5], [0.9, 3.4, -0.5]], 0.12),
      face([[5.4, 3.9, 1.2], [6.4, 3.2, 1.5], [5.9, 2.9, -0.4], [5.1, 3.4, -0.5]], 0.08),
      face([[6.4, 3.2, 1.5], [6.4, 1.6, 1.5], [5.9, 1.8, -0.4], [5.9, 2.9, -0.4]], 0.05),
      line([[0.66, 3.75, 0.7], [5.3, 3.75, 0.7]]), line([[0.76, 3.6, 0.2], [5.2, 3.6, 0.2]]),
      line([[2, 3.9, 1.3], [1.2, 6, -0.6]]), line([[3, 3.9, 1.3], [2.2, 6, -0.6]]), line([[4, 3.9, 1.3], [3.2, 6, -0.6]]),
    ],
    lid: [
      face([[-0.7, 2.4, 1.6], [0.6, 1, 1.25], [5.4, 1, 1.25], [5.4, 3.8, 1.25], [0.6, 3.8, 1.25]], 0.16),
      ...[1.5, 2, 2.5, 3, 3.4].map((y) => line([[0.2, y, 1.28], [5.4, y, 1.28]])),
    ],
    spots: { hold: at(1.7, 2.3, 0.8), mast: at(3.3, 2.4, 4), oars: at(1.9, 5, 0.2), stern: at(5.7, 2.4, 2), water: at(5.2, 5.4, -0.6) },
  },
  temple: {
    base: [
      ...block(-1, -1, -0.5, WIDE + 1.6, DEEP + 1.4, -0.1), ...block(-0.3, -0.3, -0.1, 3.6, DEEP + 0.3, 0.3),
      face([[0, 0.4, 0.3], [0, DEEP - 0.4, 0.3], [0, DEEP - 0.4, 3], [0, 0.4, 3]], 0.05),
      face([[0, 0.4, 0.3], [3, 0.4, 0.3], [3, 0.4, 3], [0, 0.4, 3]], 0.09),
      face([[1.25, 0.4, 0.3], [1.25, DEEP - 0.4, 0.3], [1.25, DEEP - 0.4, 2.7], [1.25, 0.4, 2.7]], 0.18),
      ...[1.2, 2, 2.8, 3.6].map((y) => line([[1.25, y, 0.3], [1.25, y, 2.7]])),
      ...lampStand(2.1, 1.1, 0.3), ...block(1.9, 3.2, 0.3, 2.5, 4, 0.9),
      ...block(0, DEEP - 0.4, 0.3, 3, DEEP - 0.14, 0.62), ...post(3.2, 1.1, 0.3, 3, 5), ...post(3.2, 3.9, 0.3, 3, 5),
      ...block(3.6, 1.3, -0.1, 4, 3.7, 0.16), ...block(4, 1.1, -0.1, 4.4, 3.9, 0.03),
      ...block(5, 1.9, -0.1, 6.1, 3, 0.75), ...block(4.95, 1.85, 0.75, 6.15, 3.05, 0.9),
      { d: (() => { const [cx, cy] = at(5.55, 2.45, 0.95); return `M${cx} ${cy}C${cx - 11} ${cy - 9} ${cx - 5} ${cy - 18} ${cx} ${cy - 30}C${cx + 5} ${cy - 18} ${cx + 11} ${cy - 9} ${cx} ${cy}Z`; })(), tint: 0.6 },
      ...someone(4.7, 5.3, -0.1), ...someone(5.6, 5.1, -0.1, 1.5),
      ...post(WIDE + 1.2, 1.4, -0.1, 1.7, 4), ...post(WIDE + 1.2, 3.5, -0.1, 1.7, 4), ...block(WIDE + 1.05, 1.2, 1.7, WIDE + 1.35, 3.7, 1.95),
    ],
    lid: [
      ...block(0, DEEP - 0.4, 0.62, 3, DEEP - 0.14, 3), ...block(-0.35, 0, 3, 3.6, DEEP, 3.3),
      ...block(-0.35, 0, 3.3, 3.6, 0.2, 3.55), ...block(-0.35, 0.2, 3.3, -0.15, DEEP, 3.55), ...block(3.4, 0.2, 3.3, 3.6, DEEP, 3.55), ...block(-0.15, DEEP - 0.2, 3.3, 3.4, DEEP, 3.55),
    ],
    spots: { courtyard: at(5.1, 5.2, 0.7), altar: at(5.55, 2.45, 1.4), steps: at(4.1, 3.5, 0.1), 'inner room': at(0.6, 2.4, 1.6), gate: at(WIDE + 1.2, 2.45, 1.9) },
  },
  palace: {
    base: [
      ...room(3), ...block(0.2, 1.3, 0, 2.6, 3.7, 0.22), ...block(0.2, 1.6, 0.22, 2, 3.4, 0.44), ...block(0.4, 2, 0.44, 1.4, 3, 1),
      ...block(0.3, 2, 0.44, 0.55, 3, 2.3), ...block(0.55, 2, 1, 1.4, 2.16, 1.3), ...block(0.55, 2.84, 1, 1.4, 3, 1.3),
      ...post(3.1, 0.9, 0, 3, 5), ...post(5, 0.9, 0, 3, 5),
      ...block(3.4, 1.9, 0.5, 5.3, 3.1, 0.62), line([[3.5, 3, 0.5], [3.5, 3, 0]]), line([[5.2, 3, 0.5], [5.2, 3, 0]]), line([[5.2, 2, 0.5], [5.2, 2, 0]]),
      { d: disc(3.9, 2.5, 0.7, 6), tint: 0.3 }, { d: disc(4.7, 2.5, 0.7, 6), tint: 0.3 },
      ...post(3.1, 4.2, 0, 3, 5), ...post(5, 4.2, 0, 3, 5),
      ...front(1.7, 3.3), ...door(1.7, 3.3),
    ],
    lid: [...shut(1.7, 3.3), ...flatRoof()],
    spots: { throne: at(0.9, 2.5, 1.5), pillars: at(5, 4.2, 2), steps: at(2.4, 3.4, 0.2), door: at(6.3, 2.5, 0.9), table: at(4.3, 2.5, 0.7) },
  },
  prison: {
    base: [
      ...room(), window(3.6), ...[3.77, 3.95, 4.13].map((x) => line([[x, 0.02, 1.25], [x, 0.02, 1.95]])),
      ...[1.6, 3.2].map((y): Face => { const [cx, cy] = at(0.02, y, 1.7); return { d: `M${cx} ${cy}a4 5 0 1 0 8 0a4 5 0 1 0 -8 0M${cx + 4} ${cy + 5}a4 5 0 1 0 .1 9.9M${cx + 5} ${cy + 15}a4 5 0 1 0 .1 9.9M${cx + 7} ${cy + 25}a4 5 0 1 0 .1 9.9`, tint: 0 }; }),
      ...block(0.5, 1.1, 0, 2.6, 2, 0.12), ...someone(1.5, 1.6, 0.1, 1.35), ...someone(1.5, 3.4, 0, 1.35),
      line([[3, 1.4, 0.01], [5.4, 1.4, 0.01]]), line([[2.4, 3, 0.01], [5.4, 3, 0.01]]), line([[3, 4, 0.01], [5.4, 4, 0.01]]),
      ...front(1.7, 3.1), ...door(1.7, 3.1), ...someone(7.1, 3.8, -0.1, 1.8), line([[7.45, 3.7, -0.1], [7.45, 3.7, 2.3]]),
    ],
    lid: [...shut(1.7, 3.1), ...flatRoof()],
    spots: { chains: at(0.05, 3.2, 1.3), door: at(6.3, 2.4, 0.9), window: at(3.95, 0, 1.6), guard: at(7.1, 3.8, 0.9), floor: at(4, 3.6, 0) },
  },
};
