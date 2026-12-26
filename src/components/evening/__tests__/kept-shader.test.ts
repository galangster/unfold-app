import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

const mockMade: string[] = [];
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: (code: string) => { mockMade.push(code); return {}; } } } }));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { eveningPage } from '@/lib/evening-sky';
import { keptSkyEffect } from '../kept-shader';
/* eslint-enable import/first */

const PAGE = eveningPage({ width: 402, height: 874, insets: { top: 59, right: 0, bottom: 34, left: 0 } });
let code: string;
let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  expect(keptSkyEffect()).not.toBeNull();
  code = mockMade[0];
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(code, (error) => { throw new Error(error); })!;
});

const LIGHTS = PAGE.rests.flatMap(({ x, y }) => [x, y, 1, 0]);
/** How light every point of a square around a place is. */
function square(x: number, y: number, side: number, given: Record<string, readonly number[]> = {}, drawnBy = effect) {
  const all: Record<string, readonly number[]> = {
    u_size: [PAGE.width, PAGE.height], u_t: [9], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
    u_warm: [1, 1, 1], u_cool: [1, 1, 1], u_coolLine: [1, 1, 1],
    u_pole: [PAGE.pole.x, PAGE.pole.y], u_scale: [PAGE.scale], u_land: [PAGE.land], u_middle: [PAGE.pole.x], u_wide: [PAGE.width], u_told: [1], u_trail: [0.05],
    u_words: [201, 560, 150, 60], u_lights: LIGHTS, u_ways: PAGE.rests.flatMap((rest) => [rest.x, rest.y, 0, 0]), ...given,
  };
  const width: Record<string, number> = { float: 1, float2: 2, float3: 3, float4: 4 };
  const uniforms = [...code.matchAll(/uniform (float\d?) (u_\w+)(?:\[(\d+)\])?;/g)].flatMap(([, type, name, many]) => {
    const value = all[name] ?? new Array<number>(width[type] * Number(many ?? 1)).fill(0);
    expect(value).toHaveLength(width[type] * Number(many ?? 1));
    return value;
  });
  const surface = kit.MakeSurface(side, side)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  const shader = drawnBy.makeShader(uniforms);
  paint.setShader(shader);
  canvas.translate((side - 1) / 2 - x, (side - 1) / 2 - y);
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: side, height: side, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  const light = Array.from({ length: side * side }, (_, i) => Number(pixels[i * 4]));
  shader.delete();
  paint.delete();
  surface.delete();
  return light;
}
/** How light it is around a place. */
const lightAt = (x: number, y: number, given?: Record<string, readonly number[]>) => square(x, y, 9, given).reduce((sum, light) => sum + light, 0) / 81;

it('draws each light where the page has it', () => {
  for (const { x, y } of PAGE.rests) {
    expect(lightAt(x, y)).toBeGreaterThan(lightAt(x, y, { u_lights: new Array<number>(20).fill(0) }) + 60);
  }
});

it('is dark behind the words, and black once the day is over', () => {
  const stars = { u_trail: [1], u_dark: [1] };
  const around = (given: Record<string, readonly number[]>) => [0, 1, 2, 3, 4, 5].reduce((sum, step) => sum + lightAt(120 + step * 30, 545, given), 0);
  expect(around({ ...stars, u_hushed: [1] })).toBeLessThan(around(stars) * 0.75);
  expect(lightAt(PAGE.pole.x, PAGE.pole.y, { u_told: [0], u_sleep: [1] })).toBeLessThan(1);
});

it('draws the same stars where the graphics add a number before its whole part is taken off', () => {
  const chance = /float h1\(float n\) \{ return fract\((.+)\); \}/.exec(code)![1];
  const place = 'float an = (a - u_turn) / 6.28318 * k + h1(id) * k;';
  expect(code).toContain(place);
  const early = kit.RuntimeEffect.Make(
    code.replace(place, `float n = id; float y = ${chance}; float an = ((a - u_turn) / 6.28318 * k + y * k) - floor(y) * k;`),
    (error) => { throw new Error(error); },
  )!;
  const stars = { u_trail: [1], u_dark: [1], u_turn: [2.1] };
  const [x, y] = [PAGE.pole.x + 70, PAGE.pole.y - 70];
  const [fine, rough] = [square(x, y, 101, stars), square(x, y, 101, stars, early)];
  expect(Math.max(...fine) - Math.min(...fine)).toBeGreaterThan(100);
  expect(Math.max(...fine.map((light, i) => Math.abs(light - rough[i])))).toBeLessThan(10);
  early.delete();
});

it('keeps to what every phone draws alike', () => {
  for (const [, from, to] of code.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(Number(from)).toBeLessThan(Number(to));
  expect(code).not.toMatch(/\b(gl|long|short)\b\s*=/);
});
