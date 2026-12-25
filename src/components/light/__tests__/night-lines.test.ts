import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { NIGHT } = jest.requireActual('../night-lines') as typeof import('../night-lines');

const WIDTH = 390;
const HEIGHT = 700;
const WORDS = [300, 430];
let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(NIGHT, (error) => { throw new Error(error); })!;
});

/** The brightest place of each row, 0 to 255: red holds the threads, green the light, blue the stars. */
function draw(change: Record<string, readonly number[]> = {}) {
  const all: Record<string, readonly number[]> = {
    u_size: [WIDTH, HEIGHT], u_t: [9], u_px: [1], u_line: [1, 0, 0], u_light: [0, 1, 0], u_page: [0, 0, 0], u_paper: [0],
    u_pole: [WIDTH / 2, HEIGHT * 0.93], u_star: [0, 0, 1], u_words: WORDS, u_sun: [1], u_last: [0], u_out: [1], u_way: [1], ...change,
  };
  const uniforms = [...NIGHT.matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => all[asked]);
  const surface = kit.MakeSurface(WIDTH, HEIGHT)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  paint.setShader(effect.makeShader(uniforms));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: WIDTH, height: HEIGHT, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  const most = (channel: number, from = 0, to = HEIGHT) => {
    let top = 0;
    for (let i = from * WIDTH; i < to * WIDTH; i += 1) top = Math.max(top, pixels[i * 4 + channel]);
    return top;
  };
  return { threads: (from?: number, to?: number) => most(0, from, to), stars: (from?: number, to?: number) => most(2, from, to) };
}

it('runs threads above and below the words, and none behind them', () => {
  const sky = draw();
  expect(sky.threads(0, 215)).toBeGreaterThan(60);
  expect(sky.threads(515, 600)).toBeGreaterThan(40);
  expect(sky.threads(WORDS[0], WORDS[1])).toBeLessThan(6);
});

it('leaves faint stars among the words at night, and none on paper', () => {
  const night = draw();
  expect(night.stars(WORDS[0], WORDS[1])).toBeGreaterThan(10);
  expect(night.stars(WORDS[0], WORDS[1])).toBeLessThan(90);
  expect(draw({ u_paper: [1] }).stars(WORDS[0], WORDS[1])).toBeLessThan(6);
});

it('has nothing on it before the stars come out', () => {
  const dusk = draw({ u_out: [0], u_way: [0] });
  expect(dusk.stars()).toBeLessThan(6);
  expect(dusk.threads()).toBeLessThan(6);
});
