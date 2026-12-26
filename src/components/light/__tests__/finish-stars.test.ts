import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: jest.fn() } } }));
// Jest's setup stands in for the parts in components/light.
const { landSource } = jest.requireActual<typeof import('../land-shaders')>('../land-shaders');

const WIDTH = 402;
const SIDE = 240;
const ZOOM = 6;

it('draws the glow of a star whole, without an edge where the next arc or the next star begins', async () => {
  const kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  // Only the glow: the arcs are left out, since a line has an edge by itself.
  const code = landSource('stars');
  const arcs = 'ink(d, 0.9) * along';
  expect(code).toContain(arcs);
  const effect = kit.RuntimeEffect.Make(code.replace(arcs, '0.0 * along'), (error) => { throw new Error(error); })!;
  const all: Record<string, readonly number[]> = {
    u_size: [WIDTH, 874], u_horizon: [400], u_deep: [70], u_sun: [201, 260], u_t: [9], u_px: [1 / ZOOM], u_lit: [0], u_sky: [1], u_tall: [1], u_told: [1],
    u_door: [201, 400, 30], u_light: [1, 1, 1, 1], u_page: [0, 0, 0, 1], u_touch0: [0, 0, 1], u_touch1: [0, 0, 1], u_touch2: [0, 0, 1], u_touch3: [0, 0, 1], u_hush: [0],
  };
  const uniforms = Array.from({ length: effect.getUniformCount() }, (_, index) => all[effect.getUniformName(index)]).flat();
  expect(uniforms).toHaveLength(effect.getUniformFloatCount());
  const surface = kit.MakeSurface(SIDE, SIDE)!;
  const canvas = surface.getCanvas();
  const paint = new kit.Paint();
  const shader = effect.makeShader(uniforms);
  paint.setShader(shader);
  // Two bright stars left of the middle, on arcs that lie close together.
  canvas.scale(ZOOM, ZOOM);
  canvas.translate(-132, -262);
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: SIDE, height: SIDE, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  const light = Array.from({ length: SIDE * SIDE }, (_, index) => Number(pixels[index * 4]));
  expect(Math.max(...light)).toBeGreaterThan(200);
  const steps = light.map((here, index) => (index % SIDE === 0 || index < SIDE ? 0 : Math.max(Math.abs(here - light[index - 1]), Math.abs(here - light[index - SIDE]))));
  expect(Math.max(...steps)).toBeLessThan(40);
  shader.delete();
  paint.delete();
  surface.delete();
  effect.delete();
});
