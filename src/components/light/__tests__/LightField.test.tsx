import renderer, { act } from 'react-test-renderer';
import { Skia } from '@shopify/react-native-skia';
import { Flow } from '@/constants/light';

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: 'Canvas', Fill: 'Fill', Shader: 'Shader',
  Skia: { Color: (color: string) => Float32Array.from(color === '#141210' ? [0.1, 0.1, 0.1, 1] : [1, 1, 1, 1]), RuntimeEffect: { Make: jest.fn((source: string) => ({ source })) } },
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: '#C8A55C', background: '#0A0A0A' } }) }));
let mockSeen = true;
const mockReport = jest.fn();
jest.mock('@/lib/bug-logger', () => ({ logBugError: (...all: unknown[]) => mockReport(...all) }));
jest.mock('../useLightSeen', () => ({ useLightSeen: () => mockSeen }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    Easing: { bezier: curve, inOut: curve, out: curve, in: curve, ease: curve(), quad: curve(), linear: curve() },
    cancelAnimation: jest.fn(),
    useDerivedValue: (make: () => unknown) => ({ get value() { return make(); } }),
    useSharedValue: (start: unknown) => useRef({ value: start }).current,
    withTiming: jest.fn((to: unknown) => to),
  };
});

const { LightField } = jest.requireActual('../LightField') as typeof import('../LightField');
const { inSteps, useFlow } = jest.requireActual('../useFlow') as typeof import('../useFlow');
const { FIELD_KIT, lineEffect } = jest.requireActual('../light-lines') as typeof import('../light-lines');
const { withTiming } = jest.requireMock('react-native-reanimated');

const SOURCE = `${FIELD_KIT}uniform float u_pull;\nhalf4 main(float2 p) { return lay(p, 0.0, u_pull); }`;
function Scene({ still = false }: { still?: boolean }) {
  return <LightField effect={lineEffect('scene', SOURCE)} width={300} height={200} seconds={useFlow(still)} uniforms={{ value: { u_pull: 0.5 } }} />;
}
const draw = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const shaders = (tree: renderer.ReactTestRenderer) => tree.root.findAll((node) => (node.type as unknown) === 'Shader');

beforeEach(() => { mockSeen = true; withTiming.mockClear(); });

it('gives a shader all the kit asks for, and what the scene adds', () => {
  const asked = [...SOURCE.matchAll(/uniform float\d? (u_\w+);/g)].map(([, name]) => name);
  const given = shaders(draw(<Scene />))[0].props.uniforms.value;
  expect(Object.keys(given).sort()).toEqual(asked.sort());
  expect(given.u_pull).toBe(0.5);
});

it('lies on the page unless it is told what it lies on', () => {
  const page = (ground?: string) => shaders(draw(<LightField effect={lineEffect('scene', SOURCE)} width={1} height={1} seconds={{ value: 0 } as never} ground={ground} />))[0].props.uniforms.value.u_page;
  expect(page()).toEqual([1, 1, 1]);
  expect(page('#141210')[0]).toBeCloseTo(0.1);
});

it('holds still where the lines look their best under Reduce Motion', () => {
  const given = shaders(draw(<Scene still />))[0].props.uniforms.value;
  expect(withTiming).not.toHaveBeenCalled();
  expect(given.u_t).toBeCloseTo((Flow.still / 1000) * Flow.pace, 1);
});

it('rests out of sight and goes on when it is seen again', () => {
  mockSeen = false;
  const tree = draw(<Scene />);
  expect(withTiming).not.toHaveBeenCalled();
  mockSeen = true;
  act(() => { tree.update(<Scene />); });
  expect(withTiming).toHaveBeenCalledWith(Flow.lasts, expect.objectContaining({ duration: Flow.lasts }));
});

it('makes a shader once, and leaves the page without one where it cannot be made', () => {
  const make = Skia.RuntimeEffect.Make as jest.Mock;
  make.mockClear();
  expect(lineEffect('a', 'once')).toBe(lineEffect('a', 'once'));
  expect(make).toHaveBeenCalledTimes(1);
  make.mockImplementationOnce(() => { throw new Error('no'); });
  expect(lineEffect('b', 'broken')).toBeNull();
  expect(lineEffect('b', 'broken')).toBeNull();
  expect(make).toHaveBeenCalledTimes(2);
  expect(mockReport).toHaveBeenCalledTimes(1);
  expect(mockReport.mock.calls[0][3]).toEqual({ element: 'b' });
  expect(shaders(draw(<LightField effect={null} width={1} height={1} seconds={{ value: 0 } as never} />))).toHaveLength(0);
});

it('goes to the resting place when Reduce Motion is turned on after it opened', () => {
  const tree = draw(<Scene />);
  act(() => { tree.update(<Scene still />); });
  act(() => { tree.update(<Scene still />); });
  expect(shaders(tree)[0].props.uniforms.value.u_t).toBeCloseTo((Flow.still / 1000) * Flow.pace, 1);
});

it.each([60, 120])('shows every step once at %i frames a second, though frames come a little early or late', (rate) => {
  const seen = Array.from({ length: rate * 8 }, (_, i) => Math.round(inSteps((i * 1000) / rate + 0.3 * Math.sin(i * 12.9), Flow.frame) / Flow.frame));
  const steps = rate === 60 ? seen : seen.filter((_, i) => i % 2 === 1);
  steps.slice(1).forEach((step, i) => expect(step - steps[i]).toBe(1));
});
