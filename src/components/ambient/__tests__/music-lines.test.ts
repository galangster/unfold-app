import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import { AMBIENT_TRACKS } from '@/lib/ambient-audio-catalog';
import { loudAround, loudnessOf, songShape } from '@/lib/ambient-loudness';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { MUSIC_SOURCE, SONG_PARTS } = jest.requireActual('../music-lines') as typeof import('../music-lines');

const WIDE = 393;
const TALL = 120;
const SIDE = 24;
let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(MUSIC_SOURCE, (error) => { throw new Error(error); })!;
});

/** How much light there is at each place, 0 to 255, on a black page. */
function draw(given: Record<string, readonly number[]> = {}) {
  const shape = songShape('river-thread', SONG_PARTS);
  const all: Record<string, readonly number[]> = {
    u_size: [WIDE, TALL], u_t: [9], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
    u_loud0: shape.slice(0, 4), u_loud1: shape.slice(4, 8), u_loud2: shape.slice(8, 12), u_loud3: shape.slice(12), u_side: [SIDE],
    u_at: [0.5], u_now: [0.5], u_on: [1], u_held: [0], u_shape: [1.7], ...given,
  };
  const uniforms = [...MUSIC_SOURCE.matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => all[asked]);
  const surface = kit.MakeSurface(WIDE, TALL)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  paint.setShader(effect.makeShader(uniforms));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: WIDE, height: TALL, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  return (x: number, y: number) => pixels[(y * WIDE + x) * 4];
}
const column = (light: ReturnType<typeof draw>, x: number) => Array.from({ length: TALL }, (_, y) => light(x, y));
const sum = (all: number[]) => all.reduce((of, one) => of + one, 0);
/** From the top string to the bottom one. */
const open = (light: ReturnType<typeof draw>, x: number) => {
  const lit = column(light, x).flatMap((one, y) => (one > 20 ? [y] : []));
  return lit.at(-1)! - lit[0];
};

it('stands open where a song is loud and close where it is quiet', () => {
  const parts = [...new Array(8).fill(0), ...new Array(8).fill(1)];
  const light = draw({ u_loud0: parts.slice(0, 4), u_loud1: parts.slice(4, 8), u_loud2: parts.slice(8, 12), u_loud3: parts.slice(12), u_at: [1] });
  expect(open(light, 285)).toBeGreaterThan(open(light, 110) * 2);
});

it('lights what has been heard and leaves the rest faint', () => {
  const light = draw({ u_at: [0.5], u_on: [0] });
  const part = (from: number) => sum(Array.from({ length: 60 }, (_, i) => sum(column(light, from + i))));
  expect(part(80)).toBeGreaterThan(part(260) * 1.5);
  expect(part(260)).toBeGreaterThan(0);
});

it('takes more ink on paper, and meets without lighting up what is still to come', () => {
  const most = (light: ReturnType<typeof draw>, x: number) => Math.max(...column(light, x));
  const quiet = { u_at: [0], u_on: [0] };
  expect(most(draw({ ...quiet, u_paper: [1] }), 200)).toBeGreaterThan(most(draw(quiet), 200) * 1.3);
  // All seven lie on one another near the end.
  expect(most(draw(quiet), 340)).toBeLessThan(100);
});

it('never touches the edge of its place, from the first second to the last, under a finger or not', () => {
  for (const at of [0, 0.5, 1]) for (const held of [0, 1]) {
    const loud = [1, 1, 1, 1];
    const light = draw({ u_at: [at], u_held: [held], u_now: [1], u_loud0: loud, u_loud1: loud, u_loud2: loud, u_loud3: loud });
    const rim = [...column(light, 0), ...column(light, WIDE - 1), ...Array.from({ length: WIDE }, (_, x) => Math.max(light(x, 0), light(x, TALL - 1)))];
    expect(Math.max(...rim)).toBeLessThanOrEqual(2);
  }
});

it('knows how loud every song is, all the way through', () => {
  for (const { id } of AMBIENT_TRACKS) {
    const all = loudnessOf(id);
    expect(all.length).toBeGreaterThan(200);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBe(1);
    expect(songShape(id, SONG_PARTS)).toHaveLength(SONG_PARTS);
    // What the light follows goes from loud to quiet without a jump.
    const heard = Array.from({ length: all.length * 5 }, (_, i) => loudAround(all, i / 10));
    expect(Math.max(...heard.slice(1).map((one, i) => Math.abs(one - heard[i])))).toBeLessThan(0.08);
  }
  expect(loudAround([], 3)).toBe(0);
});
