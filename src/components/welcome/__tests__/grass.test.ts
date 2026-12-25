import type { CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
const mockSkia: { now: unknown } = { now: null };
jest.mock('@shopify/react-native-skia', () => ({ PaintStyle: { Fill: 0, Stroke: 1 }, get Skia() { return mockSkia.now; } }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import type { SkImage } from '@shopify/react-native-skia';
import { makeGrass } from '../grass';
import { GRASS } from '../scenes';
/* eslint-enable import/first */

const SHARP = 2;
let picture: SkImage;
let pixels: Uint8Array;
const at = (x: number, y: number) => [...pixels.subarray((Math.round(y) * GRASS.width * SHARP + Math.round(x)) * 4, (Math.round(y) * GRASS.width * SHARP + Math.round(x)) * 4 + 3)];

beforeAll(async () => {
  const start = jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<unknown>;
  const { JsiSkApi } = jest.requireActual('@shopify/react-native-skia/lib/commonjs/skia/web') as { JsiSkApi: (kit: unknown) => unknown };
  mockSkia.now = JsiSkApi(await start());
  picture = makeGrass()!;
  pixels = picture.readPixels() as Uint8Array;
});

it('is a small picture of four rows', () => {
  expect([picture.width(), picture.height()]).toEqual([GRASS.width * SHARP, GRASS.height * SHARP]);
  GRASS.tall.forEach((tall, row) => {
    const foot = (GRASS.from[row] + tall * 1.05) * SHARP;
    const grown = Array.from({ length: GRASS.width }, (_, x) => at(x * SHARP, foot - 2)[0] > 128).filter(Boolean).length;
    expect(grown).toBeGreaterThan(GRASS.width * 0.1);
    expect(at(40, GRASS.from[row] * SHARP + 1)).toEqual([0, 0, 0]);
  });
});

it('tells grass, its two edges and its seeds apart', () => {
  const seen = { grass: 0, right: 0, left: 0, seed: 0 };
  for (let i = 0; i < pixels.length; i += 4) {
    const [red, green, blue] = [pixels[i] > 200, pixels[i + 1] > 200, pixels[i + 2] > 200];
    if (!red) continue;
    seen[green ? (blue ? 'seed' : 'right') : blue ? 'left' : 'grass'] += 1;
  }
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(500);
});

it('joins on to itself at the sides', () => {
  const height = GRASS.height * SHARP;
  const apart = (one: number, other: number) => {
    let sum = 0;
    for (let y = 0; y < height; y += 1) sum += Math.abs(at(one, y)[0] - at(other, y)[0]);
    return sum / height;
  };
  const last = GRASS.width * SHARP - 1;
  const inside = Array.from({ length: 40 }, (_, i) => apart(20 + i * 20, 21 + i * 20));
  expect(apart(last, 0)).toBeLessThanOrEqual(Math.max(...inside));
});

it('is left out where no picture can be made', () => {
  const kit = mockSkia.now;
  mockSkia.now = { ...(kit as object), Surface: { Make: () => null } };
  expect(makeGrass()).toBeNull();
  mockSkia.now = kit;
});
