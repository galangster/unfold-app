import { readFileSync } from 'node:fs';
import type { CanvasKit, CanvasKitInitOptions, Image, RuntimeEffect } from 'canvaskit-wasm';
import { COMPANION_FORMS } from '@/lib/companion-forms';
import { COMPANION_HALOS } from '@/lib/companion-look';
import { createCompanionLife, FORM, MOOD, react, REACTION, stepCompanionLife, stillCompanionLife, type CompanionLife, type CompanionWish } from '@/lib/companion-life';

jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));
jest.mock('@shopify/react-native-skia', () => ({
  Skia: { Color: (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).concat(1) },
}));
const { COMPANION_REACH, COMPANION_SHADER, companionUniforms, SHAPES_PICTURE } = jest.requireActual<typeof import('../companion-shader')>('../companion-shader');

jest.setTimeout(60_000);

/** The same drawing code the phone runs. */
let kit: CanvasKit;
let effect: RuntimeEffect;
let shapes: Image;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(COMPANION_SHADER, (error) => { throw new Error(error); })!;
  shapes = kit.MakeImageFromEncoded(readFileSync('assets/companion/shapes.webp'))!;
});

afterAll(() => {
  shapes.delete();
  effect.delete();
});

const UNIT = 10;
const SIDE = Math.ceil(UNIT * COMPANION_REACH * 2);
const wish = (over: Partial<CompanionWish> = {}): CompanionWish => ({ form: 0, mood: 0, thinking: false, talking: false, energy: 0, gazeX: 0, gazeY: 0, voice: 0, ...over });

/** One picture of it on nothing, as red, green, blue and cover for each point. */
function draw(life: CompanionLife, isPaper = false, halo = 0) {
  const values = companionUniforms(life, { x: SIDE / 2, y: SIDE / 2, unit: UNIT, dots: UNIT, isPaper, tone: 0, halo }) as Record<string, number | readonly number[]>;
  const names = [...Array(effect.getUniformCount())].map((_, index) => effect.getUniformName(index));
  expect(Object.keys(values).sort()).toEqual([...names].sort());
  const flat = names.flatMap((name, index) => {
    const { columns, rows } = effect.getUniform(index);
    const given = [values[name]].flat() as number[];
    expect([name, given.length]).toEqual([name, columns * rows]);
    return given;
  });
  const surface = kit.MakeSurface(SIDE, SIDE)!;
  const paint = new kit.Paint();
  const picture = shapes.makeShaderOptions(kit.TileMode.Clamp, kit.TileMode.Clamp, kit.FilterMode.Linear, kit.MipmapMode.None);
  const shader = effect.makeShaderWithChildren(flat, [picture]);
  paint.setShader(shader);
  surface.getCanvas().clear(kit.TRANSPARENT);
  surface.getCanvas().drawPaint(paint);
  const pixels = surface.getCanvas().readPixels(0, 0, { width: SIDE, height: SIDE, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })! as Uint8Array;
  shader.delete();
  paint.delete();
  picture.delete();
  surface.dispose();
  return (x: number, y: number) => {
    const at = (Math.round(SIDE / 2 - y * UNIT) * SIDE + Math.round(SIDE / 2 + x * UNIT)) * 4;
    return pixels.slice(at, at + 4);
  };
}

it('has the picture it reads, in its size', () => {
  expect({ width: shapes.width(), height: shapes.height() }).toEqual(SHAPES_PICTURE);
});

it.each(COMPANION_FORMS.map((form) => ({ form })))('draws the $form, bright inside and gone at the rim of its canvas', ({ form }) => {
  for (const isPaper of [false, true]) {
    const at = draw(stillCompanionLife(wish({ form: FORM[form] })), isPaper);
    expect(at(0, -0.45)[3]).toBeGreaterThan(250);
    expect(at(-2.5, 2.5)[3]).toBeLessThan(4);
  }
});

it('draws every moment of a change, of thinking and of a cheer', () => {
  const life = createCompanionLife(FORM.flame, 0, false, 7);
  react(life, REACTION.cheer, 0);
  for (let frame = 0; frame < 150; frame += 1) {
    stepCompanionLife(life, wish({ form: FORM.boat, thinking: frame > 100 }), 1 / 60, null);
    if (frame % 15) continue;
    const at = draw(life);
    expect(Math.max(...[-0.6, 0, 0.6].flatMap((x) => [-0.5, 0].map((y) => at(x, y)[3])))).toBeGreaterThan(200);
  }
});

it('keeps its light inside its canvas, however high it hops', () => {
  const hops = [['cheer', 'gentle'], ['greet', 'startled'], ['spin', 'startled'], ['spin', 'surprised']] as const;
  for (const [reaction, mood, halo] of hops.flatMap((hop) => COMPANION_HALOS.map((_, index) => [...hop, index] as const))) {
    const life = createCompanionLife(FORM.pearl, MOOD[mood], false, 7);
    react(life, REACTION[reaction], 0.3);
    // Drawn once, where it is highest.
    let highest = structuredClone(life);
    for (let frame = 0; frame < 90; frame += 1) {
      stepCompanionLife(life, wish({ mood: MOOD[mood] }), 1 / 60, null);
      if (life.halo > 0.1 && life.y + life.haloY > highest.y + highest.haloY) highest = structuredClone(life);
    }
    const at = draw(highest, false, halo);
    const end = SIDE / 2 / UNIT;
    for (let i = 1; i < SIDE; i += 1) {
      const along = (i - SIDE / 2) / UNIT;
      const rim = [at(along, end), at(along, -end + 1 / UNIT), at(end - 1 / UNIT, along), at(-end, along)].map((point) => point[3]);
      // No more than a trace of its glow.
      expect(Math.max(...rim)).toBeLessThan(10);
    }
  }
});

it('lets every spark go out before the edge of its canvas', () => {
  const life = createCompanionLife(FORM.pearl, 0, false, 7);
  let sparks = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    Object.assign(life, { burst: 0.45, burstSeed: seed, burstSize: 1.4 });
    const at = draw(life);
    const end = SIDE / 2 / UNIT;
    for (let i = 1; i < SIDE; i += 1) {
      const along = (i - SIDE / 2) / UNIT;
      const rim = [at(along, end), at(along, -end + 1 / UNIT), at(end - 1 / UNIT, along), at(-end, along)].map((point) => point[3]);
      expect(Math.max(...rim)).toBeLessThan(10);
      sparks = Math.max(sparks, at(along, 2)[3]);
    }
  }
  expect(sparks).toBeGreaterThan(40);
});

it('closes its pearls behind its face, never across it', () => {
  const life = createCompanionLife(FORM.pearl, 0, true, 7);
  for (let frame = 0; frame < 60; frame += 1) stepCompanionLife(life, wish({ thinking: true }), 1 / 60, null);
  for (let frame = 0; frame < 32; frame += 1) {
    stepCompanionLife(life, wish(), 1 / 60, null);
    if (frame % 3) continue;
    const at = draw(life);
    const alone = draw({ ...life, handLeft: [0, 0, 0], handRight: [0, 0, 0] });
    for (let x = -0.5; x <= 0.5; x += 0.1) {
      for (let y = -0.5; y <= 0.5; y += 0.1) {
        if (Math.hypot(x, y) > life.size * 0.75) continue;
        const without = alone(x, y + life.y);
        at(x, y + life.y).forEach((value, channel) => expect(Math.abs(value - without[channel])).toBeLessThan(8));
      }
    }
  }
});
