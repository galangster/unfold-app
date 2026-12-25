import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import { ALL_WELCOMES, type Welcome } from '@/lib/welcome-back';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => 0 }) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined } }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { GRASS, welcomeSource } = jest.requireActual('../scenes') as typeof import('../scenes');
const { COLUMNS, STARS } = jest.requireActual('../welcome-touch') as typeof import('../welcome-touch');

/** The same drawing code the phone runs, on a page an eighth of its size. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });
const EACH = 8;
const [WIDE, TALL] = [49, 106];
const HORIZON = 460;
const DARK = { u_page: [0.04, 0.04, 0.04], u_paper: [0] };
const PAPER = { u_page: [0.98, 0.97, 0.95], u_paper: [1] };

/** Blades of one row in the picture of the grass: every other column. */
function grass() {
  const surface = kit.MakeSurface(GRASS.width / 4, GRASS.height / 4)!;
  const canvas = surface.getCanvas();
  canvas.clear(kit.BLACK);
  const paint = new kit.Paint();
  paint.setColor(kit.Color(255, 255, 0, 1));
  for (let x = 0; x < GRASS.width / 4; x += 4) canvas.drawRect(kit.XYWHRect(x, 0, 2, GRASS.height / 4), paint);
  surface.flush();
  return surface.makeImageSnapshot().makeShaderOptions(kit.TileMode.Repeat, kit.TileMode.Clamp, kit.FilterMode.Linear, kit.MipmapMode.None, kit.Matrix.scaled(4, 4));
}

function draw(name: Welcome, change: Record<string, readonly number[]> = {}) {
  const given: Record<string, readonly number[]> = {
    u_size: [WIDE * EACH, TALL * EACH], u_t: [24], u_px: [EACH], u_line: [0.78, 0.65, 0.36], u_light: [0.78, 0.65, 0.36], ...DARK,
    u_hot: [1, 0.96, 0.87], u_told: [1], u_k: [1], u_met: [1], u_home: [0], u_gone: [0.6], u_cx: [196], u_fall: [196, 25], u_hz: [HORIZON],
    u_words: [249], u_pole: [257, 282], u_turn: [0], u_trail: [0], u_unit: [0.98], u_stars: Array(STARS * 3).fill(0), u_turned: Array(STARS * 4).fill(0),
    u_way: [0.2, 0.2], u_runner: [260, 760, 6, 1], u_me: [260, 760, 5, 0], u_breath: [0],
    u_grown: Array(COLUMNS).fill(1), u_push: [0], u_hand: [0, 0], ...change,
  };
  const effect = kit.RuntimeEffect.Make(welcomeSource(name), (error) => { throw new Error(error); })!;
  const values = Array.from({ length: effect.getUniformCount() }, (_, index) => {
    const asked = effect.getUniformName(index);
    if (!given[asked]) throw new Error(`${name} asks for ${asked}, which nobody tells it`);
    return [...given[asked]];
  }).flat();
  const surface = kit.MakeSurface(WIDE, TALL)!;
  const canvas = surface.getCanvas();
  canvas.scale(1 / EACH, 1 / EACH);
  const paint = new kit.Paint();
  paint.setShader(name === 'field' ? effect.makeShaderWithChildren(values, [grass()]) : effect.makeShader(values));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: WIDE, height: TALL, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  surface.delete();
  effect.delete();
  /** How far a part of the page is from its own color on average, 0 to 255. */
  return (from = 0, to = TALL * EACH, left = 0, right = WIDE * EACH) => {
    let sum = 0;
    let count = 0;
    for (let y = Math.floor(from / EACH); y < Math.floor(to / EACH); y += 1) for (let x = Math.floor(left / EACH); x < Math.floor(right / EACH); x += 1) {
      sum += Math.abs(pixels[(y * WIDE + x) * 4] - given.u_page[0] * 255);
      count += 1;
    }
    return sum / count;
  };
}

it.each(ALL_WELCOMES)('%s is drawn at night and on paper, and is told all it asks for', (name) => {
  expect(draw(name)()).toBeGreaterThan(3);
  expect(draw(name, PAPER)()).toBeGreaterThan(1);
});

it.each(ALL_WELCOMES)('%s begins as the page and ends as the page, so nothing shows at either end', (name) => {
  expect(draw(name, { u_told: [0] })()).toBeLessThan(2);
  // Under Today's own words nothing is left; its sky and stars stay for a moment.
  expect(draw(name, { u_home: [1], u_runner: [196, 800, 4, 0] })(HORIZON + 60, 740)).toBeLessThan(2);
});

it.each(ALL_WELCOMES)('%s shows more light the further it has come', (name) => {
  const from: Record<Welcome, Record<string, number[]>> = {
    sky: { u_met: [0] },
    road: { u_met: [0], u_way: [1, 0.09], u_runner: [196, 455, 2, 0] },
    wick: { u_met: [0] },
    field: { u_met: [0], u_grown: Array(COLUMNS).fill(0) },
  };
  expect(draw(name)()).toBeGreaterThan(draw(name, { u_k: [0], ...from[name] })() * 1.1);
});

it.each(ALL_WELCOMES)('%s leaves the words in peace', (name) => {
  // Whatever is behind the verse is much fainter than what is under it.
  const page = draw(name, { u_trail: [1.2] });
  expect(page(90, 190)).toBeLessThan(26);
});

it('draws the stars of the days that were read, where it is told', () => {
  const stars = [...[100, 330, 1], ...Array(STARS * 3 - 3).fill(0)];
  const turned = [100, 330, Math.hypot(157, 48), Math.atan2(48, -157), ...Array(STARS * 4 - 4).fill(0)];
  for (const name of ALL_WELCOMES) {
    const around = (given: readonly number[]) => draw(name, { u_k: [0], u_met: [0], u_grown: Array(COLUMNS).fill(0), u_stars: given, u_turned: turned })(314, 346, 84, 116);
    expect(around(stars)).toBeGreaterThan(around(Array(STARS * 3).fill(0)) + 8);
  }
});

it('grows the field only where a hand has been', () => {
  const page = draw('field', { u_k: [0.2], u_met: [0], u_grown: Array.from({ length: COLUMNS }, (_, index) => (index < 4 ? 1 : 0)) });
  expect(page(560, 760, 0, 110)).toBeGreaterThan(page(560, 760, 280, 390) * 1.15);
});

it('draws the way a star took while the sky was turned', () => {
  const [far, angle] = [150, -1.2];
  const at = [257 + far * Math.cos(angle), 282 + far * Math.sin(angle)];
  const nothing = Array(STARS * 4).fill(0);
  const change = { u_stars: [150, 200, 1, ...Array(STARS * 3 - 3).fill(0)], u_met: [0], u_trail: [1.4] };
  const near = [at[1] - 24, at[1] + 24, at[0] - 24, at[0] + 24];
  const turned = draw('sky', { ...change, u_turned: [...at, far, angle, ...nothing.slice(4)] })(...near);
  expect(turned).toBeGreaterThan(draw('sky', change)(...near) + 2);
});
