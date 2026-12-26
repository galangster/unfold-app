import renderer, { act } from 'react-test-renderer';
import { Daybreak, Flow } from '@/constants/light';
import { LANDS } from '@/lib/day-lands';
import { isStone } from '@/lib/land-stone';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({
  Canvas: 'Canvas', Fill: 'Fill', Group: 'Group', LinearGradient: 'LinearGradient', Path: 'Path', Rect: 'Rect', Shader: 'Shader',
  Skia: { Color: () => new Float32Array([1, 1, 1, 1]), RuntimeEffect: { Make: jest.fn((source: string) => ({ source })) } },
  vec: (x: number, y: number) => ({ x, y }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A' } }) }));
let mockSeen = true;
/** The scene's clock and its skip, where a test sets them. */
let mockAsked = 0;
let mockStart: [number, number] | null = null;
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: jest.fn(),
    interpolate: (at: number, [a, b]: number[], [c, d]: number[]) => c + (d - c) * Math.min(1, Math.max(0, (at - a) / (b - a))),
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => {
      const held = useRef({ value: start }).current;
      const order = useRef(mockStart ? mockAsked++ : -1).current;
      const set = mockStart?.[order];
      // What a test sets stays, whatever the scene starts.
      return set === undefined ? held : { get value() { return set; }, set value(_) {} };
    },
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { DayLand } = jest.requireActual('../DayLand') as typeof import('../DayLand');
const { landSource } = jest.requireActual('../land-shaders') as typeof import('../land-shaders');
const { withTiming } = jest.requireMock('react-native-reanimated');

const draw = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const all = (tree: renderer.ReactTestRenderer, type: string) => tree.root.findAll((node) => (node.type as unknown) === type);
const uniforms = (tree: renderer.ReactTestRenderer) => all(tree, 'Shader')[0].props.uniforms.value;

beforeEach(() => { mockSeen = true; jest.clearAllMocks(); });

it.each(LANDS)('draws %s at rest without moving anything, and gives it all it asks for', (name) => {
  const tree = draw(<DayLand name={name} width={393} height={358} still />);
  expect(withTiming).not.toHaveBeenCalled();
  const asked = [...landSource(name).matchAll(/uniform float\d? (u_\w+);/g)].map(([, uniform]) => uniform);
  expect(asked.length).toBeGreaterThan(10);
  expect(Object.keys(uniforms(tree)).sort()).toEqual(asked.sort());
  expect(all(tree, 'Canvas')).toHaveLength(isStone(name) ? 2 : 1);
});

it('waits for the reading with its sun under the horizon', () => {
  const [waiting, finished] = [true, false].map((waits) => uniforms(draw(<DayLand name="lake" width={393} height={358} over waiting={waits} />)));
  expect(waiting.u_sun[1]).toBeGreaterThan(finished.u_sun[1]);
  expect(waiting.u_sun[1]).toBeGreaterThanOrEqual(waiting.u_horizon - 20);
  expect(waiting.u_sky).toBe(0);
  expect(waiting.u_lit).toBeLessThan(finished.u_lit);
  // The whole land is there from the start.
  expect(waiting.u_told).toBe(1);
});

it('keeps the lines of the sky off Today, and only a little light on the land', () => {
  const finished = uniforms(draw(<DayLand name="lake" width={393} height={358} still />));
  const today = uniforms(draw(<DayLand name="lake" width={393} height={358} still quiet />));
  expect(finished.u_sky).toBeGreaterThan(0);
  expect(today.u_sky).toBe(0);
  expect(today.u_lit).toBeLessThan(finished.u_lit);
  expect(today.u_lit).toBeGreaterThan(0);
});

it('a tap brings the end up in place without playing the scene, and leaves the lines flowing', () => {
  const tree = draw(<DayLand name="lake" width={393} height={358} />);
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Flow.lasts, Daybreak.over]);
  withTiming.mockClear();
  act(() => { tree.update(<DayLand name="lake" width={393} height={358} hurried />); });
  expect(withTiming.mock.calls).toEqual([[1, expect.objectContaining({ duration: expect.any(Number) })]]);
  expect(withTiming.mock.calls[0][1].duration).toBeLessThan(1000);
});

it.each([400, 1500, 3000, 5200])('after a tap at %i ms the picture stops, and its end fades in over it', (at) => {
  const end = uniforms(draw(<DayLand name="lake" width={393} height={358} still />));
  const tapped = (skip: number) => {
    mockStart = [at, skip]; mockAsked = 0;
    const tree = draw(<DayLand name="lake" width={393} height={358} hurried />);
    const [from, to] = all(tree, 'Fill');
    const shaders = all(tree, 'Shader').map((shader) => shader.props.uniforms.value);
    const got = { shares: [from.props.opacity.value, to.props.opacity.value], blend: to.props.blendMode, from: shaders[0], to: shaders[1] };
    mockStart = null;
    return got;
  };
  const first = tapped(0);
  for (const skip of [0, 0.25, 0.5, 0.75, 1]) {
    const got = tapped(skip);
    expect(got.shares).toEqual([1 - skip, skip]);
    expect(got.blend).toBe('plus');
    // Only the lines' own clock goes on.
    expect({ ...got.from, u_t: 0 }).toEqual({ ...first.from, u_t: 0 });
    for (const light of ['u_lit', 'u_sky', 'u_told']) expect(got.to[light]).toBeCloseTo(end[light], 6);
    expect(got.to.u_sun).toEqual(end.u_sun);
  }
});

it.each([0.5, 1])('keeps the land when Reduce Motion is turned on after a tap, %d of the way to the end', (skip) => {
  mockStart = [Daybreak.over, skip]; mockAsked = 0;
  const tree = draw(<DayLand name="lake" width={393} height={358} hurried still />);
  const shares = all(tree, 'Fill').map((fill) => fill.props.opacity.value);
  mockStart = null;
  expect(shares).toEqual([1 - skip, skip]);
  const [from, to] = all(tree, 'Shader').map((shader) => shader.props.uniforms.value);
  for (const light of ['u_lit', 'u_sky', 'u_told']) expect(from[light]).toBeCloseTo(to[light], 6);
});

it.each([1200, 2600, 3700, 5200])('lights no stone brighter than it was or will be, after a tap at %i ms', (at) => {
  const glows = (skip: number) => {
    mockStart = [at, skip]; mockAsked = 0;
    const tree = draw(<DayLand name="ladder" width={393} height={358} hurried />);
    const got = all(tree, 'Group').flatMap((group) => (group.props.opacity ? [group.props.opacity.value as number] : []));
    mockStart = null;
    return got;
  };
  const [start, end] = [glows(0), glows(1)];
  expect(start.length).toBeGreaterThan(20);
  for (const skip of [0.25, 0.5, 0.75]) glows(skip).forEach((glow, i) => expect(glow).toBeLessThanOrEqual(Math.max(start[i], end[i]) + 1e-6));
});

it('lets the lines rest in Low Power Mode or out of sight, while the sun still comes up', () => {
  mockSeen = false;
  const tree = draw(<DayLand name="lake" width={393} height={358} />);
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Daybreak.over]);
  mockSeen = true;
  act(() => { tree.update(<DayLand name="lake" width={393} height={358} hurried />); });
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Daybreak.over, Flow.lasts, 1]);
});

