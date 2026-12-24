import { useWindowDimensions } from 'react-native';
import { useMemo } from 'react';
import { useInsets } from './insets';

/** Where the page of words sits. It stays one page through a fold, so the reader's place and words are never rebuilt. */
export type Frame = {
  kind: 'phone' | 'closed' | 'open';
  W: number; H: number; top: number; bottom: number;
  page: { x: number; w: number };
  strip: number;
};

export function resolveFrame(W: number, H: number, inset: { top: number; bottom: number; left: number; right: number }): Frame {
  const base = { W, H, top: inset.top, bottom: inset.bottom };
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

export type Marks = { psalm: number; gap: number; body: number; ask: number; prayer: number; end: number; gapH: number; askH: number };

/** Where the sun rests in a place, in points. On a phone these are one-set.md's shares of the screen. */
export function rest(f: Frame, place: 'day' | 'fin' | 'after'): { x: number; y: number } {
  'worklet';
  if (f.kind === 'phone') return { x: f.W * 0.5, y: f.H * (place === 'fin' ? 296 / 852 : place === 'after' ? 262 / 852 : 372 / 852) };
  if (f.kind === 'closed') return { x: f.page.w / 2, y: f.H * (place === 'fin' ? 214 / 678 : place === 'after' ? 190 / 678 : 292 / 678) };
  return { x: f.W * 0.25, y: f.H * (place === 'fin' ? 232 / 669 : place === 'after' ? 200 / 669 : 292 / 669) };
}

/** From the foot of a phone's screen to where the sun rests when the time is up. */
const QUIET_UP = 176;

/** Where the sun rises from while the reader stays with the prayer, and where it comes to rest: on a phone, in the clear between the prayer and Amen. */
export function quietSun(f: Frame, p: number): { x: number; y: number } {
  'worklet';
  const from = f.H + 30;
  if (f.kind === 'phone') return { x: f.W / 2, y: from + (f.H - QUIET_UP - from) * p };
  if (f.kind === 'closed') return { x: f.W - f.strip / 2, y: from + (f.H * (248 / 678) - from) * p };
  return { x: f.W * 0.25, y: from + (f.H * (232 / 669) - from) * p };
}
/** The sun is where you are in the reading. */
export function sunAt(f: Frame, m: Marks, y: number, after = false): { x: number; y: number } {
  'worklet';
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const ease = (p: number) => p * p * (3 - 2 * p);
  const day = rest(f, after ? 'after' : 'day');
  if (f.kind !== 'phone') {
    const into = ease(Math.max(0, Math.min(1, y / Math.max(1, m.psalm - 60))));
    const p = Math.max(0, Math.min(1, (y - m.psalm) / Math.max(1, m.prayer - m.psalm)));
    // Closed, it goes down its strip with the reading, and waits below for Amen as it does on a phone.
    const set = ease(Math.max(0, Math.min(1, (y - m.ask) / Math.max(1, m.prayer - 20 - m.ask))));
    const to = f.kind === 'closed' ? { x: f.W - f.strip / 2, y: mix(f.H * mix(248 / 678, 434 / 678, p), f.H + 14, set) } : { x: f.W * mix(250 / 952, 214 / 952, p), y: f.H * mix(300 / 669, 150 / 669, p) };
    return { x: mix(day.x, to.x, into), y: mix(day.y, to.y, into) };
  }
  const sx = f.W / 393;
  const sy = f.H / 852;
  // It waits high until the last of a page has passed, so the paper never covers it.
  const stops: [number, number, number][] = [
    [0, day.x, day.y], [m.psalm - 20, 66 * sx, 84], [m.gap - 640 * sy, 300 * sx, 84], [m.gap - 230 * sy, 262 * sx, 84], [m.gap - 30, day.x, 196 * sy], [m.gap + 130 * sy, 72 * sx, 84],
    [m.body - 60, 72 * sx, 84], [m.ask - 620 * sy, 322 * sx, 84], [m.ask - 230 * sy, 276 * sx, 84], [m.ask - 60, day.x, 176 * sy], 
    // It never crosses the words: it leaves to the side, sets there, and waits under the Amen.
    [m.ask + 110 * sy, f.W + 80, 110], [m.prayer - 240 * sy, f.W + 80, f.H * 0.96], [m.prayer - 20, day.x, f.H + 14],
  ];
  stops.sort((a, b) => a[0] - b[0]);
  let i = 1;
  while (i < stops.length - 1 && y > stops[i]![0]) i++;
  const a = stops[i - 1]!;
  const b = stops[i]!;
  const e = ease(Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0] || 1))));
  return { x: mix(a[1], b[1], e), y: mix(a[2], b[2], e) };
}
