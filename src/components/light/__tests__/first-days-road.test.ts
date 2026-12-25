import type { CanvasKit, CanvasKitInitOptions, RuntimeEffect } from 'canvaskit-wasm';
import { overWords, type RoadPlace } from '../road-place';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));
const { FIRST_DAYS_ROAD } = jest.requireActual('../first-days-road') as typeof import('../first-days-road');

/** The same drawing code the phone runs. */
let kit: CanvasKit;
let effect: RuntimeEffect;
beforeAll(async () => {
  kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
  effect = kit.RuntimeEffect.Make(FIRST_DAYS_ROAD, (error) => { throw new Error(error); })!;
});

const [WIDE, TALL] = [98, 213];
/** The page at a quarter of its size, white on black. */
function draw(place: RoadPlace, today: number, told = 1) {
  const given: Record<string, number[]> = {
    u_size: [WIDE * 4, TALL * 4], u_t: [7.5], u_px: [4], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
    u_zero: [place.zero], u_row: [place.row], u_rise: [place.rise], u_mid: [place.mid], u_bend: [place.bend],
    u_days: [3], u_today: [today], u_scroll: [0], u_told: [told],
  };
  const surface = kit.MakeSurface(WIDE, TALL)!;
  const canvas = surface.getCanvas();
  canvas.scale(0.25, 0.25);
  const paint = new kit.Paint();
  paint.setShader(effect.makeShader([...FIRST_DAYS_ROAD.matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => given[asked])));
  canvas.drawPaint(paint);
  surface.flush();
  const pixels = canvas.readPixels(0, 0, { width: WIDE, height: TALL, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
  paint.delete();
  surface.delete();
  /** The mean light between two heights of the page. */
  return (from: number, to: number) => {
    let sum = 0;
    for (let y = Math.floor(from / 4); y < Math.floor(to / 4); y += 1) for (let x = 0; x < WIDE; x += 1) sum += pixels[(y * WIDE + x) * 4];
    return sum / (WIDE * (Math.floor(to / 4) - Math.floor(from / 4)));
  };
}

const PLACE: RoadPlace = { zero: 620, row: 100, rise: 112, mid: 196, bend: 26 };

it('ends in a sun above the last day, and lights up as far as the reader has walked', () => {
  const [begun, finished] = [draw(PLACE, 2), draw(PLACE, 4)];
  expect(begun(280, 340)).toBeGreaterThan(begun(440, 500) * 1.5);
  expect(finished(340, 400)).toBeGreaterThan(begun(340, 400) + 3);
  // Under day one the road is gone before the words begin.
  expect(begun(700, 760)).toBeCloseTo(draw(PLACE, 2, 0)(700, 760), 1);
  expect(draw(PLACE, 2, 0)(560, 660)).toBeLessThan(begun(560, 660) * 0.8);
});

it('has no smoothstep that runs backwards at any place it is given', () => {
  // `smoothstep(top - u_rise, top - 10.0, y)` needs a rise of more than 10.
  for (const [, from, to] of FIRST_DAYS_ROAD.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(Number(from)).toBeLessThan(Number(to));
  for (let wordsTop = 0; wordsTop < 700; wordsTop += 5) {
    const place = overWords(wordsTop, 59, 393);
    if (!place) continue;
    expect(place.rise).toBeGreaterThan(10);
    expect(place.row).toBeGreaterThanOrEqual(40);
  }
  expect(overWords(200, 59, 393)).toBeNull();
  expect(overWords(520, 59, 393)).not.toBeNull();
});
