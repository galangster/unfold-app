import type { CanvasKit, CanvasKitInitOptions, Image } from 'canvaskit-wasm';
import { REVEALS, type Reveal } from '@/lib/reveal-variant';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { SCENE_SOURCES, sceneSource } = jest.requireActual('../scenes') as typeof import('../scenes');

/** The same drawing code the phone runs. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

const NAMES = Object.keys(REVEALS) as Reveal[];
/** Pages a sixth of their size: a phone, and an open iPhone Duo. */
const PHONE = [67, 145] as const;
const DUO = [150, 107] as const;
const EACH = 6;
const PAGE = [10, 10, 10];
const INK = [245, 240, 235];

/** A page with one bar of ink on it, in pixels. */
function picture(wide: number, tall: number, bar: readonly [number, number, number, number]): Image {
  const surface = kit.MakeSurface(wide, tall)!;
  const canvas = surface.getCanvas();
  canvas.clear(kit.Color(PAGE[0], PAGE[1], PAGE[2], 1));
  const paint = new kit.Paint();
  paint.setAntiAlias(false);
  paint.setColor(kit.Color(INK[0], INK[1], INK[2], 1));
  canvas.drawRect(kit.LTRBRect(...bar), paint);
  surface.flush();
  return surface.makeImageSnapshot();
}

function draw(name: Reveal, [wide, tall]: readonly [number, number], { told, g, open, fade = 0, come = open, lands = 2 }: { told: number; g: number; open: number; fade?: number; come?: number; lands?: number }) {
  const waits = [4, 24, 34, 30] as const;
  const reads = [4, 26, 34, 32] as const;
  const points = (box: readonly number[]) => box.map((side) => side * EACH);
  const given: Record<string, number[]> = {
    u_size: [wide * EACH, tall * EACH], u_t: [24], u_px: [EACH], u_line: [0.78, 0.65, 0.36], u_light: [0.78, 0.65, 0.36],
    u_page: PAGE.map((part) => part / 255), u_paper: [0], u_has: [1, 1], u_ink: INK.map((part) => part / 255),
    u_cx: [(wide * EACH) / 2], u_told: [told], u_g: [g], u_open: [open], u_fade: [fade], u_from: [(wide * EACH) / 2, tall * EACH * 0.6],
    u_finger: [(wide * EACH) / 2, tall * EACH * 0.6], u_held: [0], u_rise: [0, come * 2 * EACH], u_lands: [0, lands * EACH],
    u_title: [19 * EACH, 27 * EACH, 14 * EACH, 2 * EACH], u_name: points(waits), u_pair: [g, g], u_lean: [0], u_beat: [0],
    u_sheet: [tall * EACH * 0.42, tall * EACH * 0.86], u_drops: Array(3).fill([0, 0, 1]).flat(), u_moreDrops: Array(3).fill([0, 0, 1]).flat(),
    u_chunks: [...points(waits), ...Array(12).fill(0)], u_places: [60, 240, 1, 0, ...Array(12).fill(0)],
  };
  const effect = kit.RuntimeEffect.Make(sceneSource(SCENE_SOURCES[name]), (error) => { throw new Error(error); })!;
  const values = Array.from({ length: effect.getUniformCount() }, (_, index) => {
    const asked = effect.getUniformName(index);
    if (!given[asked]) throw new Error(`${name} asks for ${asked}, which nobody tells it`);
    return given[asked];
  }).flat();
  const words = picture(wide, tall, waits);
  // The reading: the same title where it is read, and lines under it down to the foot.
  const page = picture(wide, tall, [4, 26, 34, tall]);
  const shade = (image: Image) => image.makeShaderOptions(kit.TileMode.Decal, kit.TileMode.Decal, kit.FilterMode.Nearest, kit.MipmapMode.None, kit.Matrix.scaled(EACH, EACH));
  const surface = kit.MakeSurface(wide, tall)!;
  const canvas = surface.getCanvas();
  canvas.scale(1 / EACH, 1 / EACH);
  const paint = new kit.Paint();
  paint.setShader(effect.makeShaderWithChildren(values, [shade(words), shade(page)]));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: wide, height: tall, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  const at = (x: number, y: number) => pixels[(y * wide + x) * 4];
  surface.delete();
  effect.delete();
  let light = 0;
  for (let y = 40; y < tall; y += 1) for (let x = 0; x < wide; x += 1) light += at(x, y);
  return { at, light: light / ((tall - 40) * wide), reads };
}

