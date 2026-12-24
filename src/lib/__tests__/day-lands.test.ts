import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import { LANDS, landFor } from '@/lib/day-lands';
import { drawStone, isStone } from '@/lib/land-stone';
import { SKY_FIGURES, planSky, skyGeometry } from '@/lib/sky-figures';

jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { landSource } = jest.requireActual('@/components/light/land-shaders') as typeof import('@/components/light/land-shaders');

/** The same drawing code the phone runs. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

const ABOVE = 60;
const PAGES = [
  { width: 320, height: 210 }, { width: 320, height: 250 }, { width: 375, height: 210 }, { width: 393, height: 358 },
  { width: 1024, height: 620 }, { width: 1194, height: 420 }, { width: 1366, height: 420 },
];
const space = ({ width, height }: { width: number; height: number }) => {
  const { horizon, clear } = skyGeometry(width, height, ABOVE);
  return { width, horizon, deep: ABOVE + height - horizon, clear };
};
const starsOn = ({ width, height }: { width: number; height: number }) => {
  const { place } = skyGeometry(width, height, ABOVE);
  return SKY_FIGURES.flatMap((figure) => [3, 7, 14, 30].flatMap((days) => planSky(figure, days).stars.map((star) => ({ key: `${figure.key}, ${days} days`, ...place(star) }))));
};
/** Small enough to be quick, large enough to tell a slope from the sky over it. */
const SCALE = 0.3;

describe('landFor', () => {
  it('shows every land once before any comes back', () => {
    const lap = Array.from({ length: LANDS.length }, (_, i) => landFor('a-series', i + 1));
    expect([...lap].sort()).toEqual([...LANDS].sort());
  });

  it('never shows the same land two days running', () => {
    for (let day = 1; day < 120; day += 1) expect(landFor('a-series', day)).not.toBe(landFor('a-series', day + 1));
  });
});

describe.each(LANDS)('%s', (name) => {
  it('can be made, and hides no star of any series on any page once the sun is one', () => {
    const errors: string[] = [];
    const effect = kit.RuntimeEffect.Make(landSource(name), (error) => errors.push(error));
    expect(errors).toEqual([]);
    const hidden: string[] = [];
    for (const page of PAGES) {
      const { width, horizon, deep, clear } = space(page);
      const [wide, tall] = [Math.ceil(width * SCALE), Math.ceil((horizon + deep) * SCALE)];
      const surface = kit.MakeSurface(wide, tall)!;
      const canvas = surface.getCanvas();
      canvas.clear(kit.TRANSPARENT);
      canvas.scale(SCALE, SCALE);
      const door = isStone(name) ? drawStone(name, { width, horizon, deep, clear }).door : [0, 0, 1];
      const shader = effect!.makeShader([
        width, horizon + deep, horizon, deep, width / 2, horizon - 60, 7.5, 1 / SCALE, 0.6, 0.3, Math.min(1, clear / 90), 1, ...door,
        1, 1, 1, 1, 0, 0, 0, 1,
      ]);
      const paint = new kit.Paint();
      paint.setShader(shader);
      canvas.drawPaint(paint);
      surface.flush();
      const pixels = canvas.readPixels(0, 0, { width: wide, height: tall, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB })!;
      for (const { key, x, y } of starsOn(page)) {
        if (pixels[(Math.floor(y * SCALE) * wide + Math.floor(x * SCALE)) * 4 + 3] > 170) hidden.push(`${key}, ${page.width} by ${page.height}`);
      }
      paint.delete();
      surface.delete();
    }
    expect([...new Set(hidden)]).toEqual([]);
  });
});

describe.each(LANDS.filter(isStone))('the stone of %s', (name) => {
  it('is whole, and stands in front of no star', () => {
    const hidden: string[] = [];
    for (const page of PAGES) {
      const faces = drawStone(name, space(page)).blocks.flatMap(({ parts }) => parts.flatMap((part) => {
        const d = 'face' in part ? part.face.d : part.edge.d;
        expect(d).toMatch(/^M/);
        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        return 'face' in part ? [kit.Path.MakeFromSVGString(d)!] : [];
      }));
      for (const { key, x, y } of starsOn(page)) if (faces.some((face) => face.contains(x, y))) hidden.push(`${key}, ${page.width} by ${page.height}`);
      faces.forEach((face) => face.delete());
    }
    expect([...new Set(hidden)]).toEqual([]);
  });
});
