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
/** How light it is around a place. */
function lightAt(x: number, y: number, given: Record<string, readonly number[]> = {}) {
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

it('keeps to what every phone draws alike', () => {
  for (const [, from, to] of code.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(Number(from)).toBeLessThan(Number(to));
  expect(code).not.toMatch(/\b(gl|long|short)\b\s*=/);
});
