import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import { MORNINGS, type Morning } from '@/lib/reveal-variant';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { morningSource } = jest.requireActual('../morning-lines') as typeof import('../morning-lines');

/** The same drawing code the phone runs. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

const [WIDE, TALL] = [98, 213];
/** One curtain on a page a quarter of its size, white on black. */
function draw(effect: ReturnType<CanvasKit['RuntimeEffect']['Make']>, name: Morning, told: number, lift: number) {
  const given: Record<string, number[]> = {
    u_size: [WIDE * 4, TALL * 4], u_t: [7.5], u_px: [4], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0], u_told: [told], u_lift: [lift],
  };
  const surface = kit.MakeSurface(WIDE, TALL)!;
  const canvas = surface.getCanvas();
  canvas.scale(0.25, 0.25);
  const paint = new kit.Paint();
  paint.setShader(effect!.makeShader([...morningSource(name).matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => given[asked])));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: WIDE, height: TALL, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  const light = (from: number, to: number) => {
    let sum = 0;
    for (let y = Math.floor(from * TALL); y < Math.floor(to * TALL); y += 1) for (let x = 0; x < WIDE; x += 1) sum += pixels[(y * WIDE + x) * 4];
    return sum / ((to - from) * TALL * WIDE);
  };
  return light;
}

describe.each(Object.keys(MORNINGS) as Morning[])('the curtain %s', (name) => {
  it('starts in the dark, comes up behind the title without crowding it, and fills with light as it is lifted', () => {
    const effect = kit.RuntimeEffect.Make(morningSource(name), (error) => { throw new Error(error); });
    const waiting = draw(effect, name, 1, 0);
    expect(draw(effect, name, 0, 0)(0, 1)).toBeLessThan(1);
    expect(waiting(0.68, 1)).toBeGreaterThan(8);
    // Where the title stands it is nearly as dark as the page.
    expect(waiting(0.42, 0.55)).toBeLessThan(12);
    expect(draw(effect, name, 1, 1)(0.5, 1)).toBeGreaterThan(waiting(0.5, 1) * 1.5);
    effect!.delete();
  });

  it('has no smoothstep that runs backwards', () => {
    for (const [whole, from, to] of morningSource(name).matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect([whole, Number(from) < Number(to)]).toEqual([whole, true]);
  });
});
