import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { BREATH_SOURCE } = jest.requireActual('../breath-lines') as typeof import('../breath-lines');

const SIZE = 272;
const MIDDLE = SIZE / 2;
let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(BREATH_SOURCE, (error) => { throw new Error(error); })!;
});

/** How much light there is at each place, 0 to 255, on a black page. */
function draw(breath: number, on = 1, seconds = 9) {
  const all: Record<string, readonly number[]> = {
    u_size: [SIZE, SIZE], u_t: [seconds], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
    u_breath: [breath], u_on: [on],
  };
  const uniforms = [...BREATH_SOURCE.matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => all[asked]);
  const surface = kit.MakeSurface(SIZE, SIZE)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  paint.setShader(effect.makeShader(uniforms));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: SIZE, height: SIZE, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  return Array.from({ length: SIZE * SIZE }, (_, i) => pixels[i * 4]);
}
/** The brightest place at each distance from the middle. */
function around(light: number[]) {
  const most = new Array<number>(MIDDLE).fill(0);
  light.forEach((one, i) => {
    const far = Math.round(Math.hypot((i % SIZE) + 0.5 - MIDDLE, Math.floor(i / SIZE) + 0.5 - MIDDLE));
    if (far < MIDDLE) most[far] = Math.max(most[far], one);
  });
  return most;
}
const strands = (most: number[]) => most.flatMap((one, far) => (one > 90 ? [far] : []));
const sum = (all: number[]) => all.reduce((of, one) => of + one, 0);

it('opens and fills with light as a breath comes in', () => {
  const empty = draw(0);
  const full = draw(1);
  const wide = strands(around(full));
  const close = strands(around(empty));
  expect(wide.at(-1)! - wide[0]).toBeGreaterThan((close.at(-1)! - close[0]) * 2);
  expect(wide.at(-1)!).toBeGreaterThan(close.at(-1)! + 20);
  expect(sum(full)).toBeGreaterThan(sum(empty) * 2);
});

it('leaves the middle to the words, all through the breath', () => {
  for (const breath of [0, 0.25, 0.5, 0.75, 1]) {
    expect(strands(around(draw(breath)))[0]).toBeGreaterThan(48);
    expect(Math.max(...around(draw(breath)).slice(0, 48))).toBeLessThan(45);
  }
});

it('has gone out before its place ends', () => {
  for (const breath of [0, 0.3, 0.6, 1]) {
    const light = draw(breath);
    for (let i = 0; i < SIZE; i++) {
      for (const at of [i, i * SIZE, i * SIZE + SIZE - 1, (SIZE - 1) * SIZE + i]) expect(light[at]).toBeLessThan(4);
    }
  }
});

it('moves on without a jump, and is dimmer while it waits', () => {
  const now = draw(0.5);
  const next = draw(0.5, 1, 9 + 1 / 60);
  expect(Math.max(...now.map((one, i) => Math.abs(one - next[i])))).toBeLessThan(60);
  expect(sum(draw(0, 0))).toBeLessThan(sum(draw(0)));
});
