/**
 * Draws the lands of `day-lands` with the same code the phone runs. The tests
 * that use it are spread over several files, because each picture takes a while
 * and Jest runs files, not tests, side by side.
 *
 * A test file that uses this has to stand in for `@/lib/bug-logger` and
 * `@shopify/react-native-skia` itself.
 */
import type { CanvasKit, CanvasKitInitOptions, Path } from 'canvaskit-wasm';
import type { LandName } from '@/lib/day-lands';
import { drawStone, isStone } from '@/lib/land-stone';
import { skyGeometry } from '@/lib/sky-figures';

const { landSource } = jest.requireActual('@/components/light/land-shaders') as typeof import('@/components/light/land-shaders');

export let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

export const ABOVE = 60;
export const space = ({ width, height }: { width: number; height: number }) => {
  const { horizon, clear } = skyGeometry(width, height, ABOVE);
  return { width, horizon, deep: ABOVE + height - horizon, clear };
};
/** Small enough to be quick, large enough to tell a slope from the sky over it. */
export const SCALE = 0.2;

/** A touch with nothing left of it. */
export const GONE = [100, 200, 1];
const FLOATS: Record<string, number> = { float: 1, float2: 2, float3: 3, float4: 4 };
const effects = new Map<LandName, ReturnType<CanvasKit['RuntimeEffect']['Make']>>();
/** Made once: it is the slow part. */
function effectOf(name: LandName) {
  if (!effects.has(name)) effects.set(name, kit.RuntimeEffect.Make(landSource(name), (error) => { throw new Error(error); }));
  return effects.get(name)!;
}
/** What one land looks like on one page, `told` of the way through its story. */
export function draw(name: LandName, page: { width: number; height: number }, told: number, at = SCALE, touch: readonly number[] = GONE, hush = 0, only?: Path, seconds = 7.5) {
  const { width, horizon, deep, clear } = space(page);
  const effect = effectOf(name);
  const door = isStone(name) ? drawStone(name, { width, horizon, deep, clear }).door : [0, 0, 1];
  const given: Record<string, readonly number[]> = {
    u_size: [width, horizon + deep], u_horizon: [horizon], u_deep: [deep], u_sun: [width / 2, horizon - 60], u_t: [seconds], u_px: [1 / at],
    u_lit: [0.6], u_sky: [0.3], u_tall: [Math.min(1, clear / 90)], u_told: [told], u_door: door, u_light: [1, 1, 1, 1], u_page: [0, 0, 0, 1],
    u_touch0: touch, u_touch1: GONE, u_touch2: GONE, u_touch3: GONE, u_hush: [hush],
  };
  // In the order the shader asks for them.
  const uniforms = [...landSource(name).matchAll(/uniform (float\d?) (u_\w+);/g)].flatMap(([, type, asked]) => {
    expect(given[asked]).toHaveLength(FLOATS[type]);
    return given[asked];
  });
  const [wide, tall] = [Math.ceil(width * at), Math.ceil((horizon + deep) * at)];
  const surface = kit.MakeSurface(wide, tall)!;
  const canvas = surface.getCanvas();
  canvas.clear(kit.TRANSPARENT);
  canvas.scale(at, at);
  const paint = new kit.Paint();
  paint.setShader(effect.makeShader(uniforms));
  // Hard edges, so a pixel is wholly drawn or not at all.
  paint.setAntiAlias(false);
  if (only) canvas.drawPath(only, paint);
  else canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: wide, height: tall, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  return { pixels, wide, tall };
}
