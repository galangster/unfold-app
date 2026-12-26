import type { Path } from 'canvaskit-wasm';
import { LANDS, answersTouch, landAfter, landFor, type LandName } from '@/lib/day-lands';
import { drawStone, isStone } from '@/lib/land-stone';
import { SKY_FIGURES, planSky, skyGeometry } from '@/lib/sky-figures';
import { ABOVE, GONE, SCALE, draw, kit, space } from './fixtures/land-drawing';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { landSource } = jest.requireActual('@/components/light/land-shaders') as typeof import('@/components/light/land-shaders');

const PAGES = [
  { width: 320, height: 210 }, { width: 375, height: 250 }, { width: 393, height: 358 }, { width: 1024, height: 620 }, { width: 1366, height: 420 },
];
/** Found once for each page: there are hundreds of pictures. */
const PLANS = SKY_FIGURES.flatMap((figure) => [3, 7, 14, 30].flatMap((days) => planSky(figure, days).stars.map((star) => ({ key: `${figure.key}, ${days} days`, star }))));
const skies = new Map(PAGES.map((page) => {
  const { place } = skyGeometry(page.width, page.height, ABOVE);
  return [page, PLANS.map(({ key, star }) => ({ key, ...place(star) }))];
}));
const starsOn = (page: typeof PAGES[number]) => skies.get(page)!;
describe('landFor', () => {
  it('shows every land once before any comes back', () => {
    const lap = Array.from({ length: LANDS.length }, (_, i) => landFor('a-series', i + 1));
    expect([...lap].sort()).toEqual([...LANDS].sort());
  });

  it('never shows the same land two days running', () => {
    for (let day = 1; day < 120; day += 1) expect(landFor('a-series', day)).not.toBe(landFor('a-series', day + 1));
  });
});

it('goes through every land but the last one in turn once a series is finished, one a day', () => {
  const others = LANDS.filter((land) => land !== 'lake');
  const start = Math.ceil(20_000 / others.length) * others.length;
  const after = (day: number) => landAfter('a-series', day, 'lake');
  expect(others.map((_, i) => after(start + i)).sort()).toEqual([...others].sort());
  for (let day = start; day < start + 120; day += 1) expect(after(day)).not.toBe(after(day + 1));
});

it('has a line kit that can be drawn with on its own', () => {
  const { FIELD_KIT } = jest.requireActual('@/components/light/light-lines') as typeof import('@/components/light/light-lines');
  const scene = 'half4 main(float2 p) { return lay(p, reached(0.5, u_t), ink(p.y, 1.0) * comet(p.x, 4.0) * ends(p.x)); }';
  expect(kit.RuntimeEffect.Make(FIELD_KIT + scene, (error) => { throw new Error(error); })).toBeTruthy();
});

it.each(LANDS)('draws %s without a smoothstep that runs backwards', (name) => {
  // It means nothing on some phones, and a browser draws it all the same.
  const pairs = [...landSource(name).matchAll(/smoothstep\(([^,()]+), ([^,()]+),/g)];
  expect(pairs.length).toBeGreaterThan(3);
  const space: Record<string, number> = { u_horizon: 400, u_deep: 100, 'u_size.x': 393, foot: 435 };
  const worth = (side: string) => side.split(' + ').reduce((sum, part) => sum + part.split(' * ').reduce((of, factor) => {
    const [first, ...less] = factor.split(' - ');
    return of * ((space[first] ?? Number(first)) - less.reduce((all, one) => all + Number(one), 0));
  }, 1), 0);
  for (const [whole, from, to] of pairs) {
    const [low, high] = [worth(from), worth(to)];
    if (Number.isNaN(low) || Number.isNaN(high)) continue;
    expect([whole, low < high]).toEqual([whole, true]);
  }
});

const cells = new Map<typeof PAGES[number], Path>();
/** The pixels that hold a star. Nothing else has to be drawn to see whether one is hidden. */
function cellsOf(page: typeof PAGES[number]) {
  if (!cells.has(page)) {
    const each = new Set(starsOn(page).map(({ x, y }) => `M${Math.floor(x * SCALE) / SCALE} ${Math.floor(y * SCALE) / SCALE}h${1 / SCALE}v${1 / SCALE}h-${1 / SCALE}z`));
    cells.set(page, kit.Path.MakeFromSVGString([...each].join(''))!);
  }
  return cells.get(page)!;
}

describe.each(LANDS)('%s', (name) => {
  it('can be made, and hides no star of any series while it opens or once it is there', () => {
    const hidden = new Set<string>();
    for (const page of PAGES) for (const told of [0, 0.3, 1]) {
      const { pixels, wide } = draw(name, page, told, SCALE, GONE, 0, cellsOf(page));
      for (const { key, x, y } of starsOn(page)) {
        if (pixels[(Math.floor(y * SCALE) * wide + Math.floor(x * SCALE)) * 4 + 3] > 170) hidden.add(`${key}, ${page.width} by ${page.height}, ${told} told`);
      }
    }
    expect([...hidden]).toEqual([]);
  });
});

it('asks nothing of a finger where the land does not answer one', () => {
  const own = (name: LandName) => landSource(name).split('half4 main')[1];
  for (const name of LANDS) expect([name, /touched|u_touch/.test(own(name))]).toEqual([name, answersTouch(name)]);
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
