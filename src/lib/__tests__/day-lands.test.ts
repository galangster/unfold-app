import { LANDS, LAND_RESTS, drawLand, landFor } from '@/lib/day-lands';
import { SKY_FIGURES, horizonDrop, planSky, skyGeometry } from '@/lib/sky-figures';
import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';

/** The same path code the phone runs. */
const canvasKit = () => (jest.requireActual('canvaskit-wasm') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();

const PAGES = [{ width: 320, height: 250 }, { width: 393, height: 358 }, { width: 1024, height: 620 }];
const space = ({ width, height }: { width: number; height: number }) => {
  const { horizon, clear } = skyGeometry(width, height, 60);
  return { width, horizon, drop: horizonDrop(width), room: horizon - 60, clear };
};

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
  it.each(PAGES)('is whole on a page $width wide', (page) => {
    const land = drawLand(name, space(page));
    const shapes = [...land.layers.flatMap(({ line, body = '' }) => [line, body]), ...land.movers.map(({ shape }) => shape)];
    expect(land.layers.length).toBeGreaterThan(2);
    for (const shape of shapes) expect(shape).not.toMatch(/NaN|Infinity|undefined/);
    for (const { line } of land.layers) expect(line).toMatch(/^M/);
  });

  it('is at rest when its time is over', () => {
    const land = drawLand(name, space(PAGES[1]));
    for (const { at, ms, stays } of land.movers) if (stays) expect(at + ms).toBeLessThanOrEqual(LAND_RESTS);
    for (const { drawn, comes, fades } of land.layers) for (const [, end] of [drawn, comes, fades].filter((time) => !!time)) expect(end).toBeLessThanOrEqual(LAND_RESTS);
  });

  it('hides no star of any series, on any page', async () => {
    const kit = await canvasKit();
    const hidden: string[] = [];
    for (const page of [...PAGES, { width: 320, height: 210 }, { width: 375, height: 210 }, { width: 1194, height: 420 }, { width: 1366, height: 420 }]) {
      const { place } = skyGeometry(page.width, page.height, 60);
      const { layers, movers } = drawLand(name, space(page));
      const bodies = [
        ...layers.flatMap(({ body }) => (body ? [{ shape: body, from: { x: 0, y: 0, scale: 1 } }] : [])),
        ...movers.filter(({ solid }) => solid),
      ].map(({ shape, from }) => ({ from, path: kit.Path.MakeFromSVGString(shape)! }));
      for (const figure of SKY_FIGURES) for (const days of [3, 7, 14, 30]) for (const star of planSky(figure, days).stars.map(place)) {
        if (bodies.some(({ path, from }) => path.contains((star.x - from.x) / from.scale, (star.y - from.y) / from.scale))) hidden.push(`${figure.key}, ${days} days, ${page.width} by ${page.height}`);
      }
      bodies.forEach(({ path }) => path.delete());
    }
    expect(hidden).toEqual([]);
  });
});