it('starts where the scene ends once it is long over, and only its lines go on', () => {
  const end = uniforms(draw(<DayLand name="lake" width={393} height={358} still />));
  withTiming.mockClear();
  const over = uniforms(draw(<DayLand name="lake" width={393} height={358} over />));
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Flow.lasts]);
  for (const told of ['u_lit', 'u_sky', 'u_told', 'u_sun']) expect(over[told]).toEqual(end[told]);
});

it('gives the picture what a finger does, and nothing where none has been', () => {
  const at = (value: number) => ({ value }) as never;
  const untouched = uniforms(draw(<DayLand name="lake" width={393} height={358} still />));
  expect([0, 1, 2, 3].map((i) => untouched[`u_touch${i}`][2])).toEqual([1, 1, 1, 1]);
  const touches = [[120, 200, 0.5], [0, 0, 1], [0, 0, 1], [0, 0, 1]].map(([x, y, gone]) => ({ x: at(x), y: at(y), gone: at(gone) }));
  const touched = uniforms(draw(<DayLand name="lake" width={393} height={358} touches={touches} />));
  expect(touched.u_touch0).toEqual([120, 200, expect.closeTo(0.5, 2)]);
  expect(touched.u_touch1[2]).toBe(1);
  expect([touched.u_hush, untouched.u_hush]).toEqual([0, 1]);
});
