import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { dayAlong, pathPage, pathX, pathY } from '@/lib/path-land';
/* eslint-enable import/first */
const { PATH_LAND } = jest.requireActual('../path-shader') as typeof import('../path-shader');

const PAGE = pathPage(402, 874, 218);
let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(PATH_LAND, (error) => { throw new Error(error); })!;
});

/** How much light there is around a place, with the lamp put out so that only the land and its days are seen. */
function lightAt(x: number, y: number, given: Record<string, readonly number[]> = {}) {
  const all: Record<string, readonly number[]> = {
    u_size: [PAGE.width, PAGE.height], u_t: [9], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0], u_warm: [1, 1, 1],
    u_horizon: [PAGE.horizon], u_scale: [PAGE.scale], u_near: [PAGE.near], u_told: [1], u_days: [14], u_day: [14], u_way: [1], u_kept: [1], u_from: [201, 700],
    u_give: new Array<number>(48).fill(0), ...Object.fromEntries([0, 1, 2, 3].map((one) => [`u_touch${one}`, [0, 0, 1]])), ...given,
  };
  const width: Record<string, number> = { float: 1, float2: 2, float3: 3, float4: 4 };
  const uniforms = [...PATH_LAND.matchAll(/uniform (float\d?) (u_\w+)(?:\[(\d+)\])?;/g)].flatMap(([, type, name, many]) => {
    const value = all[name] ?? new Array<number>(width[type] * Number(many ?? 1)).fill(0);
    expect(value).toHaveLength(width[type] * Number(many ?? 1));
    return value;
  });
  const surface = kit.MakeSurface(9, 9)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  const shader = effect.makeShader(uniforms);
  paint.setShader(shader);
  canvas.translate(4 - x, 4 - y);
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: 9, height: 9, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  let sum = 0;
  for (let i = 0; i < 81; i++) sum += Number(pixels[i * 4]);
  shader.delete();
  paint.delete();
  surface.delete();
  return sum / 81;
}

it('draws each day where the page has it, and none after the last', () => {
  for (const day of [1, 3, 7, 14]) {
    const along = dayAlong(PAGE, day);
    const place = [pathX(PAGE, along), pathY(PAGE, along)] as const;
    expect(lightAt(...place)).toBeGreaterThan(lightAt(...place, { u_days: [0] }) + 25);
  }
  const later = dayAlong(PAGE, 20);
  expect(lightAt(pathX(PAGE, later), pathY(PAGE, later))).toBeCloseTo(lightAt(pathX(PAGE, later), pathY(PAGE, later), { u_days: [0] }), 0);
});

it('lets no hill or mountain reach the height where the land stops being drawn, on the widest pages', () => {
  for (const [width, height, top] of [[951, 669, 150], [1180, 820, 160], [1376, 1032, 170]] as const) {
    const page = pathPage(width, height, top);
    for (const [peak, reach] of [[0, 150], [1, 260]] as const) {
      const given = { u_size: [width, height], u_horizon: [page.horizon], u_scale: [page.scale], u_near: [page.near], u_from: [width / 2, height], u_peak: [peak], u_dawn: [1], u_days: [0] };
      const edge = page.horizon - reach * page.scale;
      let step = 0;
      for (let x = 10; x < width; x += 9) step = Math.max(step, Math.abs(lightAt(x, edge - 5, given) - lightAt(x, edge + 5, given)));
      expect(step).toBeLessThan(12);
    }
  }
});

it('draws the light, and what is written, where they are said to be', () => {
  expect(lightAt(120, 700, { u_lamp: [1], u_at: [120, 700] })).toBeGreaterThan(200);
  const given = [120, 200, 3, 1, ...new Array<number>(44).fill(0)];
  expect(lightAt(120, 200, { u_give: given, u_gives: [1] })).toBeGreaterThan(lightAt(120, 200) + 40);
});

it('is dark until the light comes into it', () => {
  expect(lightAt(201, 380, { u_dawn: [1], u_told: [0] })).toBeLessThan(3);
  expect(lightAt(201, 380, { u_dawn: [1] })).toBeGreaterThan(30);
});

it('keeps to what every phone draws alike', () => {
  // The larger edge first is undefined on some of them.
  for (const [, from, to] of PATH_LAND.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(Number(from)).toBeLessThan(Number(to));
  expect(PATH_LAND).not.toMatch(/\b(gl|long|short)\b\s*=/);
});
