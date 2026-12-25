import type { CanvasKit, CanvasKitInitOptions, RuntimeEffect } from 'canvaskit-wasm';
import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { accentFillInk } from '@/constants/contrast';
import { Sunlit } from '@/constants/light';

jest.mock('react-native-reanimated', () => ({
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { FIRST_LIGHT } = jest.requireActual('../first-light') as typeof import('../first-light');

jest.setTimeout(20_000);

/** The same drawing code the phone runs. */
let kit: CanvasKit;
let effect: RuntimeEffect;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(FIRST_LIGHT, (error) => { throw new Error(error); })!;
});

type Mode = 'dark' | 'light';
interface Moment { half?: [number, number]; touch?: [number, number]; press?: number; gone?: number; seconds?: number }
const REACH = 40;
const rgb = (hex: string) => [...Array(3)].map((_, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16));

/** The color an accent's light has, on either page. */
const lightOf = (fill: string) => (ACCENT_THEMES.find((accent) => accent.dark === fill || accent.light === fill) ?? ACCENT_THEMES[0]).dark;

/** One frame over the page. Values go to the shader in the order it declares them. */
function frame(mode: Mode, fill: string, { half = [170, 28], touch = [0, 0], press = 0, gone = 1, seconds = 3 }: Moment = {}) {
  const page = (mode === 'dark' ? DarkColors : LightColors).background;
  const [width, height] = [(half[0] + REACH) * 2, (half[1] + REACH) * 2];
  const share = (hex: string) => rgb(hex).map((value) => value / 255);
  const surface = kit.MakeSurface(width, height)!;
  const canvas = surface.getCanvas();
  canvas.clear(kit.parseColorString(page));
  const paint = new kit.Paint();
  const shader = effect.makeShader([
    width, height, ...half, Math.min(28, half[1]), 1, seconds, ...share(fill), ...share(lightOf(fill)), ...share(mode === 'dark' ? Sunlit.warm : lightOf(fill)),
    Sunlit.soft[mode], Sunlit.thin[mode], Sunlit.halo.lit, ...touch, press, gone,
  ]);
  paint.setShader(shader);
  canvas.drawRect(kit.LTRBRect(0, 0, width, height), paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width, height, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB }) as Uint8Array;
  shader.delete(); paint.delete(); surface.delete();
  return { width, height, at: (x: number, y: number) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)] };
}

const luminance = (color: number[]) => color
  .map((value) => value / 255)
  .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

/** The faintest the words get: the lowest of all but one place in fifty behind them, where a hairline may cross. */
function faintest(drawn: ReturnType<typeof frame>, ink: string, words = { x: 100, y: 9 }) {
  const mine = luminance(rgb(ink));
  const all: number[] = [];
  for (let y = drawn.height / 2 - words.y; y < drawn.height / 2 + words.y; y += 1) {
    for (let x = drawn.width / 2 - words.x; x < drawn.width / 2 + words.x; x += 1) {
      const behind = luminance(drawn.at(x, y));
      all.push((Math.max(mine, behind) + 0.05) / (Math.min(mine, behind) + 0.05));
    }
  }
  return all.sort((a, b) => a - b)[Math.floor(all.length / 50)];
}

/** When its light is strongest: the finger's own, and the ring setting out. */
const JUST_LET_GO: Moment = { press: 0.74, gone: 0.06 };
const MOMENTS: [string, Moment][] = [
  ['at rest', {}],
  ['held in the middle', { press: 1 }],
  ['held at the side', { press: 1, touch: [-90, 4] }],
  ['just let go', JUST_LET_GO],
];

describe.each(['dark', 'light'] as const)('on the %s page', (mode) => {
  it.each(ACCENT_THEMES.map((accent) => [accent.name, accent[mode]]))('%s keeps its words readable, whatever the light does', (_name, fill) => {
    const theme = mode === 'dark' ? DarkColors : LightColors;
    const ink = accentFillInk(fill, theme.contrastText ?? theme.background);
    const measured = MOMENTS.map(([when, moment]) => [when, faintest(frame(mode, fill, moment), ink)] as [string, number]);
    // The smaller buttons, with a short word right over the sun.
    for (const [size, half] of [['sm', [40, 16]], ['md', [70, 22]], ['lg', [170, 26]], ['hero', [170, 28]]] as [string, [number, number]][]) {
      measured.push([size, faintest(frame(mode, fill, { half, seconds: 20, ...JUST_LET_GO }), ink, { x: 20, y: 7 })]);
    }
    // Two lines of large text fill the button to its padding.
    const tall = faintest(frame(mode, fill, { half: [170, 42], press: 1 }), ink, { x: 100, y: 28 });
    measured.push(['in two lines', tall]);
    expect(measured.filter(([, ratio]) => ratio < 4.5)).toEqual([]);
  });

  it('is gold to its edge, and gone from the page before its drawing ends', () => {
    const { accent, background } = mode === 'dark' ? DarkColors : LightColors;
    for (const half of [[170, 28], [60, 22], [60, 60]] as [number, number][]) {
      const drawn = frame(mode, accent, { half, press: 1, gone: 0.2 });
      const page = rgb(background);
      for (let x = 0; x < drawn.width; x += 1) {
        for (const y of [0, drawn.height - 1]) drawn.at(x, y).forEach((value, i) => expect(Math.abs(value - page[i])).toBeLessThanOrEqual(2));
      }
      expect(Math.abs(luminance(drawn.at(REACH + 3, drawn.height / 2)) - luminance(page))).toBeGreaterThan(0.1);
    }
  });
});

it('sends its light to the finger', () => {
  const lit = (moment: Moment) => {
    const drawn = frame('dark', DarkColors.accent, moment);
    return luminance(drawn.at(drawn.width / 2 - 100, drawn.height / 2 + 20));
  };
  expect(lit({ press: 1, touch: [-120, 0] })).toBeGreaterThan(lit({}) + 0.05);
});
