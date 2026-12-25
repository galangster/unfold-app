import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import renderer, { act } from 'react-test-renderer';
import type { LightFigureName } from '../figure-lines';

let mockReducedMotion = false;
let mockSeen = true;
let mockFrame: (info: { timeSincePreviousFrame: number | null }) => void;
let mockRuns = false;
/** Holds what the drawing side has to say, for as long as it is a list. */
let mockLate: (() => void)[] | null = null;
let mockDrawn: { uniforms: { value: Record<string, number | number[]> }; seconds: { value: number } };
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: () => ({}) } } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('../LightField', () => ({ LightField: (props: typeof mockDrawn) => { mockDrawn = props; return null; } }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const curve = () => (t: number) => t;
  const flow = { setActive: (on: boolean) => { mockRuns = on; } };
  return {
    __esModule: true,
    default: {},
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve(), cubic: curve() },
    runOnUI: (fn: unknown) => fn,
    runOnJS: (fn: (...said: unknown[]) => void) => (...said: unknown[]) => { if (mockLate) mockLate.push(() => fn(...said)); else fn(...said); },
    useFrameCallback: (step: typeof mockFrame) => { mockFrame = step; return flow; },
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
  };
});
const { between, FIGURES, FIGURE_SOURCE, WAVES } = jest.requireActual('../figure-lines') as typeof import('../figure-lines');
const { LightFigure } = jest.requireActual('../LightFigure') as typeof import('../LightFigure');

const NAMES = Object.keys(FIGURES) as LightFigureName[];
const STORY = [['you', 'heart'], ['heart', 'book'], ['book', 'flame'], ['flame', 'you']] as const;
const SIZE = 200;
const FRAME = 1000 / 60;

describe('the figures', () => {
  /** How far the outline is from its middle, going round from the top. */
  const far = (waves: number[], turn: number) => waves.reduce((sum, much, wave) => sum + much * Math.cos(wave * turn), 0);
  const round = Array.from({ length: 181 }, (_, index) => (index / 180) * Math.PI);

  it('are whole lines that stay in their place, at rest and on the way to the next', () => {
    for (const [from, to] of STORY) {
      for (let step = 0; step <= 20; step++) {
        const { waves, middle } = between(FIGURES[from], FIGURES[to], step / 20);
        expect(waves).toHaveLength(WAVES);
        for (const turn of round) {
          const out = far(waves, turn);
          expect(out).toBeGreaterThan(0.15);
          expect(Math.hypot(Math.sin(turn) * out, middle - Math.cos(turn) * out)).toBeLessThan(1.16);
        }
      }
    }
  });

  it('are the figure itself at either end, and each is another one', () => {
    for (const [from, to] of STORY) {
      expect(between(FIGURES[from], FIGURES[to], 0)).toMatchObject({ ...FIGURES[from], parted: 0 });
      const there = between(FIGURES[from], FIGURES[to], 1);
      there.waves.forEach((much, wave) => expect(much).toBeCloseTo(FIGURES[to].waves[wave], 10));
      expect(there.middle).toBeCloseTo(FIGURES[to].middle, 10);
      expect(there).toMatchObject({ fold: FIGURES[to].fold, holds: FIGURES[to].holds, burns: FIGURES[to].burns, parted: 0 });
    }
    expect(new Set(NAMES.map((name) => FIGURES[name].waves.map((much) => much.toFixed(3)).join())).size).toBe(NAMES.length);
  });
});