describe.each(NAMES)('the way %s', (name) => {
  const source = sceneSource(SCENE_SOURCES[name]);

  it('waits in the light, and is nearly dark before it comes', () => {
    expect(draw(name, PHONE, { told: 0, g: 0, open: 0 }).light).toBeLessThan(PAGE[0] + 1);
    expect(draw(name, PHONE, { told: 1, g: 0, open: 0 }).light).toBeGreaterThan(PAGE[0] + (name === 'word' ? 0.05 : 1));
  });

  it.each([
    ['a phone', PHONE, { g: 1, open: 1 }],
    ['an open iPhone Duo', DUO, { g: 1, open: 1 }],
    ['a phone where it only faded up', PHONE, { g: 0, open: 0, fade: 1 }],
  ] as const)('ends as the reading and nothing else on %s', (_, size, end) => {
    const { at } = draw(name, size, { told: 1, ...end });
    const [wide, tall] = size;
    for (let y = 1; y < tall - 1; y += 1) {
      for (let x = 1; x < wide - 1; x += 1) {
        const ink = x >= 4 && x < 34 && y >= 26;
        // The picture's edges are soft at this size.
        if ([3, 4, 33, 34].includes(x) || [23, 24, 25, 26, 31, 32].includes(y)) continue;
        expect([x, y, Math.abs(at(x, y) - (ink ? INK[0] : PAGE[0])) <= 3]).toEqual([x, y, true]);
      }
    }
  });

  it('shows the title once while it is on its way', () => {
    // The light has uncovered the page, and the title has yet to come down to it.
    const { at } = draw(name, PHONE, { told: 1, g: 1, open: 0.97, come: 0 });
    for (let x = 6; x < 32; x += 1) {
      expect(at(x, 27)).toBeGreaterThan(INK[0] - 40);
      expect(at(x, 31)).toBeLessThan(INK[0] / 3);
      expect(at(x, 36)).toBeGreaterThan(INK[0] - 40);
    }
  });

  it('shows the title once while the reading fades up over it', () => {
    const early = draw(name, PHONE, { told: 1, g: 0, open: 0, fade: 0.3 }).at;
    const late = draw(name, PHONE, { told: 1, g: 0, open: 0, fade: 0.7 }).at;
    for (let x = 6; x < 32; x += 1) {
      // Only the title that waits lies in the first of these rows, and only the one on the page in the second.
      // The lamp's title lies further down, among the words of the page.
      if (name !== 'lamp') expect(early(x, 25)).toBeGreaterThan(early(x, 31) + 15);
      expect(early(x, 31)).toBeLessThan(INK[0] / 4);
      expect(late(x, 31)).toBeGreaterThan(late(x, 25) + 15);
      expect(late(x, 25)).toBeLessThan(INK[0] / 4);
    }
  });

  it('waits for a title that lies about, however short its way', () => {
    const { at } = draw(name, PHONE, { told: 1, g: 0, open: 0, fade: 0.4, lands: 0 });
    // Any other title already lies in its place, and the page crosses over it.
    for (let x = 6; x < 32; x += 1) expect(at(x, 28) < INK[0] / 4).toBe(name === 'lamp');
  });

  it('asks nothing of a phone that a phone does not do', () => {
    expect(source).not.toMatch(/fwidth|dFdx|dFdy/);
    for (const [whole, from, to] of source.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect([whole, Number(from) < Number(to)]).toEqual([whole, true]);
  });
});
