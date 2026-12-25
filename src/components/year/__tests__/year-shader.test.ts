import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));
/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAYS_IN_RING, dayNumber, yearRing } from '@/lib/church-year';
import { RING_LAMPS, ringLamps, ringPixels } from '@/lib/church-year-ring';
import { lampTips, YEAR_RING } from '../year-shader';
/* eslint-enable import/first */

const RING = { radius: 112, top: 200, length: 42 };
const MIDDLE = 201;
const year = yearRing(dayNumber(2026, 12, 25), { keep: 'every', easter: 'western' });
const nothing = yearRing(dayNumber(2026, 12, 25), { keep: 'none', easter: 'western' });
const lamps = [...ringLamps(year), ...ringLamps(nothing)];
const uniforms = [...YEAR_RING.matchAll(/uniform (float\d?) (u_\w+)(?:\[(\d+)\])?;/g)].map(([, type, name, many]) => ({ name, size: Number(type.slice(5) || 1) * Number(many ?? 1) }));

let kit: CanvasKit;
let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(YEAR_RING, (error) => { throw new Error(error); })!;
});

/** How much light there is around a place. */
function lightAt(x: number, y: number, { up = 1, mix = 0, turn = 0 } = {}) {
  const all: Record<string, readonly number[]> = {
    u_size: [402, 874], u_t: [0], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
    u_c: [MIDDLE, RING.top + RING.radius], u_R: [RING.radius], u_len: [RING.length], u_turn: [turn], u_near: [0], u_up: [up], u_live: [1], u_mix: [mix], u_half: [201], u_wide: [1],
    u_tips: lampTips(lamps, RING, MIDDLE, turn, up, 0),
  };
  const flat = uniforms.flatMap(({ name, size }) => {
    expect([name, all[name]?.length]).toEqual([name, size]);
    return all[name];
  });
  const picture = kit.MakeImage({ width: DAYS_IN_RING, height: 4, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Opaque, colorSpace: kit.ColorSpace.SRGB }, ringPixels(year, nothing), DAYS_IN_RING * 4)!;
  const days = picture.makeShaderOptions(kit.TileMode.Repeat, kit.TileMode.Clamp, kit.FilterMode.Linear, kit.MipmapMode.None);
  const surface = kit.MakeSurface(9, 9)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  const shader = effect.makeShaderWithChildren(flat, [days]);
  paint.setShader(shader);
  canvas.translate(4 - x, 4 - y);
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: 9, height: 9, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  let sum = 0;
  for (let i = 0; i < 81; i += 1) sum += Number(pixels[i * 4]);
  [shader, days, picture, paint, surface].forEach((one) => one.delete());
  return sum / 81;
}

const [tipX, tipY] = lampTips(lamps, RING, MIDDLE, 0, 1, 0).slice(year.feasts.findIndex(({ at }) => at === 0) * 2);

it('has a light at the end of a great day, over its own line', () => {
  expect(tipX).toBeCloseTo(MIDDLE);
  expect(tipY).toBeCloseTo(RING.top - RING.length * 1.06);
  expect(lightAt(tipX, tipY)).toBeGreaterThan(90);
  expect(lightAt(tipX, tipY)).toBeGreaterThan(lightAt(tipX, tipY, { mix: 1 }) + 60);
});

it('turns with the year', () => {
  expect(lightAt(tipX, tipY, { turn: 40 })).toBeLessThan(lightAt(tipX, tipY) - 60);
  const [x, y] = lampTips(lamps, RING, MIDDLE, 40, 1, 0).slice(year.feasts.findIndex(({ at }) => at === 0) * 2);
  expect(lightAt(x, y, { turn: 40 })).toBeGreaterThan(80);
});

it('is dark before the light comes, and in its middle', () => {
  expect(lightAt(tipX, tipY, { up: 0 })).toBeLessThan(5);
  expect(lightAt(MIDDLE, RING.top + RING.radius)).toBeLessThan(1);
});

it('puts the lights of a shorter list nowhere', () => {
  const tips = lampTips(ringLamps(nothing), RING, MIDDLE, 0, 1, 0);
  expect(tips).toHaveLength(RING_LAMPS * 2);
  expect(Math.max(...tips)).toBeLessThan(-1000);
});

it('is given everything it asks for, and keeps to what every phone draws alike', () => {
  const circle = readFileSync(join(__dirname, '../YearCircle.tsx'), 'utf8') + readFileSync(join(__dirname, '../../light/LightField.tsx'), 'utf8');
  for (const { name } of uniforms) expect(circle).toContain(`${name}:`);
  for (const [, low, high] of YEAR_RING.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(Number(low)).toBeLessThan(Number(high));
  expect(YEAR_RING).not.toMatch(/\b(float\d?|int) (gl|long)\b/);
});
