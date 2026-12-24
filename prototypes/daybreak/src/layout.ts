import { useWindowDimensions } from 'react-native';
import { useMemo } from 'react';
import { DAY } from './content';
import { useInsets } from './insets';
import { FIRST_LIGHT, NIGHT, ramp } from './motion';

/** Where the page of words sits. It stays one page through a fold, so the reader's place and words are never rebuilt. */
export type Frame = {
  kind: 'phone' | 'closed' | 'open';
  W: number; H: number; top: number; bottom: number;
  page: { x: number; w: number };
  strip: number;
  /** How far the sun's way on Today has moved up, or 0, so a tall title keeps clear of it. */
  up: number;
};

export function resolveFrame(W: number, H: number, inset: { top: number; bottom: number; left: number; right: number }): Frame {
  const base = { W, H, top: inset.top, bottom: inset.bottom, up: 0 };
  // The same tests as Unfold's side-rail.ts and adaptive-layout.ts: shape and safe areas, never a device name.
  if (W < 560 && H > W && inset.right >= 72 && inset.left < 72) return { ...base, kind: 'closed', strip: inset.right, page: { x: 0, w: W - inset.right } };
  if (W > H && W >= 760) return { ...base, kind: 'open', strip: inset.right, page: { x: W / 2, w: W / 2 - Math.max(inset.right, 0) } };
  return { ...base, kind: 'phone', strip: 0, page: { x: 0, w: W } };
}

export function useFrame(): Frame {
  const { width, height } = useWindowDimensions();
  const { top, bottom, left, right } = useInsets();
  return useMemo(() => resolveFrame(width, height, { top, bottom, left, right }), [width, height, top, bottom, left, right]);
}

/** Where each part of the reading starts, down the scroll. `dawn` is measured from `body`. */
export type Marks = { psalm: number; gap: number; body: number; dawn: number; ask: number; prayer: number; end: number; gapH: number; askH: number };

/** Before anything is measured, each part is far below the last. */
export const firstMarks = (H: number): Marks => ({ psalm: H, gap: H * 3, body: H * 4, dawn: H, ask: H * 5, prayer: H * 6, end: H * 7, gapH: 0, askH: 0 });

/** Where words sit on each kind of screen. `verse` leaves room at the left for the numbers. The rest is the clear space above and below the parts of a day. */
export const PAGE = {
  /** The reading leaves the sun a clear way up beside it (`NIGHT.margin`). */
  phone: { verse: { paddingLeft: 40, paddingRight: 24 }, read: { paddingLeft: 40, paddingRight: 44 }, hero: { top: 12, bottom: 122 }, psalm: 108, night: 90, ask: 210, prayer: 64, prayerGap: 116 },
  duo: { verse: { paddingLeft: 46, paddingRight: 28 }, read: { paddingLeft: 46, paddingRight: 28 }, hero: { top: 32, bottom: 62 }, psalm: 84, night: 90, ask: 60, prayer: 48, prayerGap: 24 },
  /** Open, the page is light on the sky, and comes up over its near side, so its words start further in. `light` is how far before the fold that starts, how wide it is, and how much of the night's paper there is, so the stars still come through. Closed, the page has the sky beside it, and `side` is how far its edge thins into that. `melt` is where the words go into the sky at the top, and how tall that is at the foot. */
  light: { before: 146, wide: 286, night: 0.9, side: 28 },
  melt: { from: 4, to: 56, foot: 72 },
  open: { verse: { paddingLeft: 52, paddingRight: 4 }, read: { paddingLeft: 52, paddingRight: 4 }, hero: { top: 32, bottom: 62 }, psalm: 84, night: 90, ask: 60, prayer: 48, prayerGap: 44 },
  /** Beside a verse, in the room its `verse` padding leaves: the number, and the lamp that takes its place. */
  beside: { number: { left: -40, top: 9, width: 26 }, lamp: { left: -25 } },
  gap: { paddingTop: 150, paddingBottom: 70 },
  /** How much of the screen the line of the night has, at least. Closed, the page beside the sky has an edge, so none of the next one shows yet. */
  nightFor: { phone: 0.96, open: 0.96, closed: 1.1 },
  finish: { phone: 52, closed: 28, open: 40 },
  /** The two round tools: how far up, and from one to the next. */
  tools: { foot: 40, apart: 60 },
} as const;

/** The way the sun goes over the week, per screen: where it starts and ends, its height, and how far it falls at each end. In shares of the screen. */
const PATH = {
  phone: { top: 300 / 852, fall: 96 / 852, side: 46 },
  closed: { top: 216 / 678, fall: 74 / 678, side: 44 },
  open: { top: 232 / 669, fall: 124 / 669, side: 50 },
};

/** Where a day of the series stands on the sun's way. Halves are between two days. */
export function spot(f: Frame, day: number): { x: number; y: number } {
  'worklet';
  const p = PATH[f.kind];
  const w = f.kind === 'open' ? f.W / 2 : f.page.w;
  const t = (day - 1) / (DAY.of - 1);
  return { x: p.side + (w - p.side * 2) * t, y: f.H * (p.top + p.fall * 4 * (t - 0.5) * (t - 0.5)) + f.up };
}
/** From the lowest lamp to the title, and from the top of the sun's way to the greeting, at least. */
const ROOM = { title: 22, greeting: 34 };
/** The frame once Today's title is measured: `top` is where the title starts and `under` where the greeting ends. Open, they are on different pages. */
export function clearOf(f: Frame, top: number, under: number): Frame {
  if (f.kind === 'open' || !top) return f;
  const least = under + ROOM.greeting - spot(f, (DAY.of + 1) / 2).y;
  const up = Math.min(0, Math.max(least, Math.round(top - ROOM.title - spot(f, 1).y)));
  return up === f.up ? f : { ...f, up };
}

