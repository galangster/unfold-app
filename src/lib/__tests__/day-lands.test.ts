import type { CanvasKit, CanvasKitInitOptions, Path } from 'canvaskit-wasm';
import { LANDS, answersTouch, landAfter, landFor, type LandName } from '@/lib/day-lands';
import { drawStone, isStone } from '@/lib/land-stone';
import { SKY_FIGURES, planSky, skyGeometry } from '@/lib/sky-figures';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { landSource } = jest.requireActual('@/components/light/land-shaders') as typeof import('@/components/light/land-shaders');

/** The same drawing code the phone runs. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

const ABOVE = 60;
const PAGES = [
  { width: 320, height: 210 }, { width: 375, height: 250 }, { width: 393, height: 358 }, { width: 1024, height: 620 }, { width: 1366, height: 420 },
];
const space = ({ width, height }: { width: number; height: number }) => {
  const { horizon, clear } = skyGeometry(width, height, ABOVE);
  return { width, horizon, deep: ABOVE + height - horizon, clear };
};
/** Found once for each page: there are hundreds of pictures. */
const PLANS = SKY_FIGURES.flatMap((figure) => [3, 7, 14, 30].flatMap((days) => planSky(figure, days).stars.map((star) => ({ key: `${figure.key}, ${days} days`, star }))));
const skies = new Map(PAGES.map((page) => {
  const { place } = skyGeometry(page.width, page.height, ABOVE);
  return [page, PLANS.map(({ key, star }) => ({ key, ...place(star) }))];
}));
const starsOn = (page: typeof PAGES[number]) => skies.get(page)!;
/** Small enough to be quick, large enough to tell a slope from the sky over it. */
const SCALE = 0.2;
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

/** A touch with nothing left of it. */
const GONE = [100, 200, 1];
const FLOATS: Record<string, number> = { float: 1, float2: 2, float3: 3, float4: 4 };
const effects = new Map<LandName, ReturnType<CanvasKit['RuntimeEffect']['Make']>>();
/** Made once: it is the slow part. */
function effectOf(name: LandName) {
  if (!effects.has(name)) effects.set(name, kit.RuntimeEffect.Make(landSource(name), (error) => { throw new Error(error); }));
  return effects.get(name)!;
}
/** What one land looks like on one page, `told` of the way through its story. */
function draw(name: LandName, page: { width: number; height: number }, told: number, at = SCALE, touch: readonly number[] = GONE, hush = 0, only?: Path, seconds = 7.5) {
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

describe.each(LANDS.filter(answersTouch))('a finger on %s', (name) => {
  const page = { width: 393, height: 358 };
  const seen = (touch?: readonly number[], hush?: number) => {
    const { pixels } = draw(name, page, 1, 0.5, touch, hush);
    let light = 0;
    for (let i = 0; i < pixels.length; i += 4) light += pixels[i];
    return { pixels, light };
  };
  // In the sky, and on the ground or the water.
  it.each([[200, 300], [250, 385]])('at %i, %i lights the lines and leaves them as they were, also where nothing may move', (x, y) => {
    const before = seen([x, y, 1]);
    for (const hush of [0, 1]) {
      expect(seen([x, y, 0.25], hush).light).toBeGreaterThan(before.light * 1.004);
      expect(Buffer.compare(Buffer.from(seen([x, y, 0], hush).pixels), Buffer.from(before.pixels))).toBe(0);
    }
  });
});

it.each(LANDS.filter(answersTouch))('where nothing may move, a finger on %s lights only what is already drawn', (name) => {
  const page = { width: 393, height: 358 };
  const [before, after] = [1, 0.12].map((gone) => draw(name, page, 1, 1, [200, 200, gone], 1).pixels);
  let drawn = 0;
  for (let i = 0; i < before.length; i += 4) if (before[i] === 0 && after[i] > 40) drawn += 1;
  expect(drawn).toBe(0);
});

it('asks nothing of a finger where the land does not answer one', () => {
  const own = (name: LandName) => landSource(name).split('half4 main')[1];
  for (const name of LANDS) expect([name, /touched|u_touch/.test(own(name))]).toEqual([name, answersTouch(name)]);
});

// A phone may draw nothing at all for a power of a number under zero, which is one whole side of these.
it.each(['ladder', 'pillar', 'wings', 'sea', 'hills', 'bow', 'lampstand', 'cup', 'spring'] as const)('%s is as bright on the left as on the right', (name) => {
  const { pixels, wide, tall } = draw(name, { width: 393, height: 358 }, 1, 1);
  const sides = [0, 0];
  for (let y = 0; y < tall; y += 1) for (let x = 0; x < wide; x += 1) sides[x * 2 < wide ? 0 : 1] += pixels[(y * wide + x) * 4];
  expect(sides[0] / sides[1]).toBeGreaterThan(0.75);
  expect(sides[0] / sides[1]).toBeLessThan(1.33);
});

/** When something in each of these starts over: a ring, a drop, a flake of light, a fish that turns round. */
const STARTS_OVER: [LandName, number][] = [
  ['falls', 1 / 0.055], ['cup', 1 / 0.06], ['steps', 14], ['harp', 12], ['net', Math.PI / 0.09], ['cloud', 1 / 0.16], ['spring', 1 / 0.13], ['fish', 20],
];
it.each(STARTS_OVER)('%s shows no jump where a part of it starts over', (name, seconds) => {
  const [before, after] = [-0.004, 0.004].map((off) => draw(name, { width: 393, height: 358 }, 1, 1, GONE, 0, undefined, seconds + off).pixels);
  let most = 0;
  for (let i = 0; i < before.length; i += 4) most = Math.max(most, Math.abs(before[i] - after[i]));
  expect(most).toBeLessThan(20);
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