describe('the drawing', () => {
  let kit: CanvasKit;
  let effect: NonNullable<ReturnType<CanvasKit['RuntimeEffect']['Make']>>;
  beforeAll(async () => {
    kit = await (jest.requireActual('canvaskit-wasm/bin/full/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)();
    effect = kit.RuntimeEffect.Make(FIGURE_SOURCE, (error) => { throw new Error(error); })!;
  });

  /** How much light there is at each place, 0 to 255, on a black page. */
  function draw(from: LightFigureName, to = from, far = 0, { seconds = 9, on = 1, within = 1 } = {}) {
    const { waves, middle, parted, fold, holds, burns } = between(FIGURES[from], FIGURES[to], far);
    const all: Record<string, readonly number[]> = {
      u_size: [SIZE, SIZE], u_t: [seconds], u_px: [1], u_line: [1, 1, 1], u_light: [1, 1, 1], u_page: [0, 0, 0], u_paper: [0],
      u_middle: [middle], u_parted: [parted], u_fold: [fold], u_holds: [holds * within], u_burns: [burns], u_on: [on],
    };
    for (let four = 0; four < 6; four++) all[`u_w${four}`] = waves.slice(four * 4, four * 4 + 4);
    const uniforms = [...FIGURE_SOURCE.matchAll(/uniform float\d? (u_\w+);/g)].flatMap(([, asked]) => all[asked]);
    const surface = kit.MakeSurface(SIZE, SIZE)!;
    const paint = new kit.Paint();
    paint.setShader(effect.makeShader(uniforms));
    surface.getCanvas().drawPaint(paint);
    surface.flush();
    const pixels = surface.getCanvas().readPixels(0, 0, { width: SIZE, height: SIZE, colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Premul, colorSpace: kit.ColorSpace.SRGB })!;
    paint.delete();
    surface.delete();
    return Array.from({ length: SIZE * SIZE }, (_, i) => pixels[i * 4]);
  }
  const sum = (all: number[]) => all.reduce((of, one) => of + one, 0);

  it('shows every figure, and has gone out before its place ends', () => {
    for (const [from, to] of STORY) {
      for (const [far, seconds] of [[0, 9], [0, 11], [0, 13], [0.5, 9]]) {
        const light = draw(from, to, far, { seconds });
        expect(light.filter((one) => one > 90).length).toBeGreaterThan(400);
        for (let i = 0; i < SIZE; i++) {
          for (const at of [i, i * SIZE, i * SIZE + SIZE - 1, (SIZE - 1) * SIZE + i]) expect(light[at]).toBeLessThan(4);
        }
      }
    }
  });

  it('moves on without a jump, also while one turns into the next', () => {
    for (const [from, to] of STORY) {
      const now = draw(from, to, 0.4);
      const next = draw(from, to, 0.4 + 1 / 90, { seconds: 9 + 1 / 60 });
      expect(sum(now.map((one, i) => Math.abs(one - next[i]))) / sum(now)).toBeLessThan(0.12);
    }
  });

  it('is dark before its light has come, and brighter for what it has taken in', () => {
    expect(Math.max(...draw('you', 'you', 0, { on: 0 }))).toBeLessThan(2);
    expect(draw('you')[(SIZE / 2) * SIZE + SIZE / 2]).toBeGreaterThan(draw('you', 'you', 0, { within: 0.35 })[(SIZE / 2) * SIZE + SIZE / 2] + 40);
  });
});

describe('LightFigure', () => {
  const within = { value: 1 } as never;
  let tree: renderer.ReactTestRenderer | null = null;
  const show = (name: LightFigureName) => act(() => {
    const figure = <LightFigure name={name} size={SIZE} within={within} />;
    if (tree) tree.update(figure);
    else tree = renderer.create(figure);
  });
  const go = (ms: number, frame = FRAME) => {
    for (let gone = 0; gone < ms; gone += frame) if (mockRuns) mockFrame({ timeSincePreviousFrame: frame });
  };
  const drawn = () => mockDrawn.uniforms.value;
  const waves = () => [0, 1, 2, 3, 4, 5].flatMap((four) => drawn()[`u_w${four}`] as number[]);
  const stands = (name: LightFigureName) => waves().forEach((much, wave) => expect(much).toBeCloseTo(FIGURES[name].waves[wave], 6));
  beforeEach(() => { mockReducedMotion = false; mockSeen = true; mockRuns = false; mockLate = null; });
  afterEach(() => { act(() => tree?.unmount()); tree = null; });

  it('comes into the light, then turns into the next picture from where it stands', () => {
    show('you');
    expect(drawn().u_on).toBe(0);
    go(3000);
    expect(drawn().u_on).toBe(1);
    show('heart');
    stands('you');
    go(1200);
    expect(drawn().u_parted).toBeGreaterThan(0.9);
    go(2000);
    stands('heart');
    expect(drawn().u_parted).toBe(0);
  });

  it('has every picture in place under Reduce Motion, with nothing running', () => {
    mockReducedMotion = true;
    show('you');
    expect(drawn().u_on).toBe(1);
    show('book');
    stands('book');
    expect(mockRuns).toBe(false);
  });

  it('tells the drawing everything it asks for, in the size it asks for', () => {
    show('book');
    const field = new Set(['u_size', 'u_t', 'u_px', 'u_line', 'u_light', 'u_page', 'u_paper']);
    const asked = [...FIGURE_SOURCE.matchAll(/uniform float(\d?) (u_\w+);/g)].filter(([, , name]) => !field.has(name)).map(([, size, name]) => [name, Number(size || 1)]);
    expect(Object.entries(drawn()).map(([name, value]) => [name, [value].flat().length]).sort()).toEqual(asked.sort());
    Object.values(drawn()).flat().forEach((value) => expect(Number.isFinite(value)).toBe(true));
    (within as { value: number }).value = 0.35;
    show('you');
    go(4000);
    expect(drawn().u_holds).toBeCloseTo(0.35, 6);
    (within as { value: number }).value = 1;
  });

  it.each([400, 1200])('ends the turn it is in when its screen is no longer in front, %s ms into it, and then rests', (ms) => {
    show('heart');
    go(3000);
    show('book');
    go(ms);
    const before = waves();
    mockSeen = false;
    show('book');
    expect(waves()).toEqual(before);
    go(FRAME);
    waves().forEach((much, wave) => expect(Math.abs(much - before[wave])).toBeLessThan(0.02));
    go(3000);
    stands('book');
    expect(mockRuns).toBe(false);
    mockSeen = true;
    show('book');
    expect(mockRuns).toBe(true);
  });

  it('goes on when it is seen again while word that it rests is on its way', () => {
    show('heart');
    go(3000);
    mockSeen = false;
    mockLate = [];
    show('heart');
    go(100);
    expect(mockLate.length).toBeGreaterThan(0);
    mockSeen = true;
    show('heart');
    mockLate.forEach((say) => say());
    expect(mockRuns).toBe(true);
  });

  it('is there at once when Reduce Motion is switched on, and stops when it is taken away', () => {
    show('heart');
    go(3000);
    show('book');
    go(500);
    mockReducedMotion = true;
    show('book');
    stands('book');
    expect(mockRuns).toBe(false);
    mockReducedMotion = false;
    show('book');
    expect(mockRuns).toBe(true);
    act(() => tree?.unmount());
    tree = null;
    expect(mockRuns).toBe(false);
  });

  it('holds still while its screen is not in front, and goes on from there', () => {
    show('heart');
    go(3000);
    const { value } = mockDrawn.seconds;
    mockSeen = false;
    show('heart');
    go(3000);
    expect(mockRuns).toBe(false);
    expect(mockDrawn.seconds.value).toBe(value);
    mockSeen = true;
    show('heart');
    go(100);
    expect(mockDrawn.seconds.value).toBeGreaterThan(value);
    expect(mockDrawn.seconds.value).toBeLessThan(value + 0.2);
  });

  it('is worked out sixty times a second on a screen that is drawn twice as often', () => {
    show('you');
    const seen = new Set<number>();
    for (let i = 0; i < 240; i++) { mockFrame({ timeSincePreviousFrame: FRAME / 2 }); seen.add(mockDrawn.seconds.value); }
    expect(seen.size).toBeGreaterThan(110);
    expect(seen.size).toBeLessThanOrEqual(121);
  });
});