/** Where the sun rests in a place, in points: at today's spot on its way. Once today is finished it has gone into the day's lamp. */
export function rest(f: Frame, place: 'day' | 'fin' | 'after' | 'done'): { x: number; y: number; disc: number } {
  'worklet';
  return { ...spot(f, DAY.number), disc: place === 'after' || place === 'done' ? 0 : 1 };
}

/** From the foot of a phone's screen to where the sun rests when the time is up. */
const QUIET_UP = 176;

/** Where the sun waits on the first morning, just under the edge. */
export const firstSun = (f: Frame) => ({ x: f.page.x + f.page.w / 2, y: f.H * FIRST_LIGHT.low, disc: 1 });

/** Where the sun rises from while the reader stays with the prayer, and where it comes to rest: on a phone, in the clear between the prayer and Amen. */
export function quietSun(f: Frame, p: number): { x: number; y: number } {
  'worklet';
  const from = f.H + 30;
  if (f.kind === 'phone') return { x: f.W / 2, y: from + (f.H - QUIET_UP - from) * p };
  if (f.kind === 'closed') return { x: f.W - f.strip / 2, y: from + (f.H * (248 / 678) - from) * p };
  return { x: f.W * 0.25, y: from + (f.H * (232 / 669) - from) * p };
}

/** The sun is where you are in the reading. It sets as the psalm ends and stays out of sight until `up`, when the reading reaches its morning. Until then it only comes nearer, and the sky pales. */
export function sunAt(f: Frame, m: Marks, y: number, after: boolean, up: boolean): { x: number; y: number; rise: number; disc: number } {
  'worklet';
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const over = (a: number, b: number) => ramp(a, Math.max(a + 1, b), y);
  const day = rest(f, after ? 'after' : 'day');
  // Read again, it comes back out of its lamp.
  const disc = after ? over(0, m.psalm * 0.5) : 1;
  const morning = m.body + m.dawn - f.H * NIGHT.at;
  const dawned = up && y > m.gap;
  const fell = dawned ? 0 : over(m.gap - f.H * NIGHT.from, m.gap - f.H * NIGHT.to);
  // The sky pales a little before the sun is seen.
  const paling = over(m.gap, morning);
  const rise = 1 - fell + fell * NIGHT.dim * paling;
  if (f.kind !== 'phone') {
    const into = over(0, m.psalm - 60);
    const p = Math.max(0, Math.min(1, (y - m.psalm) / Math.max(1, m.prayer - m.psalm)));
    // Closed, it goes down its strip with the reading, and waits below for Amen as it does on a phone.
    const set = over(m.ask, m.prayer - 20);
    const to = f.kind === 'closed' ? { x: f.W - f.strip / 2, y: mix(f.H * mix(248 / 678, 434 / 678, p), f.H + 40, set) } : { x: f.W * mix(250 / 952, 214 / 952, p), y: f.H * mix(300 / 669, 150 / 669, p) };
    return { x: mix(day.x, to.x, into), y: mix(mix(day.y, to.y, into), f.H * mix(1.08, 0.99, paling), fell), rise, disc };
  }
  const sx = f.W / 393;
  const sy = f.H / 852;
  const under = f.H * 1.06;
  const mid = f.W / 2;
  // It waits high until the last of a page has passed, so the paper never covers it. It comes up from behind the page.
  const stops: [number, number, number][] = dawned ? [
    [morning, f.W - NIGHT.margin, 76], [m.ask - 230 * sy, 276 * sx, 76], [m.ask - 60, mid, 176 * sy],
    // It never crosses the words: it stands whole in the corner while a line is written, leaves to the side, sets there, and waits under the Amen.
    [m.ask + 50 * sy, mid, 88 * sy], [m.ask + 120 * sy, f.W - NIGHT.margin, 72], [m.ask + 190 * sy, f.W - NIGHT.margin, 72], [m.ask + 240 * sy, f.W + 80, 84], [m.prayer - 240 * sy, f.W + 80, f.H * 0.96], [m.prayer - 20, mid, f.H + 40],
  ] : [
    [0, day.x, day.y], [m.psalm - 20, 66 * sx, 76], [m.gap - f.H * NIGHT.from, 300 * sx, 76],
    // Down past the side of the page, never through what is left of it, and along under the edge of the world to where it will rise.
    [m.gap - f.H * 0.34, f.W + 70, 150], [m.gap - f.H * NIGHT.to, f.W + 30, under], [m.gap + f.H * 0.3, 140 * sx, under], [morning, f.W - NIGHT.margin, 230],
  ];
  stops.sort((a, b) => a[0] - b[0]);
  let i = 1;
  while (i < stops.length - 1 && y > stops[i]![0]) i++;
  const a = stops[i - 1]!;
  const b = stops[i]!;
  const e = over(a[0], b[0]);
  return { x: mix(a[1], b[1], e), y: mix(a[2], b[2], e), rise, disc };
}
