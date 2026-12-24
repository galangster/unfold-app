import renderer, { act } from 'react-test-renderer';
import { Daybreak, Flow } from '@/constants/light';
import { LANDS } from '@/lib/day-lands';
import { isStone } from '@/lib/land-stone';

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: 'Canvas', Fill: 'Fill', Group: 'Group', LinearGradient: 'LinearGradient', Path: 'Path', Rect: 'Rect', Shader: 'Shader',
  Skia: { Color: () => new Float32Array([1, 1, 1, 1]), RuntimeEffect: { Make: jest.fn((source: string) => ({ source })) } },
  vec: (x: number, y: number) => ({ x, y }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A' } }) }));
let mockSeen = true;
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
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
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

it('keeps the lines of the sky off Today, and only a little light on the land', () => {
  const finished = uniforms(draw(<DayLand name="lake" width={393} height={358} still />));
  const today = uniforms(draw(<DayLand name="lake" width={393} height={358} still quiet />));
  expect(finished.u_sky).toBeGreaterThan(0);
  expect(today.u_sky).toBe(0);
  expect(today.u_lit).toBeLessThan(finished.u_lit);
  expect(today.u_lit).toBeGreaterThan(0);
});

it('a tap hurries the sun to its place, and leaves the lines flowing as they were', () => {
  const tree = draw(<DayLand name="lake" width={393} height={358} />);
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Flow.lasts, Daybreak.over]);
  withTiming.mockClear();
  act(() => { tree.update(<DayLand name="lake" width={393} height={358} hurried />); });
  expect(withTiming.mock.calls).toEqual([[Daybreak.over, expect.objectContaining({ duration: expect.any(Number) })]]);
  expect(withTiming.mock.calls[0][1].duration).toBeLessThan(1000);
});

it('lets the lines rest in Low Power Mode or out of sight, while the sun still comes up', () => {
  mockSeen = false;
  const tree = draw(<DayLand name="lake" width={393} height={358} />);
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Daybreak.over]);
  mockSeen = true;
  act(() => { tree.update(<DayLand name="lake" width={393} height={358} hurried />); });
  expect(withTiming.mock.calls.map(([to]: [number]) => to)).toEqual([Daybreak.over, Flow.lasts, Daybreak.over]);
});
